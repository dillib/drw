# Phase 0 — Architecture Review: AI Employee Platform

**Status:** awaiting approval. No production code has been written for this platform yet.
**Scope of this document:** repo audit, product understanding, architecture, data model,
security model, MVP boundary, phased delivery plan, risks, infrastructure dependencies,
and the decisions that need a founder decision.

---

## 0. Audit of the repository we are starting from

`dillib/drw` currently contains the prototype built earlier in this thread.

| Area | Today | Gap for the product |
| --- | --- | --- |
| Console | SolidJS + Vite + Tailwind, 7 screens: command center, workforce, worker profile, task runs (SSE), approvals, activity, command palette | No organizations, auth, RBAC, integrations, performance, settings |
| API | FastAPI + SQLModel, versioned under `/api`, SSE for live runs | No API version prefix, auth, tenancy, idempotency, policy engine |
| Storage | SQLite (WAL) in `backend/data`, demo seed | PostgreSQL, migrations, pgvector, object storage |
| Execution | In-process daemon threads; startup recovery fails interrupted runs | Durable workflows, checkpoints, retries, approval waits that survive restarts |
| Identity | A reviewer name from config | Organizations, users, memberships, Entra/IdP sessions |
| Security | No auth, single tenant, local files | Tenant isolation, RLS, policy gateway, secret broker, audit chain |
| Repo | Public GitHub repo with demo data and a landing page | Production code must not ship from a public prototype repo |

**Disposition:** keep `dillib/drw` as the design reference and interactive demo. The
production platform should live in a **new private monorepo** (decision D2). The console is
re-hosted on **SolidStart** so it gains SSR, file routing and server functions; its
components, tokens and interaction patterns move into `apps/web` rather than being
rewritten in another framework.

---

## 1. Product understanding

We are building a SaaS platform where a business **hires an AI employee**, gives it a
job description, responsibilities, scoped access to workplace applications, and goals.
The employee works autonomously across those applications, maintains context across
days, reports progress, requests approval for sensitive actions and delivers reviewable
work. Managers hire, direct, monitor, approve, evaluate — the same management loop as a
human employee.

The unit of value is an **accepted deliverable**, not a chat message. The platform is
therefore a work-management and trust product first, and an agent product second.

Initial customer: midmarket (50–500 employees). Initial buyer: COO / Head of Operations.
Initial employee role: **Business Operations Associate** (Alex). The architecture must
support more roles later without shipping them now.

### Non-goals for the MVP

- No autonomous payments, contract signing, hiring/firing decisions or irreversible
  destructive actions — ever without a separate authorization model.
- No role marketplace, no BYO model, no self-hosted deployment, no mobile app.
- No browser automation until the API-first path is proven.
- No billing beyond Stripe test-mode plumbing and usage metering.

### Success measures (instrumented from day one)

- Deliverable acceptance rate without rework.
- Human interventions per completed assignment.
- Median time-to-deliverable vs. the same task done manually.
- Approval latency and percentage of runs blocked on approval.
- Cost per accepted deliverable (model + infrastructure).
- Incident rate: unauthorized action attempts blocked, cross-tenant access attempts.

---

## 2. Recommended architecture

A **modular monolith** with independently deployable processes. One Python codebase,
three deployments: `api`, `worker`, `migrations`. No microservices, no Kafka, no Kubernetes
in the MVP.

```mermaid
flowchart TB
    Web["SolidStart web (SSR)<br/>Kobalte · TanStack Query"] -->|REST /api/v1| API["FastAPI API<br/>authn, RBAC, tenancy"]
    API --> PG[("PostgreSQL 16<br/>+ pgvector")]
    API --> Blob[("Azure Blob<br/>deliverables, attachments")]
    API --> Vault["Azure Key Vault<br/>secrets, OAuth tokens"]
    API -->|start / signal| Temporal["Temporal Cloud<br/>durable workflows"]
    Temporal -->|task queue| Worker["Workflow + agent worker<br/>Python"]
    Worker --> Runtime["Employee runtime<br/>plan → act → verify"]
    Runtime --> Gateway["Authorization + tool gateway<br/>policy, approvals, credentials"]
    Gateway --> Integrations["Integrations<br/>Slack · Gmail/Outlook · Drive/OneDrive"]
    Gateway --> Memory["Memory service<br/>pgvector + ACL"]
    Runtime --> Memory
    Worker --> Blob
    API --> Audit[("audit_events<br/>append-only")]
    Worker --> Audit
    Gateway --> Audit
    API --> OTel["OpenTelemetry → Azure Monitor / Sentry"]
    Worker --> OTel
```

**Components**

1. **Web** — **SolidStart** (Solid Router + SSR on Nitro) with TypeScript, Tailwind,
   **Kobalte UI** primitives and **TanStack Query**. SSR renders the authenticated shell
   and first paint; SolidStart server functions act as a thin BFF that forwards the
   HttpOnly session cookie to FastAPI and never exposes tokens to the browser. TanStack
   Query owns server-state caching, mutations and invalidation; the existing design tokens
   carry forward.
2. **API** — FastAPI, Pydantic v2, REST `/api/v1`, OpenAPI. Owns the OIDC callback,
   session issuance, RBAC, tenant scoping, CRUD, uploads, approval decisions and read
   models. The web server calls it with the session cookie; service-to-service calls use
   workload identity, never user tokens.
3. **Workflow worker** — Temporal worker hosting employee workflows and activities.
   Every assignment is a workflow; every tool call is an activity with retries and
   idempotency keys.
4. **Employee runtime** — model-agnostic planner/executor. Proposes structured *action
   intents*; never executes anything itself.
5. **Authorization + tool gateway** — the only component allowed to execute external
   actions. Validates org, employee, user, integration scope, action type, risk tier,
   approval state and idempotency, then calls the provider with a short-lived credential.
6. **Memory service** — writes and retrieves memories with source, confidence, access
   classification and ACL. Retrieval is filtered by the requesting employee's permissions.
7. **Approval service** — creates approval records bound to a hash of the exact action,
   sends notifications, resumes the workflow on decision.
8. **Audit/observability** — append-only audit events, OTel traces with assignment and
   org IDs, structured logs with redaction.
9. **Billing** — Stripe subscriptions + usage records from the first pilot, even if
   invoicing is manual initially.

**Execution principle (non-negotiable):** the language model never decides whether an
action is authorized, and never sees raw credentials. It emits intents. The gateway
authorizes and executes. Every action and decision is audited.

### Why this shape

- Two deployables share one domain package, so transaction boundaries and invariants stay
  simple while workers scale independently for long-running work.
- SSR at the edge of the app gives fast first paint and a session gate without shipping
  tokens to the browser; the same Solid component library serves both SSR and client
  navigation.
- **Realtime:** assignment progress is one-way, so SSE is the default (auto-reconnect,
  proxy-friendly) and each frame is written into the TanStack Query cache. WebSockets are
  reserved for later bidirectional features such as presence or collaborative review.
- Temporal removes in-memory workflow state: approvals can wait days, workers can restart,
  retries are policy, and history is inspectable.
- The policy gateway is the single chokepoint for security review and evaluation.
- **The build tool is not part of the runtime.** Capy (or any agent) writes code and opens
  PRs; production execution happens on our own Azure + Temporal + Postgres infrastructure
  under our credentials, permissions and audit. There is no runtime callback to the build
  environment.

### Proposed stack, with challenges

| Concern | Brief | Recommendation |
| --- | --- | --- |
| Frontend | SolidStart + Kobalte + TanStack Query | **Accept** (D1, decided). Keeps the Solid design system, adds SSR/BFF and accessible primitives. Trade-off: a Nitro/Node runtime and a smaller ecosystem than React. |
| Backend | FastAPI + Pydantic | Accept. Python also hosts Temporal workers and agent tooling. |
| Workflow | Temporal Cloud | **Accept, but only from Phase 3.** Model CRUD and approvals must not wait on provisioning. Managed Cloud, one namespace per environment. |
| DB | PostgreSQL + pgvector | Accept. RLS as defense in depth, application-level scoping as primary. |
| Cloud | Azure Container Apps | Accept **if Azure is the committed cloud**; containers keep us portable if not. |
| Browser | Playwright | **Defer to Phase 4.** API-first integrations first; browser is a fallback behind an egress allowlist. |
| Auth | Entra External ID | Accept if Azure-committed; otherwise a managed IdP with org/SSO support. Decide D6. |
| Billing | Stripe | Accept. Meter usage from Phase 2. |

### Local development without cloud dependencies

Docker Compose runs Postgres+pgvector and a Temporal dev server. Integrations ship with
mock adapters behind a feature flag; mocks are visibly labelled and can never be
presented as connected. Azure is not required to develop or test Phase 1–2.

---

## 3. Repository structure

```
ai-employee-platform/
├── apps/
│   ├── web/                     # SolidStart: routes/, server fns, queries/, components/
│   ├── api/                     # FastAPI app entrypoint
│   └── worker/                  # Temporal worker entrypoint
├── packages/
│   ├── core/                    # domain models, services, repositories
│   ├── integrations/            # slack/, google/, microsoft/, mock/ + gateway
│   ├── memory/                  # embeddings, retrieval, ACL
│   ├── policies/                # risk tiers, permission matrix, action intents
│   └── evaluations/             # golden tasks, graders, eval runner
├── migrations/                  # Alembic
├── infra/
│   ├── docker/                  # Dockerfiles, compose
│   ├── azure/                   # bicep or terraform
│   └── temporal/                # namespace + task queue config
├── tests/
│   ├── unit/
│   ├── integration/             # Postgres + Temporal dev server
│   ├── security/                # tenancy, authz, injection, secrets
│   └── evaluations/
├── docs/
│   ├── architecture/            # this review, ADRs, threat model
│   └── product/                 # PRD, role definitions, runbooks
└── scripts/
```

Rules: web imports only the API contract; API and worker import `packages/core`; nothing
outside `packages/integrations` calls a provider SDK; secrets only exist in Key Vault and
the gateway process.

---

## 4. Data model

Every customer-owned row carries `org_id`. All FKs are composite where it prevents
cross-tenant references. Full DDL proposal: [`schema.sql`](./schema.sql).

| Entity | Purpose | Key relationships |
| --- | --- | --- |
| `organizations` | Tenant root, plan, region | parent of everything |
| `users` | Human accounts (IdP subject) | 1:N memberships |
| `memberships` | User ↔ org role (`owner`, `admin`, `manager`, `viewer`) | unique (org,user) |
| `employees` | AI employees: role, status, manager, instructions | org, manager user, template |
| `employee_roles` | Role catalogue (Ops Associate, later roles) | 1:N employees |
| `employee_responsibilities` | Ordered responsibilities | employee |
| `employee_permissions` | Granted capability + scope + risk ceiling | employee, integration, action |
| `integrations` | Provider connection + scopes + status | org |
| `integration_credentials` | Encrypted token references (Key Vault) | integration, never exposed |
| `assignments` | A unit of work with objective, deadline, priority, status | employee, creator |
| `assignment_steps` | Plan steps, attempts, tool, status, output ref | assignment |
| `workflow_runs` | Temporal workflow id/run id, state, checkpoints | assignment, unique |
| `employee_memory` | Facts/episodes with embedding, source, ACL, confidence | org, employee, assignment |
| `approvals` | Pending/decided actions bound to an action hash + evidence | assignment, step, user |
| `deliverables` | Final artifacts + metadata + storage key | assignment, org |
| `audit_events` | Append-only actor/action/target/result metadata | org, all |
| `evaluations` | Human/automated quality scores per deliverable | assignment, deliverable |
| `subscriptions` | Stripe customer/price/status | org |
| `usage_records` | Metered usage for billing and caps | org, period, metric |

**Tenancy**

- Application layer always scopes by `org_id` from the session, never from the request body.
- `memberships` uses split policies: reads are self-scoped so a user can see their own
  memberships (and those org names) before choosing an org, while inserts, updates and
  deletes are pinned to the active org. Sharing one `FOR ALL` policy would let a session
  delete or move its own membership row in another tenant.
- RLS enabled on every tenant table using `current_setting('app.org_id')`; the API sets it
  per transaction with `SET LOCAL`. Pooled connections must use `SET LOCAL`, never `SET`.
- Migrations run as a separate role with `BYPASSRLS`; the app role has no bypass.
- Cross-tenant tests are mandatory for every new repository method.

**Memory**

- Stored per org + employee, with `source_type`, `source_id`, `confidence`,
  `access_classification` and optional `assignment_id`.
- Retrieval filters by org, employee permission scope and source ACL before vector search;
  `ORDER BY embedding <=> query` over the filtered set only.
- Memories derived from a document inherit that document's classification. Deleting a
  source marks dependent memories stale; they are excluded from retrieval.

**Validated, not just proposed:** the schema in `schema.sql` was applied to a clean
PostgreSQL 16 + pgvector instance (19 tables, all extensions and policies). RLS was
exercised with a non-superuser role: org A saw only its employee, org B saw only its own,
a cross-tenant insert was rejected, and a user could read only their own memberships.

**Audit**

- Append-only table; application role can `INSERT` and `SELECT`, never `UPDATE`/`DELETE`.
- Events include org, actor (user or employee), action, target, risk, decision, trace id,
  and a hash chain over the previous event for tamper evidence.

---

## 5. Security architecture

The model is untrusted by design. Everything it produces is an **action intent** that the
gateway validates. The threat model assumes prompt injection will succeed against the
model and must not succeed against the platform.

| Threat | Control |
| --- | --- |
| Prompt injection in email/docs/web | Tool outputs are data, not instructions; intents validated against schema and policy; no free-form shell/tool names; injection tests in evals |
| Model requests an unauthorized action | Gateway checks employee permission, integration scope, risk tier, org, approval state; denies and audits |
| Credential exfiltration | Tokens only in Key Vault; gateway uses short-lived provider calls; never in prompts, logs or API responses |
| Cross-tenant data access | Composite org FKs + application scoping + RLS + security test suite |
| Confused deputy via shared integration | Integration scoped to org + employee permission; gateway resolves credentials server-side from the intent's org |
| SSRF / internal network access | Browser/container egress allowlist; no metadata endpoint; API calls through proxy with deny-by-default |
| Duplicate external actions (retries) | Idempotency keys on action intents and provider calls; approval bound to action hash |
| Audit tampering | Append-only grants, hash chain, out-of-band export |
| Secret leakage in logs/traces | Structured logging with redaction; OTel attribute allowlist |
| Malicious file upload | Type/size validation, malware scan, no execution, isolated storage |
| Model provider retention | DPA review, zero-retention settings where available, provider abstraction |
| Privilege escalation via approvals | Approvals bound to exact action hash + expiry; approver must hold manager/admin role; no self-approval |

**Risk tiers** (enforced in `packages/policies`):

- **Low** — read permitted sources, research, summarize, analyze. Execute automatically.
- **Medium** — create internal documents, update approved trackers, draft communications.
  Execute automatically within scope, fully audited.
- **High** — send external email/messages, change important records, external commitments.
  Always create an approval; never execute before approval.
- **Prohibited** — payments, transfers, contract signatures, destructive/irreversible
  actions. Not exposed as tools in the MVP; requires a separate authorization model later.

**Authorization decision inputs:** org, requesting employee, human session (for
user-initiated actions), integration + granted scopes, action type, resource owner,
risk tier, approval record, rate/usage budget. Any missing input is a deny.

**Additional controls:** API rate limits per org/user, per-employee token and spend
budgets, session rotation, CSRF-safe auth, input validation at every boundary, dependency
scanning, least-privilege container identities, separate dev/staging/prod.

---

## 6. MVP scope

**In**

1. Auth + organization creation + invites; roles owner/admin/manager/viewer.
2. Employee registry; Alex template (Ops Associate) seeded with responsibilities,
   manager instructions and a capability baseline.
3. Assignment creation with objective, expected output, deadline, priority; lifecycle and
   step history; deliverables stored in Blob.
4. Durable execution on Temporal; plan → act → verify; resumable after restarts.
5. Tool gateway with authorization, risk tiers, idempotency and audit.
6. Approval center with evidence, decision and resume; rejection semantics.
7. Memory v1: assignment summaries + approved facts, ACL-aware retrieval.
8. Integrations: **Slack first** (post/read in allowed channels), then **Google Drive**
   (read/write in a designated folder) and **Gmail** (draft + send behind approval).
   Each provider has a real adapter and a labelled mock adapter for dev.
9. Activity + audit timeline; dashboard counts; performance panel with measured vs.
   estimated metrics clearly separated.
10. Seed/demo workspace for sales and QA.

**Out (explicitly)**

Billing UI beyond Stripe sandbox, SSO/SCIM, browser automation, multiple employee roles,
marketplace, on-prem, mobile apps, custom tools, autonomous high-risk actions.

**Integration honesty:** status is per-integration and per-scope. A mock connection is
rendered as “Demo adapter — no external calls”. The UI must never imply a live connection
that does not exist.

---

## 7. Implementation sequence

Each phase lands as reviewable PRs with tests and docs. No direct pushes to `main`.

### Phase 1 — Foundation (≈2 weeks)

1.1 Monorepo scaffold, Docker Compose (Postgres+pgvector, Temporal dev), CI (lint, type,
unit), ADRs.
1.2 Alembic baseline: organizations, users, memberships, employees + RLS policies.
1.3 Auth (managed IdP), session handling, org onboarding, invites.
1.4 Tenant isolation test suite (two orgs, every repository).
1.5 SolidStart shell: file routes, SSR auth gate, organisation switcher, Kobalte-based
primitives and the prototype's tokens; TanStack Query with SSR hydration and generated API
types; Vitest + Playwright. OIDC completes in FastAPI, session cookie forwarded by the web
server functions.
1.6 Employee registry API + directory UI.

**Exit:** a user can sign up, create an org, invite a colleague, and see an isolated
employee directory. Security tests green.

### Phase 2 — Employees and assignments (≈2 weeks)

2.1 Alex template + responsibilities + manager instructions.
2.2 Permission model and editor (capability × integration × risk ceiling).
2.3 Assignment CRUD, lifecycle, step model, UI.
2.4 Deliverable upload/storage, download, preview.
2.5 Dashboard read models and performance skeleton.
2.6 Usage metering events and budgets.

**Exit:** assignments can be created and tracked end to end with a placeholder executor;
deliverables round-trip.

### Phase 3 — AI runtime (≈3 weeks)

3.1 Provider abstraction + OpenAI Agents SDK adapter; deterministic fake model for tests.
3.2 Action intent schema, policy evaluation, tool gateway skeleton.
3.3 Temporal Cloud: assignment workflow, activities, retries, idempotency, signals.
3.4 Memory v1 (write/retrieve with ACL) and prompt assembly.
3.5 Approval workflow: create, notify, decide, resume; rejection path.
3.6 Runtime UI: live steps, evidence, approval cards.
3.7 Evaluation harness v1 with golden tasks.

**Exit:** Alex completes a real read/summarize/report assignment using a mock or Slack
integration, pauses for a high-risk action, and resumes after approval across a worker
restart.

### Phase 4 — Trust and integrations (≈3 weeks)

4.1 Slack adapter (OAuth, scopes, rate limits, idempotency) + mock.
4.2 Google Drive adapter (designated folder) + Gmail drafts/sends behind approval.
4.3 Audit pipeline, hash chain, activity UI filters.
4.4 Prompt-injection and exfiltration test suites.
4.5 Optional Playwright runner in an isolated container with egress allowlist.

**Exit:** security suite green; a pilot assignment uses two live integrations with audit
and approvals.

### Phase 5 — Pilot readiness (≈2 weeks)

End-to-end tests, load/cost tests, error states, runbooks, deployment docs, observability
dashboards, pilot demo data, evaluation report.

---

## 8. Major risks

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Google restricted scopes (Gmail/Drive) require verification and a CASA security assessment | Weeks of schedule slip; blocks “real” email | Lead with Slack; ship Gmail as drafts in a test workspace; start Google verification early; keep Outlook as an alternate provider behind the same interface |
| Temporal learning curve + Cloud procurement | Delays Phase 3 | Approve Temporal Cloud now; abstract behind a workflow interface; dev server locally |
| Prompt injection causes an unsafe action | Trust-breaking | Gateway enforcement, risk tiers, approval for high-risk, injection evals, no credential exposure |
| Agent output quality is inconsistent | Low acceptance rate | Golden-task evals, deterministic fake model in CI, human acceptance metrics, narrow Alex scope |
| RLS misconfiguration or pooled-connection leakage | Cross-tenant exposure | `SET LOCAL`, app scoping, dedicated security tests, no BYPASSRLS for app role |
| Scope creep across 8 screens | Slipped MVP | Phase gates; settings/performance minimal in v1; freeze role count at one |
| Long-running workflows accumulate cost | Margin risk | Token/step/time budgets per assignment, spend caps, alerting |
| Azure quotas/region availability | Deployment friction | Validate subscription quotas in Phase 1; containers keep portability |
| Repo is currently public | Leaks roadmap/secrets risk | Move production code to a private repo; demo repo stays separate |
| Model provider outage/rate limits | Failed assignments | Provider abstraction, retries with backoff, degraded mode with clear status |
| SolidStart SSR/hydration drift and Nitro operations | Broken first paint, extra runtime to run | Thin server functions, Playwright SSR tests, health checks, single Node container per env |

---

## 9. Infrastructure dependencies and cost sketch

| Dependency | Needed by | Notes |
| --- | --- | --- |
| Azure subscription + region | Phase 1 (staging), Phase 5 (prod) | Container Apps, Postgres Flexible Server, Blob, Key Vault, ACR, Log Analytics |
| Managed identity provider (Entra External ID or equivalent) | Phase 1 | Org invites, sessions, later SSO |
| Temporal Cloud namespace | Phase 3 | Separate namespaces per environment |
| OpenAI API (or provider) | Phase 3 | Budgets per employee; no key exposure |
| Slack app + OAuth | Phase 4 | Fastest integration; internal workspace first |
| Google Cloud project + OAuth consent | Phase 4 | Restricted scopes; start verification early |
| Stripe account | Phase 2 metering / Phase 5 billing | Test mode first |
| Sentry | Phase 3 | Error tracking with redaction |
| GitHub org + private repo | Phase 1 | Production repo separate from the public demo |

**Indicative pilot run-rate (estimates, not quotes):** Azure Container Apps (web + api +
worker) + Postgres + Blob + Key Vault + logs ≈ $280–560/mo at low traffic; Temporal Cloud ≈ $100–250/mo;
IdP ≈ $50–150/mo; monitoring/email ≈ $50–100/mo; model usage variable, budget $0.50–3.00
per assignment until measured. Total ≈ **$500–1,000/mo** before model usage at pilot scale.
Local development costs $0 beyond model calls.

---

## 10. Decisions requiring your approval

| # | Decision | Recommendation | Why it matters |
| --- | --- | --- | --- |
| D1 | Frontend | **SolidStart + Kobalte + TanStack Query** (decided) | Keeps Solid and the design system while adding SSR/BFF and accessible primitives. Trade-off: Nitro/Node runtime to operate and a smaller ecosystem than React |
| D2 | Repository: evolve `dillib/drw` or create a private monorepo | **New private `ai-employee-platform` monorepo** | Public demo repo must not hold production code, secrets, roadmap or customer data |
| D3 | Durable execution: Temporal Cloud now or Postgres state machine first | **Temporal Cloud from Phase 3**, interface-abstracted | Approval waits and restart recovery are core; a homegrown engine becomes a liability |
| D4 | Cloud: Azure committed? | **Azure if committed; otherwise container-portable target** | Determines Key Vault, Blob, Monitor, Entra choices and IaC |
| D5 | Identity: Entra External ID vs another managed IdP | **Entra External ID if Azure; else Auth0/Clerk with org support** | SSO/SCIM later depends on it; migration is expensive |
| D6 | Integration order | **Slack → Google Drive → Gmail (drafts first)**, Outlook as a parallel adapter | Google verification is the long pole; Slack gives a real pilot fastest |
| D7 | Browser automation | **Defer to Phase 4, API-first** | Security surface and operational cost; not required to prove the value |
| D8 | Billing timing | **Meter from Phase 2, Stripe invoicing in Phase 5** | Usage data is cheap to add early and painful to backfill |

Also required from you: Azure subscription access, IdP tenant, Temporal Cloud account,
OpenAI API key, Slack app creation, Google Cloud project, Stripe account. None of these
are needed to start Phase 1 scaffolding, but they gate the phase exits.

---

## What I would push back on in the brief

1. **“Temporal in the first MVP” is right for the workflow, wrong as a day-one dependency.**
   Build assignment CRUD and approvals against an interface in Phases 1–2, then bind to
   Temporal Cloud in Phase 3. This keeps the critical path moving.
2. **Google integrations are a schedule risk, not an engineering one.** Restricted Gmail
   scopes involve verification and a CASA assessment. Lead with Slack, ship Gmail as
   drafts in a test tenant, and start the Google process immediately.
3. **SolidStart is a deliberate bet.** It preserves the Solid design system and adds SSR,
   but it means running Nitro in production and owning SSR hydration edge cases. Mitigate
   with thin server functions, Playwright SSR tests and generated API types.
4. **The 8-screen navigation is more surface than the MVP needs.** Settings and Performance
   ship as thin read-only views; the trust loop (assignments → approvals → audit) is the
   product.
5. **Browser automation is the wrong first tool.** Every hour spent on Playwright is an
   hour not spent on the authorization gateway, which is the actual moat.
6. **One employee role is enough.** Alex must be excellent before a second template exists.

---

## Approval gate

Phase 1 will not begin until D2–D8 are settled (D1 is decided: SolidStart + Kobalte + TanStack Query). On approval I will open the new private
monorepo, scaffold the three deployables, stand up Postgres + Temporal dev locally, and
land Phase 1 in reviewable PRs with the tenant-isolation test suite as the first gate.
