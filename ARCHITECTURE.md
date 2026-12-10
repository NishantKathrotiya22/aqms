# AQMS – Architecture & Conventions

AS9100D internal-audit lifecycle system (CABS SOW Para A/B/C). Next.js 16 App Router, React 19, TypeScript, Tailwind v4, shadcn/ui (radix base), Prisma 7 ORM.

## Layout

```
prisma/
  schema.prisma        data model (PostgreSQL on Neon)
  seed.ts              demo data (204 users, AS9100D clause tree, 4 audits)
  data/clauses.ts      AS9100D clause hierarchy + guidance + checklist questions
src/
  app/
    login/             public sign-in
    (app)/             authenticated area; layout.tsx = sidebar shell + auth gate
      <feature>/page.tsx       server component: loads data with `db`, renders
      <feature>/actions.ts     "use server" mutations for that feature
      <feature>/*.tsx          client components local to the feature
    api/               route handlers (evidence download, cron escalation)
  components/
    ui/                shadcn primitives (do not edit by hand; use the CLI)
    shell/             sidebar, user menu, notification bell
    page-header.tsx, status-badge.tsx, empty-state.tsx, stat-card.tsx
    action-form.tsx    ActionForm / SubmitButton / ActionButton for server actions
  lib/                 pure + shared code (safe on client unless it imports db)
    db.ts              Prisma client (server only)
    auth.ts            getCurrentUser / requireUser (pages) / assertUser (actions)
    permissions.ts     role groups mapped to SOW responsibilities
    labels.ts          enum → [label, tone] maps used by <StatusBadge>
    format.ts          date/size formatting
    evidence-gap.ts    rule-based evidence gap analysis (A.xx)
    trends.ts          recurring NC detection (A.xvii, C.iv)
    escalation-rules.ts overdue → escalation level (A.xxi)
  server/              server-only services
    action.ts          run() wrapper → ActionResult
    notify.ts          notify(), usersWithRole(), logActivity()
    codes.ts           document numbering (IA/2026/01, NC/2026/001 …)
    escalation.ts      runEscalations()
    storage.ts         saveUpload / readUpload (local disk; swap for object store)
tests/logic.test.ts    `npm test` – pure logic checks
```

## Conventions

- **Pages** are async server components. First line: `const user = await requireUser(ROLES?)`. Params are Promises: `{ params }: PageProps<"/audits/[id]">` then `const { id } = await params`. Use `notFound()` for missing records.
- **Mutations** are server actions in the feature's `actions.ts`:
  ```ts
  "use server";
  export async function approveThing(id: string) {
    return run(async () => {
      const user = await assertUser(OBSERVATION_APPROVERS);
      const data = schema.parse(...);          // zod at the trust boundary
      await db.thing.update(...);
      await notify([...], { title, body, link, kind });
      await logActivity(user.id, "APPROVED", "Thing", id);
    }, "Approved");
  }
  ```
  Form actions take `(fd: FormData)`; bind ids with `.bind(null, id)`. Always re-check authorization and record state inside the action (never trust the UI). Client calls them through `<ActionForm>` / `<ActionButton>` which toast and `router.refresh()`.
- **UI**: shadcn components only (`@/components/ui/*`), light theme, Inter font (no other fonts, no monospace). Status pills via `<StatusBadge value={NC_STATUS[x]} />`. Page titles via `<PageHeader>`. Empty lists via `<EmptyState>`. Native `<input type="date">` / `datetime-local` for dates. Printable views: wrap controls in `.no-print`, use `window.print()` (browser “Save as PDF”).
- **Notifications** (A.xxi): every workflow transition that hands work to someone calls `notify()`; it writes the in-app notification and the email-outbox copy.
- **Traceability** (AS9100D 7.5): every mutation calls `logActivity()`.
- **DB access**: Prisma only, no raw SQL. Case-insensitive search uses `contains` + `mode: "insensitive"`.

## Database (Neon Postgres)

- Project is linked via `.neon` / `neon.ts` (`neon deploy` refreshes `.env`).
- Runtime (`src/lib/db.ts`): `@prisma/adapter-pg` (node-postgres pool) on the **pooled** `DATABASE_URL` – the app is a long-lived Node server, so one pool is reused.
- Prisma CLI (`prisma.config.ts`) and `prisma/seed.ts`: **direct** `DATABASE_URL_UNPOOLED` – migrations must not run through PgBouncer.
- Schema change: edit `schema.prisma`, then `npx prisma migrate dev --name <change>` (test on a Neon branch first: `neon checkout dev --create`), then `npx prisma generate`.
- Deploy: `npm run db:setup` (`migrate deploy` + seed) or just `npx prisma migrate deploy` for an existing DB.
- Uploads still go to local disk (`UPLOAD_DIR`); move `src/server/storage.ts` to object storage for multi-instance hosting.

## Workflow (who does what)

| Step | SOW | Role |
|---|---|---|
| Plan audit, select departments, form team, schedule/reschedule | A.ii, A.v | Admin, MR, MR Team |
| Release schedule → notify auditors, heads, auditees | A.iii, A.vi | Admin, MR, MR Team |
| Opening/closing meeting notice + attendance | A.ix, C.viii | Admin, MR, MR Team |
| Auto-generated checklist per department (unit clauses ∩ scope) | A.x | system |
| Evidence upload | A.iv | Auditees of that department |
| Checklist responses + observations | A.xi, A.xii | Assigned auditors |
| Approve observations | A.xiii | MR (named competent authority) |
| Communicate + assign NC owner/due date | A.xiv, A.xvi | MR, MR Team |
| RCA (5-Why / Fishbone) + corrective action | A.xv | NC owner |
| Approve CAPA | A.xviii | MR |
| Verify effectiveness + close | A.xix | MR, MR Team, audit lead auditor |
| Escalation of overdue NCs | A.xxi | system (daily cron + dashboard load) |
| Deviations, Top Management approval | C.vi, C.vii | Unit heads request, Top Management decide |
