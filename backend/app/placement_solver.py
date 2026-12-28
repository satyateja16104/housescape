"""Places furniture with OR-Tools CP-SAT. Whole millimetres; axes and turns as in the frontend."""
from ortools.sat.python import cp_model

from .catalogue import ITEMS, KEEP_CLEAR, ROOM, SOLVER_WALKWAY, WALLS
from .design_checks import walkway_issues

W, D = round(ROOM["w"] * 1000), round(ROOM["d"] * 1000)
SIDE = {0: "N", 90: "W", 180: "S", 270: "E"}  # the wall behind an item at each turn
BACK_TO_WALL = {"sofa", "tvUnit", "bookshelf"}
BESIDE_WALL = {"sideTable", "lamp", "plant"}
FRONT = {"sofa": 350, "armchair": 500, "bookshelf": 600, "tvUnit": 600}  # free depth in front
VIEW = 800  # width of the strip between sofa and TV that stays open
SECONDS = 3.0


def mm(v: float) -> int:
    return round(v * 1000)


class _Box:
    """A rectangle that may or may not be used."""

    def __init__(self, x0, z0, x1, z1, on):
        self.x0, self.z0, self.x1, self.z1, self.on = x0, z0, x1, z1, on
        self.cx, self.cz = x0 + x1, z0 + z1  # twice the centre, to stay in whole numbers


class _Item(_Box):
    def __init__(self, m: cp_model.CpModel, id_: str, type_: str):
        self.id, self.type = id_, type_
        w, d = mm(ITEMS[type_]["size"][0]), mm(ITEMS[type_]["size"][1])
        self.turn = {r: m.new_bool_var("") for r in SIDE}
        m.add_exactly_one(self.turn.values())
        if type_ in BESIDE_WALL:
            m.add(self.turn[0] == 1)  # square, so turning changes nothing
        sideways = self.turn[90] + self.turn[270]
        x0, z0 = m.new_int_var(0, W, ""), m.new_int_var(0, D, "")
        super().__init__(x0, z0, x0 + w + (d - w) * sideways, z0 + d + (w - d) * sideways, m.new_bool_var(""))
        m.add(self.x1 <= W)
        m.add(self.z1 <= D)


def _apart(m, a: _Box, b: _Box):
    sides = [m.new_bool_var("") for _ in range(4)]
    for s, rule in zip(sides, (a.x1 <= b.x0, b.x1 <= a.x0, a.z1 <= b.z0, b.z1 <= a.z0)):
        m.add(rule).only_enforce_if(s)
    m.add_bool_or(*sides, a.on.Not(), b.on.Not())


def _far(m, a, b, on):
    """|a - b| as a cost, or 0 when `on` is false."""
    v = m.new_int_var(0, 4 * (W + D), "")
    m.add(v >= a - b).only_enforce_if(on)
    m.add(v >= b - a).only_enforce_if(on)
    return v


def _along_wall(m, i: _Item, side: str, on):
    """Touch the wall on this side and stay on its solid part."""
    wall = next(w for w in WALLS if w["side"] == side)
    m.add({"N": i.z0 == 0, "W": i.x0 == 0, "S": i.z1 == D, "E": i.x1 == W}[side]).only_enforce_if(on)
    a, b = (i.x0, i.x1) if side in "NS" else (i.z0, i.z1)
    m.add(a >= mm(wall["from"])).only_enforce_if(on)
    m.add(b <= mm(wall["to"])).only_enforce_if(on)
    for o in wall["openings"]:
        if i.type in BACK_TO_WALL and ITEMS[i.type]["size"][2] > o["sill"]:  # do not cover a window
            before = m.new_bool_var("")
            m.add(b <= mm(o["from"])).only_enforce_if(on, before)
            m.add(a >= mm(o["to"])).only_enforce_if(on, before.Not())


def _build(wanted: list[tuple[str, str]], must: set[str], has_curtains: bool):
    m = cp_model.CpModel()
    items = [_Item(m, id_, type_) for id_, type_ in wanted]
    first = {}
    for i in items:
        first.setdefault(i.type, i)
    sofa, tv, table = first.get("sofa"), first.get("tvUnit"), first.get("coffeeTable")
    cost = [(-1_000_000 if i.id in must else -100_000) * i.on for i in items]  # placing items matters most

    yes = m.new_constant(1)
    fixed = [_Box(*(mm(r[k]) for k in ("x0", "z0", "x1", "z1")), yes) for r in [*(k["rect"] for k in KEEP_CLEAR), SOLVER_WALKWAY]]
    if has_curtains:
        c = ITEMS["curtains"]
        (cw, cd, _), at = c["size"], c["fixed"]
        fixed.append(_Box(mm(at["x"] - cw / 2), mm(at["z"] - cd / 2), mm(at["x"] + cw / 2), mm(at["z"] + cd / 2), yes))
    for n, a in enumerate(items):
        for b in [*items[n + 1:], *fixed]:
            _apart(m, a, b)

    def both(a, b):
        v = m.new_bool_var("")
        m.add_min_equality(v, [a.on, b.on])
        return v

    for i in items:
        if i.type in BACK_TO_WALL:
            for turn, side in SIDE.items():
                _along_wall(m, i, side, i.turn[turn])
        if i.type in BESIDE_WALL:
            touch = {side: m.new_bool_var("") for side in "NWSE"}
            m.add_bool_or(touch.values())
            for side, t in touch.items():
                _along_wall(m, i, side, t)
            if i.type == "plant":  # prefers a corner
                corner = m.new_bool_var("")
                m.add(sum(touch.values()) >= 2).only_enforce_if(corner)
                cost.append(-1500 * corner)
        if depth := FRONT.get(i.type):
            x0, z0, x1, z1 = (m.new_int_var(0, max(W, D), "") for _ in range(4))
            for turn, (a, b, c, d) in {
                0: (i.x0, i.z1, i.x1, i.z1 + depth), 180: (i.x0, i.z0 - depth, i.x1, i.z0),
                90: (i.x1, i.z0, i.x1 + depth, i.z1), 270: (i.x0 - depth, i.z0, i.x0, i.z1),
            }.items():
                for var, value in zip((x0, z0, x1, z1), (a, b, c, d)):
                    m.add(var == value).only_enforce_if(i.turn[turn])
            m.add(x1 <= W)
            m.add(z1 <= D)
            front = _Box(x0, z0, x1, z1, i.on)
            for other in items:
                if other is not i:
                    _apart(m, front, other)

    if sofa and tv:
        on = both(sofa, tv)
        for turn in SIDE:
            m.add(sofa.turn[turn] == tv.turn[(turn + 180) % 360]).only_enforce_if(on)
        for turn in SIDE:
            facing = m.new_bool_var("")
            m.add_min_equality(facing, [on, tv.turn[turn]])
            sideways = turn in (90, 270)
            cost.append(3 * (_far(m, sofa.cz, tv.cz, facing) if sideways else _far(m, sofa.cx, tv.cx, facing)))
            start = m.new_int_var(-W - D, W + D, "")
            m.add(2 * start == (tv.cz if sideways else tv.cx) - VIEW)
            view = _Box(0, start, W, start + VIEW, facing) if sideways else _Box(start, 0, start + VIEW, D, facing)
            for i in items:
                if i not in (sofa, tv, table):
                    _apart(m, view, i)
    if sofa and table:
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

    centre = table or sofa
    for i in items:
        near = {"armchair": centre, "sideTable": sofa or first.get("armchair"), "lamp": sofa or first.get("armchair")}.get(i.type)
        if not near:
            continue
        on = both(i, near)
        cost += [_far(m, i.cx, near.cx, on), _far(m, i.cz, near.cz, on)]
        if i.type == "armchair":  # prefers to face the seating group
            faces = m.new_bool_var("")
            cost.append(-4000 * faces)
            for turn, ahead in {0: near.cz - i.cz, 180: i.cz - near.cz, 90: near.cx - i.cx, 270: i.cx - near.cx}.items():
                m.add(ahead >= 1000).only_enforce_if(faces, i.turn[turn], on)
    m.minimize(sum(cost))
    return m, items


def _rug(placed: dict[str, dict]) -> dict:
    """Under the coffee table, or in front of the sofa, or in the middle of the room."""
    w, d, _ = ITEMS["rug"]["size"]
    sofa, table = placed.get("sofa"), placed.get("coffeeTable")
    x, z, rot = ROOM["w"] / 2, ROOM["d"] / 2, 90
    if table:
        x, z, rot = table["x"], table["z"], table["rot"]
    elif sofa:
        out = ITEMS["sofa"]["size"][1] / 2 + d / 2
        dx, dz = {0: (0, 1), 90: (1, 0), 180: (0, -1), 270: (-1, 0)}[sofa["rot"]]
        x, z, rot = sofa["x"] + dx * out, sofa["z"] + dz * out, sofa["rot"]
    hx, hz = (d / 2, w / 2) if rot in (90, 270) else (w / 2, d / 2)
    return {"x": min(max(x, hx), ROOM["w"] - hx), "z": min(max(z, hz), ROOM["d"] - hz), "rot": rot}


def place(wanted: list[dict], must_have: list[str]) -> tuple[list[dict], list[dict]]:
    """Give each item (id, type, ...) an x, z and rot. Returns the placed items and those with no room."""
    left, must = list(must_have), set()
    for i in wanted:
        if i["type"] in left:
            left.remove(i["type"])
            must.add(i["id"])
    solid = [i for i in wanted if not ITEMS[i["type"]].get("flat")]
    flat = {i["type"]: i for i in reversed(wanted) if ITEMS[i["type"]].get("flat")}  # one of each

    m, boxes = _build([(i["id"], i["type"]) for i in solid], must, "curtains" in flat)
    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = SECONDS
    solver.parameters.num_workers = 4
    best = None
    for _ in range(3):
        if solver.solve(m) not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
            break
        spots = {
            b.id: {
                "x": solver.value(b.cx) / 2000, "z": solver.value(b.cz) / 2000,
                "rot": next(r for r, t in b.turn.items() if solver.value(t)),
            }
            for b in boxes if solver.value(b.on)
        }
        placed = [{**i, **spots[i["id"]]} for i in solid if i["id"] in spots]
        unreachable, way_through = walkway_issues(placed)
        bad = len(unreachable) + (not way_through)
        if best is None or bad < best[0]:
            best = (bad, placed)
        if not unreachable:
            break
        for b in boxes:  # somewhere else for the items that cannot be reached, then try again
            if b.id in unreachable:
                x, z = solver.value(b.x0), solver.value(b.z0)
                moved = [m.new_bool_var("") for _ in range(4)]
                for s, rule in zip(moved, (b.x0 >= x + 300, b.x0 <= x - 300, b.z0 >= z + 300, b.z0 <= z - 300)):
                    m.add(rule).only_enforce_if(s)
                turned = next(t for t in b.turn.values() if solver.value(t)).Not()
                m.add_bool_or(*moved, turned, b.on.Not())
    placed = best[1] if best else []

    by_type = {i["type"]: i for i in reversed(placed)}
    if "rug" in flat:
        placed.append({**flat["rug"], **_rug(by_type)})
    if "curtains" in flat:
        placed.append({**flat["curtains"], **ITEMS["curtains"]["fixed"]})
    ids = {i["id"] for i in placed}
    return [i for w in wanted for i in placed if i["id"] == w["id"]], [i for i in wanted if i["id"] not in ids]
