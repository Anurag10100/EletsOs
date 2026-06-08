-- Enable PostgreSQL extensions required by EletsOS.
-- Table DDL and schema migrations are owned by WO-2; this file only ensures
-- the required extensions exist on a freshly provisioned database.

CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
