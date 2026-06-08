-- EletsOS initial PostgreSQL schema (WO-2).
-- Realizes the operational-data storage contracts from the Data Layer blueprint.
-- Application query logic lives in feature work orders; this file is schema only.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS vector;

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------

DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('admin', 'manager', 'user');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE account_status AS ENUM ('active', 'deactivated');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE event_status AS ENUM ('active', 'completed', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE task_status AS ENUM ('todo', 'in_progress', 'blocked', 'done');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE milestone_status AS ENUM ('upcoming', 'in_progress', 'complete', 'at_risk');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE risk_severity AS ENUM ('low', 'medium', 'high');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE risk_status AS ENUM ('open', 'resolved');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE deal_stage AS ENUM ('prospecting', 'qualified', 'proposal', 'negotiation', 'won', 'lost');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE memory_processing_status AS ENUM ('pending', 'processing', 'ready', 'failed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE opportunity_status AS ENUM ('active', 'in_progress', 'dismissed', 'acted_on');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE recommendation_status AS ENUM ('active', 'dismissed', 'acted_on');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE notification_status AS ENUM ('pending', 'delivered', 'read');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE duplicate_status AS ENUM ('pending', 'merged', 'dismissed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE briefing_type AS ENUM ('scheduled', 'on_demand');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---------------------------------------------------------------------------
-- Identity & access
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS roles (
  name        user_role PRIMARY KEY,
  description text NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  display_name  text NOT NULL,
  role          user_role NOT NULL REFERENCES roles(name),
  status        account_status NOT NULL DEFAULT 'active',
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER users_set_updated_at BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Session audit records. Live refresh-token state is held in Redis (Auth blueprint);
-- this table records issued sessions for audit and concurrent-session limits.
CREATE TABLE IF NOT EXISTS sessions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  refresh_token_id text NOT NULL UNIQUE,
  user_agent    text,
  ip_address    inet,
  created_at    timestamptz NOT NULL DEFAULT now(),
  expires_at    timestamptz NOT NULL,
  revoked_at    timestamptz
);
CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions(user_id);

-- ---------------------------------------------------------------------------
-- Events, execution (Autonomous Project Manager)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS events (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title         text NOT NULL,
  vertical      text,
  status        event_status NOT NULL DEFAULT 'active',
  event_date    date,
  revenue_target numeric(14, 2),
  source_draft_id uuid,
  lead_user_id  uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER events_set_updated_at BEFORE UPDATE ON events
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE INDEX IF NOT EXISTS events_status_idx ON events(status);

CREATE TABLE IF NOT EXISTS milestones (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id      uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  title         text NOT NULL,
  status        milestone_status NOT NULL DEFAULT 'upcoming',
  due_date      date,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER milestones_set_updated_at BEFORE UPDATE ON milestones
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE INDEX IF NOT EXISTS milestones_event_id_idx ON milestones(event_id);

CREATE TABLE IF NOT EXISTS tasks (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id      uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  milestone_id  uuid REFERENCES milestones(id) ON DELETE SET NULL,
  title         text NOT NULL,
  description   text,
  status        task_status NOT NULL DEFAULT 'todo',
  assignee_id   uuid REFERENCES users(id) ON DELETE SET NULL,
  due_date      date,
  last_activity_at timestamptz NOT NULL DEFAULT now(),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER tasks_set_updated_at BEFORE UPDATE ON tasks
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE INDEX IF NOT EXISTS tasks_event_id_idx ON tasks(event_id);
CREATE INDEX IF NOT EXISTS tasks_assignee_id_idx ON tasks(assignee_id);
CREATE INDEX IF NOT EXISTS tasks_status_idx ON tasks(status);

-- Task dependency edges (blocker -> dependent). Cycle prevention is enforced
-- in application logic (TaskController); the unique constraint prevents dupes.
CREATE TABLE IF NOT EXISTS task_dependencies (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id         uuid NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  depends_on_task_id uuid NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  created_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT task_dependencies_unique UNIQUE (task_id, depends_on_task_id),
  CONSTRAINT task_dependencies_no_self CHECK (task_id <> depends_on_task_id)
);

CREATE TABLE IF NOT EXISTS risk_flags (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id      uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  task_id       uuid REFERENCES tasks(id) ON DELETE CASCADE,
  severity      risk_severity NOT NULL DEFAULT 'medium',
  status        risk_status NOT NULL DEFAULT 'open',
  reason        text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  resolved_at   timestamptz
);
CREATE INDEX IF NOT EXISTS risk_flags_event_id_idx ON risk_flags(event_id);
CREATE INDEX IF NOT EXISTS risk_flags_status_idx ON risk_flags(status);

-- ---------------------------------------------------------------------------
-- Revenue Intelligence
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS deals (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id        uuid REFERENCES events(id) ON DELETE SET NULL,
  organization_id text,                       -- Neo4j Organization node id
  hubspot_deal_id text UNIQUE,                -- system-of-record id in HubSpot
  idempotency_key text UNIQUE,               -- prevents duplicate creation on sync retries
  name            text NOT NULL,
  stage           deal_stage NOT NULL DEFAULT 'prospecting',
  amount          numeric(14, 2),
  owner_id        uuid REFERENCES users(id) ON DELETE SET NULL,
  last_activity_at timestamptz NOT NULL DEFAULT now(),
  closed_at       timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER deals_set_updated_at BEFORE UPDATE ON deals
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE INDEX IF NOT EXISTS deals_event_id_idx ON deals(event_id);
CREATE INDEX IF NOT EXISTS deals_stage_idx ON deals(stage);
CREATE INDEX IF NOT EXISTS deals_owner_id_idx ON deals(owner_id);

CREATE TABLE IF NOT EXISTS revenue_forecasts (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id      uuid REFERENCES events(id) ON DELETE CASCADE,
  weighted_amount numeric(14, 2) NOT NULL DEFAULT 0,
  best_case_amount numeric(14, 2) NOT NULL DEFAULT 0,
  worst_case_amount numeric(14, 2) NOT NULL DEFAULT 0,
  calculated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS revenue_forecasts_event_id_idx ON revenue_forecasts(event_id);

-- ---------------------------------------------------------------------------
-- Organizational Memory (+ pgvector embeddings)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS memory_items (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title         text NOT NULL,
  content       text,
  transcript    text,
  summary       text,
  source        text NOT NULL DEFAULT 'upload',  -- upload | gmail | whatsapp | ...
  source_external_id text,                        -- e.g. Gmail thread id (dedupe key)
  processing_status memory_processing_status NOT NULL DEFAULT 'pending',
  uploaded_by   uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT memory_items_source_external_unique UNIQUE (source, source_external_id)
);
CREATE TRIGGER memory_items_set_updated_at BEFORE UPDATE ON memory_items
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE INDEX IF NOT EXISTS memory_items_status_idx ON memory_items(processing_status);

-- Vector embeddings for semantic search (OpenAI-compatible 1536-dim vectors).
CREATE TABLE IF NOT EXISTS memory_item_embeddings (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  memory_item_id uuid NOT NULL REFERENCES memory_items(id) ON DELETE CASCADE,
  chunk_index   integer NOT NULL DEFAULT 0,
  embedding     vector(1536) NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT memory_item_embeddings_unique UNIQUE (memory_item_id, chunk_index)
);
-- HNSW index for cosine-distance similarity search (matches the AI Agent Service `<=>` contract).
CREATE INDEX IF NOT EXISTS memory_item_embeddings_hnsw_idx
  ON memory_item_embeddings USING hnsw (embedding vector_cosine_ops);

-- Entity links from Memory Items to Ecosystem Graph nodes (Neo4j ids).
CREATE TABLE IF NOT EXISTS memory_item_links (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  memory_item_id uuid NOT NULL REFERENCES memory_items(id) ON DELETE CASCADE,
  entity_id     text NOT NULL,            -- Neo4j Person/Organization node id
  entity_type   text NOT NULL,           -- person | organization
  confirmed     boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT memory_item_links_unique UNIQUE (memory_item_id, entity_id)
);

-- ---------------------------------------------------------------------------
-- Opportunity Engine
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS signals (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source        text NOT NULL,           -- news | gov_feed | linkedin | ...
  external_id   text,
  title         text NOT NULL,
  body          text,
  vertical      text,
  observed_at   timestamptz NOT NULL DEFAULT now(),
  created_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT signals_source_external_unique UNIQUE (source, external_id)
);
CREATE INDEX IF NOT EXISTS signals_vertical_idx ON signals(vertical);

CREATE TABLE IF NOT EXISTS opportunities (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title         text NOT NULL,
  vertical      text,
  summary       text,
  confidence    numeric(4, 3),           -- 0.000 - 1.000
  status        opportunity_status NOT NULL DEFAULT 'active',
  source_event_draft_id uuid,
  dismissed_at  timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER opportunities_set_updated_at BEFORE UPDATE ON opportunities
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE INDEX IF NOT EXISTS opportunities_status_idx ON opportunities(status);

CREATE TABLE IF NOT EXISTS opportunity_signals (
  opportunity_id uuid NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  signal_id     uuid NOT NULL REFERENCES signals(id) ON DELETE CASCADE,
  PRIMARY KEY (opportunity_id, signal_id)
);

-- ---------------------------------------------------------------------------
-- Decision Intelligence
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS briefings (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type          briefing_type NOT NULL DEFAULT 'scheduled',
  content       text NOT NULL,
  generated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS briefings_generated_at_idx ON briefings(generated_at DESC);

CREATE TABLE IF NOT EXISTS recommendations (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title         text NOT NULL,
  rationale     text,
  supporting_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  status        recommendation_status NOT NULL DEFAULT 'active',
  result_event_draft_id uuid,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER recommendations_set_updated_at BEFORE UPDATE ON recommendations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE INDEX IF NOT EXISTS recommendations_status_idx ON recommendations(status);

-- ---------------------------------------------------------------------------
-- Ecosystem Graph support (duplicate review/merge live in PostgreSQL)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS duplicate_candidates (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type   text NOT NULL,           -- person | organization
  node_id_a     text NOT NULL,
  node_id_b     text NOT NULL,
  match_score   numeric(4, 3),
  status        duplicate_status NOT NULL DEFAULT 'pending',
  created_at    timestamptz NOT NULL DEFAULT now(),
  resolved_at   timestamptz,
  CONSTRAINT duplicate_candidates_pair_unique UNIQUE (entity_type, node_id_a, node_id_b)
);
CREATE INDEX IF NOT EXISTS duplicate_candidates_status_idx ON duplicate_candidates(status);

CREATE TABLE IF NOT EXISTS merge_history (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type   text NOT NULL,
  surviving_node_id text NOT NULL,
  removed_node_id text NOT NULL,
  performed_by  uuid REFERENCES users(id) ON DELETE SET NULL,
  performed_at  timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Real-time notifications (persistent log)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS notification_log (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type          text NOT NULL,
  payload       jsonb NOT NULL DEFAULT '{}'::jsonb,
  status        notification_status NOT NULL DEFAULT 'pending',
  created_at    timestamptz NOT NULL DEFAULT now(),
  read_at       timestamptz
);
CREATE INDEX IF NOT EXISTS notification_log_user_status_idx ON notification_log(user_id, status);

-- ---------------------------------------------------------------------------
-- Integrations
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS oauth_tokens (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  integration   text NOT NULL,           -- hubspot | gmail | zoho | whatsapp | linkedin
  account_ref   text NOT NULL,           -- which connected account/user
  access_token_encrypted text NOT NULL,  -- AES-256 ciphertext (Integration Worker owns the key)
  refresh_token_encrypted text,
  expires_at    timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT oauth_tokens_unique UNIQUE (integration, account_ref)
);
CREATE TRIGGER oauth_tokens_set_updated_at BEFORE UPDATE ON oauth_tokens
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS integration_sync_state (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  integration   text NOT NULL UNIQUE,
  last_synced_at timestamptz,
  cursor        text,
  healthy       boolean NOT NULL DEFAULT true,
  last_error    text,
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER integration_sync_state_set_updated_at BEFORE UPDATE ON integration_sync_state
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
