import { notFound } from "next/navigation";
import { StatusBadge } from "@/components/status-badge";
import { EmptyState } from "@/components/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireUser } from "@/lib/auth";
import { fmtDate, fmtDateTime, fmtTime } from "@/lib/format";
import { CHECKLIST_RESPONSE, NC_STATUS, OBS_CATEGORY, OBS_STATUS } from "@/lib/labels";
import { REPORT_VIEWERS } from "@/lib/permissions";
import type { ChecklistResponse } from "@/generated/prisma/client";
import { auditOptions, countBy, loadAudit, pct } from "../data";
import { Facts, ReportShell, Section } from "../report-shell";
import { ParamSelect } from "../controls";

export const metadata = { title: "Department-wise audit report" };

const RESPONSES: ChecklistResponse[] = ["COMPLIANT", "NON_COMPLIANT", "OBSERVATION", "NOT_APPLICABLE", "PENDING"];

export default async function DepartmentReport({ searchParams }: PageProps<"/reports/department">) {
  const user = await requireUser(REPORT_VIEWERS);
  const { audit: id } = await searchParams;
  const [options, audit] = await Promise.all([auditOptions(), loadAudit(typeof id === "string" ? id : undefined)]);
  if (!audit) {
    if (id) notFound();
    return <EmptyState title="No audits yet" />;
  }

  return (
    <ReportShell
      title={`Department-wise Audit Report — ${audit.code}`}
      subtitle={`${audit.title} · ${fmtDate(audit.startDate)} – ${fmtDate(audit.endDate)}`}
      generatedBy={user.name}
      csvHref={`/api/reports/department?audit=${audit.id}`}
      controls={<ParamSelect name="audit" value={audit.id} options={options} />}
    >
      {audit.units.length === 0 && <p className="text-sm text-muted-foreground">No departments scheduled in this audit.</p>}
      {audit.units.map((u, i) => {
        const resp = countBy(u.checklistItems, (c) => c.response);
        const total = u.checklistItems.length;
        const done = total - (resp.PENDING ?? 0);
        return (
          <Section key={u.id} title={`${i + 1}. ${u.orgUnit.name} (${u.orgUnit.code})`}>
            <Facts
              items={[
                ["Audit slot", `${fmtDateTime(u.scheduledStart)} – ${fmtTime(u.scheduledEnd)}${u.rescheduleCount ? ` (rescheduled ${u.rescheduleCount}×)` : ""}`],
                ["Completed", u.completedAt ? fmtDateTime(u.completedAt) : "Not yet"],
                ["Auditors", u.auditors.map((a) => a.name).join(", ") || "—"],
                ["Auditees", u.auditees.map((a) => a.name).join(", ") || "—"],
                ["Checklist completion", `${done} of ${total} questions answered (${pct(done, total)}%)`],
              ]}
            />
            <div className="flex flex-wrap gap-2">
              {RESPONSES.map((r) => (
                <span key={r} className="flex items-center gap-1.5 text-sm">
                  <StatusBadge value={CHECKLIST_RESPONSE[r]} /> <span className="tabular-nums">{resp[r] ?? 0}</span>
                </span>
              ))}
            </div>
            {u.observations.length === 0 ? (
              <p className="text-sm text-muted-foreground">No observations for this department.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow><TableHead>Code</TableHead><TableHead>Clause</TableHead><TableHead>Category</TableHead><TableHead>Statement</TableHead><TableHead>Status</TableHead></TableRow>
                </TableHeader>
                <TableBody>
                  {u.observations.map((o) => (
                    <TableRow key={o.id}>
                      <TableCell className="whitespace-nowrap font-medium">{o.code}</TableCell>
                      <TableCell>{o.clause.number}</TableCell>
                      <TableCell><StatusBadge value={OBS_CATEGORY[o.category]} /></TableCell>
                      <TableCell className="min-w-72 whitespace-normal">{o.statement}</TableCell>
                      <TableCell>{o.nc ? <StatusBadge value={NC_STATUS[o.nc.status]} /> : <StatusBadge value={OBS_STATUS[o.status]} />}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Section>
        );
      })}
    </ReportShell>
  );
}
