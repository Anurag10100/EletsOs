-- WO-13: Content Library metadata, file storage path, and full-text search.

ALTER TABLE memory_items
  ADD COLUMN IF NOT EXISTS content_type text NOT NULL DEFAULT 'document',
  ADD COLUMN IF NOT EXISTS content_at timestamptz,
  ADD COLUMN IF NOT EXISTS file_path text;

CREATE INDEX IF NOT EXISTS memory_items_content_type_idx ON memory_items(content_type);
CREATE INDEX IF NOT EXISTS memory_items_content_at_idx ON memory_items(content_at DESC NULLS LAST);
CREATE INDEX IF NOT EXISTS memory_items_created_at_idx ON memory_items(created_at DESC);

CREATE INDEX IF NOT EXISTS memory_items_search_idx ON memory_items
  USING gin (
    to_tsvector(
      'english',
      coalesce(title, '') || ' ' || coalesce(content, '') || ' ' || coalesce(transcript, '')
    )
  );
