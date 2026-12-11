from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict


class CandidateResponse(BaseModel):
    id: str
    resume_id: str
    name: str | None = None
    email: str | None = None
    phone: str | None = None
    skills: list[str] = []
    education: list[str] = []
    experience: list[str] = []

    model_config = ConfigDict(from_attributes=True)


class ActivityItem(BaseModel):
    action: str
    actor: str
    time: datetime


class CandidateDetailResponse(CandidateResponse):
    """Candidate + job + screening result + recruiter decision in one object."""

    job_id: str | None = None
    job_title: str | None = None
    company: str = ""
    file_name: str | None = None
    experience_years: float | None = None

    status: Literal["shortlisted", "rejected", "under_review"] = "under_review"
    notes: str = ""
    activity: list[ActivityItem] = []

    overall_score: float | None = None
    skill_score: float | None = None
    experience_score: float | None = None
    education_score: float | None = None
    semantic_score: float | None = None
    matched_skills: list[str] = []
    missing_skills: list[str] = []
    explanation: str = ""

    uploaded_at: datetime | None = None
    screened_at: datetime | None = None
    decided_at: datetime | None = None
