"""Floor plans: a list of rooms, in the format of shared/flat.json. frontend/src/data/flat.ts works out the same things."""
import json
from dataclasses import dataclass
from functools import cached_property

from .shared_files import SHARED

_flat = json.loads((SHARED / "flat.json").read_text(encoding="utf-8"))

WALKWAY: float = _flat["walkway"]
WALL: float = _flat["wall"]  # between two rooms
HEIGHT: float = _flat["height"]
ROOM_SIZE: list[float] = _flat["roomSize"]  # smallest and largest width or depth
OPENING_WIDTHS: dict[str, list[float]] = _flat["openingWidths"]
FURNISHED_KINDS: dict[str, list[str]] = _flat["furnishedKinds"]
KINDS = (*FURNISHED_KINDS, "bathroom", "passage", "balcony", "other")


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
    kind: str  # one of KINDS
    name: str
    x: float  # inner top-left corner in the flat
    z: float
    w: float
    d: float
    openings: list[dict]
    names: dict[str, str]  # of all rooms of the home, by id

    def suits(self, item: dict) -> bool:
        """Whether an item of the catalogue belongs in this kind of room."""
        return any(kind in item["rooms"] for kind in FURNISHED_KINDS.get(self.kind, []))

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
            name = self.names[o["leadsTo"]].lower()
            return Entry(name, f"Blocks the way to the {name}", x0, z0, x1, z1)
        return Entry("main door", "Blocks the main door", x0, z0, x1, z1)

    @property
    def wall_area(self) -> float:
        openings = sum((o["to"] - o["from"]) * (o["head"] - o["sill"]) for o in self.openings)
        return 2 * (self.w + self.d) * HEIGHT - openings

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


class Home:
    """One flat. `plan` is the list of rooms as it is saved and sent."""

    def __init__(self, plan: list[dict]):
        self.plan = plan
        names = {r["id"]: r["name"] for r in plan}
        self.rooms = {r["id"]: Room(**r, names=names) for r in plan}
        self.furnished = [r for r in self.rooms.values() if r.kind in FURNISHED_KINDS]  # the others cost nothing


SAMPLE = Home(_flat["rooms"])


def with_plan(saved: dict) -> dict:
    """What was saved before homes had their own plan belongs to the sample flat."""
    return {"rooms": SAMPLE.plan, **saved}
