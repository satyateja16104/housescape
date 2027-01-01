"""Briefs and chat edits as jobs, with the test project of Supabase and a scripted AI."""
import json
import threading
from concurrent.futures import ThreadPoolExecutor

import psycopg
import pytest

from app import design_agent, edit_agent, jobs, projects, worker
from app.ai_provider import AIError
from app.database import connection
from second_flat import EMPTY_SECOND, SECOND
from starter_design import STARTER

BRIEF = {"brief": "A warm home for two people who love books and need a lot of room for them", "budget": 800000, "city": "Pune"}
EDIT = {**STARTER, "request": "a cheaper sofa", "room": "living", "budget": 800000, "city": "Pune"}


@pytest.fixture(autouse=True)
def scripted_ai(monkeypatch):
    """A scripted AI, and no waiting."""
    monkeypatch.setattr(design_agent, "design", lambda *_, **__: {"ok": True, "design": STARTER})
    monkeypatch.setattr(edit_agent, "edit", lambda home, request, items, *_, **__: {"ok": True, "reply": request, "items": len(items)})
    monkeypatch.setattr(worker, "FINISH_PAUSE", 0)


def fail(monkeypatch, error):
    def broken(*_, **__):
        raise error
    monkeypatch.setattr(design_agent, "design", broken)


def add(ask, user, path="/design", body=BRIEF):
    r = ask(user, "POST", path, body)
    assert r.status_code == 202, r.json()
    return r.json()["id"]


def read(user, job):
    return jobs.read_job(job, user)


def test_a_brief_is_saved_as_a_new_project(users, ask):
    me, other = users
    job = add(ask, me)
    assert read(me, job) == {"status": "waiting", "step": None, "result": None, "error": None}
    assert worker.run_next() and not worker.run_next()
    done = read(me, job)
    assert done["status"] == "done" and done["result"]["design"] == STARTER
    [project] = ask(me, "GET", "/projects").json()
    assert done["result"]["project"] == {"id": project["id"], "name": "A warm home for two people who love books and…"}
    assert project["versions"][0]["label"].endswith("₹7,38,000")
    assert ask(other, "GET", f"/jobs/{job}/events").status_code == 404


def test_a_brief_for_a_home_is_saved_under_it(users, ask, monkeypatch):
    me, _ = users
    home = ask(me, "POST", "/homes", {"name": "Our flat", "rooms": SECOND.plan}).json()["id"]
    monkeypatch.setattr(design_agent, "design", lambda home, *_, **__: {"ok": True, "design": {**EMPTY_SECOND, "rooms": home.plan}})
    add(ask, me, body={**BRIEF, "rooms": SECOND.plan})
    assert worker.run_next()
    assert [p["home_id"] for p in ask(me, "GET", "/projects").json()] == [home]


def test_a_brief_in_an_open_project_adds_a_version(users, ask, monkeypatch):
    me, other = users
    project = ask(me, "POST", "/projects", {"name": "Home", "design": STARTER, "budget": 1, "city": "", "label": "First"}).json()["id"]
    assert ask(other, "POST", "/design", {**BRIEF, "project_id": project}).status_code == 404
    add(ask, me, body={**BRIEF, "project_id": project})
    worker.run_next()
    assert len(ask(me, "GET", "/projects").json()[0]["versions"]) == 2
    # a full project does not lose the design
    monkeypatch.setattr(projects, "MAX_VERSIONS", 2)
    job = add(ask, me, body={**BRIEF, "project_id": project})
    worker.run_next()
    result = read(me, job)["result"]
    assert result["design"] == STARTER and result["project"] is None and "2 versions" in result["not_saved"]


def test_progress_is_sent_as_it_happens(users, ask, monkeypatch):
    me, _ = users
    monkeypatch.setattr(jobs, "LOOK_EVERY", 0.02)
    monkeypatch.setattr(jobs, "SILENCE", 0.1)
    job, seen, sent = add(ask, me), [], threading.Semaphore(0)

    def slow(*_, report):
        for step in ("choosing", "placing", "checking"):
            report(step)
            assert sent.acquire(timeout=10)  # until the page has it
        return {"ok": True, "design": STARTER}
    monkeypatch.setattr(design_agent, "design", slow)
    look = jobs.read_job

    def look_and_tell(*args):  # the next step starts once this one was read
        now = look(*args)
        if now["step"] and now["step"] not in seen:
            seen.append(now["step"])
            threading.Timer(0.3, sent.release).start()
        return now
    monkeypatch.setattr(jobs, "read_job", look_and_tell)
    with ThreadPoolExecutor(1) as pool:
        working = pool.submit(worker.run_next)
        r = ask(me, "GET", f"/jobs/{job}/events")
        assert working.result()
    events = [json.loads(line[6:]) for line in r.text.splitlines() if line.startswith("data: ")]
    assert r.headers["content-type"].startswith("text/event-stream") and ": still here" in r.text
    assert [e["step"] for e in events if e["step"]] == ["choosing", "placing", "checking"]
    assert events[-1]["status"] == "done" and events[-1]["result"]["design"] == STARTER
    # opening it again later gives the result at once
    assert ask(me, "GET", f"/jobs/{job}/events").text.count("data: ") == 1


def test_a_brief_is_for_the_flat_that_was_sent(users, ask, monkeypatch):
    me, _ = users
    homes = []
    monkeypatch.setattr(design_agent, "design", lambda home, *_, **__: homes.append(home.plan) or {"ok": True, "design": STARTER})
    for body in (BRIEF, {**BRIEF, "rooms": SECOND.plan}):
        add(ask, me, body=body)
        worker.run_next()
    assert homes == [STARTER["rooms"], SECOND.plan]


def test_a_chat_edit_is_not_saved(users, ask):
    me, _ = users
    job = add(ask, me, "/edit", EDIT)
    worker.run_next()
    assert read(me, job)["result"] == {"ok": True, "reply": "a cheaper sofa", "items": len(STARTER["items"])}
    assert ask(me, "GET", "/projects").json() == []


def test_a_failed_job_can_be_tried_again(users, ask, monkeypatch):
    me, other = users
    job = add(ask, me)
    fail(monkeypatch, AIError("The AI service is busy right now."))
    worker.run_next()
    assert read(me, job) == {"status": "failed", "step": None, "result": None, "error": "The AI service is busy right now."}
    assert ask(other, "POST", f"/jobs/{job}/retry").status_code == 409
    assert ask(me, "POST", f"/jobs/{job}/retry").status_code == 202
    fail(monkeypatch, KeyError("a bug"))
    worker.run_next()
    assert read(me, job)["error"] == "Something went wrong. Try again."  # no details
    monkeypatch.setattr(design_agent, "design", lambda *_, **__: {"ok": True, "design": STARTER})
    ask(me, "POST", f"/jobs/{job}/retry")
    worker.run_next()
    assert read(me, job)["status"] == "done"
    assert ask(me, "POST", f"/jobs/{job}/retry").status_code == 409


def test_daily_limit(users, ask, monkeypatch):
    me, other = users
    monkeypatch.setenv("AI_LIMIT_PER_USER", "2")
    first = add(ask, me)
    fail(monkeypatch, AIError("Busy"))
    worker.run_next()  # failed, so it does not count
    add(ask, me)
    project = ask(me, "POST", "/projects", {"name": "Home", "design": STARTER, "budget": 1, "city": "", "label": "First"}).json()["id"]
    add(ask, me, body={**BRIEF, "project_id": project})
    ask(me, "DELETE", f"/projects/{project}")  # does not give the request back
    r = ask(me, "POST", "/edit", EDIT)
    assert r.status_code == 429 and "your 2 AI requests" in r.json()["detail"]
    assert ask(me, "POST", f"/jobs/{first}/retry").status_code == 429
    add(ask, other)
    with connection() as db:  # others may use the test project too
        everyone = db.execute(
            "select count(*) as n from jobs where status <> 'failed' and created_at >= date_trunc('day', now(), 'Asia/Kolkata')"
        ).fetchone()["n"]
    monkeypatch.setenv("AI_LIMIT_TOTAL", str(everyone))
    assert "All AI requests" in ask(other, "POST", "/design", BRIEF).json()["detail"]
    with connection() as db:  # yesterday does not count
        db.execute("update jobs set created_at = now() - interval '1 day' where user_id = %s", [me])
    add(ask, me)


def test_two_requests_at_once_cannot_share_the_last_place(users, monkeypatch):
    me, _ = users
    monkeypatch.setenv("AI_LIMIT_PER_USER", "1")

    def one(_):
        try:
            return bool(jobs._add(me, "brief", BRIEF))
        except Exception as e:
            return e.status_code
    with ThreadPoolExecutor(4) as pool:
        assert sorted(pool.map(one, range(4))) == [True, 429, 429, 429]


def test_a_restart_puts_running_jobs_back(users, ask):
    me, _ = users
    lost, hopeless = add(ask, me), add(ask, me)
    with connection() as db:
        db.execute("update jobs set status = 'running', tries = 1 where id = %s", [lost])
        db.execute("update jobs set status = 'running', tries = %s where id = %s", [worker.MAX_TRIES, hopeless])
    worker.requeue()
    assert [read(me, j)["status"] for j in (lost, hopeless)] == ["waiting", "failed"]


def test_a_job_that_was_taken_over_is_not_finished_twice(users, ask, monkeypatch):
    me, _ = users
    job = add(ask, me)

    def restarted_meanwhile(*_, **__):
        monkeypatch.setattr(design_agent, "design", lambda *_, **__: {"ok": True, "design": STARTER})
        worker.requeue()
        assert worker.run_next()
        return {"ok": False, "design": STARTER}
    monkeypatch.setattr(design_agent, "design", restarted_meanwhile)
    worker.run_next()
    assert read(me, job)["result"]["ok"] is True
    assert len(ask(me, "GET", "/projects").json()) == 1


def test_waits_for_the_database_to_save_an_answer(users, ask, monkeypatch):
    me, _ = users
    job = add(ask, me)
    write, calls = worker._write, []

    def away_at_first(*args):
        calls.append(1)
        if len(calls) < 3:
            raise psycopg.OperationalError("away")
        write(*args)
    monkeypatch.setattr(worker, "_write", away_at_first)
    worker.run_next()
    assert read(me, job)["status"] == "done"


@pytest.mark.parametrize("path, body", [
    ("/design", {**BRIEF, "brief": ""}), ("/edit", {**EDIT, "room": "garage"}), ("/edit", {**EDIT, "room": "bathroom1"}), ("/design", {**BRIEF, "rooms": []}), ("/edit", {**EDIT, "request": ""}),
    ("/edit", {**EDIT, "items": [{**STARTER["items"][0], "type": "piano"}]}),
])
def test_refuses_wrong_requests(ask, path, body):
    assert ask("anyone", "POST", path, body).status_code == 422
