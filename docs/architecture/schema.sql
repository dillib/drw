-- AI Employee Platform — Phase 0 schema proposal (PostgreSQL 16 + pgvector)
--
-- Conventions
--   * UUID primary keys, timestamptz everywhere.
--   * Every customer-owned table carries org_id.
--   * Composite references prevent cross-tenant links.
--   * RLS is enabled on tenant tables; the API sets `app.org_id` per transaction
--     with SET LOCAL. The app role must not have BYPASSRLS.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TYPE member_role AS ENUM ('owner', 'admin', 'manager', 'viewer');
CREATE TYPE employee_status AS ENUM ('draft', 'active', 'paused', 'offboarded');
CREATE TYPE assignment_status AS ENUM (
  'draft', 'queued', 'running', 'awaiting_approval',
  'delivered', 'failed', 'cancelled'
);
CREATE TYPE approval_status AS ENUM ('pending', 'approved', 'rejected', 'expired');
CREATE TYPE risk_tier AS ENUM ('low', 'medium', 'high', 'prohibited');
CREATE TYPE integration_status AS ENUM ('disconnected', 'connected', 'error', 'mock');
CREATE TYPE run_status AS ENUM ('pending', 'running', 'waiting', 'completed', 'failed');

-- ---------------------------------------------------------------------------
-- Tenancy and identity
-- ---------------------------------------------------------------------------

CREATE TABLE organizations (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL,
  slug        text NOT NULL UNIQUE,
  plan        text NOT NULL DEFAULT 'pilot',
  region      text NOT NULL DEFAULT 'eastus',
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idp_subject   text NOT NULL UNIQUE,
  email         text NOT NULL UNIQUE,
  display_name  text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE memberships (
  org_id    uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id   uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role      member_role NOT NULL DEFAULT 'viewer',
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id, user_id)
);

-- ---------------------------------------------------------------------------
-- AI employees
-- ---------------------------------------------------------------------------

CREATE TABLE employee_roles (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key          text NOT NULL UNIQUE,             -- e.g. business_operations_associate
  title        text NOT NULL,
  description  text NOT NULL,
  default_risk_ceiling risk_tier NOT NULL DEFAULT 'medium',
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE employees (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id         uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  role_id        uuid REFERENCES employee_roles(id),
  name           text NOT NULL,
  title          text NOT NULL,
  department     text NOT NULL,
  manager_user_id uuid,
  status         employee_status NOT NULL DEFAULT 'draft',
  instructions   text NOT NULL DEFAULT '',
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id),
  FOREIGN KEY (org_id, manager_user_id) REFERENCES memberships(org_id, user_id)
);

CREATE TABLE employee_responsibilities (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       uuid NOT NULL,
  employee_id  uuid NOT NULL,
  position     int  NOT NULL,
  text         text NOT NULL,
  UNIQUE (org_id, employee_id, position),
  FOREIGN KEY (org_id, employee_id) REFERENCES employees(org_id, id) ON DELETE CASCADE
);

CREATE TABLE employee_permissions (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       uuid NOT NULL,
  employee_id  uuid NOT NULL,
  capability   text NOT NULL,                    -- e.g. slack.post, mail.send, drive.write
  scope        jsonb NOT NULL DEFAULT '{}',      -- channel ids, folder ids, labels
  risk         risk_tier NOT NULL DEFAULT 'low',
  granted_by   uuid,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, employee_id, capability),
  FOREIGN KEY (org_id, employee_id) REFERENCES employees(org_id, id) ON DELETE CASCADE
);

-- ---------------------------------------------------------------------------
-- Integrations and secrets
-- ---------------------------------------------------------------------------

CREATE TABLE integrations (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  provider     text NOT NULL,                    -- slack | google | microsoft
  external_id  text,
  status       integration_status NOT NULL DEFAULT 'disconnected',
  scopes       text[] NOT NULL DEFAULT '{}',
  metadata     jsonb NOT NULL DEFAULT '{}',
  connected_at timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, provider),
  UNIQUE (org_id, id)
);

-- Only opaque Key Vault references live here; never token material.
CREATE TABLE integration_credentials (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id         uuid NOT NULL,
  integration_id uuid NOT NULL,
  vault_ref      text NOT NULL,
  expires_at     timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, integration_id),
  FOREIGN KEY (org_id, integration_id) REFERENCES integrations(org_id, id) ON DELETE CASCADE
);
-- ---------------------------------------------------------------------------
-- Assignments and execution
-- ---------------------------------------------------------------------------

CREATE TABLE assignments (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id         uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  employee_id    uuid NOT NULL,
  created_by     uuid NOT NULL,
  title          text NOT NULL,
  objective      text NOT NULL,
  expected_output text NOT NULL,
  priority       int NOT NULL DEFAULT 2,          -- 1 high .. 3 low
  due_at         timestamptz,
  status         assignment_status NOT NULL DEFAULT 'draft',
  failure_reason text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id),
  FOREIGN KEY (org_id, employee_id) REFERENCES employees(org_id, id),
  FOREIGN KEY (org_id, created_by) REFERENCES memberships(org_id, user_id)
);

CREATE TABLE assignment_steps (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id        uuid NOT NULL,
  assignment_id uuid NOT NULL,
  position      int NOT NULL,
  kind          text NOT NULL,                    -- plan | tool_call | approval | verify | deliver
  status        text NOT NULL DEFAULT 'pending',
  tool          text,
  input         jsonb,
  output        jsonb,
  error         text,
  started_at    timestamptz,
  finished_at   timestamptz,
  UNIQUE (org_id, assignment_id, position),
  FOREIGN KEY (org_id, assignment_id) REFERENCES assignments(org_id, id) ON DELETE CASCADE
);

CREATE TABLE workflow_runs (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id         uuid NOT NULL,
  assignment_id  uuid NOT NULL,
  temporal_workflow_id text NOT NULL,
  temporal_run_id      text NOT NULL,
  status         run_status NOT NULL DEFAULT 'pending',
  checkpoint     jsonb NOT NULL DEFAULT '{}',
  started_at     timestamptz,
  finished_at    timestamptz,
  UNIQUE (org_id, assignment_id),
  FOREIGN KEY (org_id, assignment_id) REFERENCES assignments(org_id, id) ON DELETE CASCADE
);

-- ---------------------------------------------------------------------------
-- Memory
-- ---------------------------------------------------------------------------

CREATE TABLE employee_memory (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id         uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  employee_id    uuid NOT NULL,
  assignment_id  uuid,
  kind           text NOT NULL,                   -- fact | episode | summary
  content        text NOT NULL,
  source_type    text NOT NULL,                   -- assignment | document | message | user
  source_id      text,
  source_acl     jsonb NOT NULL DEFAULT '{}',     -- principals allowed to see the source
  classification text NOT NULL DEFAULT 'internal',
  confidence     numeric(3,2) NOT NULL DEFAULT 0.80,
  embedding      vector(1536),
  created_at     timestamptz NOT NULL DEFAULT now(),
  stale_at       timestamptz,
  FOREIGN KEY (org_id, employee_id) REFERENCES employees(org_id, id) ON DELETE CASCADE,
  FOREIGN KEY (org_id, assignment_id) REFERENCES assignments(org_id, id)
);

CREATE INDEX employee_memory_embedding_idx
  ON employee_memory USING hnsw (embedding vector_cosine_ops);
CREATE INDEX employee_memory_scope_idx
  ON employee_memory (org_id, employee_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- Approvals and deliverables
-- ---------------------------------------------------------------------------

CREATE TABLE approvals (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id         uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  assignment_id  uuid NOT NULL,
  step_id        uuid,
  requested_by_employee uuid NOT NULL,
  action         text NOT NULL,                   -- e.g. mail.send
  action_hash    text NOT NULL,                   -- hash of the exact payload
  risk           risk_tier NOT NULL,
  payload        jsonb NOT NULL,
  evidence       jsonb NOT NULL DEFAULT '{}',
  reason         text NOT NULL,
  status         approval_status NOT NULL DEFAULT 'pending',
  decided_by     uuid,
  decided_at     timestamptz,
  expires_at     timestamptz NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id),
  FOREIGN KEY (org_id, assignment_id) REFERENCES assignments(org_id, id) ON DELETE CASCADE,
  FOREIGN KEY (org_id, decided_by) REFERENCES memberships(org_id, user_id)
);
CREATE INDEX approvals_pending_idx ON approvals (org_id, status, created_at);

CREATE TABLE deliverables (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id        uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  assignment_id uuid NOT NULL,
  filename      text NOT NULL,
  content_type  text NOT NULL,
  size_bytes    bigint NOT NULL,
  storage_key   text NOT NULL,
  checksum      text NOT NULL,
  summary       text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, id),
  FOREIGN KEY (org_id, assignment_id) REFERENCES assignments(org_id, id) ON DELETE CASCADE
);

-- ---------------------------------------------------------------------------
-- Audit, evaluations, billing
-- ---------------------------------------------------------------------------

CREATE TABLE audit_events (
  id           bigserial PRIMARY KEY,
  org_id       uuid NOT NULL,
  actor_type   text NOT NULL,                    -- user | employee | system
  actor_id     uuid,
  action       text NOT NULL,
  target_type  text,
  target_id    uuid,
  risk         risk_tier,
  outcome      text NOT NULL,                    -- allowed | denied | approved | rejected | failed
  metadata     jsonb NOT NULL DEFAULT '{}',
  trace_id     text,
  prev_hash    text,
  hash         text NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_org_time_idx ON audit_events (org_id, created_at DESC);
-- App role: INSERT, SELECT only. Enforce with grants, not triggers.
REVOKE UPDATE, DELETE ON audit_events FROM PUBLIC;

CREATE TABLE evaluations (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id         uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  assignment_id  uuid NOT NULL,
  deliverable_id uuid,
  evaluator_type text NOT NULL,                  -- human | automated
  score          numeric(4,2),
  accepted       boolean,
  rework_required boolean NOT NULL DEFAULT false,
  notes          text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (org_id, assignment_id) REFERENCES assignments(org_id, id) ON DELETE CASCADE
);

CREATE TABLE subscriptions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id        uuid NOT NULL UNIQUE REFERENCES organizations(id) ON DELETE CASCADE,
  stripe_customer_id text UNIQUE,
  stripe_price_id    text,
  status        text NOT NULL DEFAULT 'trialing',
  current_period_end timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE usage_records (
  id           bigserial PRIMARY KEY,
  org_id       uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  metric       text NOT NULL,                    -- assignments | tokens | tool_calls | storage
  quantity     numeric(14,3) NOT NULL,
  assignment_id uuid,
  recorded_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX usage_org_metric_time_idx ON usage_records (org_id, metric, recorded_at);

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION app_org() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('app.org_id', true), '')::uuid
$$;

-- The signed-in human, used only for constrained self-scoped reads
-- (membership and org switcher). Never used to authorize employee actions.
CREATE OR REPLACE FUNCTION app_user() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('app.user_id', true), '')::uuid
$$;

DO $$
DECLARE
  tbl text;
  tenant_tables text[] := ARRAY[
    'employees', 'employee_responsibilities', 'employee_permissions',
    'integrations', 'integration_credentials',
    'assignments', 'assignment_steps', 'workflow_runs',
    'employee_memory', 'approvals', 'deliverables',
    'audit_events', 'evaluations', 'usage_records', 'subscriptions'
  ];
BEGIN
  FOREACH tbl IN ARRAY tenant_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (org_id = app_org()) WITH CHECK (org_id = app_org())',
      tbl
    );
  END LOOP;
END $$;

ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE organizations FORCE ROW LEVEL SECURITY;
CREATE POLICY org_self ON organizations
  USING (id = app_org()) WITH CHECK (id = app_org());
-- A user may read the orgs they belong to (org switcher, onboarding).
CREATE POLICY org_membership_read ON organizations FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.org_id = organizations.id AND m.user_id = app_user()
    )
  );

-- Memberships: reads are self-scoped (org switcher works before an org is
-- selected); every write, update and delete is pinned to the active org.
-- Two policies, not one FOR ALL: a shared USING clause would let a session
-- delete or move its own membership row in another tenant.
ALTER TABLE memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE memberships FORCE ROW LEVEL SECURITY;
CREATE POLICY memberships_read ON memberships FOR SELECT
  USING (org_id = app_org() OR user_id = app_user());
CREATE POLICY memberships_write ON memberships
  USING (org_id = app_org())
  WITH CHECK (org_id = app_org());

CREATE INDEX memberships_user_idx ON memberships (user_id);

-- The application connects as app_runtime:
--   GRANT USAGE ON SCHEMA public TO app_runtime;
--   GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_runtime;
--   REVOKE UPDATE, DELETE ON audit_events FROM app_runtime;
--   GRANT USAGE, SELECT ON SEQUENCE audit_events_id_seq, usage_records_id_seq TO app_runtime;
-- and sets the tenant per transaction:
--   SET LOCAL app.org_id = '<org uuid>';
--   SET LOCAL app.user_id = '<user uuid>';   -- only for self-scoped reads
