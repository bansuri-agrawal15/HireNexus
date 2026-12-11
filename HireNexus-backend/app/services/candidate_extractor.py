
from bson import ObjectId


def build_candidate_data(extracted_data: dict) -> dict:
    if not isinstance(extracted_data, dict):
        raise ValueError("Candidate data must be a dictionary.")

    def clean_text(value):
        if value is None:
            return None
        value = str(value).strip()
        return value or None

    def clean_list(value):
        if value is None:
            return []

        if isinstance(value, str):
            return [value.strip()] if value.strip() else []

        if isinstance(value, list):
            return [
                str(item).strip()
                for item in value
                if item is not None and str(item).strip()
            ]

        return []

    return {
        "name": clean_text(extracted_data.get("name")),
        "email": clean_text(extracted_data.get("email")),
        "phone": clean_text(extracted_data.get("phone")),
        "skills": clean_list(extracted_data.get("skills")),
        "education": clean_list(extracted_data.get("education")),
        "experience": clean_list(extracted_data.get("experience")),
    }


async def save_candidate_from_extraction(db, resume: dict, extracted_data: dict):
    candidate_data = build_candidate_data(extracted_data)

    existing_candidate = await db.candidates.find_one({
        "resume_id": str(resume["_id"])
    })

    if existing_candidate:
        return existing_candidate

    candidate_document = {
        "resume_id": str(resume["_id"]),
        **candidate_data,
    }

    result = await db.candidates.insert_one(candidate_document)
    candidate_document["_id"] = result.inserted_id

    return candidate_document

