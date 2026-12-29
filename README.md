# DonorCircle – Community Donation Camp Management System

**Tagline:** Every Donation Creates Hope.

DonorCircle is a full-stack community donation camp management platform connecting voluntary donors, verified camp organizers, and platform administrators across three dedicated role-based dashboards:

1. **Donor Dashboard** — Discover approved camps, register or cancel reservations, view medically verified donation history, respond voluntarily to verified emergency blood requests, manage profile/privacy preferences, track notifications, and submit support tickets.
2. **Camp Organizer Dashboard** — Create draft or submitted donation camps, edit camps (major schedule/venue edits automatically return approved camps for Admin re-approval and notify registered donors), manage donor registrations, mark attendance, record medically confirmed donation completions, submit emergency blood requests, and review camp-wise reports.
3. **Admin Dashboard** — Monitor database-driven platform statistics, manage donors, approve/reject/suspend/reactivate organizer applications, approve/reject/cancel/complete camps, verify and manage emergency blood requests, handle complaints, view real database analytics charts, and inspect the immutable activity audit log.

---

## Runtime Note

Because Java, Maven, and MySQL Server are not installed inside the hosted preview sandbox, this live application runs end-to-end with:
- **Frontend:** React 19 + TypeScript + Tailwind CSS (Vite)
- **Backend:** Express (`server.ts`) REST API with server-side validation, transactional updates, and role-based access control
- **Database:** Persistent relational SQLite (`node:sqlite` at `data/donorcircle.db`) with foreign keys, unique constraints, indexes, and WAL mode
- **Security:** `scrypt` per-user salted password hashing, SHA-256-hashed opaque Bearer session tokens held in JS memory, strict ownership checks, and one-time first-run Administrator account setup (zero hardcoded credentials)

For local **MySQL 8 / MySQL Workbench** use, the complete normalized MySQL schema and safe sample data script are included in:
- `database/schema.sql` (all 11 required relational tables with `BIGINT AUTO_INCREMENT` PKs, FKs, UNIQUE constraints, indexes, and timestamps)
- `database/sample-data.sql` (safe sample seed using `<BCRYPT_HASH_PLACEHOLDER>` — replace with real BCrypt hashes before importing)

---

## Environment Variables

Configure via `.env` (see `.env.example`):

- `ADMIN_EMAIL` *(optional)* — Email for the single administrator account.
- `ADMIN_PASSWORD` *(optional)* — Password for the single administrator account. When left blank, DonorCircle displays a one-time **First-Time Admin Setup** form under the Admin sign-in tab and locks itself permanently once claimed.
- `DB_PATH` *(optional)* — Custom path for the SQLite database file (defaults to `data/donorcircle.db`).

---

## Key REST API Endpoints

### Auth & Setup
- `GET /api/auth/status`
- `POST /api/auth/admin/setup` (one-time admin bootstrap)
- `POST /api/auth/register/donor`
- `POST /api/auth/register/organizer`
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET /api/auth/me`
- `PUT /api/auth/change-password`

### Public (No private donor PII)
- `GET /api/public/stats`
- `GET /api/public/camps`
- `GET /api/public/camps/:id`
- `GET /api/public/emergency-requests`
- `POST /api/public/complaints`

### Notifications (Authenticated)
- `GET /api/notifications`
- `PATCH /api/notifications/:id/read`
- `PATCH /api/notifications/read-all`

### Donor (`DONOR`)
- `GET /api/donor/overview`
- `GET /api/donor/profile`, `PUT /api/donor/profile`
- `GET /api/donor/camps`
- `POST /api/donor/camps/:campId/register`
- `POST /api/donor/registrations/:id/cancel`
- `GET /api/donor/registrations`
- `GET /api/donor/history`
- `GET /api/donor/emergency-requests`
- `POST /api/donor/emergency-requests/:id/respond`
- `GET /api/donor/complaints`

### Organizer (`ORGANIZER`)
- `GET /api/organizer/overview`
- `GET /api/organizer/camps`, `POST /api/organizer/camps`
- `PUT /api/organizer/camps/:id`
- `POST /api/organizer/camps/:id/submit`
- `POST /api/organizer/camps/:id/cancel`
- `GET /api/organizer/registrations`
- `POST /api/organizer/registrations/:id/approve`
- `POST /api/organizer/registrations/:id/reject`
- `POST /api/organizer/registrations/:id/attendance`
- `POST /api/organizer/registrations/:id/complete-donation`
- `GET /api/organizer/emergency-requests`, `POST /api/organizer/emergency-requests`
- `GET /api/organizer/reports`

### Admin (`ADMIN`)
- `GET /api/admin/overview`
- `GET /api/admin/donors`, `PATCH /api/admin/donors/:id/status`
- `GET /api/admin/organizers`, `POST /api/admin/organizers/:id/:action`
- `GET /api/admin/camps`, `POST /api/admin/camps/:id/:action`, `GET /api/admin/camps/:id/registrations`
- `GET /api/admin/emergency-requests`, `POST /api/admin/emergency-requests`
- `POST /api/admin/emergency-requests/:id/verify`, `POST /api/admin/emergency-requests/:id/status`
- `GET /api/admin/complaints`, `PATCH /api/admin/complaints/:id`
- `GET /api/admin/reports`
- `GET /api/admin/activity`

---

## UI Theme (Dark Blood Red & Pink)

DonorCircle uses a cohesive dark blood red and pink palette defined in `src/index.css` and applied across the public site, auth pages, and all three dashboards:

- **Dark Blood Red:** `#3B0712`, `#4A0815`, `#7A0C18` (hover `#520710` / `#2B040D`)
- **Pink Surfaces & Accents:** `#FFF0F3` canvas, `#FFE4EC` highlight tint, `#F4C8D6` / `#F9B8CB` borders, `#EC4899` / `#FF6B9A` / `#D6336C` accents

---

## Local Setup (Windows PowerShell)

```powershell
# 1. Install dependencies (use --legacy-peer-deps if npm hits an esbuild/vite 8 peer conflict)
npm install --legacy-peer-deps

# 2. Create your local environment file
Copy-Item .env.example .env

# 3. Start DonorCircle (Frontend + Express API + SQLite DB)
npm run dev
```

Open `http://localhost:3000` in your browser.

To import the relational schema into **MySQL 8 / MySQL Workbench**:

```powershell
mysql -u root -p < database\schema.sql
```
