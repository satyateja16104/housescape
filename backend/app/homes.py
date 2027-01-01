"""The homes of a user: floor plans with a name. A design belongs to the home that has its plan."""
from uuid import UUID

from fastapi import APIRouter, HTTPException
from psycopg.types.json import Jsonb
from pydantic import BaseModel

from .database import connection
from .design_format import DraftPlan, Name, Plan
from .flat import SAMPLE
from .login import UserId
from .plan_builder import complete
from .plan_checks import plan_problems

MAX_HOMES = 10  # per user; the free database is small

router = APIRouter(prefix="/api")


class Draft(BaseModel):
    rooms: DraftPlan


class NewHome(BaseModel):
    name: Name
    rooms: Plan


@router.get("/homes")
def list_homes(user: UserId):
    """The newest first. The sample flat is not one of them."""
    with connection() as db:
        return db.execute("select id, name, rooms from homes where user_id = %s order by created_at desc", [user]).fetchall()


@router.post("/homes", status_code=201)
def create_home(r: NewHome, user: UserId):
    with connection() as db, db.transaction():
        if same := _with_plan(db, user, r.rooms):
            raise HTTPException(409, f"You have this plan already, as {same['name']}.")
        if db.execute("select count(*) as n from homes where user_id = %s", [user]).fetchone()["n"] >= MAX_HOMES:
            raise HTTPException(409, f"You can keep {MAX_HOMES} homes. Delete one first.")
        return db.execute("insert into homes (user_id, name, rooms) values (%s, %s, %s) returning id, name, rooms", [user, r.name.strip(), Jsonb(r.rooms)]).fetchone()


@router.post("/homes/check")
def check_plan(r: Draft, _: UserId):
    """While the user corrects a plan: the same plan as it should be saved, and what is still wrong with it."""
    complete(r.rooms)
    return {"rooms": r.rooms, "problems": plan_problems(r.rooms)}


@router.delete("/homes/{home_id}", status_code=204)
def delete_home(home_id: UUID, user: UserId):
    """Its designs go with it."""
    with connection() as db:
        if not db.execute("delete from homes where id = %s and user_id = %s", [home_id, user]).rowcount:
            raise HTTPException(404, "This home was not found. It may have been deleted.")


def home_of(db, user: str, rooms: list[dict]) -> UUID | None:
    """The id of the home that a design with this plan belongs to; None for the sample flat."""
    if home := _with_plan(db, user, rooms):
        return home["id"]
    if rooms != SAMPLE.plan:
        raise HTTPException(409, "The home of this design is not in your account. It may have been deleted.")
    return None


def _with_plan(db, user: str, rooms: list[dict]) -> dict | None:
    return db.execute("select id, name from homes where user_id = %s and rooms = %s", [user, Jsonb(rooms)]).fetchone()
