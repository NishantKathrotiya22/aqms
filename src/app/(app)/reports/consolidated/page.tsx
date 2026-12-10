import { notFound } from "next/navigation";
import { StatusBadge } from "@/components/status-badge";
import { EmptyState } from "@/components/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireUser } from "@/lib/auth";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { AUDIT_STATUS, NC_STATUS, OBS_CATEGORY, OBS_STATUS } from "@/lib/labels";
import { REPORT_VIEWERS } from "@/lib/permissions";
import type { NcStatus } from "@/generated/prisma/client";
import { CATEGORIES, auditOptions, countBy, loadAudit, meetingAttendance, observationsOf } from "../data";
import { Facts, ReportShell, Section, Tiles } from "../report-shell";
import { ParamSelect } from "../controls";

export const metadata = { title: "Consolidated audit report" };

export default async function ConsolidatedReport({ searchParams }: PageProps<"/reports/consolidated">) {
  const user = await requireUser(REPORT_VIEWERS);
  const { audit: id } = await searchParams;
  const [options, audit] = await Promise.all([auditOptions(), loadAudit(typeof id === "string" ? id : undefined)]);
  if (!audit) {
    if (id) notFound();
    return <EmptyState title="No audits yet" description="Reports become available once an audit is planned." />;
  }

  const obs = observationsOf(audit);
  const byCat = countBy(obs, (o) => o.category);
  const ncs = obs.flatMap((o) => (o.nc ? [o.nc] : []));
  const ncByStatus = countBy(ncs, (n) => n.status);
  const meetings = meetingAttendance(audit);
  const team = [...new Map(audit.units.flatMap((u) => u.auditors).map((a) => [a.name, a])).values()];
  const closing = audit.meetings.find((m) => m.type === "CLOSING");
  const closedNcs = ncByStatus.CLOSED ?? 0;
  const conclusion =
    closing?.minutes ??
    `The audit covered ${audit.units.length} department(s) against ${audit.scope.length} AS9100D clause(s). ` +
      `${byCat.NC_MAJOR ?? 0} major and ${byCat.NC_MINOR ?? 0} minor non-conformities, ${byCat.OFI ?? 0} opportunities for improvement ` +
      `and ${byCat.CONFORMANCE ?? 0} conformances were recorded. ${closedNcs} of ${ncs.length} NCs have been closed after effectiveness verification.`;

  return (
    <ReportShell
      title={`Internal Audit Report — ${audit.code}`}
      subtitle={audit.title}
      generatedBy={user.name}
      withDocNo
      csvHref={`/api/reports/consolidated?audit=${audit.id}`}
      controls={<ParamSelect name="audit" value={audit.id} options={options} />}
    >
      <Section title="1. Audit particulars">
        <Facts
          items={[
            ["Audit number", audit.code],
            ["Status", <StatusBadge key="s" value={AUDIT_STATUS[audit.status]} />],
            ["Objective", audit.objective ?? "—"],
            ["Criteria", audit.criteria],
            ["Scope (clauses)", audit.scope.map((s) => s.clause.number).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).join(", ") || "—"],
            ["Dates", `${fmtDate(audit.startDate)} – ${fmtDate(audit.endDate)}`],
            ["Lead auditor", audit.leadAuditor?.name ?? "—"],
            ["Audit team", team.map((t) => t.name).join(", ") || "—"],
            ["Departments covered", audit.units.map((u) => u.orgUnit.name).join(", ") || "—"],
          ]}
        />
      </Section>

      <Section title="2. Summary of observations">
        <Tiles items={CATEGORIES.map((c) => [OBS_CATEGORY[c][0], byCat[c] ?? 0])} />
      </Section>

      <Section title="3. Observations">
        {obs.length === 0 ? (
          <p className="text-sm text-muted-foreground">No observations recorded.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow><TableHead>Code</TableHead><TableHead>Department</TableHead><TableHead>Clause</TableHead><TableHead>Category</TableHead><TableHead>Statement</TableHead><TableHead>Status</TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {obs.map((o) => (
                <TableRow key={o.id}>
                  <TableCell className="whitespace-nowrap font-medium">{o.code}</TableCell>
                  <TableCell>{o.unit.name}</TableCell>
                  <TableCell>{o.clause.number}</TableCell>
                  <TableCell><StatusBadge value={OBS_CATEGORY[o.category]} /></TableCell>
                  <TableCell className="min-w-72 whitespace-normal">{o.statement}</TableCell>
                  <TableCell>{o.nc ? <><span className="text-xs">{o.nc.code}</span> <StatusBadge value={NC_STATUS[o.nc.status]} /></> : <StatusBadge value={OBS_STATUS[o.status]} />}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>

      <Section title="4. Non-conformity status">
        {ncs.length === 0 ? (
          <p className="text-sm text-muted-foreground">No non-conformities raised.</p>
        ) : (
          <div className="flex flex-wrap gap-3">
            {(Object.keys(NC_STATUS) as NcStatus[]).filter((s) => ncByStatus[s]).map((s) => (
              <div key={s} className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm">
                <StatusBadge value={NC_STATUS[s]} /> <span className="font-semibold tabular-nums">{ncByStatus[s]}</span>
              </div>
            ))}
            <div className="rounded-md border px-3 py-2 text-sm">Total <span className="font-semibold tabular-nums">{ncs.length}</span></div>
          </div>
        )}
      </Section>

      <Section title="5. Opening & closing meetings">
        {meetings.length === 0 ? (
          <p className="text-sm text-muted-foreground">No meetings recorded.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow><TableHead>Meeting</TableHead><TableHead>Scheduled</TableHead><TableHead>Venue</TableHead><TableHead className="text-right">Invited</TableHead><TableHead className="text-right">Present</TableHead><TableHead className="text-right">Attendance</TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {meetings.map((m) => (
                <TableRow key={m.id}>
                  <TableCell className="font-medium">{m.type === "OPENING" ? "Opening" : "Closing"}</TableCell>
                  <TableCell>{fmtDateTime(m.scheduledAt)}</TableCell>
                  <TableCell>{m.venue}</TableCell>
                  <TableCell className="text-right tabular-nums">{m.invited}</TableCell>
                  <TableCell className="text-right tabular-nums">{m.heldAt ? m.present : "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">{m.heldAt ? `${m.percent}%` : "Not held"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>

      <Section title="6. Conclusion">
        <p className="whitespace-pre-line text-sm leading-relaxed">{conclusion}</p>
        <div className="grid grid-cols-2 gap-8 pt-10 text-sm">
          <p className="border-t pt-2">Lead Auditor{audit.leadAuditor && <span className="block text-muted-foreground">{audit.leadAuditor.name}</span>}</p>
          <p className="border-t pt-2">Management Representative</p>
        </div>
      </Section>
    </ReportShell>
  );
}
