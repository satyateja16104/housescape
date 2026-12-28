from app.catalogue import flat_price, inr, item_price, paint_price, room_price
from app.flat import FURNISHED, LIVING
from wanted_items import want


# The same numbers as frontend/src/housescape.test.ts
def test_prices():
    assert item_price("tvUnit", "comfort", "Mumbai") == 60000
    assert item_price("sofa", "comfort", "Mumbai") == 55000
    assert item_price("tvUnit", "comfort", "Jaipur") == 50000
    assert paint_price(LIVING, " delhi ") > paint_price(LIVING, "Pune")
    assert room_price(LIVING, want("sofa"), "Pune") == 30000 + paint_price(LIVING, "Pune")
    paint = sum(paint_price(r, "Pune") for r in FURNISHED)
    assert flat_price([{**i, "room": "living"} for i in want("sofa")], "Pune") == 30000 + paint
    assert [inr(n) for n in (0, 999, 1234567)] == ["₹0", "₹999", "₹12,34,567"]
