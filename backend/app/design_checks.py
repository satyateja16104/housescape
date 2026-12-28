"""The design rules (REQUIREMENTS.md, section 6). Layout rules match frontend/src/lib/layout.ts;
shared/layout-cases.json tests both."""
from collections import Counter

import numpy as np

from .catalogue import ITEMS, KEEP_CLEAR, ROOM, WALKWAY, inr, total_price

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


def layout_issues(items: list[dict]) -> dict[str, list[str]]:
    out: dict[str, list[str]] = {}
    solid = [(i, corners(i)) for i in items if not ITEMS[i["type"]].get("flat")]
    name = lambda i: ITEMS[i["type"]]["name"].lower()
    for n, (item, c) in enumerate(solid):
        if (c < -TOUCH).any() or (c > np.array([ROOM["w"], ROOM["d"]]) + TOUCH).any():
            out.setdefault(item["id"], []).append("Outside the room")
        for k in KEEP_CLEAR:
            r = k["rect"]
            quad = np.array([[r["x0"], r["z0"]], [r["x1"], r["z0"]], [r["x1"], r["z1"]], [r["x0"], r["z1"]]])
            if overlaps(c, quad):
                out.setdefault(item["id"], []).append(k["label"])
        for other, oc in solid[n + 1:]:
            if overlaps(c, oc):
                out.setdefault(item["id"], []).append(f"Overlaps the {name(other)}")
                out.setdefault(other["id"], []).append(f"Overlaps the {name(item)}")
    return out


def walkway_issues(items: list[dict]) -> tuple[list[str], bool]:
    """Items that cannot be reached from the main door by a WALKWAY-wide path, and whether
    such a path leads through to the dining area."""
    r = WALKWAY / 2 - 1e-6
    x = np.arange(round(ROOM["w"] / CELL) + 1) * CELL
    z = np.arange(round(ROOM["d"] / CELL) + 1) * CELL
    gx, gz = np.meshgrid(x, z)
    free = (gx >= r) & (gz >= r) & (gx <= ROOM["w"] - r) & (gz <= ROOM["d"] - r)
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
    door, dining = (
        (round((k["rect"]["z0"] + k["rect"]["z1"]) / 2 / CELL), round((k["rect"]["x0"] + k["rect"]["x1"]) / 2 / CELL))
        for k in KEEP_CLEAR
    )
    walk = np.zeros_like(free)
    walk[door] = free[door]
    count = 0
    while count != (count := int(walk.sum())):  # spread to neighbours until nothing changes
        grown = walk.copy()
        grown[1:] |= walk[:-1]
        grown[:-1] |= walk[1:]
        grown[:, 1:] |= walk[:, :-1]
        grown[:, :-1] |= walk[:, 1:]
        walk = grown & free
    return [id_ for id_, zone in near.items() if not (zone & walk).any()], bool(walk[dining])


def check_design(items: list[dict], must_have: list[str], budget: int, city: str, avoid: list[str] = ()) -> list[str]:
    """Every broken rule in plain words. An empty list means the design passes."""
    names = {i["id"]: ITEMS[i["type"]]["name"] for i in items}
    problems = [f"{names[id_]}: {text}" for id_, texts in layout_issues(items).items() for text in texts]
    unreachable, way_through = walkway_issues(items)
    mm = round(WALKWAY * 1000)
    problems += [f"{names[id_]}: no {mm} mm walkway to its front" for id_ in unreachable]
    if not way_through:
        problems.append(f"The way from the main door to the dining area is narrower than {mm} mm")
    missing = Counter(must_have) - Counter(i["type"] for i in items)
    problems += [f"Missing must-have: {ITEMS[t]['name']}" + (f" x{n}" if n > 1 else "") for t, n in missing.items()]
    problems += [f"Not wanted: {ITEMS[t]['name']}" for t in avoid if any(i["type"] == t for i in items)]
    total = total_price(items, city)
    if total > budget:
        problems.append(f"Costs {inr(total)}, which is {inr(total - budget)} over the budget")
    return problems
