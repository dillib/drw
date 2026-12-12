# How to run DRW

## 1. Install

```bash
make setup
```

That creates `backend/.venv`, installs Python dependencies and runs `npm install`
for the console. You need Python 3.12+, `uv` and Node 20+.

## 2. Run everything on one port

```bash
make run
```

This builds the Solid console into `frontend/dist` and starts FastAPI, which serves
the API under `/api` and the console at <http://localhost:8000>. API docs are at
<http://localhost:8000/docs>.

## 3. Development mode

```bash
make backend    # terminal 1 — uvicorn --reload on :8000
make frontend   # terminal 2 — Vite on :5173 with /api proxied
```

The Vite dev server also serves the console at <http://localhost:5173>.

## 4. Demo walkthrough

1. **Approve Alex's email access.** The command center lists pending requests.
   Approving `email_send` resumes Alex's paused regulatory digest automatically.
   Open the task to watch the timeline finish.
2. **Hire a worker.** Name, role, department, then choose a preset (Researcher,
   Operator, Engineer) and toggle individual capabilities. Hiring provisions a
   simulated computer; the sheet tracks it until it reports online.
3. **Assign work.** Pick a template like *Regulatory brief* or write your own.
   The capability check tells you if the task will trigger an access request.
4. **Approve or decline.** Approving resumes the run from the paused step. Declining
   fails the task with the reviewer and reason recorded.
5. **Inspect the profile.** Recent tasks, the computer terminal, memory, permissions
   and activity all live on the worker page.
6. **Audit.** Filter the Activity page by event type or worker.

## 5. Reset or seed

The database is seeded on first boot. To restore the demo:

```bash
curl -X POST http://localhost:8000/api/demo/reset
```

or use **Reset demo** on the Activity page.

## 6. Real Grok output (optional)

```bash
export XAI_API_KEY=your_key
export DRW_GROK=1
```

When enabled, the deliverable is written by Grok through the OpenAI-compatible
endpoint. Otherwise a deterministic local template is used.

## 7. Tests

```bash
make test
```

The suite uses a temporary SQLite database and exercises the full permission loop.
