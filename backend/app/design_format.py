"""A design as the frontend sends it: furniture with positions, and the walls and floor of each room."""
from pydantic import BaseModel, Field

from .edit_agent import NewItem, RoomFinish, RoomId
from .flat import FURNISHED


class PlacedItem(NewItem):
    id: str = Field(max_length=60)
    color: str = Field(pattern="^#[0-9a-f]{6}$")
    x: float = Field(ge=0, le=20)
    z: float = Field(ge=0, le=20)
    rot: float = Field(ge=-360, le=360)


class Design(BaseModel):
    items: list[PlacedItem] = Field(max_length=150)
    finishes: dict[RoomId, RoomFinish] = Field(min_length=len(FURNISHED))  # every room has one


class Money(BaseModel):
    budget: int = Field(ge=0, le=100_000_000)
    city: str = Field(default="", max_length=60)
