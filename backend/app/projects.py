"""Projects and their saved versions. Every query asks for the user, so nobody reaches another's project."""
from uuid import UUID

from fastapi import APIRouter, HTTPException
from psycopg.types.json import Jsonb
from pydantic import Field

from .database import connection
from .design_format import Design, Money
from .login import UserId

MAX_PROJECTS = 20  # per user; the free database is small
MAX_VERSIONS = 50  # per project

router = APIRouter(prefix="/api")


class NewVersion(Money):
    design: Design
    label: str = Field(min_length=1, max_length=120)


class NewProject(NewVersion):
    name: str = Field(min_length=1, max_length=80, pattern=r"\S")


def project_not_found() -> HTTPException:
    return HTTPException(404, "This design was not found. It may have been deleted.")


@router.get("/projects")
def list_projects(user: UserId):
    """The newest first, each with its versions but not the designs in them."""
    with connection() as db:
        return db.execute(
            """select p.id, p.name, p.share_code, json_agg(json_build_object(
                 'id', v.id, 'label', v.label, 'created_at', v.created_at) order by v.created_at desc) as versions
               from projects p join versions v on v.project_id = p.id
               where p.user_id = %s group by p.id order by max(v.created_at) desc""",
            [user],
        ).fetchall()


@router.post("/projects", status_code=201)
def create_project(r: NewProject, user: UserId):
    """A project always has a version: the design it is made from."""
    with connection() as db, db.transaction():
        return add_project(db, user, r.name.strip(), r)


@router.post("/projects/{project_id}/versions", status_code=201)
def add_version(project_id: UUID, r: NewVersion, user: UserId):
    with connection() as db:
        return save_version(db, project_id, user, r)


def add_project(db, user: str, name: str, version: NewVersion) -> dict:
    if db.execute("select count(*) as n from projects where user_id = %s", [user]).fetchone()["n"] >= MAX_PROJECTS:
        raise HTTPException(409, f"You can keep {MAX_PROJECTS} projects. Delete one first.")
    project = db.execute("insert into projects (user_id, name) values (%s, %s) returning id", [user, name]).fetchone()
    return save_version(db, project["id"], user, version)


def save_version(db, project_id: UUID, user: str, r: NewVersion) -> dict:
    """Returns the id and name of the project."""
    project = db.execute(
        "select name, (select count(*) from versions where project_id = p.id) as n from projects p where id = %s and user_id = %s", [project_id, user]
    ).fetchone()
    if not project:
        raise project_not_found()
    if project["n"] >= MAX_VERSIONS:
        raise HTTPException(409, f"A project can keep {MAX_VERSIONS} versions. Save this one as a new project.")
    db.execute(
        "insert into versions (project_id, design, budget, city, label) values (%s, %s, %s, %s, %s)",
        [project_id, Jsonb(r.design.model_dump()), r.budget, r.city, r.label],
    )
    return {"id": str(project_id), "name": project["name"]}


@router.get("/versions/{version_id}")
def open_version(version_id: UUID, user: UserId):
    with connection() as db:
        version = db.execute(
            """select v.design, v.budget, v.city from versions v join projects p on p.id = v.project_id
               where v.id = %s and p.user_id = %s""",
            [version_id, user],
        ).fetchone()
    if not version:
        raise project_not_found()
    return version


@router.delete("/projects/{project_id}", status_code=204)
def delete_project(project_id: UUID, user: UserId):
    with connection() as db:
        if not db.execute("delete from projects where id = %s and user_id = %s", [project_id, user]).rowcount:
            raise project_not_found()
