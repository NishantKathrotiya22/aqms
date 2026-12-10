import { notFound } from "next/navigation";
import { StatusBadge } from "@/components/status-badge";
import { EmptyState } from "@/components/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireUser } from "@/lib/auth";
import { fmtDateTime } from "@/lib/format";
import { ROLE_LABEL } from "@/lib/labels";
import { REPORT_VIEWERS } from "@/lib/permissions";
import { auditOptions, loadAudit, meetingAttendance } from "../data";
import { Facts, ReportShell, Section } from "../report-shell";
import { ParamSelect } from "../controls";

export const metadata = { title: "Meeting attendance report" };

export default async function AttendanceReport({ searchParams }: PageProps<"/reports/attendance">) {
  const user = await requireUser(REPORT_VIEWERS);
  const { audit: id } = await searchParams;
  const [options, audit] = await Promise.all([auditOptions(), loadAudit(typeof id === "string" ? id : undefined)]);
  if (!audit) {
    if (id) notFound();
    return <EmptyState title="No audits yet" />;
  }
  const meetings = meetingAttendance(audit);

  return (
    <ReportShell
      title={`Opening & Closing Meeting Attendance — ${audit.code}`}
      subtitle={audit.title}
      generatedBy={user.name}
      csvHref={`/api/reports/attendance?audit=${audit.id}`}
      controls={<ParamSelect name="audit" value={audit.id} options={options} />}
    >
      {meetings.length === 0 && <p className="text-sm text-muted-foreground">No meetings have been scheduled for this audit.</p>}
      {meetings.map((m) => (
        <Section key={m.id} title={`${m.type === "OPENING" ? "Opening" : "Closing"} meeting`}>
          <Facts
            items={[
              ["Scheduled", fmtDateTime(m.scheduledAt)],
              ["Venue", m.venue],
              ["Held", m.heldAt ? fmtDateTime(m.heldAt) : "Not yet held"],
              ["Attendance", m.heldAt ? `${m.present} of ${m.invited} present (${m.percent}%)` : `${m.invited} invited`],
            ]}
          />
          <Table>
            <TableHeader>
              <TableRow><TableHead className="w-12">#</TableHead><TableHead>Name</TableHead><TableHead>Role</TableHead><TableHead>Unit</TableHead><TableHead>Attendance</TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {m.attendance.map((a, i) => (
                <TableRow key={a.userId}>
                  <TableCell className="tabular-nums">{i + 1}</TableCell>
                  <TableCell className="font-medium">{a.user.name}<span className="block text-xs font-normal text-muted-foreground">{a.user.designation}</span></TableCell>
                  <TableCell>{ROLE_LABEL[a.user.role]}</TableCell>
                  <TableCell>{a.user.orgUnit?.name ?? "—"}</TableCell>
                  <TableCell>{!m.heldAt ? <StatusBadge value={["Invited", "neutral"]} /> : a.present ? <StatusBadge value={["Present", "success"]} /> : <StatusBadge value={["Absent", "danger"]} />}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Section>
      ))}
    </ReportShell>
  );
}
