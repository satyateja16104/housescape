"""How close a plan that was read from a picture is to the real one."""
from statistics import median

LARGEST_ERROR = 0.15  # metres; a room that is further off than this needs correcting


def _overlap(a: dict, b: dict) -> float:
    """Shared floor as a part of the floor of both: 1 for the same rectangle."""
    w = min(a["x"] + a["w"], b["x"] + b["w"]) - max(a["x"], b["x"])
    d = min(a["z"] + a["d"], b["z"] + b["d"]) - max(a["z"], b["z"])
    shared = max(w, 0) * max(d, 0)
    return shared / (a["w"] * a["d"] + b["w"] * b["d"] - shared)


def _openings(rooms: list[dict], names: dict[str, str]) -> set[tuple]:
    """What each opening joins, and on which side a window or the main door is."""
    return {
        (o["type"], *sorted((names[r["id"]], names[o["leadsTo"]]))) if "leadsTo" in o else (o["type"], names[r["id"]], o["side"])
        for r in rooms for o in r["openings"]
    }


def score(real: list[dict], built: dict) -> tuple[list[str], str]:
    """What is wrong, and a summary in one line."""
    wrong, errors, names = [], [], {r["id"]: f"extra {r['name']}" for r in built["rooms"]}
    for r in real:
        found = max(built["rooms"], key=lambda b: _overlap(r, b), default=None)
        if not found or _overlap(r, found) < 0.5:
            wrong.append(f"{r['name']} is missing")
            continue
        names[found["id"]] = r["name"]
        if found["kind"] != r["kind"]:
            wrong.append(f"{r['name']} was read as {found['kind']}")
        off = [abs(found[v] - r[v]) for v in "wd"]
        errors += off
        if max(off) > LARGEST_ERROR:
            wrong.append(f"{r['name']} is {found['w']} x {found['d']} m instead of {r['w']} x {r['d']} m")
    wrong += [f"{n} was added" for n in names.values() if n.startswith("extra ")]
    expected, got = _openings(real, {r["id"]: r["name"] for r in real}), _openings(built["rooms"], names)
    wrong += [f"missed {' '.join(o)}" for o in sorted(expected - got)] + [f"added {' '.join(o)}" for o in sorted(got - expected)]
    wrong += built["problems"]
    sizes = f"{median(errors) * 100:.0f} cm typical and {max(errors) * 100:.0f} cm largest error" if errors else "no sizes"
    return wrong, f"{len(errors) // 2} of {len(real)} rooms, {sizes}, {len(expected & got)} of {len(expected)} openings"
