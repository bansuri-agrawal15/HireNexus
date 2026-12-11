
# HireNexus — AI Resume Screening Backend

## Overview

HireNexus is an AI-powered resume screening application. This repository contains the backend built using FastAPI and MongoDB.

The backend provides recruiter authentication, job management, resume uploading, candidate management, screening request handling, screening results, and candidate decisions.

## Technology Stack

- Python 3.10+
- FastAPI
- MongoDB
- PyMongo (AsyncMongoClient)
- JWT Authentication
- Pydantic
- PyMuPDF (PDF text extraction)
- python-docx (DOCX text extraction)

## Project Setup

### Requirements

- Python 3.10 or newer
- MongoDB running locally or MongoDB Atlas
- VS Code (recommended)

### 1. Create and activate virtual environment

From the backend project folder:

```powershell
py -m venv .venv
.venv\Scripts\Activate.ps1
```

If PowerShell blocks activation, use Command Prompt:

```cmd
.venv\Scripts\activate.bat
```

### 2. Install dependencies

```powershell
pip install -r requirements.txt
```

### 3. Configure environment variables

Create a `.env` file in the project root.

Configure the following variables:

```env
MONGODB_URL=mongodb://localhost:27017
DATABASE_NAME=ai_resume_screening
FRONTEND_ORIGINS=http://localhost:3000,http://localhost:5173
SECRET_KEY=your-secret-key
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=30
```

For MongoDB Atlas, replace the MongoDB URL with your Atlas connection string.

Do not share your `.env` file or commit it to GitHub.

## Run the Backend

From the backend project folder:

```powershell
python -m uvicorn app.main:app
```

The backend will run at:

- Application: http://127.0.0.1:8000
- Swagger API Documentation: http://127.0.0.1:8000/docs
- Health Check: http://127.0.0.1:8000/api/health

## Implemented Backend Modules

### 1. Authentication
- Recruiter registration
- Recruiter login
- JWT-based authentication
- Current recruiter profile
- Password hashing

### 2. Job Management
- Create a job
- View all recruiter jobs
- View job by ID
- Update job details

### 3. Resume Management
- Upload PDF and DOCX resumes
- File type and size validation
- Extract text from uploaded resumes
- View uploaded resumes for a job

### 4. Candidate Management
- Build structured candidate data
- Save extracted candidate information
- Retrieve candidate details
- Verify recruiter ownership

### 5. Candidate Decisions
- Shortlist candidates
- Reject candidates
- Mark candidates under review
- Save recruiter notes

### 6. Screening
- Submit a screening request
- Store screening status
- Check job and resume ownership

### 7. Screening Results
- Retrieve screening results for a job

## API Route Groups

| Module | Base Route |
|---|---|
| Health | `/api/health` |
| Authentication | `/api/auth` |
| Jobs | `/api/jobs` |
| Resumes | `/api/jobs/{job_id}/resumes` |
| Candidates | `/api/candidates` |
| Screening | `/api/jobs/{job_id}/screen` |
| Results | `/api/jobs/{job_id}/results` |
| Decisions | `/api/candidates/{candidate_id}/decision` |

For request and response details, open Swagger documentation at `/docs`.

## Current Development Status

- Backend foundation and database connection implemented.
- Authentication and job APIs implemented and tested.
- Resume upload and text extraction implemented and tested.
- Candidate, screening, results, and decision API routes implemented.
- Major API routes tested through Swagger UI.
- Screening pipeline implemented (`app/services/screening_engine.py`): rule-based extraction plus weighted scoring (skills 40%, experience 30%, education 15%, semantic fit 15%). It is a baseline; replace `extract_candidate_data` / `score_candidate` to plug in an ML model.
- Frontend-backend integration complete (see the root README).

## Important Notes

`POST /api/jobs/{job_id}/screen` now runs synchronously: it extracts candidates, scores them, and stores results. It is safe to re-run after editing a job.

Added for the frontend: `company` on jobs, `DELETE /api/jobs/{id}`, `GET /api/candidates` (optional `?job_id=`), enriched `GET /api/candidates/{id}`, `PATCH /api/auth/me`, optional `company`/`role` on registration, and an activity log on decisions.

## Project Structure

```text
HireNexus-backend/
│
├── app/
│   ├── core/
│   ├── routes/
│   ├── schemas/
│   ├── services/
│   ├── main.py
│   └── database.py
│
├── uploads/
├── .env
├── .env.example
├── .gitignore
├── requirements.txt
└── README.md
```
