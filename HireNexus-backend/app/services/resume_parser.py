from pathlib import Path

import pymupdf
from docx import Document


def extract_text_from_pdf(file_path: str) -> str:
    try:
        text = ""

        with pymupdf.open(file_path) as pdf:
            for page in pdf:
                text += page.get_text() + "\n"

        return text.strip()

    except Exception as e:
        raise ValueError("Unable to read PDF file.") from e


def extract_text_from_docx(file_path: str) -> str:
    try:
        document = Document(file_path)

        text = "\n".join(
            paragraph.text
            for paragraph in document.paragraphs
        )

        return text.strip()

    except Exception as e:
        raise ValueError("Unable to read DOCX file.") from e


def extract_resume_text(file_path: str) -> str:
    extension = Path(file_path).suffix.lower()

    if extension == ".pdf":
        text = extract_text_from_pdf(file_path)

    elif extension == ".docx":
        text = extract_text_from_docx(file_path)

    else:
        raise ValueError("Unsupported file format.")

    if not text:
        raise ValueError(
            "No readable text found. The resume may be scanned or empty."
        )

    return text