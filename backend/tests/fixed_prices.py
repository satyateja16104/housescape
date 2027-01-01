"""Round prices for the tests, so that nothing breaks when shared/furniture-prices.json is read from the shops again."""
from app.catalogue import ITEMS, LEVELS

PRICES = {
    "sofa": (30000, 55000, 110000), "armchair": (9000, 18000, 38000), "coffeeTable": (5000, 12000, 28000), "sideTable": (2000, 4500, 9000),
    "tvUnit": (30000, 50000, 80000), "bookshelf": (6000, 14000, 30000), "rug": (3000, 9000, 25000), "lamp": (2000, 5000, 12000),
    "plant": (800, 2000, 4500), "curtains": (5000, 12000, 28000), "doubleBed": (18000, 38000, 85000), "singleBed": (10000, 20000, 42000),
    "bedsideTable": (2500, 6000, 13000), "wardrobe": (45000, 80000, 150000), "smallWardrobe": (30000, 54000, 100000), "desk": (8000, 18000, 40000),
    "diningSet": (16000, 36000, 85000), "kitchenCounter": (60000, 110000, 220000), "kitchenStorage": (35000, 70000, 140000), "shoeCabinet": (5000, 10000, 22000),
}


def use_fixed_prices() -> None:
    for type_, item in ITEMS.items():
        item["price"] = dict(zip(LEVELS, PRICES[type_], strict=True))
