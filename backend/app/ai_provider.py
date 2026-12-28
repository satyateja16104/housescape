"""The only file that knows about AI providers. AI_PROVIDER and AI_MODEL in backend/.env choose one.
To add a provider, write a function like _gemini and list it in PROVIDERS."""
import logging
import os
from pathlib import Path

from dotenv import load_dotenv
from pydantic import BaseModel, ValidationError

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

log = logging.getLogger(__name__)

TIMEOUT = 40  # seconds per attempt
ATTEMPTS = 2  # the SDK would otherwise retry 4 times without saying so


class AIError(Exception):
    """A failure with a message that can be shown to the user, and the HTTP status to send."""

    def __init__(self, message: str, status: int = 502):
        super().__init__(message)
        self.status = status


def _gemini(system: str, prompt: str, schema: dict) -> str:
    from google import genai

    key = os.getenv("GEMINI_API_KEY")
    if not key:
        raise AIError("The AI is not set up yet: add GEMINI_API_KEY to backend/.env.", 503)
    client = genai.Client(api_key=key, http_options={"timeout": TIMEOUT * 1000, "retry_options": {"attempts": ATTEMPTS}})
    try:
        answer = client.interactions.create(
            model=os.getenv("AI_MODEL") or "gemini-3.5-flash-lite",
            system_instruction=system,
            input=prompt,
            response_format={"type": "text", "mime_type": "application/json", "schema": schema},
            generation_config={"thinking_level": "low"},
            store=False,  # do not keep the user's text on the server
        )
        return answer.output_text or ""
    except Exception as e:
        log.warning("Gemini request failed: %s", e)
        raise _explain(getattr(e, "status_code", None), f"{type(e).__name__}: {e}") from e


def _explain(status: int | None, text: str) -> AIError:
    if "Timeout" in text:
        return AIError("The AI took too long to answer. Try again.", 504)
    if status == 429 and "per day" in text:
        return AIError("The free AI limit for today is used up. Try again tomorrow; you can still edit the room yourself.", 429)
    if status == 429:
        return AIError("Too many AI requests at once. Wait a minute and try again.", 429)
    if status in (401, 403) or "API_KEY_INVALID" in text:
        return AIError("The AI provider did not accept the API key.", 503)
    if status == 404:
        return AIError("The AI model in AI_MODEL was not found.", 503)
    if status == 503:
        return AIError("The AI service is busy right now. Try again in a few minutes.", 503)
    return AIError("The AI service had a problem. Try again.", 502)


PROVIDERS = {"gemini": _gemini}


def generate[T: BaseModel](system: str, prompt: str, schema: type[T]) -> T:
    """Ask the chosen AI for an answer in the shape of `schema`."""
    provider = PROVIDERS.get(os.getenv("AI_PROVIDER") or "gemini")
    if not provider:
        raise AIError(f"AI_PROVIDER must be one of: {', '.join(PROVIDERS)}.", 503)
    text = provider(system, prompt, schema.model_json_schema())
    try:
        return schema.model_validate_json(text)
    except ValidationError as e:
        raise AIError("The AI gave an answer that could not be read. Try again.") from e
