# VIRTUCRAFT AI

A Java and React application for creating and exploring 3D assets. Development is deliberately staged: each module gets a working implementation and verification before the next is started.

## Current Modules: Landing, Auth, Generator, Dashboard, Library, Profile, and Editor

### Architecture

- `frontend/`: React/Vite entry plus dependency-free preview routes for landing, sign-in/register, generator, dashboard, model library, profile, and Three.js editor. Pages call the API over JSON/HTTP.
- `backend/`: Spring Boot REST API. Controllers validate request DTOs, services own account logic, repositories persist JPA entities, and the security filter validates signed JWT bearer tokens.
- MySQL stores account metadata and BCrypt password hashes. It does not store generated model binaries.
- The browser keeps the short-lived access token in `sessionStorage` and clears it on sign-out. This stateless logout does not revoke a copied token; it expires after the configured lifetime.
- Text-to-3D requests go through `TextTo3DProvider` to the self-hosted TRELLIS worker in `ai-worker/`; prompts are not sent to Meshy. `GenerationService` stores provider task IDs and each user's prompt/status in MySQL.
- The workspace polls real worker state. TRELLIS exposes `IN_PROGRESS` at 0% until inference completes, then `SUCCEEDED` at 100%; it does not fabricate intermediate percentages. The worker stores GLB output outside MySQL and serves it by an opaque task ID.
- `frontend/editor.html` provides a client-side Three.js GLB/GLTF viewer/editor with orbit controls, transforms, material adjustment, undo/redo, and GLB export. Imported files are processed in the browser.
- `frontend/dashboard.html`, `frontend/projects.html`, and `frontend/profile.html` provide the account dashboard, searchable model history, and editable display name.
- The editor has a WebXR entry path with controller ray grab/release and an explicit desktop fallback. This PC cannot test an immersive session; verify on a compatible Meta Quest browser.

### API

| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public | Create an account and return an access token |
| `POST` | `/api/auth/login` | Public | Authenticate and return an access token |
| `GET` | `/api/auth/me` | Bearer JWT | Return the authenticated user's profile |
| `PATCH` | `/api/auth/me` | Bearer JWT | Update the authenticated user's display name |
| `POST` | `/api/generations` | Bearer JWT | Start a textured GLB generation task |
| `GET` | `/api/generations` | Bearer JWT | List the authenticated user's generation history |
| `GET` | `/api/generations/{id}` | Bearer JWT | Refresh status/progress and return the generated GLB/thumbnail when ready |
| `DELETE` | `/api/generations/{id}` | Bearer JWT | Delete a terminal generation and its worker GLB file |

Registration JSON: `{"displayName":"Avery Chen","email":"avery@example.com","password":"a-long-password"}`. Login JSON: `{"email":"avery@example.com","password":"a-long-password"}`. Successful responses contain `accessToken`, `tokenType`, `expiresInSeconds`, and `user`. Validation errors return `{"message":"..."}`.

Generation JSON: `{"prompt":"A small ceramic teapot with a curved handle"}`. The API returns a persisted job ID and the worker's real state. The browser polls until TRELLIS reports `SUCCEEDED` or `FAILED`; no model URL or progress is simulated.

### Database

`backend/src/main/resources/schema.sql` creates `users` and `generation_jobs` on MySQL startup. JPA uses `ddl-auto=validate`, so it checks the schema instead of mutating it. Set database connection settings with `DATABASE_URL`, `DATABASE_USERNAME`, and `DATABASE_PASSWORD`. The `dev` profile uses a persistent local H2 database in `backend/data/virtu_craft.mv.db`.

### Run locally

Prerequisites for the web/API demo: Java 21 and Maven 3.9+. MySQL 8+ is used outside the `dev` profile. Real self-hosted inference additionally requires a separate Linux host with NVIDIA CUDA and at least 16GB VRAM; this Windows workstation has Intel UHD graphics and cannot run TRELLIS locally.

1. Start the local API and its persistent H2 dev database: `backend/run-dev.ps1` from PowerShell in the repository root. Accounts and jobs remain available across backend restarts.
2. In a second terminal, start the dependency-free frontend: `node frontend/preview-server.cjs` from the repository root.
3. Open `http://localhost:5173/landing`, create an account, and use the generator, dashboard, library, profile, and editor pages.

Generation returns a clear worker-not-configured error until TRELLIS is deployed. Follow [ai-worker/README.md](ai-worker/README.md), then set the same `TRELLIS_WORKER_TOKEN` and `TRELLIS_BASE_URL` in the worker/backend environments. No Meshy API key is used. For persistent MySQL development instead, create `virtu_craft`, set `DATABASE_URL`, `DATABASE_USERNAME`, and `DATABASE_PASSWORD`, then start Spring Boot without the `dev` profile.

For a demo without a GPU worker, submitting the main generator form opens a clearly labeled procedural local sample for supported prompt categories. It is not AI-generated, but it can be edited and exported as GLB. A real TRELLIS result is only available after a configured worker completes inference.

Set `VITE_API_BASE_URL` when the API is hosted somewhere other than `http://localhost:8080`. Development CORS permits `http://localhost:5173` and `http://127.0.0.1:5173`.

## Remaining Work

1. Deploy and verify the TRELLIS worker on a Linux NVIDIA host with at least 16GB VRAM.
2. Verify immersive WebXR and controller interactions on an actual Meta Quest headset.

The self-hosted worker and integration code are implemented, but no real model has been generated from this workstation because it lacks a supported NVIDIA GPU. Dashboard, model history, profile editing, landing page, and the 3D editor are implemented; production TRELLIS inference and headset verification require the hardware above.
