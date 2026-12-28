"""Catalogue, room and prices, from the same JSON files as the frontend."""
import json
import math
from pathlib import Path

SHARED = Path(__file__).resolve().parents[2] / "shared"
_cat = json.loads((SHARED / "catalogue.json").read_text(encoding="utf-8"))
_room = json.loads((SHARED / "room.json").read_text(encoding="utf-8"))

ITEMS: dict[str, dict] = _cat["items"]
LEVELS = [level["id"] for level in _cat["levels"]]
WALL_COLORS = _cat["wallColors"]
FLOORS = [floor["id"] for floor in _cat["floors"]]
ROOM = _room["room"]
WALLS = _room["walls"]
KEEP_CLEAR = _room["keepClear"]
WALKWAY = _room["walkway"]
SOLVER_WALKWAY = _room["solverWalkway"]

_FACTORS = {city.lower(): factor for city, factor in _cat["cityFactors"].items()}
_WALL_AREA = sum(
    (w["to"] - w["from"]) * ROOM["h"] - sum((o["to"] - o["from"]) * (o["head"] - o["sill"]) for o in w["openings"])
    for w in WALLS
)


def _round(n: float) -> int:  # like Math.round, so both sides show the same total
    return math.floor(n + 0.5)


def city_factor(city: str) -> float:
    return _FACTORS.get(city.strip().lower(), 1)


def item_price(type_: str, level: str, city: str) -> int:
    item = ITEMS[type_]
    return _round(item["price"][level] * (city_factor(city) if item.get("madeToOrder") else 1))


def paint_price(city: str) -> int:
    return _round(_WALL_AREA * 10.7639 * _cat["paintPerSqft"] * city_factor(city) / 100) * 100


def total_price(items: list[dict], city: str) -> int:
    return paint_price(city) + sum(item_price(i["type"], i["level"], city) for i in items)


def inr(n: int) -> str:
    """12,34,567 style."""
    s = str(abs(n))
    head, tail = s[:-3], s[-3:]
    groups = []
    while head:
        groups.insert(0, head[-2:])
        head = head[:-2]
    return ("-" if n < 0 else "") + "₹" + ",".join([*groups, tail])
