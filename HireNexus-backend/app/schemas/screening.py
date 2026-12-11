
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict


class ScreeningResponse(BaseModel):
    job_id: str
    status: Literal["queued", "processing", "completed", "failed"]
    message: str
    started_at: datetime
    screened_count: int = 0

    model_config = ConfigDict(from_attributes=True)
