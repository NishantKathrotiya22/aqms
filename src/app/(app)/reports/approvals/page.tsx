import { StatusBadge } from "@/components/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireUser } from "@/lib/auth";
import { fmtDate } from "@/lib/format";
import { DEVIATION_STATUS } from "@/lib/labels";
import { REPORT_VIEWERS } from "@/lib/permissions";
import { loadDeviations } from "../data";
import { ReportShell } from "../report-shell";

export const metadata = { title: "Top Management approvals register" };

export default async function ApprovalsRegister() {
  const user = await requireUser(REPORT_VIEWERS);
  const rows = await loadDeviations({ decided: true });

  return (
    <ReportShell
      title="Register of Top Management Special Approvals (Deviations)"
      subtitle={`${rows.length} decision(s) recorded`}
      generatedBy={user.name}
      csvHref="/api/reports/approvals"
    >
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No deviations have been decided yet.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-12">S.No.</TableHead><TableHead>Dev. No.</TableHead><TableHead>Subject</TableHead><TableHead>Unit / Clause</TableHead>
              <TableHead>Requested</TableHead><TableHead>Decision</TableHead><TableHead>Decided by / on</TableHead><TableHead>Remarks</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((d, i) => (
              <TableRow key={d.id}>
                <TableCell className="tabular-nums">{i + 1}</TableCell>
                <TableCell className="whitespace-nowrap font-medium">{d.code}</TableCell>
                <TableCell className="min-w-56 whitespace-normal">{d.title}</TableCell>
                <TableCell>{d.orgUnit.name}<span className="block text-xs text-muted-foreground">Clause {d.clause?.number ?? "—"}</span></TableCell>
                <TableCell>{d.requestedBy.name}<span className="block text-xs text-muted-foreground">{fmtDate(d.createdAt)}</span></TableCell>
                <TableCell><StatusBadge value={DEVIATION_STATUS[d.status]} /></TableCell>
                <TableCell>{d.decidedBy?.name ?? "—"}<span className="block text-xs text-muted-foreground">{d.decidedBy?.designation} · {fmtDate(d.decidedAt)}</span></TableCell>
                <TableCell className="min-w-56 whitespace-normal text-sm">{d.decisionRemarks ?? "—"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </ReportShell>
  );
}
