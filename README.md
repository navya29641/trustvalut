# TrustVault — Zero-Trust Secure Document Sharing System

TrustVault is a security-focused full-stack web application built for confidential document storage, granular permission enforcement (`VIEW`, `DOWNLOAD`, `NO_ACCESS`), immediate access revocation, and tamper-evident SHA-256 hash-chained audit logging.

---

## Core Security Capabilities

- **Server-Side Session Authentication**: Argon2id password hashing, HMAC-hashed session tokens stored in PostgreSQL `sessions`, `HttpOnly` / `SameSite` / `Secure` cookies, session regeneration on login/register, and full session revocation on logout.
- **CSRF & Brute-Force Protection**: Session-bound synchronizer `X-CSRF-Token` validation (`crypto.timingSafeEqual`) on all state-changing routes, strict CORS origin allowlisting, Helmet security headers, and rate-limited auth endpoints.
- **Private Storage Only**: Files are validated by size (max 10 MB), extension, MIME type, and buffer magic bytes (`file-type`), stored under randomized UUID keys in a **private Supabase Storage bucket**, and streamed exclusively through authenticated backend endpoints with `Cache-Control: no-store`. No public or permanent signed URLs are ever issued.
- **Non-Cached Per-Request Authorization (`accessService.js`)**: Every metadata, view, download, share, revoke, and delete request re-validates ownership or active sharing state directly in PostgreSQL with `FOR SHARE` / `FOR UPDATE` row locking to prevent revocation races.
- **Immediate Revocation**: `DELETE /api/documents/:id/shares/:userId` transactionally records `revoked_at` and `NO_ACCESS` so all subsequent view and download attempts fail immediately with HTTP `403`.
- **Tamper-Evident Audit Logging**: Append-only `audit_logs` protected by PostgreSQL `BEFORE UPDATE OR DELETE` triggers, serialized `audit_chain_lock` row locking, and SHA-256 hash chaining (`verifyAuditChain`) that detects modified records, middle deletions, and tail truncations. Audit history is preserved even after document deletion.

---

## Tech Stack

- **Frontend**: React 18, Vite, React Router, Axios, Tailwind CSS, Lucide React
- **Backend**: Node.js, Express.js, Argon2, Multer 2.x, `file-type`, Zod, Helmet, `express-rate-limit`
- **Database**: PostgreSQL (`pg` + parameterized SQL migrations; `@electric-sql/pglite` WASM Postgres fallback when `TEST_DATABASE_URL` is omitted in tests)
- **Storage**: Supabase Private Storage Bucket (`@supabase/supabase-js`)
- **Testing**: Vitest + Supertest
- **Deployment**: Vercel (Frontend), Render (Backend), Managed PostgreSQL, Supabase Storage

---

## Folder Structure

```text
TrustVault/
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   │   ├── AppLayout.jsx
│   │   │   ├── DocumentCard.jsx
│   │   │   ├── DocumentViewerModal.jsx
│   │   │   ├── Navbar.jsx
│   │   │   ├── PermissionModal.jsx
│   │   │   ├── ProtectedRoute.jsx
│   │   │   └── Sidebar.jsx
│   │   ├── context/
│   │   │   └── AuthContext.jsx
│   │   ├── pages/
│   │   │   ├── AuditLogs.jsx
│   │   │   ├── Dashboard.jsx
│   │   │   ├── Login.jsx
│   │   │   ├── MyDocuments.jsx
│   │   │   ├── Profile.jsx
│   │   │   ├── Register.jsx
│   │   │   └── SharedWithMe.jsx
│   │   ├── services/
│   │   │   └── api.js
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── vercel.json
│   └── package.json
├── backend/
│   ├── src/
│   │   ├── config/
│   │   │   ├── database.js
│   │   │   └── storage.js
│   │   ├── controllers/
│   │   │   ├── auditController.js
│   │   │   ├── authController.js
│   │   │   ├── documentController.js
│   │   │   ├── shareController.js
│   │   │   └── userController.js
│   │   ├── middleware/
│   │   │   ├── authMiddleware.js
│   │   │   ├── csrfMiddleware.js
│   │   │   ├── errorMiddleware.js
│   │   │   ├── rateLimitMiddleware.js
│   │   │   └── uploadMiddleware.js
│   │   ├── migrations/
│   │   │   ├── 001_create_users.sql
│   │   │   ├── 002_create_sessions.sql
│   │   │   ├── 003_create_documents.sql
│   │   │   ├── 004_create_document_shares.sql
│   │   │   ├── 005_create_audit_logs.sql
│   │   │   └── migrate.js
│   │   ├── routes/
│   │   │   ├── auditRoutes.js
│   │   │   ├── authRoutes.js
│   │   │   ├── documentRoutes.js
│   │   │   ├── shareRoutes.js
│   │   │   └── userRoutes.js
│   │   ├── services/
│   │   │   ├── accessService.js
│   │   │   ├── auditService.js
│   │   │   └── documentService.js
│   │   ├── tests/
│   │   │   ├── auth.test.js
│   │   │   ├── migrations.test.js
│   │   │   ├── rateLimit.test.js
│   │   │   └── security.test.js
│   │   ├── app.js
│   │   └── server.js
│   └── package.json
├── THREATS.md
├── PROMPTS.md
├── README.md
├── render.yaml
├── .gitignore
└── .env.example
```

---

## Installation & Local Setup

### 1. Install Dependencies
```bash
cd backend && npm install
cd ../frontend && npm install
```

### 2. Configure Environment Variables
Copy the example env files and fill in real values:
```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

Required backend variables (`backend/.env`):
- `DATABASE_URL`: PostgreSQL connection string
- `DATABASE_SSL`: `true` for managed cloud Postgres, `false` for local
- `SESSION_SECRET`: 64-char random hex string
- `COOKIE_SECURE`: `false` for local HTTP (`true` in production HTTPS)
- `COOKIE_SAME_SITE`: `lax` for local dev (`none` for cross-domain Vercel -> Render HTTPS)
- `SUPABASE_URL`: Your Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY`: Server-side service role key (never expose to frontend)
- `SUPABASE_STORAGE_BUCKET`: Private bucket name (e.g. `trustvault-private`)
- `FRONTEND_URL`: `http://localhost:5173` (or your Vercel URL)
- `NODE_ENV`: `development` or `production`
- `PORT`: `5000`

Required frontend variable (`frontend/.env`):
- `VITE_API_URL`: `/api` (via Vite proxy locally) or `https://your-render-api.onrender.com/api`

### 3. Supabase Private Storage Bucket Setup
1. Open your Supabase project -> **Storage** -> **New bucket**.
2. Name it `trustvault-private` (matching `SUPABASE_STORAGE_BUCKET`).
3. Leave **Public bucket** **OFF** (unchecked).
4. Do not add public read RLS policies; all uploads, downloads, and deletions run strictly server-side using `SUPABASE_SERVICE_ROLE_KEY`.

### 4. Run Database Migrations
```bash
cd backend
npm run migrate
```
This runs `001` through `005` idempotently and records applied migrations in `schema_migrations`.

### 5. Run Backend & Frontend
Terminal 1 (Backend):
```bash
cd backend
npm run dev
```

Terminal 2 (Frontend):
```bash
cd frontend
npm run dev
```

---

## Running Automated Security Tests

```bash
cd backend
npm test
```

- **With `TEST_DATABASE_URL` set**: Runs all migrations and tests against your isolated PostgreSQL test database.
- **Without `TEST_DATABASE_URL` set**: Automatically boots an isolated in-memory `@electric-sql/pglite` (PostgreSQL WASM) instance and an isolated temporary private storage folder so the full migration, SQL trigger, concurrency, and 18-scenario security test suite can run anywhere.

---

## Deployment Instructions

### 1. Managed PostgreSQL & Supabase
1. Provision Managed PostgreSQL (Render Postgres, Neon, or Supabase Postgres).
2. Create the private Supabase bucket `trustvault-private`.
3. Run `DATABASE_URL=... npm run migrate` from `backend/`.

### 2. Single-Domain Deployment on Render (Frontend + Backend)
- Use the included [render.yaml](render.yaml) or create a single Web Service rooted at the repository root:
  - Build command: `npm run build:render` (installs backend/frontend dependencies and builds `frontend/dist`)
  - Start command: `npm run migrate && npm start`
  - Health check path: `/api/health`
  - Set `NODE_ENV=production`, `DATABASE_SSL=true`, `COOKIE_SECURE=true`, `COOKIE_SAME_SITE=lax`, `FRONTEND_URL=https://your-service.onrender.com`, `DATABASE_URL`, and `SESSION_SECRET`. (Supabase variables are optional; when omitted, documents are stored privately in PostgreSQL `document_blobs`.)
  - Express serves `frontend/dist` and handles SPA routing fallback while routing all `/api/*` endpoints first.

---

## Demo Walkthrough

1. Register **Alice** and **Bob** on `/register`.
2. As **Alice**, go to **My Documents** and upload a confidential PDF or image. Confirm its status is **Private**.
3. Copy the document ID or attempt to open `/api/documents/<id>/view` as **Bob** — confirm HTTP `403`.
4. As **Alice**, click **Share**, search for Bob's email, and grant **VIEW** access.
5. As **Bob**, open **Shared With Me** — **View** works, **Download** is absent, and `GET /api/documents/<id>/download` returns HTTP `403`.
6. Upgrade Bob to **DOWNLOAD** or share with **Charlie** as **DOWNLOAD** — both view and download succeed.
7. As **Alice**, click **Revoke** on Bob — Bob's subsequent view/download attempts immediately return HTTP `403`.
8. As **Alice**, open **Audit Logs**, filter events, and click **Verify Hash Chain** to confirm cryptographic integrity.
