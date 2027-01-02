"""View-only links. Whoever has the code sees the latest saved version of one project, and nothing else."""
import re
import secrets
import threading
import time
from collections import deque
from uuid import UUID

from fastapi import APIRouter, HTTPException, Response

from .database import connection
from .flat import with_plan
from .login import UserId
from .projects import project_not_found

router = APIRouter(prefix="/api")

LINKS_PER_MINUTE = 120  # for all visitors together, because anyone can open links, also a program
_opened: deque[float] = deque(maxlen=LINKS_PER_MINUTE)  # when the last ones were opened; new after a restart
_one_at_a_time = threading.Lock()


def _check_limit() -> None:
    with _one_at_a_time:
        now = time.monotonic()
        if len(_opened) == _opened.maxlen and now - _opened[0] < 60:
            raise HTTPException(429, "Too many people are opening designs right now. Try again in a minute.")
        _opened.append(now)


@router.put("/projects/{project_id}/share")
def turn_link_on(project_id: UUID, user: UserId):
    """Returns the code. It stays the same until the link is turned off."""
    with connection() as db:
        project = db.execute(
            "update projects set share_code = coalesce(share_code, %s) where id = %s and user_id = %s returning share_code",
            [secrets.token_urlsafe(16), project_id, user],
        ).fetchone()
    if not project:
        raise project_not_found()
    return project


@router.delete("/projects/{project_id}/share", status_code=204)
def turn_link_off(project_id: UUID, user: UserId):
    """The old link never works again: turning it on makes a new code."""
    with connection() as db:
        if not db.execute("update projects set share_code = null where id = %s and user_id = %s", [project_id, user]).rowcount:
            raise project_not_found()


@router.get("/shared/{code}")
def open_link(code: str, response: Response):
    """Needs no login. Leaves out the budget, the notes of the versions, and who made it."""
    response.headers["Cache-Control"] = "no-store"  # so that a link that was turned off is off
    not_found = HTTPException(404, "This link does not work. It may have been turned off.")
    if not re.fullmatch(r"[\w-]{22}", code, re.ASCII):  # the shape of token_urlsafe(16)
        raise not_found
    _check_limit()
    with connection() as db:
        shared = db.execute(
            """select p.name, v.design, v.city, v.created_at as saved_at from projects p join versions v on v.project_id = p.id
               where p.share_code = %s order by v.created_at desc limit 1""",
            [code],
        ).fetchone()
    if not shared:
        raise not_found
    return shared | {"design": with_plan(shared["design"])}
