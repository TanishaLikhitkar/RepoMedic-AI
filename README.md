# RepoMedic AI

An agentic AI debugging assistant for Python repositories. Describe a bug and get a likely
root cause with code evidence, a suggested patch and suggested tests.

**Live demo:** https://repo-medic-ai-three.vercel.app
(the free backend sleeps; the first request can take about a minute)

## How it works

```mermaid
flowchart LR
  A[GitHub URL or ZIP] --> B[Tree-sitter parsing] --> C[BM25 search]
  C --> D[Planner] --> E[Investigator] --> F[Reviewer]
  F -- weak evidence, one retry --> E
  F --> G[Report, patch, tests]
```

The app also has a chat assistant that explains the product and the current report.

## Tech stack

Next.js, TypeScript, Tailwind CSS, FastAPI, LangGraph, Tree-sitter, BM25, Gemini API,
pytest, Vercel, Render

## Evaluation

On five small planted bugs (single short functions), search ranked the right function
first in 5/5 cases and the agents cited it in 5/5 (gemini-3.5-flash-lite).
These are easy examples, not a general accuracy figure. Script: `backend/eval/run_eval.py`.

## Limitations

- Python only. Repository code is never executed.
- Findings are AI hypotheses. Patches are checked for syntax, not correctness.
- Suggested tests are unverified and may not run.
- Imported repositories are lost when the server restarts.
- Code snippets are sent to the Gemini API, so use public code only.
- Ollama support is written but untested.

## Run locally (Windows)

Create `backend/.env` containing `GEMINI_API_KEY=your_key`, then:

```powershell
cd backend
py -3.13 -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python -m uvicorn repomedic.main:app --app-dir src --reload
```

In a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Tests: `pip install pytest`, then `python -m pytest` inside `backend` with the venv active.
