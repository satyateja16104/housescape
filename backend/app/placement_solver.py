"""Places furniture with OR-Tools CP-SAT. Whole millimetres; axes and turns as in the frontend."""
import os
import time

from ortools.sat.python import cp_model

from .catalogue import ITEMS
from .design_checks import corners, walkway_issues
from .flat import WALKWAY, Entry, Room

SIDE = {0: "N", 90: "W", 180: "S", 270: "E"}  # the wall behind an item at each turn
BACK_TO_WALL = {
    "sofa", "tvUnit", "bookshelf", "doubleBed", "singleBed", "bedsideTable", "wardrobe", "smallWardrobe", "desk",
    "kitchenCounter", "kitchenStorage", "shoeCabinet",
}
BESIDE_WALL = {"sideTable", "lamp", "plant"}
FRONT = {  # free depth in front
    "sofa": 350, "armchair": 500, "bookshelf": 600, "tvUnit": 600, "doubleBed": 500, "singleBed": 500, "wardrobe": 600, "smallWardrobe": 600,
    "desk": 300, "diningSet": 300, "kitchenCounter": 700, "kitchenStorage": 700, "shoeCabinet": 500,
}
VIEW = 800  # width of the strip between sofa and TV that stays open
SECONDS = 3.0  # for one solution, if SOLVER_SECONDS does not say otherwise; no new one is started after twice as long
FAR = 100_000  # beyond any room, in mm


def mm(v: float) -> int:
    return round(v * 1000)


class _Box:
    """A rectangle that may or may not be used."""

    def __init__(self, x0, z0, x1, z1, on):
        self.x0, self.z0, self.x1, self.z1, self.on = x0, z0, x1, z1, on
        self.cx, self.cz = x0 + x1, z0 + z1  # twice the centre, to stay in whole numbers


class _Item(_Box):
    def __init__(self, m: cp_model.CpModel, room: Room, id_: str, type_: str):
        self.id, self.type, self.backed = id_, type_, type_ in BACK_TO_WALL
        w, d = mm(ITEMS[type_]["size"][0]), mm(ITEMS[type_]["size"][1])
        self.turn = {r: m.new_bool_var("") for r in SIDE}
        m.add_exactly_one(self.turn.values())
        if type_ in BESIDE_WALL:
            m.add(self.turn[0] == 1)  # square, so turning changes nothing
        sideways = self.turn[90] + self.turn[270]
        x0, z0 = m.new_int_var(0, mm(room.w), ""), m.new_int_var(0, mm(room.d), "")
        super().__init__(x0, z0, x0 + w + (d - w) * sideways, z0 + d + (w - d) * sideways, m.new_bool_var(""))
        m.add(self.x1 <= mm(room.w)).only_enforce_if(self.on)
        m.add(self.z1 <= mm(room.d)).only_enforce_if(self.on)


class _Standing(_Box):
    """An item that is already in the room and stays where it is, at any angle."""

    def __init__(self, m: cp_model.CpModel, item: dict):
        self.id, self.type = item["id"], item["type"]
        self.rot = round(item["rot"] / 90) % 4 * 90
        self.turn = {r: m.new_constant(int(r == self.rot)) for r in SIDE}
        c = corners(item)
        super().__init__(*(mm(v) for v in (*c.min(axis=0), *c.max(axis=0))), m.new_constant(1))


def _apart(m, a: _Box, b: _Box, *unless):
    sides = [m.new_bool_var("") for _ in range(4)]
    for s, rule in zip(sides, (a.x1 <= b.x0, b.x1 <= a.x0, a.z1 <= b.z0, b.z1 <= a.z0)):
        m.add(rule).only_enforce_if(s)
    m.add_bool_or(*sides, a.on.Not(), b.on.Not(), *unless)


def _floor_in_front(i: _Item | _Standing, reach: int) -> dict[int, tuple]:
    """The floor that must be free to use an item, for each turn: x0, z0, x1, z1."""
    return {
        0: (i.x0, i.z1, i.x1, i.z1 + reach), 180: (i.x0, i.z0 - reach, i.x1, i.z0),
        90: (i.x1, i.z0, i.x1 + reach, i.z1), 270: (i.x0 - reach, i.z0, i.x0, i.z1),
    }


def _far(m, a, b, on):
    """|a - b| as a cost, or 0 when `on` is false."""
    v = m.new_int_var(0, FAR, "")
    m.add(v >= a - b).only_enforce_if(on)
    m.add(v >= b - a).only_enforce_if(on)
    return v


def _along_wall(m, room: Room, i: _Item, side: str, *when):
    """Touch the wall on this side. Furniture with its back to the wall must not cover an opening."""
    m.add({"N": i.z0 == 0, "W": i.x0 == 0, "S": i.z1 == mm(room.d), "E": i.x1 == mm(room.w)}[side]).only_enforce_if(*when)
    a, b = (i.x0, i.x1) if side in "NS" else (i.z0, i.z1)
    for o in room.openings:
        if o["side"] == side and i.backed and ITEMS[i.type]["size"][2] > o["sill"]:
            before = m.new_bool_var("")
            m.add(b <= mm(o["from"])).only_enforce_if(*when, before)
            m.add(a >= mm(o["to"])).only_enforce_if(*when, before.Not())


def _strip(m, horizontal: bool, at, start, end, on) -> _Box:
    """A walkway whose middle line runs from start to end, at x or z = at."""
    half = mm(WALKWAY) // 2
    low, high = m.new_int_var(-FAR, FAR, ""), m.new_int_var(-FAR, FAR, "")
    m.add_min_equality(low, [start, end])
    m.add_max_equality(high, [start, end])
    if horizontal:
        return _Box(low - half, at - half, high + half, at + half, on)
    return _Box(at - half, low - half, at + half, high + half, on)


def _path(m, a: Entry, b: Entry, room: Room, jog: bool) -> list[_Box]:
    """Strips to keep empty so that people can walk from a to b: one of two L shapes, along x or z first, or with
    `jog` also one of two Z shapes. The corners may slide. design_checks still has the last word."""
    half = mm(WALKWAY) // 2

    def line(e: Entry, axis: str):  # where the middle of a walkway may cross this entry
        low, high = (e.x0, e.x1) if axis == "x" else (e.z0, e.z1)
        return m.new_int_var(mm(low) + half, max(mm(low) + half, mm(high) - half), "")

    def middle(e: Entry, axis: str) -> int:
        return mm((e.x0 + e.x1) / 2) if axis == "x" else mm((e.z0 + e.z1) / 2)

    shapes = [m.new_bool_var("") for _ in range(4 if jog else 2)]
    m.add_exactly_one(shapes)
    strips = []
    for on, first, second in zip(shapes, "xzxz", "zxzx"):
        at_a = line(a, second)
        if on in shapes[:2]:
            at_b = line(b, first)
            strips += [
                _strip(m, first == "x", at_a, middle(a, first), at_b, on),
                _strip(m, first != "x", at_b, at_a, middle(b, second), on),
            ]
        else:
            at_b, across = line(b, second), m.new_int_var(half, max(half, mm(room.w if first == "x" else room.d) - half), "")
            strips += [
                _strip(m, first == "x", at_a, middle(a, first), across, on),
                _strip(m, first != "x", across, at_a, at_b, on),
                _strip(m, first == "x", at_b, across, middle(b, first), on),
            ]
    return strips


def _worth(id_: str, type_: str, must: set[str]) -> int:
    """Must-haves come first, then large furniture: a dining set is worth more than a plant and a lamp.
    Of two must-haves the larger one stays too: for a wardrobe there is a smaller kind, for a bed there is not."""
    w, d, _ = ITEMS[type_]["size"]
    return (10_000_000 if id_ in must else 100_000) + round(200_000 * w * d)


def _build(room: Room, wanted: list[tuple[str, str]], must: set[str], curtains: dict | None, standing: list[dict], jog: bool):
    m = cp_model.CpModel()
    width, depth = mm(room.w), mm(room.d)
    items = [_Item(m, room, id_, type_) for id_, type_ in wanted]
    standing = [_Standing(m, i) for i in standing]
    first = {}
    for i in [*standing, *items]:
        first.setdefault(i.type, i)
    sofa, tv, table = first.get("sofa"), first.get("tvUnit"), first.get("coffeeTable")
    bed = first.get("doubleBed") or first.get("singleBed")
    group = table or sofa  # what armchairs gather round
    for i in items:
        i.backed |= i.type == "armchair" and not group
    cost = [-_worth(i.id, i.type, must) * i.on for i in items]  # placing items matters most

    yes = m.new_constant(1)
    way_in, *others = room.entries
    fixed = [_Box(mm(e.x0), mm(e.z0), mm(e.x1), mm(e.z1), yes) for e in room.entries]
    for other in others:
        strips = _path(m, way_in, other, room, jog)
        fixed += strips
        clear = m.new_bool_var("")  # better a path that the standing items leave open; there may be none
        cost.append(-50_000 * clear)
        for strip in strips:
            for i in standing:
                _apart(m, strip, i, clear.Not())
    if curtains:
        w, d, _ = ITEMS["curtains"]["size"]
        hx, hz = (d / 2, w / 2) if curtains["rot"] in (90, 270) else (w / 2, d / 2)
        x, z = curtains["x"], curtains["z"]
        fixed.append(_Box(mm(x - hx), mm(z - hz), mm(x + hx), mm(z + hz), yes))
    for n, a in enumerate(items):
        for b in [*items[n + 1:], *standing, *fixed]:
            _apart(m, a, b)

    def both(a, b):
        v = m.new_bool_var("")
        m.add_min_equality(v, [a.on, b.on])
        return v

    for i in items:
        if i.backed:
            for turn, side in SIDE.items():
                _along_wall(m, room, i, side, i.turn[turn], i.on)
        if i.type in BESIDE_WALL:
            touch = {side: m.new_bool_var("") for side in "NWSE"}
            m.add_bool_or(touch.values())
            for side, t in touch.items():
                _along_wall(m, room, i, side, t, i.on)
            if i.type == "plant":  # prefers a corner
                corner = m.new_bool_var("")
                m.add(sum(touch.values()) >= 2).only_enforce_if(corner)
                cost.append(-1500 * corner)
        if reach := FRONT.get(i.type):
            x0, z0, x1, z1 = (m.new_int_var(0, max(width, depth), "") for _ in range(4))
            for turn, floor in _floor_in_front(i, reach).items():
                for var, value in zip((x0, z0, x1, z1), floor):
                    m.add(var == value).only_enforce_if(i.turn[turn], i.on)
            m.add(x1 <= width)
            m.add(z1 <= depth)
            front = _Box(x0, z0, x1, z1, i.on)
            for other in [*items, *standing]:
                if other is not i:
                    _apart(m, front, other)
    for i in standing:
        if reach := FRONT.get(i.type):
            front = _Box(*_floor_in_front(i, reach)[i.rot], yes)
            for other in items:
                _apart(m, front, other)

    # The user may have put these two anywhere.
    face_each_other = not (sofa in standing and tv in standing) or (sofa.rot - tv.rot) % 360 == 180
    if sofa and tv and face_each_other:
        on = both(sofa, tv)
        for turn in SIDE:
            m.add(sofa.turn[turn] == tv.turn[(turn + 180) % 360]).only_enforce_if(on)
        for turn in SIDE:
            facing = m.new_bool_var("")
            m.add_min_equality(facing, [on, tv.turn[turn]])
            sideways = turn in (90, 270)
            cost.append(3 * (_far(m, sofa.cz, tv.cz, facing) if sideways else _far(m, sofa.cx, tv.cx, facing)))
            start = m.new_int_var(-FAR, FAR, "")
            m.add(2 * start == (tv.cz if sideways else tv.cx) - VIEW)
            view = _Box(0, start, width, start + VIEW, facing) if sideways else _Box(start, 0, start + VIEW, depth, facing)
            for i in items:
                if i not in (sofa, tv, table):
                    _apart(m, view, i)
    if sofa and table and not (sofa in standing and table in standing):
        on = both(sofa, table)
        for turn in SIDE:
            m.add(sofa.turn[turn] == table.turn[turn]).only_enforce_if(on)
            here = m.new_bool_var("")
            m.add_min_equality(here, [on, sofa.turn[turn]])
            gap = {0: table.z0 - sofa.z1, 180: sofa.z0 - table.z1, 90: table.x0 - sofa.x1, 270: sofa.x0 - table.x1}[turn]
            m.add(gap >= 350).only_enforce_if(here)
            m.add(gap <= 500).only_enforce_if(here)
            off = _far(m, sofa.cz, table.cz, here) if turn in (90, 270) else _far(m, sofa.cx, table.cx, here)
            m.add(off <= 600)
            cost.append(2 * off)

    if bed and tv:  # better if you can watch from the bed
        facing = m.new_bool_var("")
        for turn in SIDE:
            m.add(bed.turn[turn] == tv.turn[(turn + 180) % 360]).only_enforce_if(facing, bed.on, tv.on)
        cost.append(-3000 * facing)

    seat = sofa or first.get("armchair")
    way_in = _Box(mm(room.entries[0].x0), mm(room.entries[0].z0), mm(room.entries[0].x1), mm(room.entries[0].z1), yes)
    middle = _Box(0, 0, width, depth, yes)
    beside = {
        "armchair": group, "sideTable": seat or bed, "lamp": seat or bed, "bedsideTable": bed,
        "kitchenStorage": first.get("kitchenCounter"), "shoeCabinet": way_in, "diningSet": middle,
    }
    for i in items:
        near = beside.get(i.type)
        if not near:
            continue
        if i.type == "bedsideTable":
            for turn in SIDE:
                m.add(i.turn[turn] == bed.turn[turn]).only_enforce_if(i.on, bed.on)
        on = both(i, near)
        cost += [_far(m, i.cx, near.cx, on), _far(m, i.cz, near.cz, on)]
        if i.type == "armchair" and group:  # prefers to face the seating group
            faces = m.new_bool_var("")
            cost.append(-4000 * faces)
            for turn, ahead in {0: near.cz - i.cz, 180: i.cz - near.cz, 90: near.cx - i.cx, 270: i.cx - near.cx}.items():
                m.add(ahead >= 1000).only_enforce_if(faces, i.turn[turn], on)
    m.minimize(sum(cost))
    return m, items


def _rug(room: Room, placed: dict[str, dict]) -> dict | None:
    """Under the coffee table, in front of the sofa, at the foot of the bed, or in the middle of the room.
    None if it does not fit."""
    w, d, _ = ITEMS["rug"]["size"]
    sofa, table = placed.get("sofa"), placed.get("coffeeTable")
    x, z, rot = room.w / 2, room.d / 2, 90 if room.d >= room.w else 0
    if table:
        x, z, rot = table["x"], table["z"], table["rot"]
    elif main := sofa or placed.get("doubleBed") or placed.get("singleBed"):
        out = ITEMS[main["type"]]["size"][1] / 2 + (d / 2 if sofa else 0)  # half of it lies under a bed
        dx, dz = {0: (0, 1), 90: (1, 0), 180: (0, -1), 270: (-1, 0)}[main["rot"]]
        x, z, rot = main["x"] + dx * out, main["z"] + dz * out, main["rot"]
    hx, hz = (d / 2, w / 2) if rot in (90, 270) else (w / 2, d / 2)
    if 2 * hx > room.w or 2 * hz > room.d:
        return None
    return {"x": min(max(x, hx), room.w - hx), "z": min(max(z, hz), room.d - hz), "rot": rot}


def _elsewhere(m, solver, b: _Item) -> list:
    """Ways for an item to not be where the last solution put it. One of them must be true."""
    x, z = solver.value(b.x0), solver.value(b.z0)
    moved = [m.new_bool_var("") for _ in range(4)]
    for s, rule in zip(moved, (b.x0 >= x + 300, b.x0 <= x - 300, b.z0 >= z + 300, b.z0 <= z - 300)):
        m.add(rule).only_enforce_if(s)
    turned = next(t for t in b.turn.values() if solver.value(t)).Not()
    return [*moved, turned, b.on.Not()]


def _solve(room: Room, solid: list[dict], must: set[str], curtains: dict | None, standing: list[dict], jog: bool) -> tuple[int, list[dict]]:
    """The standing items and as many of the others as fit, and how many of the walkway rules they break."""
    m, boxes = _build(
        room, [(i["id"], i["type"]) for i in solid], must, curtains, [i for i in standing if not ITEMS[i["type"]].get("flat")], jog
    )
    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = seconds = float(os.getenv("SOLVER_SECONDS") or SECONDS)
    solver.parameters.num_workers = 4
    already = {name for names in walkway_issues(room, standing) for name in names}
    best, start = None, time.monotonic()
    while time.monotonic() - start < 2 * seconds:
        if solver.solve(m) not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
            break
        spots = {
            b.id: {
                "x": solver.value(b.cx) / 2000, "z": solver.value(b.cz) / 2000,
                "rot": next(r for r, t in b.turn.items() if solver.value(t)),
            }
            for b in boxes if solver.value(b.on)
        }
        placed = [*standing, *({**i, **spots[i["id"]]} for i in solid if i["id"] in spots)]
        bad = {name for names in walkway_issues(room, placed) for name in names} - already
        if best is None or len(bad) < best[0]:
            best = (len(bad), placed)
        if not bad:
            break
        # Somewhere else for the items that cannot be reached, or for any item if they are in the way; then try again.
        if stuck := [b for b in boxes if b.id in bad]:
            for b in stuck:
                m.add_bool_or(_elsewhere(m, solver, b))
        else:
            m.add_bool_or([way for b in boxes if solver.value(b.on) for way in _elsewhere(m, solver, b)])
    return best or (0, list(standing))


def place(room: Room, wanted: list[dict], must_have: list[str], standing: list[dict] = ()) -> tuple[list[dict], list[dict]]:
    """Give each wanted item (id, type, ...) an x, z and rot. Items in `standing` have one and keep it.
    Returns all items in the room and the wanted ones with no room."""
    left, must = list(must_have), set()
    for i in wanted:
        if i["type"] in left:
            left.remove(i["type"])
            must.add(i["id"])
    solid = [i for i in wanted if not ITEMS[i["type"]].get("flat")]
    there = {i["type"] for i in standing}
    flat = {i["type"]: i for i in reversed(wanted) if ITEMS[i["type"]].get("flat") and i["type"] not in there}  # one of each

    def solve(curtains: dict | None) -> list[dict]:
        broken, placed = _solve(room, solid, must, curtains, standing, jog=False)
        if len(room.entries) > 1 and len(placed) < len(standing) + len(solid):  # a less simple way through may leave more room
            tries = [(broken, placed), _solve(room, solid, must, curtains, standing, jog=True)]
            _, placed = min(tries, key=lambda t: (t[0], -sum(_worth(i["id"], i["type"], must) for i in t[1])))
        return placed

    curtains = room.window_spot(ITEMS["curtains"]["size"]) if "curtains" in {*flat, *there} else None
    placed = solve(curtains)
    asked = {i["id"] for i in solid} & must
    if curtains and "curtains" in flat and "curtains" not in must_have and not asked <= {i["id"] for i in placed}:
        without = solve(None)  # nobody asked for the curtains, so they may not take the place of a must-have
        if len(asked & {i["id"] for i in without}) > len(asked & {i["id"] for i in placed}):
            curtains, placed = None, without

    by_type = {i["type"]: i for i in reversed(placed)}
    if "rug" in flat and (rug := _rug(room, by_type)):
        placed.append({**flat["rug"], **rug})
    if curtains and "curtains" in flat:
        placed.append({**flat["curtains"], **curtains})
    ids = {i["id"] for i in placed}
    return (
        [*standing, *(i for w in wanted for i in placed if i["id"] == w["id"])],
        [i for i in wanted if i["id"] not in ids],
    )
