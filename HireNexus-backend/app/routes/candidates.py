from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException

from app.database import get_database
from app.routes.auth import get_current_recruiter
from app.schemas.candidates import CandidateDetailResponse, CandidateResponse
from app.services.candidate_extractor import save_candidate_from_extraction
from app.services.candidate_view import build_candidate_details


router = APIRouter(prefix="/candidates", tags=["Candidates"])


@router.get("", response_model=list[CandidateDetailResponse])
async def list_candidates(
    job_id: str | None = None,
    recruiter: dict = Depends(get_current_recruiter),
):
    """All screened candidates for the recruiter, best match first.

    Pass ``job_id`` to limit the list to a single job.
    """
    if job_id is not None and not ObjectId.is_valid(job_id):
        raise HTTPException(
            status_code=400,
            detail="Invalid job ID.",
        )

    db = get_database()
    recruiter_id = str(recruiter["_id"])

    resume_filter = {"recruiter_id": recruiter_id}
    if job_id is not None:
        resume_filter["job_id"] = job_id

    resumes = await db.resumes.find(resume_filter).to_list(length=None)
    resumes_by_id = {str(r["_id"]): r for r in resumes}

    if not resumes_by_id:
        return []

    candidates = await db.candidates.find({
        "resume_id": {"$in": list(resumes_by_id)},
    }).to_list(length=None)

    return await build_candidate_details(
        db, recruiter_id, candidates, resumes_by_id
    )


@router.get("/{candidate_id}", response_model=CandidateDetailResponse)
async def get_candidate(
    candidate_id: str,
    recruiter: dict = Depends(get_current_recruiter),
):
    if not ObjectId.is_valid(candidate_id):
        raise HTTPException(
            status_code=400,
            detail="Invalid candidate ID.",
        )

    db = get_database()
    recruiter_id = str(recruiter["_id"])

    candidate = await db.candidates.find_one({
        "_id": ObjectId(candidate_id),
    })

    if candidate is None or not ObjectId.is_valid(str(candidate.get("resume_id"))):
        raise HTTPException(
            status_code=404,
            detail="Candidate not found.",
        )

    resume = await db.resumes.find_one({
        "_id": ObjectId(candidate["resume_id"]),
        "recruiter_id": recruiter_id,
    })

    if resume is None:
        raise HTTPException(
            status_code=404,
            detail="Candidate not found.",
        )

    details = await build_candidate_details(
        db,
        recruiter_id,
        [candidate],
        {str(resume["_id"]): resume},
    )

    return details[0]


@router.post(
    "/extract/{resume_id}",
    response_model=CandidateResponse,
    status_code=201,
)
async def create_candidate_from_extraction(
    resume_id: str,
    recruiter: dict = Depends(get_current_recruiter),
):
    if not ObjectId.is_valid(resume_id):
        raise HTTPException(
            status_code=400,
            detail="Invalid resume ID.",
        )

    db = get_database()

    resume = await db.resumes.find_one({
        "_id": ObjectId(resume_id),
        "recruiter_id": str(recruiter["_id"]),
    })

    if resume is None:
        raise HTTPException(
            status_code=404,
            detail="Resume not found.",
        )

    extracted_data = resume.get("candidate_data")

    if not extracted_data:
        raise HTTPException(
            status_code=400,
            detail="Structured candidate data is not available yet.",
        )

    candidate = await save_candidate_from_extraction(
        db,
        resume,
        extracted_data,
    )

    return CandidateResponse(
        id=str(candidate["_id"]),
        resume_id=candidate["resume_id"],
        name=candidate.get("name"),
        email=candidate.get("email"),
        phone=candidate.get("phone"),
        skills=candidate.get("skills", []),
        education=candidate.get("education", []),
        experience=candidate.get("experience", []),
    )
