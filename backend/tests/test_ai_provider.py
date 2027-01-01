import pytest
from pydantic import BaseModel

from app import ai_provider, design_agent, edit_agent
from app.flat import SAMPLE

PROPOSAL = design_agent._answer_format(SAMPLE.furnished)


def test_missing_key_gives_a_clear_message(monkeypatch):
    monkeypatch.setenv("AI_PROVIDER", "gemini")
    monkeypatch.setenv("AI_FALLBACK_PROVIDER", "ollama")
    monkeypatch.setenv("GEMINI_API_KEY", "")
    with pytest.raises(ai_provider.AIError, match="GEMINI_API_KEY"):
        ai_provider.generate("s", "p", PROPOSAL)


@pytest.mark.parametrize("status, text, shown", [
    (None, "APITimeoutError: Request timed out.", "too long"),
    (429, "RateLimitError: limit: 20 requests per day on Free Tier", "today"),
    (429, "RateLimitError: limit: 5 requests per minute", "minute"),
    (400, "BadRequestError: API_KEY_INVALID", "API key"),
    (503, "InternalServerError: high demand", "busy"),
    (500, "InternalServerError: oops", "had a problem"),
])
def test_failures_are_explained(status, text, shown):
    assert shown in str(ai_provider._explain(status, text))


class Answer(BaseModel):
    text: str


def use_providers(monkeypatch, first, second):
    monkeypatch.setattr(ai_provider, "PROVIDERS", {"first": first, "second": second})
    for name, value in {
        "AI_PROVIDER": "first", "AI_MODEL": "a", "AI_FALLBACK_PROVIDER": "second", "AI_FALLBACK_MODEL": "b",
    }.items():
        monkeypatch.setenv(name, value)


def fail(status, text):
    def provider(*_):
        raise ai_provider._explain(status, text)
    return provider


def answer(model, *_):
    return f'{{"text": "from {model}"}}'


@pytest.mark.parametrize("status, text", [(429, "20 requests per day"), (429, "per minute"), (503, "high demand"), (None, "APITimeoutError")])
def test_uses_the_backup_at_a_limit_or_when_busy(monkeypatch, status, text):
    use_providers(monkeypatch, fail(status, text), answer)
    assert ai_provider.generate("s", "p", Answer).text == "from b"


def test_does_not_use_the_backup_otherwise(monkeypatch):
    use_providers(monkeypatch, answer, fail(500, ""))
    assert ai_provider.generate("s", "p", Answer).text == "from a"
    use_providers(monkeypatch, fail(400, "API_KEY_INVALID"), answer)  # a wrong key should be seen and fixed
    with pytest.raises(ai_provider.AIError, match="API key"):
        ai_provider.generate("s", "p", Answer)


def test_chat_edits_do_not_use_the_backup(monkeypatch):
    use_providers(monkeypatch, fail(503, "high demand"), answer)
    with pytest.raises(ai_provider.AIError, match="busy"):
        edit_agent._ask_ai("s", "p", Answer)


def test_says_so_when_both_fail(monkeypatch):
    use_providers(monkeypatch, fail(429, "per day"), ai_provider._ollama)
    monkeypatch.setenv("OLLAMA_URL", "http://127.0.0.1:9")
    with pytest.raises(ai_provider.AIError, match="today.*backup.*Start Ollama"):
        ai_provider.generate("s", "p", Answer)
