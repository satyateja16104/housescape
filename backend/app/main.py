from contextlib import asynccontextmanager

import psycopg
from fastapi import FastAPI, Request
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


@app.exception_handler(psycopg.OperationalError)
def database_is_away(_: Request, e: psycopg.OperationalError):
    return JSONResponse({"detail": "The database cannot be reached right now. Your design is still in this browser."}, 503)
