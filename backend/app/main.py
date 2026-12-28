from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from . import ai_provider, design_agent

app = FastAPI(title="Housescape")


class DesignRequest(BaseModel):
    brief: str = Field(min_length=3, max_length=1000)
    budget: int = Field(ge=0, le=100_000_000)
    city: str = Field(default="", max_length=60)


@app.post("/api/design")
def make_design(r: DesignRequest):
    try:
        return design_agent.design(r.brief, r.budget, r.city)
    except ai_provider.AIError as e:
        raise HTTPException(e.status, str(e))
