"""A design as the frontend sends it: the plan of the flat, furniture with positions, and the walls and floor of each room."""
from typing import Annotated, Literal, NotRequired, TypedDict

from pydantic import AfterValidator, BaseModel, Field, model_validator

from .edit_agent import NewItem, RoomFinish
from .flat import KINDS, SAMPLE, Home
from .plan_checks import plan_problems

Metres = Annotated[float, Field(ge=0, le=30)]
Name = Annotated[str, Field(min_length=1, max_length=80, pattern=r"\S")]  # of a home or a design
RoomId = Annotated[str, Field(pattern=r"^[a-zA-Z]{1,20}\d{0,2}$")]  # the answers of the AI have a field for each

Opening = TypedDict("Opening", {  # not a class, because of "from"
    "side": Literal["N", "E", "S", "W"],
    "from": Metres,
    "to": Metres,
    "sill": Metres,
    "head": Metres,
    "type": Literal["window", "door", "gap"],
    "leadsTo": NotRequired[RoomId],
})


class RoomPlan(TypedDict):
    id: RoomId
    kind: Literal[KINDS]
    name: Annotated[str, Field(pattern=r"^[\w .,&/()'+-]{1,40}$")]  # the AI reads it, so nothing but a name
    x: Metres
    z: Metres
    w: Metres
    d: Metres
    openings: Annotated[list[Opening], Field(max_length=20)]


def _usable(rooms: list[dict]) -> list[dict]:
    if problems := plan_problems(rooms):
        raise ValueError(". ".join(problems))
    return rooms


DraftPlan = Annotated[list[RoomPlan], Field(min_length=1, max_length=25)]  # may still have problems
Plan = Annotated[DraftPlan, AfterValidator(_usable)]


class HasPlan(BaseModel):
    """Without `rooms` it is about the sample flat."""

    rooms: Plan = SAMPLE.plan


class PlacedItem(NewItem):
    id: str = Field(max_length=60)
    color: str = Field(pattern="^#[0-9a-f]{6}$")
    x: float = Field(ge=0, le=20)
    z: float = Field(ge=0, le=20)
    rot: float = Field(ge=-360, le=360)


class Design(HasPlan):
    items: list[PlacedItem] = Field(max_length=150)
    finishes: dict[str, RoomFinish]

    @model_validator(mode="after")
    def _fits_the_plan(self):
        furnished = {r.id for r in Home(self.rooms).furnished}
        if self.finishes.keys() != furnished:
            raise ValueError("Every room with furniture needs a wall colour and a floor, and no other room has them")
        if not {i.room for i in self.items} <= furnished:
            raise ValueError("An item is in a room that does not get furniture")
        return self


class Money(BaseModel):
    budget: int = Field(ge=0, le=100_000_000)
    city: str = Field(default="", max_length=60)
