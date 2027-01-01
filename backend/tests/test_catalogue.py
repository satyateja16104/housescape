import json

from app.catalogue import ITEMS, LEVELS, flat_price, inr, item_price, paint_price, room_price
from app.flat import SAMPLE
from app.shared_files import SHARED
from wanted_items import want

LIVING = SAMPLE.rooms["living"]


def test_prices():
    assert item_price("wardrobe", "comfort", "Mumbai") == 96000  # made to order
    assert item_price("sofa", "comfort", "Mumbai") == 55000
    assert item_price("wardrobe", "comfort", "Jaipur") == 80000
    assert paint_price(LIVING, " delhi ") > paint_price(LIVING, "Pune")
    assert room_price(LIVING, want("sofa"), "Pune") == 30000 + paint_price(LIVING, "Pune")
    paint = sum(paint_price(r, "Pune") for r in SAMPLE.furnished)
    assert flat_price(SAMPLE, [{**i, "room": "living"} for i in want("sofa")], "Pune") == 30000 + paint
    assert [inr(n) for n in (0, 999, 1234567)] == ["₹0", "₹999", "₹12,34,567"]


def test_every_real_price_has_a_source_and_better_levels_cost_more():
    prices = json.loads((SHARED / "furniture-prices.json").read_text(encoding="utf-8"))["items"]
    assert prices.keys() == ITEMS.keys()
    for type_, levels in prices.items():
        assert list(levels) == LEVELS
        assert all(p["price"] > 0 and p["name"] and p["url"].startswith("https://") for parts in levels.values() for p in parts), type_
        totals = [sum(p["price"] for p in levels[level]) for level in LEVELS]
        assert totals == sorted(set(totals)), type_
