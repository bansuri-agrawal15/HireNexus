from datetime import datetime
from pydantic import BaseModel, ConfigDict


class ScreeningResultResponse(BaseModel):
    id: str
    job_id: str
    candidate_id: str
    skill_score: float
    experience_score: float
    semantic_score: float
    education_score: float
    overall_score: float
    matched_skills: list[str]
    missing_skills: list[str]
    explanation: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)