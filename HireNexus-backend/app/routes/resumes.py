
import os
from datetime import datetime, timezone
from pathlib import Path

from bson import ObjectId
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status

from app.database import get_database
from app.routes.auth import get_current_recruiter
from app.schemas.resumes import ResumeResponse
from app.services.resume_parser import extract_resume_text


router = APIRouter(prefix="/jobs", tags=["Resumes"])

UPLOAD_DIR = Path("uploads/resumes")
ALLOWED_EXTENSIONS = {".pdf", ".docx"}
MAX_FILE_SIZE = 5 * 1024 * 1024


@router.post(
    "/{job_id}/resumes",
    response_model=ResumeResponse,
    status_code=status.HTTP_201_CREATED,
)
async def upload_resume(
    job_id: str,
    file: UploadFile = File(...),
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

    extension = Path(file.filename or "").suffix.lower()

    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Only PDF and DOCX files are allowed.",
        )

    file_content = await file.read()

    if not file_content:
        raise HTTPException(
            status_code=400,
            detail="Uploaded file is empty.",
        )

    if len(file_content) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=400,
            detail="File size must not exceed 5 MB.",
        )

    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

    stored_filename = f"{ObjectId()}{extension}"
    file_path = UPLOAD_DIR / stored_filename

    try:
        with open(file_path, "wb") as buffer:
            buffer.write(file_content)

        extracted_text = ""
        extraction_status = "failed"
        extraction_error = None

        try:
            extracted_text = extract_resume_text(str(file_path))
            extraction_status = "completed"

        except ValueError as error:
            extraction_error = str(error)

        resume_data = {
            "job_id": job_id,
            "recruiter_id": str(recruiter["_id"]),
            "original_filename": os.path.basename(file.filename or ""),
            "stored_path": str(file_path),
            "file_type": extension.lstrip("."),
            "upload_status": "uploaded",
            "extracted_text": extracted_text,
            "extraction_status": extraction_status,
            "extraction_error": extraction_error,
            "uploaded_at": datetime.now(timezone.utc),
        }

        result = await db.resumes.insert_one(resume_data)

    except Exception:
        if file_path.exists():
            file_path.unlink()

        raise HTTPException(
            status_code=500,
            detail="Resume upload failed.",
        )

    return ResumeResponse(
        id=str(result.inserted_id),
        **{
            key: value
            for key, value in resume_data.items()
            if key not in (
                "stored_path",
                "extracted_text",
                "extraction_error",
            )
        },
    )


@router.get(
    "/{job_id}/resumes",
    response_model=list[ResumeResponse],
)
async def get_job_resumes(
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

    resumes = await db.resumes.find({
        "job_id": job_id,
        "recruiter_id": str(recruiter["_id"]),
    }).sort("uploaded_at", -1).to_list(length=None)

    return [
        ResumeResponse(
            id=str(resume["_id"]),
            **{
                key: value
                for key, value in resume.items()
                if key not in (
                    "_id",
                    "stored_path",
                    "extracted_text",
                    "extraction_error",
                )
            }
        )
        for resume in resumes
    ]
