# AI Prompt & Verification Log

Honest log of prompts used while building, hardening, and deploying TrustVault, what the AI/tools produced, what bugs or security gaps were found during testing, and the fixes applied with proving tests and commit references.

Repository: `https://github.com/navya29641/trustvalut`

---

## Entry 1 — 2026-12-08 — Authorisation & Revocation Race Protection (`accessService.js`)

- **Commit**: [`7d8ec5d`](https://github.com/navya29641/trustvalut/commit/7d8ec5d3585ae4207019afb487a048990cf7cf21)
- **Area**: Authorisation / Access Control & Immediate Revocation

### Prompt Used
```text
Enforce VIEW vs DOWNLOAD document permissions and immediate access revocation on every backend request with zero permission caching.
```

### What Was Produced
- `backend/src/services/accessService.js` (`authorizeDocumentAccess`)
- `backend/src/controllers/shareController.js` (`shareDocument`, `revokeShare`)
- `backend/src/services/documentService.js` (`accessDocumentContent`)

### Mistake / Risk Discovered
- Checking `document_shares` with an unlocked `SELECT` allows a concurrent `VIEW` or `DOWNLOAD` request to pass authorization milliseconds before `DELETE /api/documents/:id/shares/:userId` commits `permission = 'NO_ACCESS'` and `revoked_at = NOW()`.
- Relying on UI button hiding (`canDownload`) alone would let a `VIEW`-only user call `/api/documents/:id/download` directly.

### How I Verified It
- Tested concurrent download vs revocation (`Promise.all`) and direct API calls to `/download` using a `VIEW`-only session cookie.

### Correction Made
- Wrapped file access in `withAuthorizedDocumentAccess` (`backend/src/services/accessService.js`) using a PostgreSQL transaction with `SELECT ... FOR SHARE` on `document_shares`, while `revokeShare` (`backend/src/controllers/shareController.js`) acquires `SELECT ... FOR UPDATE` before updating `permission = 'NO_ACCESS'` and `revoked_at = NOW()`.
- Explicitly enforced `requiredAction === 'DOWNLOAD' && share.permission !== 'DOWNLOAD'` -> HTTP `403 DOWNLOAD_FORBIDDEN` server-side on every request.

### Proving Test
- `backend/src/tests/security.test.js` (`TEST 3`, `TEST 9`, `TEST 10`, `TEST 17`) and `backend/src/tests/revocation.test.js` (`32/32` passing in `npm test`).

---

## Entry 2 — 2026-12-08 — Tamper-Evident Audit Trail & Owner Scoping (`auditService.js`, `005_create_audit_logs.sql`)

- **Commit**: [`7d8ec5d`](https://github.com/navya29641/trustvalut/commit/7d8ec5d3585ae4207019afb487a048990cf7cf21)
- **Area**: Audit Trail / Append-Only Enforcement & Authorisation

### Prompt Used
```text
Build an append-only SHA-256 hash-chained audit log that records every upload, share, revoke, view, download, and login, cannot be edited or deleted, and restricts document audit visibility to owners or admins.
```

### What Was Produced
- `backend/src/migrations/005_create_audit_logs.sql`
- `backend/src/services/auditService.js` (`recordAuditEvent`, `verifyAuditChain`)
- `backend/src/controllers/auditController.js` (`listAuditLogs`, `verifyAudit`)

### Mistake / Risk Discovered
- Without row-level serialization, two concurrent audit writes could read the same head hash and fork the SHA-256 chain.
- PostgreSQL `JSONB` does not guarantee key order, so hashing `JSON.stringify(metadata)` directly can break chain verification after reading rows back from Postgres.
- When a document is deleted (`DELETE /api/documents/:id`), filtering `audit_logs` solely by `JOIN documents` would cause the owner to lose access to historical audit entries for that document.

### How I Verified It
- Tested `UPDATE` and `DELETE` SQL statements against `audit_logs`, concurrent action logging, and querying `/api/audit?documentId=<deletedId>` as owner vs non-owner.

### Correction Made
- Added `audit_chain_lock` singleton row (`SELECT ... FOR UPDATE`) in `005_create_audit_logs.sql` and `BEFORE UPDATE OR DELETE` trigger (`prevent_audit_log_mutation`).
- Implemented recursive key sorting (`canonicalizeValue` / `canonicalStringify`) in `backend/src/services/auditService.js`.
- Preserved `ownerId` inside `metadata` and updated `listAuditLogs` in `backend/src/controllers/auditController.js` to check both `documents.owner_id` and historical `metadata->>'ownerId'`, while returning `403` to non-owners.

### Proving Test
- `backend/src/tests/migrations.test.js`, `backend/src/tests/audit.test.js`, and `backend/src/tests/security.test.js` (`TEST 12`, `TEST 13`, `TEST 14`).

---

## Entry 3 — 2026-12-09 — Local Dev Watcher Crash & CORS `500` on Loopback Origins (`backend/package.json`, `app.js`)

- **Commit**: [`14c2bd1`](https://github.com/navya29641/trustvalut/commit/14c2bd1d7a97b143b16d35d4eabc6610efb6f994)
- **Area**: Authentication Session Reliability & CORS Handling

### Prompt Used
```text
Fix login and registration errors in local dev and configure single-domain production serving on Render.
```

### What Was Produced
- Root `package.json` using `concurrently`
- `backend/package.json` `"dev": "node --watch src/server.js"`
- `backend/src/app.js` CORS middleware and `frontend/dist` static serving

### Mistake / Wrong Behavior Discovered
- `node --watch src/server.js` watched the entire `backend/` directory, including `.tmp-local-pgdata/` (used by PGlite in `LOCAL_DEV_FALLBACK=true`). Every database write during registration or failed login restarted Express mid-request, causing Vite proxy `ECONNRESET` failures.
- When a browser sent an `Origin` other than `http://localhost:5173` (e.g., `http://127.0.0.1:5173`), `app.js` passed a plain `Error('Origin not allowed by CORS')` to `errorHandler`, which returned HTTP `500 Internal server error` instead of `403`.
- Also noticed `build:render` ran `npm --prefix frontend install` without `--include=dev`, which would omit `vite` when Render sets `NODE_ENV=production`.

### How I Verified It
- Observed `[BACKEND] Restarting 'src/server.js'` and `[vite] http proxy error: /api/auth/register ECONNRESET` in dev server logs, and observed `500` on `POST /api/auth/login` with `Origin: http://127.0.0.1:5173`.

### Correction Made
- Changed `backend/package.json` `"dev"` to `node --watch-path=src src/server.js`.
- Updated `backend/src/app.js` to return `new AppError(403, 'Origin not allowed by CORS', 'CORS_ORIGIN_DENIED')`, allow same-origin + `RENDER_EXTERNAL_URL` in production, and allow local loopback origins in non-production.
- Updated root `package.json` `"build:render"` to pass `--include=dev` for `frontend`.

### Proving Test
- Verified live `POST /api/auth/register` -> `201`, `POST /api/auth/login` -> `200`, `Origin: https://evil.example` -> `403 CORS_ORIGIN_DENIED`, and `npm test` (`30/30` passing at that commit).

---

## Entry 4 — 2026-12-09 — Removing Mandatory Supabase Dependency with PostgreSQL Private Blob Storage (`006_create_document_blobs.sql`, `storage.js`)

- **Commit**: [`1522faa`](https://github.com/navya29641/trustvalut/commit/1522faa986e3d8f985e999fa6a728ac506fe4cf2)
- **Area**: Private File Storage & Production Persistence

### Prompt Used
```text
Update TrustVault production deployment so it runs on Render + PostgreSQL without requiring Supabase Storage.
```

### What Was Produced
- `backend/src/migrations/006_create_document_blobs.sql`
- Updated `backend/src/config/storage.js` and `backend/src/server.js`

### Mistake / Gap in Initial Design
- `backend/src/server.js` threw `Supabase private storage environment variables are required in production` on boot if `SUPABASE_*` vars were absent, while Render's container filesystem is ephemeral (wiping local uploads on restart/redeploy).

### How I Verified It
- Audited `backend/src/server.js` startup checks and `backend/src/config/storage.js` storage branches under `NODE_ENV=production`.

### Correction Made
- Added `document_blobs` (`storage_key`, `content_type`, `data BYTEA`) via `006_create_document_blobs.sql`.
- Updated `storage.js` (`shouldUsePostgresStorage()`) so production automatically stores, reads, and deletes validated file bytes privately in PostgreSQL whenever Supabase is not configured, while preserving `SAFE_KEY_REGEX` path-traversal rejection and zero public URLs.

### Proving Test
- Added PostgreSQL `STORAGE_DRIVER=postgres` `BYTEA` upload/download/delete + missing-object assertions in `backend/src/tests/migrations.test.js`.

---

## Entry 5 — 2026-12-09 — Vercel Cross-Origin Registration `404 Resource not found` (`frontend/src/services/api.js`)

- **Commit**: [`fb249c8`](https://github.com/navya29641/trustvalut/commit/fb249c8cb5d0dbc682f9031b15ac58ad9edf2d84)
- **Area**: Frontend-to-Backend API Configuration & Cross-Origin Auth

### Prompt Used
```text
Diagnose why creating an account on https://trustvalut-roan.vercel.app returns "Resource not found" against the Render backend.
```

### What Was Produced
- `resolveApiBaseUrl()` in `frontend/src/services/api.js`

### Mistake / Bug Discovered
- Inspecting the deployed Vercel bundle (`assets/index-B-sF6Wxa.js`) showed `VITE_API_URL` had been configured as `https://trustvalut-1-5jx7.onrender.com` without the trailing `/api`.
- Axios sent `POST https://trustvalut-1-5jx7.onrender.com/auth/register` instead of `/api/auth/register`, hitting Express's `notFoundHandler` (`404 Resource not found`).
- Earlier, `git config user.email` also held the placeholder `YOUR_GITHUB_EMAIL`, causing Vercel Hobby to block redeployments (fixed in commit [`2a182c6`](https://github.com/navya29641/trustvalut/commit/2a182c6b10af75afc8a5952273f99cbcdacdfb04)).

### How I Verified It
- Fetched the live Vercel JS bundle to inspect the embedded Render URL and probed `GET https://trustvalut-1-5jx7.onrender.com/api/health` (`200`) and CORS `OPTIONS` (`204`).

### Correction Made
- Added `resolveApiBaseUrl()` in `frontend/src/services/api.js` to strip trailing slashes and automatically append `/api` when `VITE_API_URL` is a bare backend origin.

### Proving Verification
- Verified live `POST /api/auth/register` (`201`), `tv_session` cookie (`HttpOnly; Secure; SameSite=None`), and full `G1`–`G5` flows against `https://trustvalut-roan.vercel.app/` -> `https://trustvalut-1-5jx7.onrender.com/api`.

---

## Entry 6 — 2026-12-09 — Expiring Shares, Active Session Revocation & Integrity Verification (`007_add_share_expiration.sql`, `authService.js`, `documentService.js`)

- **Commit**: [`7e49c32`](https://github.com/navya29641/trustvalut/commit/7e49c32948f4eed8404f5840f93b2e0bdcf9d963)
- **Area**: Authorisation Expiration, Session Controls & File Integrity

### Prompt Used
```text
Add time-limited document sharing, an active devices/sessions manager, SHA-256 file integrity verification, and upgrade the UI while preserving all G1-G5 security rules.
```

### What Was Produced
- `backend/src/migrations/007_add_share_expiration.sql`
- Updated `accessService.js`, `shareController.js`, `documentService.js`, `authService.js`, and React pages (`PermissionModal.jsx`, `SharedWithMe.jsx`, `Profile.jsx`, `MyDocuments.jsx`, `Login.jsx`, `Register.jsx`)

### Mistake / Security Pitfall Avoided
- Checking share expiration only in `SharedWithMe.jsx` would let a user with a stale tab or direct `/api/documents/:id/download` call keep accessing an expired share.
- Allowing `DELETE /api/auth/sessions/:sessionId` to revoke a session without checking `user_id = $2` or without `requireCsrf` would open an IDOR/CSRF vulnerability across user sessions.

### How I Verified It
- Tested expired share access (`expires_at <= NOW()`), cross-user session revocation, and non-owner `/api/documents/:id/verify` access via Vitest and live production probes.

### Correction Made
- Enforced `expires_at` checks directly inside `authorizeDocumentAccess` (`backend/src/services/accessService.js`) under `FOR SHARE` row locking.
- Scoped session revocation (`revokeSessionById`, `revokeOtherSessions`) strictly by `user_id = $2` with `requireAuth` + `requireCsrf` and audit logging (`REVOKE_SESSION`, `REVOKE_OTHER_SESSIONS`).
- Scoped `verifyDocumentIntegrity` (`GET /api/documents/:id/verify`) through `withAuthorizedDocumentAccess` and logged `VERIFY_INTEGRITY`.

### Proving Test
- `backend/src/tests/sharing.test.js`, `backend/src/tests/auth.test.js`, `backend/src/tests/document.test.js` (`8` test files, `32/32` tests passing in `npm test`) and live probes against `https://trustvalut-1-5jx7.onrender.com/api`.
