"""AI requests wait in the jobs table until worker.py takes them. The table is the daily limit too."""
import asyncio
import json
import os
from uuid import UUID

from fastapi import APIRouter, HTTPException
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import StreamingResponse
from psycopg.types.json import Jsonb
from pydantic import Field

from . import worker
from .database import connection
from .design_format import Design, Money
from .edit_agent import RoomId
from .login import UserId
from .projects import project_not_found

LOOK_EVERY = 0.7  # seconds between looks at a job that someone follows
SILENCE = 5  # seconds after which a sign of life is sent; the page connects again after 15 without one (api.ts)

router = APIRouter(prefix="/api")


class BriefRequest(Money):
    brief: str = Field(min_length=3, max_length=1000)
    project_id: UUID | None = None  # where to save the design; None makes a new project


class EditRequest(Design, Money):
    request: str = Field(min_length=3, max_length=1000)
    room: RoomId


def _check_limit(db, user: str) -> None:
    """Failed jobs do not count: that is hardly ever the user's fault. The day starts at midnight in India."""
    db.execute("select pg_advisory_xact_lock(1)")  # one at a time, so that two requests cannot share the last place
    mine, everyone = db.execute(
        """select count(*) filter (where user_id = %s) as mine, count(*) as everyone from jobs
           where status <> 'failed' and created_at >= date_trunc('day', now(), 'Asia/Kolkata')""",
        [user],
    ).fetchone().values()
    limit = int(os.getenv("AI_LIMIT_PER_USER") or 10)
    if mine >= limit:
        raise HTTPException(429, f"You have used your {limit} AI requests for today. More tomorrow; you can still edit the rooms yourself.")
    if everyone >= int(os.getenv("AI_LIMIT_TOTAL") or 100):
        raise HTTPException(429, "All AI requests for today are used up. Try again tomorrow; you can still edit the rooms yourself.")


def _add(user: str, kind: str, request: dict, project_id: UUID | None = None) -> dict:
    with connection() as db, db.transaction():
        if project_id and not db.execute("select 1 from projects where id = %s and user_id = %s", [project_id, user]).fetchone():
            raise project_not_found()
        _check_limit(db, user)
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
    with connection() as db, db.transaction():
        _check_limit(db, user)
        job = db.execute(
            """update jobs set status = 'waiting', error = null, finished_at = null, tries = 0, created_at = now()
               where id = %s and user_id = %s and status = 'failed' returning id""",
            [job_id, user],
        ).fetchone()
    if not job:
        raise HTTPException(409, "Only a failed request can be tried again.")
    worker.wake()
    return job
