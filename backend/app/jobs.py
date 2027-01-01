"""AI requests wait in the jobs table until worker.py takes them. The table is the daily limit too."""
import asyncio
import base64
import binascii
import json
import os
from uuid import UUID

from fastapi import APIRouter, HTTPException
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import StreamingResponse
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field, model_validator

from . import plan_picture, worker
from .database import connection
from .design_format import Design, HasPlan, Money
from .flat import Home
from .login import UserId
from .projects import project_not_found

LOOK_EVERY = 0.7  # seconds between looks at a job that someone follows
SILENCE = 5  # seconds after which a sign of life is sent; the page connects again after 15 without one (api.ts)

router = APIRouter(prefix="/api")


class BriefRequest(HasPlan, Money):
    brief: str = Field(min_length=3, max_length=1000)
    project_id: UUID | None = None  # where to save the design; None makes a new project


class EditRequest(Design, Money):
    request: str = Field(min_length=3, max_length=1000)
    room: str

    @model_validator(mode="after")
    def _room_has_furniture(self):
        if self.room not in {r.id for r in Home(self.rooms).furnished}:
            raise ValueError("This room does not get furniture")
        return self


class PlanRequest(BaseModel):
    picture: str = Field(max_length=plan_picture.LARGEST_FILE * 4 // 3 + 4)  # base64


def _check_limit(db, user: str, plans: bool) -> None:
    """Failed jobs do not count: that is hardly ever the user's fault. The day starts at midnight in India.
    Floor plans are counted apart, because the AI model that reads them has a small limit of its own. Failed ones count
    there: a reading that takes too long or cannot be used has still cost one."""
    db.execute("select pg_advisory_xact_lock(1)")  # one at a time, so that two requests cannot share the last place
    mine, everyone = db.execute(
        """select count(*) filter (where user_id = %s) as mine, count(*) as everyone from jobs
           where (status <> 'failed' or (kind = 'plan' and tries > 0)) and (kind = 'plan') = %s and created_at >= date_trunc('day', now(), 'Asia/Kolkata')""",
        [user, plans],
    ).fetchone().values()
    if plans:
        if mine >= int(os.getenv("AI_PLANS_PER_USER") or 3) or everyone >= int(os.getenv("AI_PLANS_TOTAL") or 18):
            raise HTTPException(429, "No more floor plans can be read today. Try again tomorrow; you can still design the homes you have and the sample flat.")
        return
    limit = int(os.getenv("AI_LIMIT_PER_USER") or 10)
    if mine >= limit:
        raise HTTPException(429, f"You have used your {limit} AI requests for today. More tomorrow; you can still edit the rooms yourself.")
    if everyone >= int(os.getenv("AI_LIMIT_TOTAL") or 100):
        raise HTTPException(429, "All AI requests for today are used up. Try again tomorrow; you can still edit the rooms yourself.")


def _add(user: str, kind: str, request: dict, project_id: UUID | None = None) -> dict:
    with connection() as db, db.transaction():
        if project_id and not db.execute("select 1 from projects where id = %s and user_id = %s", [project_id, user]).fetchone():
            raise project_not_found()
        _check_limit(db, user, kind == "plan")
        job = db.execute(
            "insert into jobs (user_id, project_id, kind, request) values (%s, %s, %s, %s) returning id",
            [user, project_id, kind, Jsonb(request)],
        ).fetchone()
    worker.wake()
    return job


@router.post("/design", status_code=202)
def ask_for_design(r: BriefRequest, user: UserId):
    return _add(user, "brief", r.model_dump(exclude={"project_id"}), r.project_id)


@router.post("/edit", status_code=202)
def ask_for_edit(r: EditRequest, user: UserId):
    return _add(user, "edit", r.model_dump())


@router.post("/plan", status_code=202)
def ask_to_read_plan(r: PlanRequest, user: UserId):
    """The result is that of build_plan. The picture is only kept until then."""
    try:
        about = plan_picture.inspect(base64.b64decode(r.picture, validate=True))
    except binascii.Error as e:
        raise HTTPException(400, "The picture did not arrive in one piece. Try again.") from e
    except ValueError as e:
        raise HTTPException(400, str(e)) from e
    return _add(user, "plan", {"picture": r.picture, **about})


def read_job(job_id: UUID, user: str) -> dict:
    with connection() as db:
        job = db.execute("select status, step, result, error from jobs where id = %s and user_id = %s", [job_id, user]).fetchone()
    if not job:
        raise HTTPException(404, "This request was not found.")
    return job


@router.get("/jobs/{job_id}/events")
async def follow_job(job_id: UUID, user: UserId):
    """Server-Sent Events: the job as it is now, then again after every change, until it is done or failed."""
    job = await run_in_threadpool(read_job, job_id, user)

    async def events():
        now, quiet = job, 0.0
        yield f"data: {json.dumps(now)}\n\n"
        while now["status"] not in ("done", "failed"):
            await asyncio.sleep(LOOK_EVERY)
            before, now = now, await run_in_threadpool(read_job, job_id, user)
            quiet += LOOK_EVERY
            if now != before:
                yield f"data: {json.dumps(now)}\n\n"
                quiet = 0.0
            elif quiet >= SILENCE:
                yield ": still here\n\n"
                quiet = 0.0

    return StreamingResponse(events(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@router.post("/jobs/{job_id}/retry", status_code=202)
def retry(job_id: UUID, user: UserId):
    """Not for floor plans: their picture is gone, so the page sends it again."""
    with connection() as db, db.transaction():
        _check_limit(db, user, plans=False)
        job = db.execute(
            """update jobs set status = 'waiting', error = null, finished_at = null, tries = 0, created_at = now()
               where id = %s and user_id = %s and status = 'failed' and kind <> 'plan' returning id""",
            [job_id, user],
        ).fetchone()
    if not job:
        raise HTTPException(409, "Only a failed request can be tried again.")
    worker.wake()
    return job
