"""Turns what the AI saw in a picture (plan_reader.py) into a floor plan in the format of shared/flat.json:
works out the scale, straightens the walls, and puts doors and windows on them."""
import re
from itertools import combinations, permutations

import numpy as np

from .flat import HEIGHT, OPENING_WIDTHS, ROOM_SIZE, WALL
from .plan_checks import OPPOSITE, plan_problems
from .plan_reader import PlanReading, ReadOpening

SAME_LINE = 0.08  # metres; walls that are drawn closer to one line than this are one line
THICKEST = 0.4  # metres; two rooms that are further apart do not share a wall
MISPRINT = 0.25  # a printed size that differs from the drawing by more than this part is not used
SHARED = 0.3  # metres of wall that two rooms must have in common to be neighbours
TYPICAL_DOOR = 0.85  # metres; gives the scale when no size is printed
SILLS = {"bathroom": 1.5, "kitchen": 1.05}  # metres; of windows. A plan does not show heights
SILL, HEAD = 0.9, 2.1

_FEET = re.compile(r"(\d+(?:\.\d+)?)\s*(?:'(?!')|ft\.?|feet)[\s-]*(?:(\d+(?:\.\d+)?(?!\s*/))?[\s-]*(?:(\d)\s*/\s*(\d))?\s*(?:\"|''|in\b|(?=\D|$)))?", re.I)
_NUMBER = re.compile(r"\d+(?:\.\d+)?")


def parse_size(text: str) -> tuple[float, float] | None:
    """The two lengths of a printed size in metres, in the printed order. None if it cannot be understood."""
    text = re.sub("[’‘′`´]", "'", re.sub("[”“″]", '"', text))
    feet = _FEET.findall(text)
    if len(feet) == 1:
        return None  # one length, such as 4'-11" WIDE
    if feet:
        sizes = [0.3048 * float(f) + 0.0254 * (float(i or 0) + int(a or 0) / int(b or 1)) for f, i, a, b in feet[:2]]
    elif len(numbers := [float(n) for n in _NUMBER.findall(text)]) >= 2:
        sizes = numbers[:2]
        if max(sizes) >= 600 or re.search("mm", text, re.I):
            sizes = [s / 1000 for s in sizes]
        elif max(sizes) >= 60 or re.search("cm", text, re.I):
            sizes = [s / 100 for s in sizes]
        elif min(sizes) >= 7 and not re.search(r"\bm", text, re.I):  # no room is that large in metres
            sizes = [s * 0.3048 for s in sizes]
    else:
        return None
    return tuple(sizes) if all(0.5 <= s <= 20 for s in sizes) else None


def build_plan(reading: PlanReading, shape: float) -> dict:
    """`shape` is the height of the picture divided by its width. Returns the rooms; notes on what was left out or guessed;
    the problems that stop the plan from being used; and whether the scale comes from printed sizes."""
    seen = [r for r in reading.rooms if r.box_2d[0] < r.box_2d[2] and r.box_2d[1] < r.box_2d[3]]
    if not seen:
        return {"rooms": [], "notes": [], "problems": ["No rooms were found in this picture"], "scale_known": False}
    boxes = np.array([r.box_2d for r in seen], float)[:, [1, 3, 0, 2]]  # x0, x1, z0, z1
    printed = [parse_size(r.size_text) for r in seen]
    sizes, scale = _scale(boxes, printed, reading.openings, shape)
    drawn = boxes * np.repeat(scale, 2)
    _cut_overlaps(drawn, sizes)
    x, x_lines = _straighten(drawn[:, :2], drawn[:, 2:], sizes[:, 0])
    z, z_lines = _straighten(drawn[:, 2:], drawn[:, :2], sizes[:, 1])
    builder = _Openings(drawn, np.hstack([x, z]), np.hstack([x_lines, z_lines]), scale)

    rooms, counts = [], {}
    for r, (x0, x1), (z0, z1) in zip(seen, x, z):
        counts[r.kind] = counts.get(r.kind, 0) + 1
        rooms.append({
            "id": f"{r.kind}{counts[r.kind]}", "kind": r.kind, "name": _name(r.name, r.kind, [o["name"] for o in rooms]),
            "x": round(x0, 2), "z": round(z0, 2), "w": round(x1 - x0, 2), "d": round(z1 - z0, 2), "openings": [],
        })
    index = {r.number: n for n, r in enumerate(seen)}
    order = ["mainDoor", "door", "gap", "window"]  # a window makes way for a door
    for o in sorted(reading.openings, key=lambda o: order.index(o.type)):
        builder.add(rooms, o, [index[n] for n in o.rooms if n in index])
    complete(rooms)
    return {"rooms": rooms, "notes": builder.notes, "problems": plan_problems(rooms), "scale_known": any(printed)}


def _name(text: str, kind: str, taken: list[str]) -> str:
    """Only what design_format.py allows, and not the same twice."""
    name = re.sub(r"[^\w .,&/()'+-]", "", " ".join(text.split()))[:36].strip().capitalize() or kind.capitalize()
    return next(n for n in (name, *(f"{name} {i}" for i in range(2, 100))) if n not in taken)


def _scale(boxes, printed_sizes, openings: list[ReadOpening], shape: float):
    """The printed width and depth of each room, NaN if unknown, and metres per step of the boxes, across and down.
    These are separate, because some pictures are stretched."""
    sizes = np.full((len(boxes), 2), np.nan)
    known = [n for n, s in enumerate(printed_sizes) if s]
    if not known:
        doors = [o.box_2d for o in openings if o.type in ("door", "mainDoor")]
        lengths = [max(x1 - x0, (z1 - z0) * shape) for z0, x0, z1, x1 in doors]
        across = TYPICAL_DOOR / np.median(lengths) if lengths and np.median(lengths) > 0 else 10 / 1000
        return sizes, np.array([across, across * shape])
    drawn = np.log(np.column_stack([boxes[known, 1] - boxes[known, 0], boxes[known, 3] - boxes[known, 2]]))
    printed = np.log([printed_sizes[n] for n in known])

    def fit(order):
        ratios = order - drawn
        middle = np.median(ratios, axis=0)
        return middle, np.abs(ratios - middle).sum(axis=1)

    def cost(order):  # the sizes agree with each other, and if in doubt the picture is not stretched
        middle, off = fit(order)
        return off.mean() + 0.1 * abs(middle[1] - middle[0] - np.log(shape))

    printed = min(printed, printed[:, ::-1], key=cost)  # most plans print the width first, some the depth
    middle, off = fit(printed)
    turned = np.abs(printed[:, ::-1] - drawn - middle).sum(axis=1) + 0.1 < off  # a few rooms may do it the other way
    printed = np.where(turned[:, None], printed[:, ::-1], printed)
    middle = fit(printed)[0]
    sizes[known] = np.where(np.abs(printed - drawn - middle) < MISPRINT, np.exp(printed), np.nan)
    return sizes, np.exp(middle)


def _cut_overlaps(drawn, sizes) -> None:
    """Shortens rooms without a printed size that reach into another room: passages are often read as too long."""
    for a, b in permutations(range(len(drawn)), 2):
        room, other = drawn[a], drawn[b]
        reach = [min(room[i + 1], other[i + 1]) - max(room[i], other[i]) for i in (0, 2)]
        if not np.isnan(sizes[a]).all() or min(reach) <= SAME_LINE:
            continue
        cuts = [(i, other[i - 1] - WALL) for i in (1, 3) if other[i - 1] - WALL - room[i - 1] >= ROOM_SIZE[0]]
        cuts += [(i, other[i + 1] + WALL) for i in (0, 2) if room[i + 1] - other[i + 1] - WALL >= ROOM_SIZE[0]]
        if cuts:
            i, at = min(cuts, key=lambda c: abs(room[c[0]] - c[1]) / (room[c[0] | 1] - room[c[0] & 2]))  # the smallest part of it
            room[i] = at


def _straighten(ends, across, sizes):
    """Moves the walls in one direction. `ends` are the near and far side of each room, `across` the same in the other
    direction, `sizes` the printed lengths or NaN. Returns the new ends, and for each the number of its wall line.
    Neighbours get a wall of WALL between them; printed sizes count more than what was drawn."""
    count = len(ends)
    middle = (ends + [-WALL / 2, WALL / 2]).ravel()  # of the wall at each end; 2n is the near end of room n
    pairs = []
    for a, b in combinations(range(2 * count), 2):
        if a // 2 == b // 2:
            continue
        gap = abs(middle[a] - middle[b])
        overlap = min(across[a // 2][1], across[b // 2][1]) - max(across[a // 2][0], across[b // 2][0])
        if gap <= SAME_LINE or (a % 2 != b % 2 and gap <= THICKEST - WALL and overlap >= SHARED):
            pairs.append((gap, a, b))
    line = list(range(2 * count))
    for _, a, b in sorted(pairs):
        merged = [i for i, l in enumerate(line) if l in (line[a], line[b])]
        if not any(i ^ 1 in merged for i in merged):  # a room keeps its two walls
            for i in merged:
                line[i] = line[a] if line[a] < line[b] else line[b]
    numbers = {l: n for n, l in enumerate(dict.fromkeys(line))}
    line = np.array([numbers[l] for l in line])

    rows, values = [], []
    for i, at in enumerate(middle):
        rows.append(np.eye(len(numbers))[line[i]])
        values.append(at)
    for n, size in enumerate(sizes):
        weight, length = (3, ends[n][1] - ends[n][0]) if np.isnan(size) else (30, size)
        rows.append(weight * (np.eye(len(numbers))[line[2 * n + 1]] - np.eye(len(numbers))[line[2 * n]]))
        values.append(weight * (length + WALL))
    place = np.round(np.linalg.lstsq(np.array(rows), np.array(values), rcond=None)[0], 2)
    new = place[line].reshape(-1, 2) + [WALL / 2, -WALL / 2]
    return new - new.min(), line.reshape(-1, 2)


class _Openings:
    """Puts openings on the walls of the straightened rooms. Columns of the arrays: x0, x1, z0, z1."""

    SIDES = {"W": 0, "E": 1, "N": 2, "S": 3}

    def __init__(self, drawn, new, lines, scale):
        self.drawn, self.new, self.lines, self.scale = drawn, new, lines, scale
        self.notes: list[str] = []

    def add(self, rooms: list[dict], o: ReadOpening, joined: list[int]) -> None:
        kind = "door" if o.type == "mainDoor" else o.type
        joined = list(dict.fromkeys(joined))
        z0, x0, z1, x1 = np.array(o.box_2d, float) * np.tile(self.scale[::-1], 2)
        box = (x0, x1, z0, z1)
        names = " and ".join(rooms[n]["name"].lower() for n in joined)
        if o.type in ("mainDoor", "window"):
            if not joined:
                return self.notes.append(f"A {kind} was left out: it is not clear in which room it is")
            walls = [(joined[0], self._nearest_side(joined[0], box))]
        else:
            if len(joined) < 2:
                return self.notes.append(f"A {kind} {f'of the {names} ' if names else ''}was left out: it is not clear where it leads")
            a, b = joined[:2]
            sides = [s for s in self.SIDES if self.lines[a][self.SIDES[s]] == self.lines[b][self.SIDES[OPPOSITE[s]]] and self._shared(a, b, s) > 0]
            if not sides:
                return self.notes.append(f"The {kind} between {names} was left out: they have no wall in common")
            side = min(sides, key=lambda s: self._distance(a, s, box))
            walls = [(a, side), (b, OPPOSITE[side])]
            kinds = {rooms[a]["kind"], rooms[b]["kind"]}
            if "bathroom" in kinds or ("bedroom" in kinds and "balcony" not in kinds):
                kind = "door"  # some plans draw no door leaf, but these rooms are never left open
        self._cut(rooms, o.type, kind, walls, box)

    def _along(self, side: str) -> slice:
        return slice(0, 2) if side in "NS" else slice(2, 4)

    def _shared(self, a: int, b: int, side: str) -> float:
        p, q = self.new[a][self._along(side)], self.new[b][self._along(side)]
        return min(p[1], q[1]) - max(p[0], q[0]) - OPENING_WIDTHS["door"][0]

    def _distance(self, n: int, side: str, box) -> float:
        """Between the middle of the box and a wall, as drawn."""
        x, z = (box[0] + box[1]) / 2, (box[2] + box[3]) / 2
        x0, x1, z0, z1 = self.drawn[n]
        at = self.drawn[n][self.SIDES[side]]
        return np.hypot(x - np.clip(x, x0, x1), z - at) if side in "NS" else np.hypot(x - at, z - np.clip(z, z0, z1))

    def _nearest_side(self, n: int, box) -> str:
        return min(self.SIDES, key=lambda s: self._distance(n, s, box))

    def _cut(self, rooms: list[dict], type_: str, kind: str, walls: list[tuple[int, str]], box) -> None:
        along = self._along(walls[0][1])
        small = min((n for n, _ in walls), key=lambda n: self.new[n][along][1] - self.new[n][along][0])
        start, end = np.interp(box[along], self.drawn[small][along], self.new[small][along])  # the walls have moved
        low = max(self.new[n][along][0] for n, _ in walls)
        high = min(self.new[n][along][1] for n, _ in walls)
        for n, side in walls:  # stay clear of what is on the wall already
            corner = self.new[n][along][0]
            for other in (p for p in rooms[n]["openings"] if p["side"] == side):
                if (other["from"] + other["to"]) / 2 + corner < (start + end) / 2:
                    low = max(low, other["to"] + corner)
                else:
                    high = min(high, other["from"] + corner)
        smallest, largest = OPENING_WIDTHS[kind]
        if high - low < smallest - 1e-6:
            name = rooms[walls[0][0]]["name"].lower()
            return self.notes.append(f"A {kind} of the {name} was left out: there is no room for it on its wall")
        width = min(max(box[along][1] - box[along][0], smallest), largest, high - low)
        start = min(max((start + end - width) / 2, low), high - width)
        for n, side in walls:
            corner, room = self.new[n][along][0], rooms[n]
            opening = {"side": side, "from": round(start - corner, 2), "to": round(start + width - corner, 2), "type": kind}
            if len(walls) == 2:
                opening["leadsTo"] = rooms[next(m for m, _ in walls if m != n)]["id"]
            room["openings"].append(opening)


def complete(rooms: list[dict]) -> None:
    """Adds what a plan does not show, the heights of openings, and lists the way in from the main door first in every room."""
    for r in rooms:
        for o in r["openings"]:
            o["sill"] = SILLS.get(r["kind"], SILL) if o["type"] == "window" else 0
            o["head"] = HEIGHT if o["type"] == "gap" else HEAD
    by_id, todo, way_in = {r["id"]: r for r in rooms}, [], {}
    for r in rooms:
        if any(o["type"] == "door" and "leadsTo" not in o for o in r["openings"]):
            todo.append(r["id"])
            way_in[r["id"]] = None
    for id_ in todo:
        for o in by_id[id_]["openings"]:
            if o.get("leadsTo") in by_id and o["leadsTo"] not in way_in:
                way_in[o["leadsTo"]] = id_
                todo.append(o["leadsTo"])
    for r in rooms:
        r["openings"].sort(key=lambda o: (o["type"] == "window", o.get("leadsTo") != way_in.get(r["id"])))
