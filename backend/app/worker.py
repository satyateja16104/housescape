"""Does the waiting jobs, in threads of this service. A job belongs to the worker that last raised its `tries`."""
import logging
import os
import threading
import time
from textwrap import shorten

import psycopg
from fastapi import HTTPException
from psycopg.types.json import Jsonb

from . import design_agent, edit_agent
from .ai_provider import AIError
from .catalogue import flat_price, inr
from .database import connection
from .projects import NewVersion, add_project, save_version

WORKERS = 2  # most of the time they wait for the AI
MAX_TRIES = 3  # a job that stops the service every time must not come back forever
CHECK_EVERY = 60  # seconds, in case a wake-up was missed
FINISH_TRIES, FINISH_PAUSE = 10, 6  # tries, and seconds between them

log = logging.getLogger(__name__)
_work = threading.Semaphore(0)


def wake() -> None:
    _work.release()


def start() -> None:
    if not os.getenv("DATABASE_URL"):
        return
    for _ in range(WORKERS):
        threading.Thread(target=_run_forever, daemon=True).start()


def requeue() -> None:
    """After a restart: jobs that were running then go back in the queue."""
    with connection() as db:
        db.execute(
            """update jobs set status = case when tries < %s then 'waiting' else 'failed' end,
                 error = case when tries < %s then null else 'This request could not be finished. Try again.' end
               where status = 'running'""",
            [MAX_TRIES, MAX_TRIES],
        )


_requeued = threading.Lock()


def _run_forever() -> None:
    while True:
        try:
            if _requeued.acquire(blocking=False):  # stays locked: once per start of the service
                try:
                    requeue()
                except Exception:
                    _requeued.release()
                    raise
            while run_next():
                pass
        except Exception:
            log.exception("The worker had a problem")  # the database may be away; try again later
        _work.acquire(timeout=CHECK_EVERY)


def run_next() -> bool:
    """Does the oldest waiting job. False if there is none."""
    with connection() as db:
        job = db.execute(
            """update jobs set status = 'running', step = null, tries = tries + 1 where id = (
                 select id from jobs where status = 'waiting' order by created_at limit 1 for update skip locked)
               returning id, user_id, project_id, kind, request, tries"""
        ).fetchone()
    if not job:
        return False

    def report(step: str) -> None:
        try:
            with connection() as db:
                db.execute("update jobs set step = %s where id = %s and tries = %s", [step, job["id"], job["tries"]])
        except psycopg.OperationalError:
            log.warning("Could not save the progress of job %s", job["id"])  # only for show

    try:
        r = job["request"]
        if job["kind"] == "brief":
            result = design_agent.design(r["brief"], r["budget"], r["city"], report=report)
        else:
            result = edit_agent.edit(r["request"], r["items"], r["finishes"], r["room"], r["budget"], r["city"], report=report)
    except AIError as e:
        _finish(job, "failed", error=str(e))
    except Exception:
        log.exception("Job %s failed", job["id"])
        _finish(job, "failed", error="Something went wrong. Try again.")
    else:
        _finish(job, "done", result)
    return True


def _finish(job: dict, status: str, result: dict | None = None, error: str | None = None) -> None:
    """Waits for the database if it is away: the answer of the AI should not be lost."""
    for _ in range(FINISH_TRIES - 1):
        try:
            return _write(job, status, result, error)
        except psycopg.OperationalError:
            log.warning("Job %s is done, but the database is away", job["id"])
            time.sleep(FINISH_PAUSE)
    _write(job, status, result, error)


def _write(job: dict, status: str, result: dict | None, error: str | None) -> None:
    with connection() as db, db.transaction():
        # Another worker may have it by now, or the user may be deleted.
        mine = db.execute(
            "select project_id from jobs where id = %s and status = 'running' and tries = %s for update", [job["id"], job["tries"]]
        ).fetchone()
        if not mine:
            return
        job |= mine  # the project may have been deleted since
        if result and job["kind"] == "brief":
            result = result | _save(db, job, result["design"])
        db.execute(
            "update jobs set status = %s, step = null, result = %s, error = %s, finished_at = now() where id = %s",
            [status, result and Jsonb(result), error, job["id"]],
        )


def _save(db: psycopg.Connection, job: dict, design: dict) -> dict:
    """A finished brief becomes a version of its project, or a new project."""
    r = job["request"]
    label = f"{shorten(r['brief'], 80, placeholder='…')}, {inr(flat_price(design['items'], r['city']))}"
    version = NewVersion(design=design, budget=r["budget"], city=r["city"], label=label)
    try:
        if job["project_id"]:
            project = save_version(db, job["project_id"], job["user_id"], version)
        else:
            project = add_project(db, job["user_id"], shorten(r["brief"], 50, placeholder="…"), version)
        return {"project": project, "not_saved": None}
    except HTTPException as e:  # too many projects or versions
        return {"project": None, "not_saved": e.detail}
