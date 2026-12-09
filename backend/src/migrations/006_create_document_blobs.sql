-- 006_create_document_blobs.sql
-- Stores uploaded document bytes privately inside PostgreSQL when external
-- object storage (e.g. Supabase) is not configured.
CREATE TABLE IF NOT EXISTS document_blobs (
  storage_key VARCHAR(512) PRIMARY KEY,
  content_type VARCHAR(127) NOT NULL,
  data BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
