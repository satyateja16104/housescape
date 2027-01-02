import os
from contextlib import asynccontextmanager

import psycopg
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from . import homes, jobs, projects, sharing, worker


@asynccontextmanager
async def lifespan(_: FastAPI):
    worker.start()
    yield


app = FastAPI(title="Housescape", lifespan=lifespan)
app.include_router(homes.router)
app.include_router(projects.router)
app.include_router(sharing.router)
app.include_router(jobs.router)


def allow_pages(app: FastAPI, pages: str) -> None:
    """Lets these pages use the API when they have another address than the API. Separated by commas."""
    if origins := [p.strip().rstrip("/") for p in pages.split(",") if p.strip()]:
        app.add_middleware(
            CORSMiddleware, allow_origins=origins, allow_methods=["GET", "POST", "PUT", "DELETE"], allow_headers=["Authorization", "Content-Type"],
        )


allow_pages(app, os.getenv("PAGE_URLS") or "")


@app.get("/api/health")
def is_awake():
    """The page asks this to wake up a free host that is asleep."""
    return {"ok": True}


@app.exception_handler(psycopg.OperationalError)
def database_is_away(_: Request, e: psycopg.OperationalError):
    return JSONResponse({"detail": "The database cannot be reached right now. Your design is still in this browser."}, 503)
