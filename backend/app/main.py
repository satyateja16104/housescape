from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from . import ai_provider, design_agent, edit_agent
from .edit_agent import NewItem, RoomFinish, RoomId
from .login import UserId

app = FastAPI(title="Housescape")


class Money(BaseModel):
    budget: int = Field(ge=0, le=100_000_000)
    city: str = Field(default="", max_length=60)


class DesignRequest(Money):
    brief: str = Field(min_length=3, max_length=1000)


class PlacedItem(NewItem):
    id: str = Field(max_length=60)
    color: str = Field(pattern="^#[0-9a-f]{6}$")
    x: float = Field(ge=0, le=20)
    z: float = Field(ge=0, le=20)
    rot: float = Field(ge=-360, le=360)


class EditRequest(Money):
    request: str = Field(min_length=3, max_length=1000)
    room: RoomId
    items: list[PlacedItem] = Field(max_length=150)
    finishes: dict[RoomId, RoomFinish]


@app.exception_handler(ai_provider.AIError)
def explain(_: Request, e: ai_provider.AIError):
    return JSONResponse({"detail": str(e)}, e.status)


@app.post("/api/design")
def make_design(r: DesignRequest, _: UserId):
    return design_agent.design(r.brief, r.budget, r.city)


@app.post("/api/edit")
def make_edit(r: EditRequest, _: UserId):
    d = r.model_dump()
    return edit_agent.edit(r.request, d["items"], d["finishes"], r.room, r.budget, r.city)
