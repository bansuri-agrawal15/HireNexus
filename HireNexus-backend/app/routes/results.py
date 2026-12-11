from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException

from app.database import get_database
from app.routes.auth import get_current_recruiter
from app.schemas.results import ScreeningResultResponse


router = APIRouter(prefix="/jobs", tags=["Screening Results"])


@router.get(
    "/{job_id}/results",
    response_model=list[ScreeningResultResponse],
)
async def get_screening_results(
    job_id: str,
    recruiter: dict = Depends(get_current_recruiter),
):
    if not ObjectId.is_valid(job_id):
        raise HTTPException(
            status_code=400,
            detail="Invalid job ID.",
        )

    db = get_database()

    job = await db.jobs.find_one({
        "_id": ObjectId(job_id),
        "recruiter_id": str(recruiter["_id"]),
    })

    if job is None:
        raise HTTPException(
            status_code=404,
            detail="Job not found.",
        )

    results = await db.screening_results.find({
        "job_id": job_id,
    }).sort("overall_score", -1).to_list(length=None)

    return [
        ScreeningResultResponse(
            id=str(result["_id"]),
            **{
                key: value
                for key, value in result.items()
                if key != "_id"
            }
        )
        for result in results
    ]