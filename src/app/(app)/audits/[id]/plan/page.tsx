import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon } from "lucide-react";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate, fmtDateTime, fmtTime } from "@/lib/format";
import { AUDIT_STATUS } from "@/lib/labels";
import { PrintButton } from "./print-button";

export async function generateMetadata({ params }: PageProps<"/audits/[id]/plan">) {
  const { id } = await params;
  const audit = await db.audit.findUnique({ where: { id }, select: { code: true } });
  return { title: `Audit plan ${audit?.code ?? ""}` };
}

export default async function AuditPlanPage({ params }: PageProps<"/audits/[id]/plan">) {
  await requireUser();
  const { id } = await params;
  const [audit, org] = await Promise.all([
    db.audit.findUnique({
      where: { id },
      include: {
        leadAuditor: { select: { name: true, designation: true, auditorCertNo: true } },
        createdBy: { select: { name: true, designation: true } },
        scope: { select: { clause: { select: { number: true, sortOrder: true } } } },
        units: {
          orderBy: { scheduledStart: "asc" },
          include: {
            orgUnit: { select: { name: true, code: true, head: { select: { name: true } } } },
            auditors: { select: { id: true, name: true, designation: true, auditorCertNo: true }, orderBy: { name: "asc" } },
            auditees: { select: { name: true }, orderBy: { name: "asc" } },
          },
        },
        meetings: { orderBy: { type: "desc" } },
      },
    }),
    db.formatTemplate.findUnique({ where: { type: "AUDIT_REPORT" }, select: { header: true } }),
  ]);
  if (!audit) notFound();

  // Scope summarised per top-level clause, e.g. "8: 8.1, 8.2.1 …".
  const scopeByTop = new Map<string, string[]>();
  for (const s of [...audit.scope].sort((a, b) => a.clause.sortOrder - b.clause.sortOrder)) {
    const top = s.clause.number.split(".")[0];
    scopeByTop.set(top, [...(scopeByTop.get(top) ?? []), s.clause.number]);
  }
  const team = [...new Map(audit.units.flatMap((u) => u.auditors).map((a) => [a.id, a])).values()].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="mx-auto max-w-5xl space-y-6 text-sm">

      <div className="no-print flex items-center justify-between gap-2">
        <Button asChild variant="ghost"><Link href={`/audits/${id}`}><ArrowLeftIcon /> Back to audit</Link></Button>
        <PrintButton />
      </div>

      <header className="border-b pb-4 text-center">
        {org?.header && <p className="text-xs text-muted-foreground">{org.header}</p>}
        <h1 className="mt-1 text-xl font-semibold">Internal Audit Plan &amp; Schedule</h1>
        <p className="mt-1 font-medium">{audit.code} · {audit.title}</p>
        <p className="mt-1 flex items-center justify-center gap-2 text-muted-foreground">
          {fmtDate(audit.startDate)} – {fmtDate(audit.endDate)} <StatusBadge value={AUDIT_STATUS[audit.status]} />
        </p>
      </header>

      <section className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        <div><p className="font-medium">Objective</p><p>{audit.objective ?? "—"}</p></div>
        <div><p className="font-medium">Criteria</p><p>{audit.criteria}</p></div>
        <div><p className="font-medium">Lead auditor</p><p>{audit.leadAuditor ? `${audit.leadAuditor.name}, ${audit.leadAuditor.designation ?? ""} (${audit.leadAuditor.auditorCertNo ?? "—"})` : "—"}</p></div>
        <div><p className="font-medium">Schedule released</p><p>{fmtDateTime(audit.releasedAt)}</p></div>
        <div className="sm:col-span-2">
          <p className="font-medium">Scope – AS9100D clauses ({audit.scope.length})</p>
          <ul className="mt-1 space-y-0.5">
            {[...scopeByTop].map(([top, nums]) => <li key={top}><span className="font-medium">Clause {top}:</span> {nums.join(", ")}</li>)}
          </ul>
        </div>
      </section>

      <section>
        <h2 className="mb-2 font-semibold">Schedule</h2>
        <Table>
          <TableHeader>
            <TableRow><TableHead>Date</TableHead><TableHead>Time</TableHead><TableHead>Department</TableHead><TableHead>Auditors</TableHead><TableHead>Auditees</TableHead><TableHead>Head</TableHead></TableRow>
          </TableHeader>
          <TableBody>
            {audit.units.map((u) => (
              <TableRow key={u.id}>
                <TableCell className="align-top whitespace-nowrap">{fmtDate(u.scheduledStart)}</TableCell>
                <TableCell className="align-top whitespace-nowrap">{fmtTime(u.scheduledStart)}–{fmtTime(u.scheduledEnd)}</TableCell>
                <TableCell className="align-top">{u.orgUnit.name} ({u.orgUnit.code})</TableCell>
                <TableCell className="align-top whitespace-normal">{u.auditors.map((a) => a.name).join(", ") || "—"}</TableCell>
                <TableCell className="align-top whitespace-normal">{u.auditees.map((a) => a.name).join(", ") || "—"}</TableCell>
                <TableCell className="align-top">{u.orgUnit.head?.name ?? "—"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>

      {audit.meetings.length > 0 && (
        <section>
          <h2 className="mb-2 font-semibold">Meetings</h2>
          <ul className="space-y-1">
            {audit.meetings.map((m) => (
              <li key={m.id}><span className="font-medium">{m.type === "OPENING" ? "Opening" : "Closing"} meeting:</span> {fmtDateTime(m.scheduledAt)}, {m.venue}</li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2 className="mb-2 font-semibold">Audit team</h2>
        <ul className="grid gap-1 sm:grid-cols-2">
          {team.map((a) => <li key={a.id}>{a.name}, {a.designation ?? ""} <span className="text-muted-foreground">({a.auditorCertNo ?? "—"})</span></li>)}
        </ul>
      </section>

      <section className="grid grid-cols-2 gap-12 pt-12">
        <div className="border-t pt-2">Prepared by: {audit.createdBy.name}</div>
        <div className="border-t pt-2">Approved by: Management Representative</div>
      </section>
    </div>
  );
}
