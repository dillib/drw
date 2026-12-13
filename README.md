# DRW — Drop-in Remote Workers

Hire AI teammates, give each one a real identity and its own computer, then assign
work and supervise the run. Workers stay inside their permissions: when a task needs
more access, they stop and raise a formal request for a human to approve.

![Command center](docs/screenshots/command-center.jpg)

## What's here

This is a complete, working rebuild of the original Streamlit prototype as a real
product: a FastAPI + SQLite backend and a SolidJS operations console.

- **Hire a worker** — multi-step flow that issues an employee ID (`DRW-1006`),
  provisions a dedicated Ubuntu computer, and assigns base permissions.
- **Dedicated computers** — every worker has a hostname, region, specs and a live
  status, surfaced on its profile.
- **Scoped permissions** — ten capabilities across five groups with low / medium /
  high risk. Managers can grant or revoke any of them, and every change is audited.
- **Access requests** — workers pause at the boundary of their remit and ask. Approving
  resumes the paused run automatically from the next step; declining fails it with a
  recorded reason.
- **Task runs with a live timeline** — the agent plans, researches, executes, verifies
  and delivers. Steps stream to the console over Server-Sent Events as they happen.
- **Deliverables** — each run ends with a reviewable markdown brief and a full audit
  trail of what the worker did and which capabilities it used.
- **Operator console** — command center, workforce roster, worker profiles, task list,
  approvals inbox, activity log, command palette (`⌘K`), dark theme, responsive down to
  mobile.
- **Demo workspace** — on first boot the database is seeded with five workers, 31
  completed runs and three pending requests so every screen has real data.

| Task run | Worker profile |
| --- | --- |
| ![Task run](docs/screenshots/task-run.jpg) | ![Worker profile](docs/screenshots/worker-profile.jpg) |

## Stack

| Layer | Choice |
| --- | --- |
| Console | [SolidJS](https://www.solidjs.com/) + TypeScript, Vite, Tailwind CSS v4, lucide icons |
| API | FastAPI, SQLModel / SQLAlchemy, SQLite (WAL) |
| Streaming | Server-Sent Events, persisted step-by-step so reconnects are safe |
| Agent | Deterministic domain-aware loop, optional Grok for the final brief |

```mermaid
flowchart LR
    UI["SolidJS console<br/>Vite build"] -->|REST + SSE| API["FastAPI"]
    API --> DB[("SQLite")]
    API --> Runner["Agent runner<br/>background thread"]
    Runner --> DB
    Runner -->|step events| API
    API -->|serves static build| UI
```

## Quick start

Requirements: Python 3.12+, [uv](https://docs.astral.sh/uv/), Node 20+.

```bash
make setup   # backend venv + dependencies, frontend node_modules
make run     # builds the console and serves everything on :8000
```

Open <http://localhost:8000> for the console. The marketing site is served at
`/site` from [`landing/index.html`](landing/index.html), and interactive API docs
live at `/docs`.

For development with hot reload, run two terminals:

```bash
make backend    # uvicorn on :8000
make frontend   # Vite on :5173, proxies /api to the backend
```

Reset the demo workspace at any time from the button on **Activity**, or:

```bash
curl -X POST http://localhost:8000/api/demo/reset
```

## Five-minute walkthrough

1. **Approve work that is waiting.** The command center shows three pending access
   requests. Approve Alex's `email_send` request — its paused regulatory digest
   resumes immediately and finishes while you watch (open the task from the banner).
2. **Hire someone.** *Hire worker* → name, role, department → pick a preset and
   toggle capabilities → review → hire. The success sheet tracks computer
   provisioning until the machine is online.
3. **Assign a task.** Use a template, or write your own instructions and watch the
   capability check warn you when the task needs access the worker doesn't have.
4. **Watch the boundary.** The run pauses with an access request inline. Approve it
   and the task resumes; decline it and the run stops with the reason recorded.
5. **Change someone's remit.** On a worker profile, grant or revoke a permission —
   each change lands in the activity log.
6. **Audit everything.** Filter the activity page by worker or event type.

## Domain model

| Entity | Purpose |
| --- | --- |
| `DRW` | Worker: employee ID, role, department, manager, status, permissions, computer, memory |
| `Task` | A unit of work with a status, ordered steps, timing and a markdown deliverable |
| `AccessRequest` | A capability the worker asked for, with reason, context and reviewer decision |
| `ActivityLog` | Immutable audit entries for hires, tasks, permissions, computers and status |

### Permissions

`browser`, `document_read`, `document_write`, `email_read`, `email_send`,
`slack_read`, `slack_write`, `code_exec`, `internal_systems`, `high_risk`.

Risk is graded low / medium / high. High-risk capabilities always require human
approval for each action in a production deployment; the console surfaces that.

### Task lifecycle

```
queued → running → completed
              ↘ awaiting_access → running → completed
                               ↘ failed
```

## Agent loop

The runner is deterministic by design so the demo behaves consistently, but it reads
the task, the worker's role and its permission set:

- **Plan** — restate the deliverable and the sources needed.
- **Research** — cite domain-specific material (regulatory, finance, claims, support,
  engineering or general).
- **Access check** — detect capabilities the task implies (`email_send`, `slack_write`,
  `document_write`, `code_exec`, `internal_systems`, `high_risk`). If one is missing,
  raise an access request and pause.
- **Execute → Verify → Deliver** — append a markdown brief with findings, next steps
  and the capabilities used; update the worker's memory and counters.

Optional real model output:

```bash
export XAI_API_KEY=...
export DRW_GROK=1            # final briefs are written by Grok (OpenAI-compatible)
export DRW_GROK_MODEL=grok-4 # optional override
```

## API

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/overview` | Metrics, throughput, roster, approvals, activity |
| GET | `/api/stats` | Sidebar counters |
| GET | `/api/meta` | Permission catalogue, presets, departments |
| GET/POST | `/api/drws` | List / hire workers |
| GET/PATCH | `/api/drws/{id}` | Profile, status, permissions |
| GET | `/api/drws/{id}/activity` | Per-worker audit trail |
| GET/POST | `/api/tasks` | List / assign tasks |
| GET | `/api/tasks/{id}` | Task, steps and linked access request |
| GET | `/api/tasks/{id}/events` | SSE stream of the live run |
| GET | `/api/access-requests` | Requests by status |
| POST | `/api/access-requests/{id}/approve` | Grant access and resume the task |
| POST | `/api/access-requests/{id}/reject` | Decline and fail the task |
| GET | `/api/activity` | Audit log with filters |
| POST | `/api/demo/reset` | Restore the seeded demo workspace |

## Tests

```bash
make test
```

Three end-to-end tests cover hiring and computer provisioning, the full
task → access request → approval → auto-resume → completion loop, and
permission changes / blocked dispatch. They run against a temporary SQLite database.

## Project layout

```
drw/
├── backend/
│   ├── app/
│   │   ├── main.py          # FastAPI app, static console hosting
│   │   ├── models.py        # SQLModel tables
│   │   ├── catalog.py       # Permissions, risk grades, presets
│   │   ├── seed.py          # Demo workspace
│   │   ├── routers/         # REST + SSE endpoints
│   │   └── services/        # identity, access, activity, agent runner
│   └── tests/
├── frontend/
│   └── src/
│       ├── pages/           # Command center, workforce, tasks, requests, activity
│       ├── components/      # Shell, drawers, cards, timelines, palette
│       └── lib/             # API client, types, formatting, store
├── landing/index.html      # Standalone value-proposition site (served at /site)
├── docs/screenshots/
└── Makefile
```

## Product direction

The console here is the working prototype. The production AI Employee platform is
specified in [the Phase 0 architecture review](docs/architecture/phase-0-review.md),
with a validated PostgreSQL schema in
[docs/architecture/schema.sql](docs/architecture/schema.sql).

## Notes

- Computers are simulated; `services/identity.py` is where a real VM/WorkSpaces
  provider would plug in.
- The agent is a deterministic mock with real deliverable structure. The Grok path is
  wired but off by default so tests and demos are reproducible.
- SQLite (WAL) keeps setup to zero. Point `DRW_DB_URL` at Postgres when you outgrow it.
