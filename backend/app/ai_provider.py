"""The only file that knows about AI providers. AI_PROVIDER and AI_MODEL in backend/.env choose one.
AI_FALLBACK_PROVIDER and AI_FALLBACK_MODEL choose another for when the first is at its limit or busy.
To add a provider, write a function like _gemini and list it in PROVIDERS."""
import base64
import logging
import os
from dataclasses import dataclass
from pathlib import Path

import httpx
from dotenv import load_dotenv
from pydantic import BaseModel, ValidationError

load_dotenv(Path(__file__).resolve().parents[1] / ".env")
log = logging.getLogger(__name__)

TIMEOUT = 40  # seconds per attempt
PICTURE_TIMEOUT = 180  # looking at a picture takes longer; 105 s was seen
ATTEMPTS = 2  # the SDK would otherwise retry 4 times without saying so
LOCAL_TIMEOUT = 600  # a local model on a laptop CPU is slow
LOCAL_CONTEXT = 8192  # tokens for the prompt and the answer; more needs more memory


@dataclass(frozen=True)
class Picture:
    data: bytes
    mime_type: str

    @property
    def text(self) -> str:
        return base64.b64encode(self.data).decode()


class AIError(Exception):
    """A failure with a message that can be shown to the user, and the HTTP status to send."""

    def __init__(self, message: str, status: int = 502, use_fallback: bool = False):
        super().__init__(message)
        self.status = status
        self.use_fallback = use_fallback  # another provider may still be able to answer


def _gemini(model: str, system: str, prompt: str, schema: dict, picture: Picture | None) -> str:
    from google import genai

    key = os.getenv("GEMINI_API_KEY")
    if not key:
        raise AIError("The AI is not set up yet: add GEMINI_API_KEY to backend/.env.", 503)
    timeout = PICTURE_TIMEOUT if picture else TIMEOUT
    client = genai.Client(api_key=key, http_options={"timeout": timeout * 1000, "retry_options": {"attempts": ATTEMPTS}})
    try:
        answer = client.interactions.create(
            model=model,
            system_instruction=system,
            input=[{"type": "image", "data": picture.text, "mime_type": picture.mime_type}, {"type": "text", "text": prompt}] if picture else prompt,
            response_format={"type": "text", "mime_type": "application/json", "schema": schema},
            generation_config={"thinking_level": "low"},
            store=False,  # do not keep the user's text on the server
        )
        if u := answer.usage:  # thinking is paid for as output
            log.info("Tokens: %d in, %d out", u.total_input_tokens or 0, (u.total_output_tokens or 0) + (u.total_thought_tokens or 0))
        return answer.output_text or ""
    except Exception as e:
        log.warning("Gemini request failed: %s", e)
        raise _explain(getattr(e, "status_code", None), f"{type(e).__name__}: {e}") from e


def _explain(status: int | None, text: str) -> AIError:
    if "Timeout" in text:
        return AIError("The AI took too long to answer. Try again.", 504, use_fallback=True)
    if status == 429 and "per day" in text:
        return AIError("The free AI limit for today is used up. Try again tomorrow; you can still edit the room yourself.", 429, use_fallback=True)
    if status == 429:
        return AIError("Too many AI requests at once. Wait a minute and try again.", 429, use_fallback=True)
    if status in (401, 403) or "API_KEY_INVALID" in text:
        return AIError("The AI provider did not accept the API key.", 503)
    if status == 404:
        return AIError("The AI model in AI_MODEL was not found.", 503)
    if status == 503:
        return AIError("The AI service is busy right now. Try again in a few minutes.", 503, use_fallback=True)
    return AIError("The AI service had a problem. Try again.", 502)


def _ollama(model: str, system: str, prompt: str, schema: dict, picture: Picture | None) -> str:
    """A model on this computer. For development: a free web host is too small to run one."""
    url = os.getenv("OLLAMA_URL") or "http://127.0.0.1:11434"
    body = {
        "model": model,
        "messages": [{"role": "system", "content": system}, {"role": "user", "content": prompt, **({"images": [picture.text]} if picture else {})}],
        "format": schema,
        "think": False,
        "stream": False,
        "options": {"num_ctx": LOCAL_CONTEXT, "temperature": 0},
    }
    try:
        r = httpx.post(f"{url}/api/chat", json=body, timeout=LOCAL_TIMEOUT)
        r.raise_for_status()
        return r.json()["message"]["content"]
    except httpx.HTTPStatusError as e:
        log.warning("Ollama request failed: %s", e.response.text)
        raise AIError(f"The local AI could not answer. Check that Ollama has the model {model}.", 503) from e
    except httpx.HTTPError as e:
        log.warning("Ollama request failed: %s", e)
        raise AIError("The local AI is not running. Start Ollama and try again.", 503) from e


PROVIDERS = {"gemini": _gemini, "ollama": _ollama}


def _ask(provider: str, model: str, *question) -> str:
    if provider not in PROVIDERS:
        raise AIError(f"The AI provider must be one of: {', '.join(PROVIDERS)}.", 503)
    return PROVIDERS[provider](model, *question)


def generate[T: BaseModel](system: str, prompt: str, schema: type[T], use_backup: bool = True, picture: Picture | None = None, model: str | None = None) -> T:
    """Ask the chosen AI for an answer in the shape of `schema`. `model` is used instead of AI_MODEL."""
    question = (system, prompt, schema.model_json_schema(), picture)
    try:
        text = _ask(os.getenv("AI_PROVIDER") or "gemini", model or os.getenv("AI_MODEL") or "gemini-3.5-flash-lite", *question)
    except AIError as e:
        provider, model = os.getenv("AI_FALLBACK_PROVIDER"), os.getenv("AI_FALLBACK_MODEL")
        if not (use_backup and e.use_fallback and provider and model):
            raise
        log.warning("Using %s instead", model)
        try:
            text = _ask(provider, model, *question)
        except AIError as second:
            raise AIError(f"{e} The backup did not work either: {second}", e.status) from second
    try:
        return schema.model_validate_json(text)
    except ValidationError as e:
        raise AIError("The AI gave an answer that could not be read. Try again.") from e
