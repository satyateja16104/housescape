import pytest

from app import ai_provider, design_agent


def test_missing_key_gives_a_clear_message(monkeypatch):
    monkeypatch.setenv("AI_PROVIDER", "gemini")
    monkeypatch.setenv("GEMINI_API_KEY", "")
    with pytest.raises(ai_provider.AIError, match="GEMINI_API_KEY"):
        ai_provider.generate("s", "p", design_agent.Proposal)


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
