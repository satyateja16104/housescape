from app.catalogue import inr, item_price, paint_price, total_price
from wanted_items import want


# The same numbers as frontend/src/housescape.test.ts
def test_prices():
    assert item_price("tvUnit", "comfort", "Mumbai") == 60000
    assert item_price("sofa", "comfort", "Mumbai") == 55000
    assert item_price("tvUnit", "comfort", "Jaipur") == 50000
    assert paint_price(" delhi ") > paint_price("Pune")
    assert total_price(want("sofa"), "Pune") == 30000 + paint_price("Pune")
    assert [inr(n) for n in (0, 999, 1234567)] == ["₹0", "₹999", "₹12,34,567"]
