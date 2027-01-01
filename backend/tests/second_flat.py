"""Another invented flat, so that nothing only works on the sample one."""
import json

from app.flat import Home
from app.shared_files import SHARED

SECOND = Home(json.loads((SHARED / "second-flat.json").read_text(encoding="utf-8"))["rooms"])
EMPTY_SECOND = {"rooms": SECOND.plan, "items": [], "finishes": {r.id: {"wall": "#f2ebdf", "floor": "oak"} for r in SECOND.furnished}}
