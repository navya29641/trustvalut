-- 007_add_share_expiration.sql
-- Adds optional time-limited expiration to document shares.
ALTER TABLE document_shares
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ NULL;

CREATE INDEX IF NOT EXISTS idx_document_shares_expires_at
  ON document_shares (expires_at)
  WHERE expires_at IS NOT NULL;
