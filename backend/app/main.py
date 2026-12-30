import psycopg
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from pydantic import Field

from . import ai_provider, design_agent, edit_agent, projects
from .design_format import Design, Money
from .edit_agent import RoomId
from .login import UserId

app = FastAPI(title="Housescape")
app.include_router(projects.router)


class DesignRequest(Money):
    brief: str = Field(min_length=3, max_length=1000)


class EditRequest(Design, Money):
    request: str = Field(min_length=3, max_length=1000)
    room: RoomId


@app.exception_handler(ai_provider.AIError)
def explain(_: Request, e: ai_provider.AIError):
    return JSONResponse({"detail": str(e)}, e.status)


@app.exception_handler(psycopg.OperationalError)
def database_is_away(_: Request, e: psycopg.OperationalError):
    return JSONResponse({"detail": "Saved designs cannot be reached right now. Your design is still in this browser."}, 503)


@app.post("/api/design")
def make_design(r: DesignRequest, _: UserId):
    return design_agent.design(r.brief, r.budget, r.city)


@app.post("/api/edit")
def make_edit(r: EditRequest, _: UserId):
    d = r.model_dump()
    return edit_agent.edit(r.request, d["items"], d["finishes"], r.room, r.budget, r.city)
