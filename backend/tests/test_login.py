"""The login check, with keys made here instead of Supabase's."""
import time
from types import SimpleNamespace

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient

from app import jobs, login
from app.main import app

SUPABASE = "https://example.supabase.co"
KEY, OTHER_KEY = ec.generate_private_key(ec.SECP256R1()), ec.generate_private_key(ec.SECP256R1())


def token(key=KEY, algorithm="ES256", **changes):
    claims = {"sub": "user-1", "aud": "authenticated", "iss": f"{SUPABASE}/auth/v1", "exp": time.time() + 60, **changes}
    return jwt.encode({k: v for k, v in claims.items() if v is not None}, key, algorithm, headers={"kid": "k1"})


@pytest.fixture
def ask(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", SUPABASE)
    keys = SimpleNamespace(get_signing_key_from_jwt=lambda t: jwt.get_unverified_header(t) and KEY.public_key())
    monkeypatch.setattr(login, "_public_keys", lambda _: keys)
    monkeypatch.setattr(jobs, "_add", lambda user, *_: {"id": user})

    def post(sent=None):
        headers = {"Authorization": f"Bearer {sent}"} if sent else {}
        return TestClient(app).post("/api/design", json={"brief": "a sofa", "budget": 100000}, headers=headers)
    return post


def test_lets_a_logged_in_user_in(ask):
    r = ask(token())
    assert (r.status_code, r.json()) == (202, {"id": "user-1"})


def test_lets_a_new_login_in_when_the_clocks_differ(ask):
    assert ask(token(iat=time.time() + 5)).status_code == 202


@pytest.mark.parametrize("sent", [
    None, "nonsense",
    token(OTHER_KEY),
    token(exp=time.time() - 60),
    token(exp=None),
    token(iat=time.time() + 600),
    token(sub=None),
    token(aud="anon"),
    token(iss="https://other.supabase.co/auth/v1"),
    token("a-secret-that-is-long-enough-for-hs256", "HS256"),
    token(None, "none"),
], ids=["missing", "nonsense", "forged", "expired", "no end", "far in the future", "no user", "audience", "other project", "other algorithm", "unsigned"])
def test_keeps_everyone_else_out(ask, sent):
    r = ask(sent)
    assert r.status_code == 401 and "og in" in r.json()["detail"]


def test_says_when_login_is_not_available(ask, monkeypatch):
    def unreachable(_):
        raise jwt.PyJWKClientConnectionError("no network")
    monkeypatch.setattr(login, "_public_keys", lambda _: SimpleNamespace(get_signing_key_from_jwt=unreachable))
    assert ask(token()).status_code == 503
    monkeypatch.setenv("SUPABASE_URL", "")
    assert ask(token()).status_code == 503
