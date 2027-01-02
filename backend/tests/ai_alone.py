"""The AI without the solver, the checks and the second tries, to see what those add (run_test_briefs.py --alone).
It gets one request with the same brief, catalogue and rules, and has to choose the positions as well."""
import json
from typing import Literal

from pydantic import BaseModel, Field, create_model

from app.design_agent import SYSTEM, Needs, _prompt, _room_format, _with_ids
from app.design_checks import REACH
from app.flat import WALKWAY, Home, Room

# What the app's instructions leave to code, said to the AI instead.
POSITIONS = {
    "- Choose the wardrobe, and the small wardrobe only if the user asks for a small one. Where the wardrobe does not fit, another program takes the small one by itself.":
        "- Choose the wardrobe, and the small wardrobe only if the user asks for a small one or the wardrobe does not fit.",
    "- Another program decides positions. Do not mention positions, and do not promise any in a summary.":
        f"""- Give every item a position, in metres. x is the distance of its centre from the west wall of its room, z from the north wall.
- rot says which way it faces: 0 has its back to the north wall, 90 to the west wall, 180 to the south wall, 270 to the east wall. At 90 and 270 its width runs along z.
- Every item stays completely inside its room. Items do not overlap; only rugs and curtains may.
- Nothing stands on the floor listed under keep_free: it is for doors and ways to other rooms.
- A way at least {WALKWAY} m wide leads from the first keep_free area of a room to each other one, and to within {REACH} m of the front of every item that people use.""",
}


def _system() -> str:
    text = SYSTEM
    for ours, its in POSITIONS.items():
        assert ours in text, "The app's instructions have changed"
        text = text.replace(ours, its)
    return text


def _with_positions(room: Room) -> type[BaseModel]:
    plan = _room_format(room.kind)
    [pick] = plan.model_fields["items"].annotation.__args__
    placed = create_model(f"{pick.__name__}Placed", __base__=pick, x=(float, ...), z=(float, ...), rot=(Literal[0, 90, 180, 270], ...))
    return create_model(f"{plan.__name__}Placed", __base__=plan, items=(list[placed], ...))


def _rooms(home: Home) -> str:
    return json.dumps([
        {"id": r.id, "size_m": {"x": r.w, "z": r.d},
         "keep_free": [{"why": e.name, "x": [round(e.x0, 2), round(e.x1, 2)], "z": [round(e.z0, 2), round(e.z1, 2)]} for e in r.entries],
         "windows": [{"wall": o["side"], "from": o["from"], "to": o["to"]} for o in r.openings if o["type"] == "window"]}
        for r in home.furnished
    ])


def design_alone(home: Home, brief: str, budget: int, city: str, generate) -> dict:
    """The same answer as design(), as far as the AI alone can give it."""
    answer_format = create_model(
        "PlacedProposal", needs=(Needs, ...), **{r.id: (_with_positions(r), ...) for r in home.furnished},
        possible=(bool, Field(description="Whether all must-have items fit in their rooms and in the budget")),
    )
    answer = generate(_system(), f"{_prompt(home, brief, budget, city)}\n\nThe rooms in detail:\n{_rooms(home)}", answer_format)
    plans = {r.id: getattr(answer, r.id) for r in home.furnished}
    items = [
        {**item, "x": pick.x, "z": pick.z, "rot": pick.rot}
        for r in home.furnished for item, pick in zip(_with_ids(r, plans[r.id].items), plans[r.id].items)
    ]
    return {
        "ok": answer.possible, "problems": [], "left_out": [], "note": None, "attempts": 1, "needs": answer.needs.model_dump(),
        "design": {"items": items}, "summaries": {id_: p.summary for id_, p in plans.items()},
    }
