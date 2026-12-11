# HireNexus

AI-assisted resume screening. `HireNexus-backend` (FastAPI + MongoDB) and `HireNexus-frontend` (React + Vite) are now wired together.

## Run it

**Backend** (needs MongoDB running locally or an Atlas URL)
```
cd HireNexus-backend
python -m venv .venv && .venv\Scripts\activate      # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env                               # then set SECRET_KEY (and MONGODB_URL if needed)
python -m uvicorn app.main:app --reload
```
**Frontend**
```
cd HireNexus-frontend
npm install
copy .env.example .env.local                         # VITE_API_BASE_URL=http://localhost:8000/api
npm run dev                                          # http://localhost:3000
```

## What was integrated
- Auth: OAuth2 form login, register-then-login, JWT kept in localStorage ("remember me") or sessionStorage, private routes, auto sign-out on 401.
- Jobs, resume upload, screening, ranked results, shortlist/reject, notes and activity, dashboard, analytics, reports and settings all use real data.
- Mock/in-memory data in `src/services/api.js` was removed.

## Known limits
- Scoring is a rule-based baseline, not an ML model. Scanned PDFs (no text layer) are skipped.
- Not backed by the API: password reset, "hired" counts, candidate locations/projects, and notification/preference settings (stored in the browser only).
- JWTs expire after `ACCESS_TOKEN_EXPIRE_MINUTES` (30 by default); there is no refresh token.
- Your original `.env` and the sample resumes in `uploads/` were not copied into this bundle; keep using your own `.env`.
