// EletsOS Ecosystem Graph constraints and indexes (WO-2).
// Realizes the Neo4j storage contracts from the Data Layer and Ecosystem Graph blueprints.
// Statements are idempotent (IF NOT EXISTS); the runner splits on ';'.

// Node-id uniqueness constraints.
CREATE CONSTRAINT person_id_unique IF NOT EXISTS
  FOR (p:Person) REQUIRE p.id IS UNIQUE;

CREATE CONSTRAINT organization_id_unique IF NOT EXISTS
  FOR (o:Organization) REQUIRE o.id IS UNIQUE;

CREATE CONSTRAINT topic_id_unique IF NOT EXISTS
  FOR (t:Topic) REQUIRE t.id IS UNIQUE;

CREATE CONSTRAINT topic_name_unique IF NOT EXISTS
  FOR (t:Topic) REQUIRE t.name IS UNIQUE;

CREATE CONSTRAINT event_node_id_unique IF NOT EXISTS
  FOR (e:EventNode) REQUIRE e.id IS UNIQUE;

// Full-text index over Person and Organization names for directory search.
CREATE FULLTEXT INDEX entity_name_fulltext IF NOT EXISTS
  FOR (n:Person|Organization) ON EACH [n.name];

// Property lookups used during traversal/filtering.
CREATE INDEX person_email_idx IF NOT EXISTS
  FOR (p:Person) ON (p.email);

CREATE INDEX organization_name_idx IF NOT EXISTS
  FOR (o:Organization) ON (o.name);

// Relationship-property index to accelerate relationship-type filtering on traversal.
CREATE INDEX relationship_kind_idx IF NOT EXISTS
  FOR ()-[r:RELATED_TO]-() ON (r.kind);
