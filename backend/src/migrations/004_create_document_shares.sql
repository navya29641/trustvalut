-- 004_create_document_shares.sql
CREATE TABLE IF NOT EXISTS document_shares (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  shared_with_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  shared_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  permission VARCHAR(20) NOT NULL CHECK (permission IN ('VIEW', 'DOWNLOAD', 'NO_ACCESS')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ NULL,
  CONSTRAINT uq_document_share_recipient UNIQUE (document_id, shared_with_user_id)
);

CREATE INDEX IF NOT EXISTS idx_document_shares_document_id ON document_shares (document_id);
CREATE INDEX IF NOT EXISTS idx_document_shares_recipient ON document_shares (shared_with_user_id);
CREATE INDEX IF NOT EXISTS idx_document_shares_active
  ON document_shares (document_id, shared_with_user_id)
  WHERE revoked_at IS NULL AND permission IN ('VIEW', 'DOWNLOAD');
