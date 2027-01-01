"""Whether a floor plan can be shown, walked through and furnished. The rest of the app relies on these rules."""
from collections import Counter

from .design_checks import walkway_issues
from .flat import HEIGHT, ROOM_SIZE, WALL, Home

OPPOSITE = {"N": "S", "S": "N", "E": "W", "W": "E"}
LARGEST = 30  # metres, for the whole flat; the 3D view and its shadows are made for homes
NEAR = 0.02  # metres; plans are measured in centimetres


def _end(room: dict, side: str) -> float:
    """Where a wall is, across its length, in the whole flat."""
    return {"N": room["z"], "S": room["z"] + room["d"], "W": room["x"], "E": room["x"] + room["w"]}[side]


def _span(room: dict, o: dict) -> tuple[float, float]:
    """Where an opening starts and ends along its wall, in the whole flat."""
    corner = room["x"] if o["side"] in "NS" else room["z"]
    return corner + o["from"], corner + o["to"]


def _close(a, b) -> bool:
    return all(abs(p - q) <= NEAR for p, q in zip(a, b))


def _opening_problems(room: dict, by_id: dict[str, dict]) -> list[str]:
    name, out = room["name"], []
    for side in "NESW":
        length, end = room["w"] if side in "NS" else room["d"], 0
        for o in sorted((o for o in room["openings"] if o["side"] == side), key=lambda o: o["from"]):
            if 0 < end > o["from"] + 1e-6:
                out.append(f"{name}: a {o['type']} overlaps another opening in the same wall")
            elif o["from"] < 0 or o["to"] > length + 1e-6 or o["to"] <= o["from"]:
                out.append(f"{name}: a {o['type']} does not fit on its wall")
            if not o["sill"] < o["head"] <= HEIGHT:
                out.append(f"{name}: a {o['type']} has the wrong height")
            end = o["to"]
    for o in room["openings"]:
        if "leadsTo" not in o:
            if o["type"] == "gap":
                out.append(f"{name}: an open gap leads nowhere")
            continue
        other = by_id.get(o["leadsTo"])
        if o["type"] == "window" or not other or other is room:
            out.append(f"{name}: a {o['type']} leads to a room that it cannot lead to")
            continue
        back = [
            p for p in other["openings"]
            if p.get("leadsTo") == room["id"] and p["side"] == OPPOSITE[o["side"]] and p["type"] == o["type"] and _close(_span(other, p), _span(room, o))
        ]
        if len(back) != 1 or abs(abs(_end(room, o["side"]) - _end(other, OPPOSITE[o["side"]])) - WALL) > NEAR:
            out.append(f"{name}: the {o['type']} to the {other['name'].lower()} does not line up")
    return out


def plan_problems(rooms: list[dict]) -> list[str]:
    """What is wrong with a plan, in plain words. Empty if it can be used."""
    by_id = {r["id"]: r for r in rooms}
    if len(by_id) < len(rooms):
        return ["Two rooms have the same id"]
    out = [f"{r['name']}: its id does not match its kind" for r in rooms if r["id"].rstrip("0123456789") != r["kind"]]
    out += [f"{r['name']}: narrower than {ROOM_SIZE[0]} m" for r in rooms if min(r["w"], r["d"]) < ROOM_SIZE[0]]
    out += [f"{r['name']}: longer than {ROOM_SIZE[1]} m" for r in rooms if max(r["w"], r["d"]) > ROOM_SIZE[1]]
    if any(abs(min(r[v] for r in rooms)) > NEAR for v in "xz"):
        out.append("The plan does not start at its top-left corner")
    if max(r["x"] + r["w"] for r in rooms) > LARGEST or max(r["z"] + r["d"] for r in rooms) > LARGEST:
        out.append(f"The flat is longer than {LARGEST} m")
    for n, a in enumerate(rooms):
        for b in rooms[n + 1:]:
            if min(a["x"] + a["w"], b["x"] + b["w"]) - max(a["x"], b["x"]) > NEAR and min(a["z"] + a["d"], b["z"] + b["d"]) - max(a["z"], b["z"]) > NEAR:
                out.append(f"{a['name']} and {b['name'].lower()} overlap")
    for r in rooms:
        out += _opening_problems(r, by_id)
    main = [r["id"] for r in rooms for o in r["openings"] if o["type"] == "door" and "leadsTo" not in o]
    if len(main) != 1:
        out.append("There must be one main door" if not main else "There is more than one main door")
    if out:
        return out  # the checks below need a plan that holds together

    steps, todo = {main[0]: 0}, [main[0]]  # doors between the main door and each room
    for id_ in todo:
        for o in by_id[id_]["openings"]:
            if "leadsTo" in o and o["leadsTo"] not in steps:
                steps[o["leadsTo"]] = steps[id_] + 1
                todo.append(o["leadsTo"])
    out += [f"{r['name']}: cannot be reached from the main door" for r in rooms if r["id"] not in steps]
    for r in rooms:
        first = next((o for o in r["openings"] if o["type"] != "window"), None)
        if r["id"] in steps and steps.get(first.get("leadsTo"), -1) != steps[r["id"]] - 1:
            out.append(f"{r['name']}: the way in from the main door is not listed first")
    home = Home(rooms)
    if not home.furnished:
        out.append("There is no room to furnish")
    for room in (r for r in home.furnished if r.id in steps):
        _, blocked = walkway_issues(room, [])
        out += [f"{room.name}: the way to the {name} is too narrow" for name in Counter(blocked)]
    return out
