"""Catalogue and prices, from the same JSON files as the frontend."""
import json
import math

from .flat import Home, Room
from .shared_files import SHARED

_cat = json.loads((SHARED / "catalogue.json").read_text(encoding="utf-8"))

_prices = json.loads((SHARED / "furniture-prices.json").read_text(encoding="utf-8"))["items"]

ITEMS: dict[str, dict] = {
    type_: {**item, "price": {level: sum(part["price"] for part in parts) for level, parts in _prices[type_].items()}}
    for type_, item in _cat["items"].items()
}
LEVELS = [level["id"] for level in _cat["levels"]]
WALL_COLORS = _cat["wallColors"]
FLOORS = [floor["id"] for floor in _cat["floors"]]

_FACTORS = {city.lower(): factor for city, factor in _cat["cityFactors"].items()}


def _round(n: float) -> int:  # like Math.round, so both sides show the same total
    return math.floor(n + 0.5)


def city_factor(city: str) -> float:
    return _FACTORS.get(city.strip().lower(), 1)


def item_price(type_: str, level: str, city: str) -> int:
    item = ITEMS[type_]
    return _round(item["price"][level] * (city_factor(city) if item.get("madeToOrder") else 1))


def paint_price(room: Room, city: str) -> int:
    return _round(room.wall_area * 10.7639 * _cat["paintPerSqft"] * city_factor(city) / 100) * 100


def room_price(room: Room, items: list[dict], city: str) -> int:
    """What one room costs, given the items in that room."""
    return paint_price(room, city) + sum(item_price(i["type"], i["level"], city) for i in items)


def flat_price(home: Home, items: list[dict], city: str) -> int:
    return sum(room_price(r, [i for i in items if i["room"] == r.id], city) for r in home.furnished)


def inr(n: int) -> str:
    """12,34,567 style."""
    s = str(abs(n))
    head, tail = s[:-3], s[-3:]
    groups = []
    while head:
        groups.insert(0, head[-2:])
        head = head[:-2]
    return ("-" if n < 0 else "") + "₹" + ",".join([*groups, tail])
