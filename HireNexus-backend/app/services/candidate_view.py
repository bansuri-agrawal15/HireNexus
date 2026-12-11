"""Joins candidate, resume, job, screening result and decision into one view."""

from bson import ObjectId

from app.schemas.candidates import ActivityItem, CandidateDetailResponse


def _object_ids(values) -> list[ObjectId]:
    return [ObjectId(v) for v in set(values) if v and ObjectId.is_valid(str(v))]


async def build_candidate_details(
    db,
    recruiter_id: str,
    candidates: list[dict],
    resumes_by_id: dict[str, dict],
) -> list[CandidateDetailResponse]:
    """Build detail objects for candidates whose resumes the recruiter owns."""
    candidates = [c for c in candidates if str(c.get("resume_id")) in resumes_by_id]
    if not candidates:
        return []

    candidate_ids = [str(c["_id"]) for c in candidates]

    job_ids = {r.get("job_id") for r in resumes_by_id.values()}
    jobs = await db.jobs.find(
        {"_id": {"$in": _object_ids(job_ids)}, "recruiter_id": recruiter_id}
    ).to_list(length=None)
    jobs_by_id = {str(j["_id"]): j for j in jobs}

    results = await db.screening_results.find(
        {"candidate_id": {"$in": candidate_ids}}
    ).to_list(length=None)
    results_by_candidate = {r["candidate_id"]: r for r in results}

    decisions = await db.candidate_decisions.find(
        {"candidate_id": {"$in": candidate_ids}, "recruiter_id": recruiter_id}
    ).to_list(length=None)
    decisions_by_candidate = {d["candidate_id"]: d for d in decisions}

    details = []
    for candidate in candidates:
        cid = str(candidate["_id"])
        resume = resumes_by_id[str(candidate["resume_id"])]
        job = jobs_by_id.get(resume.get("job_id"), {})
        result = results_by_candidate.get(cid, {})
        decision = decisions_by_candidate.get(cid, {})

        activity = [
            ActivityItem(
                action=entry["action"],
                actor=entry.get("actor", ""),
                time=entry["time"],
            )
            for entry in reversed(decision.get("activity", []))  # newest first
        ]

        details.append(
            CandidateDetailResponse(
                id=cid,
                resume_id=str(candidate["resume_id"]),
                name=candidate.get("name"),
                email=candidate.get("email"),
                phone=candidate.get("phone"),
                skills=candidate.get("skills", []),
                education=candidate.get("education", []),
                experience=candidate.get("experience", []),
                experience_years=candidate.get("experience_years"),
                job_id=resume.get("job_id"),
                job_title=job.get("title"),
                company=job.get("company", ""),
                file_name=resume.get("original_filename"),
                status=decision.get("status", "under_review"),
                notes=decision.get("notes", ""),
                activity=activity,
                overall_score=result.get("overall_score"),
                skill_score=result.get("skill_score"),
                experience_score=result.get("experience_score"),
                education_score=result.get("education_score"),
                semantic_score=result.get("semantic_score"),
                matched_skills=result.get("matched_skills", []),
                missing_skills=result.get("missing_skills", []),
                explanation=result.get("explanation", ""),
                uploaded_at=resume.get("uploaded_at"),
                screened_at=result.get("created_at"),
                decided_at=decision.get("updated_at"),
            )
        )

    details.sort(key=lambda d: d.overall_score if d.overall_score is not None else -1, reverse=True)
    return details
