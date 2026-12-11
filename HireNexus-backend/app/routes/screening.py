from datetime import datetime, timezone
from pathlib import Path

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException

from app.database import get_database
from app.routes.auth import get_current_recruiter
from app.schemas.screening import ScreeningResponse
from app.services.candidate_extractor import save_candidate_from_extraction
from app.services.screening_engine import extract_candidate_data, score_candidate


router = APIRouter(prefix="/jobs", tags=["Screening"])


@router.post(
    "/{job_id}/screen",
    response_model=ScreeningResponse,
)
async def start_screening(
    job_id: str,
    recruiter: dict = Depends(get_current_recruiter),
):
    """Extract, score and rank every readable resume uploaded for a job.

    Safe to call repeatedly: candidates are created once per resume and
    scores are refreshed, so editing the job and re-screening is supported.
    """
    if not ObjectId.is_valid(job_id):
        raise HTTPException(
            status_code=400,
            detail="Invalid job ID.",
        )

    db = get_database()
    recruiter_id = str(recruiter["_id"])

    job = await db.jobs.find_one({
        "_id": ObjectId(job_id),
        "recruiter_id": recruiter_id,
    })

    if job is None:
        raise HTTPException(
            status_code=404,
            detail="Job not found.",
        )

    resumes = await db.resumes.find({
        "job_id": job_id,
        "recruiter_id": recruiter_id,
        "extraction_status": "completed",
    }).to_list(length=None)

    if not resumes:
        raise HTTPException(
            status_code=400,
            detail="No successfully extracted resumes are available for screening.",
        )

    started_at = datetime.now(timezone.utc)

    await db.jobs.update_one(
        {"_id": ObjectId(job_id), "recruiter_id": recruiter_id},
        {"$set": {"screening_status": "processing", "screening_started_at": started_at}},
    )

    job_skills = job.get("required_skills", []) + job.get("preferred_skills", [])
    screened = 0

    try:
        for resume in resumes:
            text = resume.get("extracted_text", "")

            extracted = extract_candidate_data(
                text,
                fallback_name=Path(resume.get("original_filename", "")).name,
                job_skills=job_skills,
            )

            await db.resumes.update_one(
                {"_id": resume["_id"]},
                {"$set": {"candidate_data": extracted}},
            )

            candidate = await save_candidate_from_extraction(db, resume, extracted)

            await db.candidates.update_one(
                {"_id": candidate["_id"]},
                {"$set": {
                    "job_id": job_id,
                    "experience_years": extracted.get("experience_years"),
                }},
            )

            # Score from the stored candidate so recruiter-visible data and
            # the score always agree.
            scored = score_candidate(
                {**extracted, "experience_years": extracted.get("experience_years")},
                text,
                job,
            )

            await db.screening_results.update_one(
                {"job_id": job_id, "candidate_id": str(candidate["_id"])},
                {
                    "$set": {**scored, "created_at": datetime.now(timezone.utc)},
                },
                upsert=True,
            )

            screened += 1

    except Exception:
        await db.jobs.update_one(
            {"_id": ObjectId(job_id), "recruiter_id": recruiter_id},
            {"$set": {"screening_status": "failed"}},
        )
        raise HTTPException(
            status_code=500,
            detail="Screening failed while processing resumes.",
        )

    await db.jobs.update_one(
        {"_id": ObjectId(job_id), "recruiter_id": recruiter_id},
        {"$set": {"screening_status": "completed"}},
    )

    return ScreeningResponse(
        job_id=job_id,
        status="completed",
        message=f"Screened {screened} resume{'s' if screened != 1 else ''} against '{job['title']}'.",
        started_at=started_at,
        screened_count=screened,
    )
