from datetime import datetime
from pydantic import BaseModel, ConfigDict


class ResumeResponse(BaseModel):
    id: str
    job_id: str
    recruiter_id: str
    original_filename: str
    file_type: str
    upload_status: str
    extraction_status: str | None = None
    uploaded_at: datetime

    model_config = ConfigDict(from_attributes=True)