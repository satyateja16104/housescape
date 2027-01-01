"""The flat that a new visitor sees, in the frontend's format."""
import json

from app.catalogue import ITEMS
from app.flat import SAMPLE
from app.shared_files import SHARED

_data = json.loads((SHARED / "starter-design.json").read_text(encoding="utf-8"))

STARTER = {
    "rooms": SAMPLE.plan,
    "items": [
        {"id": f"starter-{n}", "room": room, "type": type_, "level": _data["level"], "color": ITEMS[type_]["colors"][color], "x": x, "z": z, "rot": rot}
        for n, (room, type_, color, x, z, rot) in enumerate(_data["items"])
    ],
    "finishes": _data["finishes"],
}
