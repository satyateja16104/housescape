"""Who is asking. Supabase logs people in and signs a token; this checks the token with Supabase's public keys."""
import os
from functools import cache
from typing import Annotated

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

CLOCKS_DIFFER = 30  # seconds; without this, a new login is refused by a server whose clock is a little behind

_bearer = HTTPBearer(auto_error=False)


@cache
def _public_keys(supabase: str) -> jwt.PyJWKClient:
    # Supabase asks not to keep the keys for longer than 10 minutes.
    return jwt.PyJWKClient(f"{supabase}/auth/v1/.well-known/jwks.json", lifespan=600, timeout=10)


def user_id(login: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)]) -> str:
    """The id of the user who is logged in. Anyone else gets an error to show."""
    supabase = (os.getenv("SUPABASE_URL") or "").rstrip("/")
    if not supabase:
        raise HTTPException(503, "Login is not set up yet: add SUPABASE_URL to backend/.env.")
    if not login:
        raise HTTPException(401, "Log in to use this.")
    try:
        key = _public_keys(supabase).get_signing_key_from_jwt(login.credentials)
        claims = jwt.decode(
            login.credentials, key, algorithms=["ES256"], audience="authenticated", issuer=f"{supabase}/auth/v1",
            options={"require": ["exp", "sub"]}, leeway=CLOCKS_DIFFER,
        )
    except jwt.PyJWKClientConnectionError as e:
        raise HTTPException(503, "The login service cannot be reached. Try again in a minute.") from e
    except jwt.PyJWTError as e:
        raise HTTPException(401, "Your login has ended. Log in again.") from e
    return claims["sub"]


UserId = Annotated[str, Depends(user_id)]
