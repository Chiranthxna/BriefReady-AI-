# BriefReady AI

A full MVP that turns vague client requests into structured briefs.

## Run
1. `npm.cmd install`
2. `npm.cmd run dev`
3. In another terminal: `pip install -r backend/requirements.txt`
4. `cd backend && uvicorn main:app --reload`
5. Open http://localhost:3000

Optional: set `OPENAI_API_KEY` before starting the backend to enable LLM enhancement. The app always has deterministic local analysis.

Copy `.env.example` to `.env.local` if the API is not on `http://127.0.0.1:8000`.

## Docker

```powershell
docker compose build
docker compose up -d
```

Open http://localhost:3001. The API runs at http://localhost:8010 and docs at http://localhost:8010/docs.

## Features
- Auto-detected Web, Mobile, E-commerce, or SaaS domain
- Confirmed requirements with exact source quotes
- Domain blueprint gap detection
- Prioritized client questions
- Ambiguity / contradiction flags
- Readiness score
- Client reply re-evaluation
- Markdown, JSON, client email, and browser PDF export
- Light/dark theme with saved preference
- Browser-based demo account creation and sign-in
- Password visibility toggle, strong-password validation, and recommended password generator
