"""Unplaced items for the tests."""
from collections import Counter

from app.catalogue import ITEMS


def want(*types):
    seen = Counter()
    out = []
    for t in types:
        seen[t] += 1
        out.append({"id": f"{t}-{seen[t]}", "type": t, "level": "basic", "color": ITEMS[t]["colors"][0]})
    return out
