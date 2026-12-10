import Link from "next/link";
import { CalendarCheckIcon, ClipboardCheckIcon, FileWarningIcon, RepeatIcon, TriangleAlertIcon } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { StatusBadge } from "@/components/status-badge";
import { EmptyState } from "@/components/empty-state";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate, fmtDateTime, fmtTime } from "@/lib/format";
import { AUDIT_STATUS, NC_STATUS, OBS_CATEGORY } from "@/lib/labels";
import { QMS_MANAGERS, can } from "@/lib/permissions";
import { detectRecurrence } from "@/lib/trends";
import { runEscalations } from "@/server/escalation";
import { overdueWhere } from "@/lib/nc-due";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const user = await requireUser();
  const { denied } = await searchParams;
  await runEscalations();

  const now = new Date();
  const isManager = can(user.role, QMS_MANAGERS) || user.role === "TOP_MANAGEMENT";
  const openNcWhere = { status: { not: "CLOSED" as const } };

  const [activeAudits, pendingObs, openNcs, overdueNcs, pendingDev, allNcs, mySlots, myNcs] = await Promise.all([
    db.audit.findMany({ where: { status: { in: ["SCHEDULED", "IN_PROGRESS", "REPORTING"] } }, orderBy: { startDate: "asc" }, include: { _count: { select: { units: true } } } }),
    db.observation.count({ where: { status: "SUBMITTED" } }),
    db.nonConformity.count({ where: openNcWhere }),
    db.nonConformity.count({ where: overdueWhere(now) }),
    db.deviation.count({ where: { status: "PENDING" } }),
    db.nonConformity.findMany({ include: { observation: { include: { clause: true, auditUnit: { include: { orgUnit: true, audit: true } } } } } }),
    db.auditUnit.findMany({
      where: { audit: { status: { in: ["SCHEDULED", "IN_PROGRESS"] } }, OR: [{ auditors: { some: { id: user.id } } }, { auditees: { some: { id: user.id } } }] },
      include: { orgUnit: true, audit: true, auditors: { select: { id: true } } },
      orderBy: { scheduledStart: "asc" },
    }),
    db.nonConformity.findMany({
      where: { ownerId: user.id, status: { not: "CLOSED" } },
      include: { observation: { include: { clause: true, auditUnit: { include: { orgUnit: true } } } } },
      orderBy: { responseDue: "asc" },
    }),
  ]);

  const recurring = detectRecurrence(
    allNcs.map((nc) => ({
      clauseNumber: nc.observation.clause.number,
      clauseTitle: nc.observation.clause.title,
      auditCode: nc.observation.auditUnit.audit.code,
      unitName: nc.observation.auditUnit.orgUnit.name,
      major: nc.observation.category === "NC_MAJOR",
    }))
  ).filter((r) => r.recurring);

  return (
    <>
      <PageHeader title={`Welcome, ${user.name.split(" ").slice(0, 2).join(" ")}`} description={`${fmtDate(now)} · AS9100D internal audit overview`} />

      {denied && (
        <Alert variant="destructive" className="mb-6">
          <AlertTitle>Access denied</AlertTitle>
          <AlertDescription>Your role does not have access to that page.</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard label="Active audits" value={activeAudits.length} icon={<CalendarCheckIcon />} href="/audits" />
        <StatCard label="Observations to approve" value={pendingObs} icon={<ClipboardCheckIcon />} href="/observations" tone={pendingObs ? "warning" : undefined} />
        <StatCard label="Open NCs" value={openNcs} icon={<TriangleAlertIcon />} href="/ncs" />
        <StatCard label="Overdue NCs" value={overdueNcs} icon={<TriangleAlertIcon />} href="/ncs?filter=overdue" tone={overdueNcs ? "danger" : undefined} />
        {isManager ? (
          <StatCard label="Recurring NC clauses" value={recurring.length} icon={<RepeatIcon />} href="/reports/nc-trend" tone={recurring.length ? "warning" : undefined} />
        ) : (
          <StatCard label="Pending deviations" value={pendingDev} icon={<FileWarningIcon />} href="/deviations" />
        )}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>My audit schedule</CardTitle>
            <CardDescription>Departments where you are an auditor or auditee in a released audit.</CardDescription>
          </CardHeader>
          <CardContent>
            {mySlots.length === 0 ? (
              <EmptyState title="No assigned audit slots" description="You'll see departments here once an audit schedule naming you is released." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow><TableHead>Audit</TableHead><TableHead>Department</TableHead><TableHead>When</TableHead><TableHead>Your role</TableHead><TableHead /></TableRow>
                </TableHeader>
                <TableBody>
                  {mySlots.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell className="font-medium">{s.audit.code}</TableCell>
                      <TableCell>{s.orgUnit.name}</TableCell>
                      <TableCell>{fmtDateTime(s.scheduledStart)}–{fmtTime(s.scheduledEnd)}</TableCell>
                      <TableCell>{s.auditors.some((a) => a.id === user.id) ? "Auditor" : "Auditee"}</TableCell>
                      <TableCell className="text-right">
                        <Link className="text-sm font-medium text-primary hover:underline" href={`/audits/${s.auditId}/units/${s.id}`}>
                          {s.completedAt ? "View" : "Open"}
                        </Link>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>My non-conformities</CardTitle>
            <CardDescription>NCs where you own the corrective action.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {myNcs.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing assigned to you.</p>
            ) : (
              myNcs.map((nc) => (
                <Link key={nc.id} href={`/ncs/${nc.id}`} className="block rounded-md border p-3 transition-colors hover:border-primary/40">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{nc.code}</span>
                    <StatusBadge value={NC_STATUS[nc.status]} />
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Clause {nc.observation.clause.number} · {nc.observation.auditUnit.orgUnit.name}
                  </p>
                  <p className={`mt-1 text-xs ${nc.responseDue < now && nc.status === "OPEN" ? "font-medium text-red-600" : "text-muted-foreground"}`}>
                    Response due {fmtDate(nc.responseDue)}
                  </p>
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Active audits</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {activeAudits.length === 0 && <p className="text-sm text-muted-foreground">No audits in progress.</p>}
            {activeAudits.map((a) => (
              <Link key={a.id} href={`/audits/${a.id}`} className="flex items-center justify-between rounded-md border p-3 transition-colors hover:border-primary/40">
                <div>
                  <p className="font-medium">{a.code} · {a.title}</p>
                  <p className="text-xs text-muted-foreground">{fmtDate(a.startDate)} – {fmtDate(a.endDate)} · {a._count.units} departments</p>
                </div>
                <StatusBadge value={AUDIT_STATUS[a.status]} />
              </Link>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recurring non-conformities</CardTitle>
            <CardDescription>Clauses with NCs in more than one audit or department.</CardDescription>
          </CardHeader>
          <CardContent>
            {recurring.length === 0 ? (
              <p className="text-sm text-muted-foreground">No recurring trends detected.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow><TableHead>Clause</TableHead><TableHead className="text-right">NCs</TableHead><TableHead>Audits</TableHead></TableRow>
                </TableHeader>
                <TableBody>
                  {recurring.slice(0, 6).map((r) => (
                    <TableRow key={r.clauseNumber}>
                      <TableCell>
                        <span className="font-medium">{r.clauseNumber}</span> <span className="text-muted-foreground">{r.clauseTitle}</span>
                        {r.major > 0 && <StatusBadge className="ml-2" value={OBS_CATEGORY.NC_MAJOR} />}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{r.total}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{r.audits.join(", ")}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
