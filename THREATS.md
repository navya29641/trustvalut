# TrustVault Threat Model & Security Analysis

## 1. Threat Model

### Assets Being Protected
1. **Confidential Documents**: Files uploaded by owners stored in a private Supabase Storage bucket and their metadata (`documents`).
2. **Access Control Matrix**: Ownership and recipient sharing state (`document_shares`: `VIEW`, `DOWNLOAD`, `NO_ACCESS`, `revoked_at`).
3. **Authentication Credentials & Sessions**: Argon2id password hashes (`users.password_hash`), HMAC-hashed session tokens (`sessions.token_hash`), and session-bound CSRF tokens.
4. **Tamper-Evident Audit Trail**: Append-only `audit_logs` records linked via SHA-256 hash chaining (`previous_hash` -> `current_hash`).
5. **Infrastructure Secrets**: `SUPABASE_SERVICE_ROLE_KEY`, `SESSION_SECRET`, and `DATABASE_URL`.

### Attacker Assumptions
- **Unauthenticated External Attacker**: Can send arbitrary HTTP requests to any API endpoint, brute-force logins, probe guessed UUIDs, or craft CSRF pages.
- **Authenticated Malicious Insider / Peer User**: Holds a valid session (e.g., Bob with `VIEW` access or David with zero shares), inspects network traffic, replays expired/revoked IDs, tampers with HTTP methods/parameters, or attempts privilege escalation.
- **Malicious Uploader**: Uploads polyglot, executable, HTML/XSS, or path-traversal payloads disguised with safe extensions.
- **Database Compromise / Privileged Tampering**: Attempts to alter or delete historical audit entries to cover tracks.

---

## 2. Threat-by-Threat Mitigations & Verification

### 2.1 Broken Object-Level Authorisation (BOLA / IDOR)
- **What can go wrong**: An attacker changes `:id` in `GET /api/documents/:id`, `/view`, `/download`, `DELETE /api/documents/:id`, or `GET /api/audit?documentId=...` to access another owner's document or audit log.
- **How TrustVault prevents it**: Every document route enforces `requireAuth` and delegates authorization to `authorizeDocumentAccess` / `withAuthorizedDocumentAccess` in `backend/src/services/accessService.js`. User identity comes exclusively from `req.user.id` resolved from the PostgreSQL `sessions` table. Audit queries in `backend/src/controllers/auditController.js` (`listAuditLogs`) filter by `documents.owner_id = req.user.id` and return `403` when a non-admin requests another owner's `documentId`.
- **Implementing code**: `backend/src/services/accessService.js`, `backend/src/controllers/auditController.js`.
- **Automated tests**: `TEST 1`, `TEST 5`, `TEST 6`, `TEST 10`, `TEST 11`, `TEST 16` in `backend/src/tests/security.test.js`.

### 2.2 Privilege Escalation
- **What can go wrong**: A `VIEW`-only recipient calls `/download`, or a non-owner calls `/share`, `/shares/:userId`, or `DELETE /api/documents/:id`, or registers with `"role": "ADMIN"`.
- **How TrustVault prevents it**:
  - `register` in `backend/src/controllers/authController.js` ignores any client-supplied role and hardcodes `'USER'`.
  - `authorizeDocumentAccess` strictly separates `VIEW` vs `DOWNLOAD` vs owner-only (`SHARE`, `REVOKE`, `VIEW_SHARES`, `DELETE`). `VIEW` recipients attempting `/download` receive HTTP `403`.
- **Implementing code**: `backend/src/controllers/authController.js`, `backend/src/services/accessService.js`, `backend/src/controllers/shareController.js`.
- **Automated tests**: `TEST 3`, `TEST 7`, `TEST 8`, `TEST 16` in `backend/src/tests/security.test.js`.

### 2.3 Session Hijacking & Session Fixation
- **What can go wrong**: Predictable tokens, XSS reading cookies, session fixation across login, or reuse of logged-out sessions.
- **How TrustVault prevents it**:
  - Session tokens are 256-bit `crypto.randomBytes(32)` values stored in PostgreSQL as `HMAC-SHA256` digests (`hashSessionToken`), never raw tokens.
  - Cookies are `HttpOnly`, `SameSite` (`lax` in dev, `none`+`Secure` in cross-origin prod), and `Secure` in production.
  - `login` and `register` revoke any existing session cookie on the request and issue a fresh session (`createSessionForUser`).
  - `logout` sets `sessions.revoked_at = NOW()` inside a DB transaction; `requireAuth` rejects any session where `revoked_at IS NOT NULL` or `expires_at <= NOW()`.
- **Implementing code**: `backend/src/middleware/authMiddleware.js`, `backend/src/controllers/authController.js`.
- **Automated tests**: `Phase 3` test in `backend/src/tests/auth.test.js`; `TEST 15` and `TEST 18` in `backend/src/tests/security.test.js`.

### 2.4 Cross-Site Request Forgery (CSRF)
- **What can go wrong**: A malicious third-party site triggers cookie-authenticated `POST` or `DELETE` requests (upload, share, revoke, delete, logout) on behalf of a logged-in user.
- **How TrustVault prevents it**:
  - Every session binds a 256-bit `csrf_token` in PostgreSQL.
  - `requireCsrf` in `backend/src/middleware/csrfMiddleware.js` validates the `X-CSRF-Token` request header against `req.session.csrfToken` using `crypto.timingSafeEqual` on all state-changing routes (`POST`, `PUT`, `PATCH`, `DELETE`).
  - CORS restricts cross-origin requests to `FRONTEND_URL` with explicit `allowedHeaders: ['Content-Type', 'X-CSRF-Token']`.
- **Implementing code**: `backend/src/middleware/csrfMiddleware.js`, `backend/src/app.js`.
- **Automated tests**: `auth.test.js` (missing CSRF on logout returns `403`) and `EXTRA` test in `security.test.js` (missing CSRF on share returns `403`).

### 2.5 File Upload Attacks
- **What can go wrong**: Attackers upload executables/HTML/SVG (XSS), spoof MIME headers, use `../` path traversal filenames, or upload huge files to exhaust memory/disk.
- **How TrustVault prevents it**:
  - `uploadMiddleware.js` limits uploads to 10 MB, 1 file per request, and allowlists safe extensions and MIME types.
  - `validateUploadedFileContent` inspects file magic bytes with `file-type` (`fileTypeFromBuffer`) to block disguised binaries/HTML (e.g., HTML uploaded as `.pdf`), rejects NUL bytes in text files, and parses JSON uploads.
  - Storage keys are always generated server-side as `docs/<ownerId>/<uuid>.<ext>` (`documentService.js`), and `storage.js` enforces `SAFE_KEY_REGEX` (`assertValidStorageKey`).
- **Implementing code**: `backend/src/middleware/uploadMiddleware.js`, `backend/src/services/documentService.js`, `backend/src/config/storage.js`.
- **Automated tests**: `migrations.test.js` (path traversal rejection) and `EXTRA` test in `security.test.js` (HTML disguised as PDF returns `400`).

### 2.6 Public URL Exposure
- **What can go wrong**: Exposing public storage bucket URLs or long-lived signed URLs lets anyone with the URL bypass revocation or share links externally.
- **How TrustVault prevents it**:
  - Production stores validated file bytes privately in PostgreSQL `document_blobs` (`006_create_document_blobs.sql`, `BYTEA`) by default, or in a private Supabase bucket when `SUPABASE_*` credentials are configured (`SUPABASE_SERVICE_ROLE_KEY` stays strictly server-side).
  - `storage.js` contains no `getPublicUrl` or `createSignedUrl` calls.
  - `GET /api/documents/:id/view` and `/download` fetch bytes server-side via `downloadObject` and stream them directly with `Cache-Control: no-store, no-cache, must-revalidate, private` and `X-Content-Type-Options: nosniff`.
- **Implementing code**: `backend/src/config/storage.js`, `backend/src/migrations/006_create_document_blobs.sql`, `backend/src/controllers/documentController.js`.
- **Automated tests**: `migrations.test.js` (PostgreSQL `BYTEA` round-trip) and `TEST 1`, `TEST 2`, `TEST 4`, `TEST 9` in `backend/src/tests/security.test.js`.

### 2.7 Permission Caching
- **What can go wrong**: Caching permissions in JWT claims, Redis, or browser `localStorage` causes revoked users to retain access until TTL expiry.
- **How TrustVault prevents it**:
  - Zero permission caching on backend or frontend.
  - `accessService.js` queries PostgreSQL (`documents` and `document_shares`) on every single `/view`, `/download`, `/metadata`, `/share`, and `/revoke` request.
- **Implementing code**: `backend/src/services/accessService.js`.
- **Automated tests**: `TEST 9`, `TEST 10` in `backend/src/tests/security.test.js`.

### 2.8 Revocation Bypass, Expiration & Concurrency Races
- **What can go wrong**: A revoked or expired recipient reuses an old document ID or races a `VIEW`/`DOWNLOAD` request concurrently with `DELETE /api/documents/:id/shares/:userId`.
- **How TrustVault prevents it**:
  - `revokeShare` locks the `document_shares` row `FOR UPDATE`, sets `permission = 'NO_ACCESS'` and `revoked_at = NOW()` transactionally, and writes a `REVOKE` audit log atomically.
  - Optional time-limited shares (`expires_at` in `007_add_share_expiration.sql`) are checked server-side on every request inside `authorizeDocumentAccess` (`expires_at <= NOW()` returns HTTP `403`).
  - `withAuthorizedDocumentAccess` acquires a `FOR SHARE` row lock on `document_shares` inside a transaction while verifying permission, fetching content, and logging the event, strictly serializing concurrent view/download vs revocation.
- **Implementing code**: `backend/src/controllers/shareController.js`, `backend/src/services/accessService.js`, `backend/src/migrations/007_add_share_expiration.sql`.
- **Automated tests**: `sharing.test.js` (expiration test), `revocation.test.js`, and `TEST 9`, `TEST 10`, `TEST 17` in `backend/src/tests/security.test.js`.

### 2.9 Audit Log Tampering
- **What can go wrong**: An attacker or rogue caller deletes/alters audit records, or concurrent writes fork/break the SHA-256 hash chain.
- **How TrustVault prevents it**:
  - No `PUT`, `PATCH`, or `DELETE` routes exist on `/api/audit`.
  - PostgreSQL migration `005_create_audit_logs.sql` attaches `BEFORE UPDATE OR DELETE` triggers (`prevent_audit_log_mutation`) that raise an exception on any mutation attempt.
  - `audit_logs` has no `ON DELETE CASCADE` from `documents` or `users`, preserving history across document deletion.
  - `recordAuditEvent` locks `audit_chain_lock` (`id = 1 FOR UPDATE`) to serialize chain appends and computes `SHA-256` over canonicalized record contents + `previous_hash`.
  - `verifyAuditChain()` validates every hash link from genesis and compares the tail against `audit_chain_lock` to detect edits, middle deletions, and tail deletions.
- **Implementing code**: `backend/src/migrations/005_create_audit_logs.sql`, `backend/src/services/auditService.js`, `backend/src/controllers/auditController.js`.
- **Automated tests**: `migrations.test.js`, `TEST 12`, `TEST 13`, `TEST 14` in `backend/src/tests/security.test.js`.

### 2.10 SQL Injection
- **What can go wrong**: String-interpolated SQL lets attackers dump tables or bypass auth.
- **How TrustVault prevents it**: All database queries use parameterized `$1, $2, ...` placeholders via `pg` / `PGlite` and Zod input validation (including strict UUID validation via `isValidUuid`).
- **Implementing code**: All files in `backend/src/services/`, `backend/src/controllers/`, and `backend/src/middleware/`.
- **Automated tests**: `TEST 5` (malformed IDs) and full parameterized integration suite.

### 2.11 Brute-Force Login Attempts
- **What can go wrong**: Attackers run credential stuffing or password guessing against `/api/auth/login`.
- **How TrustVault prevents it**:
  - `createAuthRateLimiter` (`express-rate-limit`) caps attempts per IP window and returns HTTP `429`.
  - `login` hashes/verifies with memory-hard `Argon2id` and performs dummy hash verification when an email is unknown to reduce timing differences.
  - Failed logins write `LOGIN_FAILED` audit events without ever recording the submitted password.
- **Implementing code**: `backend/src/middleware/rateLimitMiddleware.js`, `backend/src/controllers/authController.js`.
- **Automated tests**: `backend/src/tests/rateLimit.test.js` and `backend/src/tests/auth.test.js`.

---

## 3. Honest Remaining Limitations
1. **Browser-Side Retention**: Once a document is legitimately viewed or downloaded by an authorized user, TrustVault cannot technically prevent screenshots, screen recording, or local copies of bytes already delivered to the browser.
2. **Database Superuser Access**: PostgreSQL triggers (`prevent_audit_log_mutation`) stop application-role mutations, but a compromised DB superuser could `DROP TRIGGER` and rewrite both `audit_logs` and `audit_chain_lock`. Mitigating this further requires streaming audit hashes to an external WORM store or using a separate non-superuser DB role with `REVOKE UPDATE, DELETE ON audit_logs`.
3. **In-Memory Rate Limiting**: `express-rate-limit` uses process memory by default; horizontally scaled multi-instance deployments on Render should back it with Redis.
4. **Environment Test Harness**: In environments without `psql`/external Postgres credentials, the test suite runs against isolated WASM PostgreSQL (`@electric-sql/pglite`) and both private local storage and PostgreSQL `BYTEA` blob storage (`document_blobs`); production deployments run `npm run migrate` against managed PostgreSQL (`001`–`007`), storing document blobs privately in PostgreSQL by default or in a private Supabase Storage bucket if configured.
