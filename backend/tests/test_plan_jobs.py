"""Uploading a floor plan, with the test project of Supabase and a scripted AI."""
import base64
import io

import pytest
from PIL import Image

import plan_drawing
from app import plan_picture, worker
from app.ai_provider import AIError
from app.database import connection
from app.jobs import read_job
from app.plan_checks import plan_problems
from app.plan_reader import PlanReading
from starter_design import STARTER

PLAN = plan_drawing.load("second")
PICTURE = plan_drawing.draw(PLAN)


def body(picture=PICTURE):
    return {"picture": base64.b64encode(picture).decode()}


def picture(width, height, kind="PNG"):
    file = io.BytesIO()
    Image.new("RGB", (width, height)).save(file, kind)
    return file.getvalue()


@pytest.fixture
def seen(monkeypatch):
    """What the scripted AI got to see. It gives the answer that the real one gave."""
    pictures = []

    def read(data, mime_type):
        pictures.append((data, mime_type))
        return PlanReading.model_validate_json((plan_drawing.FOLDER / "answers" / "second.json").read_text(encoding="utf-8"))
    monkeypatch.setattr(worker, "read_plan", read)
    return pictures


def stored_request(job):
    with connection() as db:
        return db.execute("select request from jobs where id = %s", [job]).fetchone()["request"]


def test_a_picture_becomes_a_plan_and_is_not_kept(users, ask, seen):
    me, _ = users
    job = ask(me, "POST", "/plan", body()).json()["id"]
    assert worker.run_next()
    done = read_job(job, me)
    assert seen == [(PICTURE, "image/png")] and done["status"] == "done"
    assert done["result"]["problems"] == [] == plan_problems(done["result"]["rooms"]) and done["result"]["scale_known"]
    assert stored_request(job) == {}


def test_a_failed_reading_is_not_kept_either(users, ask, monkeypatch):
    me, _ = users

    def busy(*_):
        raise AIError("The AI service is busy right now.")
    monkeypatch.setattr(worker, "read_plan", busy)
    job = ask(me, "POST", "/plan", body()).json()["id"]
    worker.run_next()
    assert read_job(job, me)["error"] == "The AI service is busy right now." and stored_request(job) == {}
    assert ask(me, "POST", f"/jobs/{job}/retry").status_code == 409
    hopeless = ask(me, "POST", "/plan", body()).json()["id"]
    with connection() as db:
        db.execute("update jobs set status = 'running', tries = %s where id = %s", [worker.MAX_TRIES, hopeless])
    worker.requeue()
    assert read_job(hopeless, me)["status"] == "failed" and stored_request(hopeless) == {}


def test_failed_readings_count_too(users, ask, monkeypatch):
    """They have cost a request of the AI model, which allows few a day for everyone."""
    me, other = users

    def too_slow(*_):
        raise AIError("The AI took too long to answer.")
    monkeypatch.setattr(worker, "read_plan", too_slow)
    monkeypatch.setenv("AI_PLANS_PER_USER", "1")
    ask(me, "POST", "/plan", body())
    worker.run_next()
    assert ask(me, "POST", "/plan", body()).status_code == 429
    assert ask(other, "POST", "/plan", body()).status_code == 202


def test_a_worker_stays_free_for_other_requests(users, ask, seen, monkeypatch):
    me, _ = users
    monkeypatch.setattr(worker.design_agent, "design", lambda home, *_, **__: {"ok": True, "design": STARTER})
    plan = ask(me, "POST", "/plan", body()).json()["id"]
    brief = ask(me, "POST", "/design", {"brief": "A calm home", "budget": 800000}).json()["id"]
    assert worker.run_next(plans=False) and not worker.run_next(plans=False)
    assert [read_job(j, me)["status"] for j in (plan, brief)] == ["waiting", "done"]
    assert worker.run_next() and read_job(plan, me)["status"] == "done"


def test_waking_up_reaches_every_worker():
    before = [w._value for w in worker._wakes]
    worker.wake()
    assert [w._value for w in worker._wakes] == [n + 1 for n in before]


def test_plans_have_their_own_limit(users, ask, seen, monkeypatch):
    me, _ = users
    monkeypatch.setenv("AI_PLANS_PER_USER", "1")
    monkeypatch.setenv("AI_LIMIT_PER_USER", "1")
    assert ask(me, "POST", "/plan", body()).status_code == 202
    worker.run_next()
    r = ask(me, "POST", "/plan", body())
    assert r.status_code == 429 and "floor plans" in r.json()["detail"]
    assert ask(me, "POST", "/design", {"brief": "A calm home", "budget": 800000}).status_code == 202


@pytest.mark.parametrize("wrong, text", [
    (b"%PDF-1.7 a plan", "not a JPG"), (PICTURE[:2000], "not a JPG"), (picture(400, 400, "GIF"), "not a JPG"), (picture(200, 900), "too small"), (picture(6100, 400), "too large"),
], ids=["pdf", "cut off", "gif", "small", "large"])
def test_refuses_what_is_not_a_picture_of_a_plan(ask, wrong, text):
    r = ask("anyone", "POST", "/plan", body(wrong))
    assert r.status_code == 400 and text in r.json()["detail"]


def test_refuses_broken_or_huge_requests(ask):
    assert ask("anyone", "POST", "/plan", {"picture": "not base64!"}).status_code == 400
    with pytest.raises(ValueError, match="6 MB"):
        plan_picture.inspect(b"0" * (plan_picture.LARGEST_FILE + 1))


@pytest.mark.parametrize("kind, mime_type", [("JPEG", "image/jpeg"), ("WEBP", "image/webp")])
def test_knows_the_shape_of_a_picture(kind, mime_type):
    assert plan_picture.inspect(picture(800, 400, kind)) == {"mime_type": mime_type, "shape": 0.5}
