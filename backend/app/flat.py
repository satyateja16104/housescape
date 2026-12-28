"""The rooms of the sample flat, from shared/flat.json. frontend/src/data/flat.ts works out the same things."""
import json
from dataclasses import dataclass
from functools import cached_property

from .shared_files import SHARED

_flat = json.loads((SHARED / "flat.json").read_text(encoding="utf-8"))

WALKWAY: float = _flat["walkway"]
_HEIGHT: float = _flat["height"]
_NAMES: dict[str, str] = {r["id"]: r["name"].lower() for r in _flat["rooms"]}


@dataclass(frozen=True)
class Entry:
    """Floor that must stay free of furniture, at a door or gap."""

    name: str  # where it leads
    label: str  # what is wrong when an item stands on it
    x0: float
    z0: float
    x1: float
    z1: float


@dataclass(frozen=True)
class Room:
    id: str
    kind: str  # living, dining, kitchen, bedroom or bathroom
    name: str
    x: float  # inner top-left corner in the flat
    z: float
    w: float
    d: float
    furnished: bool
    openings: list[dict]

    @cached_property
    def entries(self) -> list[Entry]:
        """One per door or gap. The first is the way in from the main door."""
        return [self._entry(o) for o in self.openings if o["type"] != "window"]

    def _entry(self, o: dict) -> Entry:
        a, b = o["from"], o["to"]
        depth = b - a if o["type"] == "door" else _flat["gapClearance"]  # a door needs its own width to open
        x0, z0, x1, z1 = {
            "N": (a, 0, b, depth),
            "S": (a, self.d - depth, b, self.d),
            "W": (0, a, depth, b),
            "E": (self.w - depth, a, self.w, b),
        }[o["side"]]
        if "leadsTo" in o:
            name = _NAMES[o["leadsTo"]]
            return Entry(name, f"Blocks the way to the {name}", x0, z0, x1, z1)
        return Entry("main door", "Blocks the main door", x0, z0, x1, z1)

    @property
    def wall_area(self) -> float:
        openings = sum((o["to"] - o["from"]) * (o["head"] - o["sill"]) for o in self.openings)
        return 2 * (self.w + self.d) * _HEIGHT - openings

    def window_spot(self, size: list[float]) -> dict | None:
        """Where an item of this size hangs at the room's window, or None if it cannot."""
        o = next((o for o in self.openings if o["type"] == "window"), None)
        if not o:
            return None
        width, depth, _ = size
        length = self.w if o["side"] in "NS" else self.d
        if width > length:
            return None
        along = min(max((o["from"] + o["to"]) / 2, width / 2), length - width / 2)
        return {
            "N": {"x": along, "z": depth / 2, "rot": 0},
            "W": {"x": depth / 2, "z": along, "rot": 90},
            "S": {"x": along, "z": self.d - depth / 2, "rot": 180},
            "E": {"x": self.w - depth / 2, "z": along, "rot": 270},
        }[o["side"]]


ROOMS: dict[str, Room] = {r["id"]: Room(**r) for r in _flat["rooms"]}
LIVING = ROOMS["living"]
FURNISHED = [r for r in ROOMS.values() if r.furnished]  # bathrooms cost nothing
