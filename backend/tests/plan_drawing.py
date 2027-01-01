"""Draws the invented floor plans of backend/test_plans/ the way builders print them, with known answers.

A plan has `rooms` in the app's format (or `shared`, a file that has them) and says how it is drawn:
units of the printed sizes, rooms that are `unnamed`, rooms that are `sized` (default: all with a name),
and `stretch`, how much too tall the picture is."""
import io
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

from app.flat import WALL
from app.shared_files import SHARED

FOLDER = Path(__file__).resolve().parents[1] / "test_plans"
SCALE = 90  # pixels per metre
MARGIN = 1.0  # metres of white around the flat
OUTSIDE = 0.23  # metres, an outside wall


def load(name: str) -> dict:
    plan = json.loads((FOLDER / f"{name}.json").read_text(encoding="utf-8"))
    if "shared" in plan:
        plan["rooms"] = json.loads((SHARED / plan["shared"]).read_text(encoding="utf-8"))["rooms"]
    return plan


NAMES = sorted(f.stem for f in FOLDER.glob("*.json"))


def size_text(room: dict, units: str) -> str:
    def one(metres: float) -> str:
        if units == "feet":
            feet, inches = divmod(round(metres / 0.0254), 12)
            return f"{feet}'{inches}\""
        return f"{metres * 1000:.0f}" if units == "mm" else f"{metres:.2f}"
    return f"{one(room['w'])} x {one(room['d'])}" + (" M" if units == "metres" else "")


def has_size(plan: dict, room: dict) -> bool:
    return room["id"] not in plan.get("unnamed", []) and room["id"] in plan.get("sized", [room["id"]])


def opening_box(room: dict, o: dict) -> tuple[float, float, float, float]:
    """The hole in the wall, in metres in the flat: x0, z0, x1, z1."""
    x0, z0, x1, z1 = room["x"], room["z"], room["x"] + room["w"], room["z"] + room["d"]
    a, b = o["from"], o["to"]
    return {"N": (x0 + a, z0 - WALL, x0 + b, z0), "S": (x0 + a, z1, x0 + b, z1 + WALL),
            "W": (x0 - WALL, z0 + a, x0, z0 + b), "E": (x1, z0 + a, x1 + WALL, z0 + b)}[o["side"]]


def frame(plan: dict) -> tuple[float, float]:
    """Width and depth of the whole picture, in metres."""
    return tuple(max(r[v] + r[s] for r in plan["rooms"]) + 2 * MARGIN for v, s in ("xw", "zd"))


def draw(plan: dict) -> bytes:
    """The plan as a PNG."""
    rooms, (width, depth) = plan["rooms"], frame(plan)
    image = Image.new("RGB", (round(width * SCALE), round(depth * SCALE)), "white")
    pen = ImageDraw.Draw(image)
    at = lambda *metres: [round((m + MARGIN) * SCALE) for m in metres]
    for r in rooms:  # first all walls, then the floors on top
        pen.rectangle(at(r["x"] - OUTSIDE, r["z"] - OUTSIDE, r["x"] + r["w"] + OUTSIDE, r["z"] + r["d"] + OUTSIDE), fill="black")
    for r in rooms:
        pen.rectangle(at(r["x"], r["z"], r["x"] + r["w"], r["z"] + r["d"]), fill="white")
    for r in rooms:
        for o in r["openings"]:
            _draw_opening(pen, at, r, o)
    for r in rooms:
        if r["id"] in plan.get("unnamed", []):
            continue
        text = r["name"].upper() + (f"\n{size_text(r, plan['units'])}" if has_size(plan, r) else "")
        font = ImageFont.load_default(17)
        while pen.multiline_textbbox((0, 0), text, font=font)[2] > r["w"] * SCALE - 8 and font.size > 9:
            font = ImageFont.load_default(font.size - 1)
        pen.multiline_text(at(r["x"] + r["w"] / 2, r["z"] + r["d"] / 2), text, fill="black", font=font, anchor="mm", align="center")
    image = image.resize((image.width, round(image.height * plan.get("stretch", 1))), Image.Resampling.LANCZOS)
    png = io.BytesIO()
    image.save(png, "PNG")
    return png.getvalue()


def _draw_opening(pen: ImageDraw.ImageDraw, at, room: dict, o: dict) -> None:
    x0, z0, x1, z1 = opening_box(room, o)
    if "leadsTo" not in o:  # through the thicker outside wall
        more = OUTSIDE - WALL
        x0, z0, x1, z1 = {"N": (x0, z0 - more, x1, z1), "S": (x0, z0, x1, z1 + more), "W": (x0 - more, z0, x1, z1), "E": (x0, z0, x1 + more, z1)}[o["side"]]
    pen.rectangle(at(x0, z0, x1, z1), fill="white")
    flat = o["side"] in "NS"
    if o["type"] == "window":
        pen.rectangle(at(x0, z0, x1, z1), outline="black")
        pen.line(at(x0, (z0 + z1) / 2, x1, (z0 + z1) / 2) if flat else at((x0 + x1) / 2, z0, (x0 + x1) / 2, z1), fill="black")
    elif o["type"] == "door" and (not o.get("leadsTo") or o["leadsTo"] > room["id"]):  # a door between two rooms is drawn once
        size = o["to"] - o["from"]
        x, z = {"N": (x0, z1), "S": (x0, z0), "W": (x1, z0), "E": (x0, z0)}[o["side"]]  # the hinge
        turn = {"N": (0, 90), "S": (270, 360), "W": (0, 90), "E": (90, 180)}[o["side"]]
        pen.arc(at(x - size, z - size, x + size, z + size), *turn, fill="black", width=2)
        leaf = {"N": (x, z + size), "S": (x, z - size), "W": (x + size, z), "E": (x - size, z)}[o["side"]]
        pen.line(at(x, z, *leaf), fill="black", width=3)
