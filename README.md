# AQMS – Aerospace Quality Management System (Web MVP)

Web-based demo of the CABS tender "Automation of Aerospace Quality Management System for a Research and Development Lab". Digitises the AS9100D internal audit lifecycle: clause-level planning → scheduling → meetings → checklists → evidence → observations → approval → NC → RCA (5-Why / Fishbone) → CAPA approval → verification → closure, plus escalation, trend detection, master data and reports.

See `ARCHITECTURE.md` for structure, conventions, the role/workflow matrix and the database setup.

## Run locally

```bash
npm install            # also runs `prisma generate`
cp .env.example .env   # set SESSION_SECRET (openssl rand -base64 32) and CRON_SECRET
neon deploy            # pulls DATABASE_URL / DATABASE_URL_UNPOOLED for the linked Neon project into .env
npm run db:setup       # applies migrations + seeds demo data (~5 min over the network)
npm run dev            # http://localhost:3000
npm test               # pure logic checks
```

Reset demo data any time: `npm run db:seed` (wipes rows, reseeds) or `npm run db:reset` (drops schema, migrates, reseeds).

## Demo logins (password `Demo@123`)

| Role | Email |
|---|---|
| Top Management | director@lab.demo |
| Admin – AS9100 QMS | admin@lab.demo |
| Management Representative | mr@lab.demo |
| MR Team | mrteam1@lab.demo |
| Internal Auditor (2026 lead) | auditor004@lab.demo |
| Division Head – Materials | dh.mmd@lab.demo |
| Team Head – Stores (NC owner) | th.mmd-str@lab.demo |
| Auditors / auditees | auditor001…auditor075, auditee001…auditee100 @lab.demo |

The login page has one-click buttons for these accounts.

## Desktop packaging

The SOW asks for a desktop application. This web build can be wrapped with Electron or Tauri around the same Next.js server for the final delivery without changing application code.
