import Link from "next/link";
import { StatusBadge } from "@/components/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireUser } from "@/lib/auth";
import { fmtDate } from "@/lib/format";
import { DEVIATION_STATUS } from "@/lib/labels";
import { REPORT_VIEWERS } from "@/lib/permissions";
import { DEVIATION_STATUSES, loadDeviations, parseStatus, parseYear } from "../data";
import { ReportShell } from "../report-shell";
import { ParamSelect } from "../controls";

export const metadata = { title: "Deviation report" };

export default async function DeviationReport({ searchParams }: PageProps<"/reports/deviations">) {
  const user = await requireUser(REPORT_VIEWERS);
  const sp = await searchParams;
  const status = parseStatus(sp.status);
  const year = parseYear(sp.year);
  const rows = await loadDeviations({ status, year });
  const params = { status, year: year ? String(year) : undefined };
  const thisYear = new Date().getFullYear();

  return (
    <ReportShell
      title="Deviation Report"
      subtitle={`${status ? DEVIATION_STATUS[status][0] : "All statuses"} · ${year ?? "All years"} · ${rows.length} deviation(s)`}
      generatedBy={user.name}
      csvHref={`/api/reports/deviations?${new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => !!e[1]))}`}
      controls={
        <>
          <ParamSelect name="status" value={status ?? "all"} params={params} options={[{ value: "all", label: "All statuses" }, ...DEVIATION_STATUSES.map((s) => ({ value: s, label: DEVIATION_STATUS[s][0] }))]} />
          <ParamSelect name="year" value={year ? String(year) : "all"} params={params} className="min-w-32" options={[{ value: "all", label: "All years" }, ...[0, 1, 2].map((i) => ({ value: String(thisYear - i), label: String(thisYear - i) }))]} />
        </>
      }
    >
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No deviations match the filter.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow><TableHead>Dev. No.</TableHead><TableHead>Subject</TableHead><TableHead>Unit</TableHead><TableHead>Clause</TableHead><TableHead>Validity</TableHead><TableHead>Requested by</TableHead><TableHead>Status</TableHead></TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((d) => (
              <TableRow key={d.id}>
                <TableCell className="whitespace-nowrap font-medium"><Link className="hover:underline" href={`/deviations/${d.id}`}>{d.code}</Link></TableCell>
                <TableCell className="min-w-64 whitespace-normal">{d.title}</TableCell>
                <TableCell>{d.orgUnit.name}</TableCell>
                <TableCell>{d.clause?.number ?? "—"}</TableCell>
                <TableCell className="whitespace-nowrap">{fmtDate(d.validFrom)} – {fmtDate(d.validUntil)}</TableCell>
                <TableCell>{d.requestedBy.name}<span className="block text-xs text-muted-foreground">{fmtDate(d.createdAt)}</span></TableCell>
                <TableCell><StatusBadge value={DEVIATION_STATUS[d.status]} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </ReportShell>
  );
}
