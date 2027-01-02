"""The design rules (REQUIREMENTS.md, section 6). Layout rules match frontend/src/lib/layout.ts;
shared/layout-cases.json tests both."""
from collections import Counter

import numpy as np

from .catalogue import ITEMS, flat_price, inr
from .flat import WALKWAY, Home, Room

TOUCH = 0.01  # items may touch, or overlap by less than 1 cm
CELL = 0.025  # walkway grid, metres
REACH = 0.6  # standing this close to the front of an item counts as reaching it


def corners(item: dict) -> np.ndarray:
    w, d, _ = ITEMS[item["type"]]["size"]
    a = np.radians(item["rot"])
    p = np.array([[-w, -d], [w, -d], [w, d], [-w, d]]) / 2
    return np.column_stack([
        item["x"] + p[:, 0] * np.cos(a) + p[:, 1] * np.sin(a),
        item["z"] - p[:, 0] * np.sin(a) + p[:, 1] * np.cos(a),
    ])


def overlaps(a: np.ndarray, b: np.ndarray) -> bool:
    """Separating-axis test for two rectangles."""
    for quad in (a, b):
        for edge in (quad[1] - quad[0], quad[2] - quad[1]):
            normal = np.array([edge[1], -edge[0]]) / np.hypot(*edge)
            pa, pb = a @ normal, b @ normal
            if min(pa.max(), pb.max()) - max(pa.min(), pb.min()) <= TOUCH:
                return False
    return True


def layout_issues(room: Room, items: list[dict]) -> dict[str, list[str]]:
    out: dict[str, list[str]] = {}
    solid = [(i, corners(i)) for i in items if not ITEMS[i["type"]].get("flat")]
    name = lambda i: ITEMS[i["type"]]["name"].lower()
    for n, (item, c) in enumerate(solid):
        if (c < -TOUCH).any() or (c > np.array([room.w, room.d]) + TOUCH).any():
            out.setdefault(item["id"], []).append("Outside the room")
        for e in room.entries:
            if overlaps(c, np.array([[e.x0, e.z0], [e.x1, e.z0], [e.x1, e.z1], [e.x0, e.z1]])):
                out.setdefault(item["id"], []).append(e.label)
        for other, oc in solid[n + 1:]:
            if overlaps(c, oc):
                out.setdefault(item["id"], []).append(f"Overlaps the {name(other)}")
                out.setdefault(other["id"], []).append(f"Overlaps the {name(item)}")
    return out


def walkway_issues(room: Room, items: list[dict]) -> tuple[list[str], list[str]]:
    """Items, and names of entries, that a WALKWAY-wide path from the room's first entry does not reach."""
    r = WALKWAY / 2 - 1e-6
    x = np.arange(round(room.w / CELL) + 1) * CELL
    z = np.arange(round(room.d / CELL) + 1) * CELL
    gx, gz = np.meshgrid(x, z)
    free = (gx >= r) & (gz >= r) & (gx <= room.w - r) & (gz <= room.d - r)
    near = {}
    for i in items:
        c = ITEMS[i["type"]]
        if c.get("flat"):
            continue
        a, dx, dz = np.radians(i["rot"]), gx - i["x"], gz - i["z"]
        u, v = dx * np.cos(a) - dz * np.sin(a), dx * np.sin(a) + dz * np.cos(a)  # +v is the item's front
        w, d = c["size"][0] / 2, c["size"][1] / 2
        side = np.maximum(0, abs(u) - w)
        free &= np.hypot(side, np.maximum(0, abs(v) - d)) >= r
        if c.get("reach"):
            near[i["id"]] = (v > d) & (np.hypot(side, v - d) <= REACH)
    middles = [(int((e.z0 + e.z1) / 2 / CELL + 0.5), int((e.x0 + e.x1) / 2 / CELL + 0.5)) for e in room.entries]
    walk = np.zeros_like(free)
    walk[middles[0]] = free[middles[0]]
    count = 0
    while count != (count := int(walk.sum())):  # spread to neighbours until nothing changes
        grown = walk.copy()
        grown[1:] |= walk[:-1]
        grown[:-1] |= walk[1:]
        grown[:, 1:] |= walk[:, :-1]
        grown[:, :-1] |= walk[:, 1:]
        walk = grown & free
    return (
        [id_ for id_, zone in near.items() if not (zone & walk).any()],
        [e.name for e, middle in zip(room.entries, middles) if not walk[middle]],
    )


def missing_items(items: list[dict], must_have: list[str]) -> Counter:
    """How many of each must-have type a room lacks."""
    have = Counter(i["type"] for i in items)
    missing = Counter(must_have) - have
    for t, smaller in [(t, ITEMS[t]["smaller"]) for t in missing if "smaller" in ITEMS[t]]:  # a small wardrobe is one too
        missing[t] -= max(0, have[smaller] - must_have.count(smaller))
    return +missing  # without those that are down to 0


def check_room(room: Room, items: list[dict], must_have: list[str], avoid: list[str] = ()) -> list[str]:
    """Every rule that the furniture of one room breaks, in plain words."""
    names = {i["id"]: ITEMS[i["type"]]["name"] for i in items}
    problems = [f"{names[id_]}: {text}" for id_, texts in layout_issues(room, items).items() for text in texts]
    unreachable, blocked = walkway_issues(room, items)
    mm = round(WALKWAY * 1000)
    problems += [f"{names[id_]}: no {mm} mm walkway to its front" for id_ in unreachable]
    problems += [f"The way to the {name} is narrower than {mm} mm" for name in blocked]
    problems += [f"Missing must-have: {ITEMS[t]['name']}" + (f" x{n}" if n > 1 else "") for t, n in missing_items(items, must_have).items()]
    return problems + [f"Not wanted: {ITEMS[t]['name']}" for t in avoid if any(i["type"] == t for i in items)]


def check_budget(home: Home, items: list[dict], budget: int, city: str) -> list[str]:
    """The budget is for the whole flat."""
    total = flat_price(home, items, city)
    return [f"Costs {inr(total)}, which is {inr(total - budget)} over the budget"] if total > budget else []
