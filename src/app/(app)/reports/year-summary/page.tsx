import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireUser } from "@/lib/auth";
import { OBS_CATEGORY } from "@/lib/labels";
import { REPORT_VIEWERS } from "@/lib/permissions";
import { CATEGORIES, yearSummary } from "../data";
import { ReportShell, Section } from "../report-shell";
import { SimpleBarChart } from "../bar-chart";

export const metadata = { title: "Year-wise audit summary" };

const COLORS = { NC_MAJOR: "var(--chart-2)", NC_MINOR: "var(--chart-3)", OFI: "var(--chart-1)", CONFORMANCE: "var(--chart-4)" };

export default async function YearSummaryReport() {
  const user = await requireUser(REPORT_VIEWERS);
  const rows = await yearSummary();

  return (
    <ReportShell title="Year-wise Audit Summary" generatedBy={user.name} csvHref="/api/reports/year-summary">
      <Section title="Observations by category per year">
        <SimpleBarChart data={rows} xKey="year" stacked series={CATEGORIES.map((c) => ({ key: c, label: OBS_CATEGORY[c][0], color: COLORS[c] }))} />
      </Section>
      <Section title="Summary">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Year</TableHead>
              <TableHead className="text-right">Audits</TableHead>
              <TableHead className="text-right">Departments</TableHead>
              {CATEGORIES.map((c) => <TableHead key={c} className="text-right">{OBS_CATEGORY[c][0]}</TableHead>)}
              <TableHead className="text-right">NCs raised</TableHead>
              <TableHead className="text-right">Closed</TableHead>
              <TableHead className="text-right">Open</TableHead>
              <TableHead className="text-right">Avg. closure (days)</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.year}>
                <TableCell className="font-medium">{r.year}</TableCell>
                <TableCell className="text-right tabular-nums">{r.audits}</TableCell>
                <TableCell className="text-right tabular-nums">{r.departments}</TableCell>
                {CATEGORIES.map((c) => <TableCell key={c} className="text-right tabular-nums">{r[c]}</TableCell>)}
                <TableCell className="text-right tabular-nums">{r.ncRaised}</TableCell>
                <TableCell className="text-right tabular-nums">{r.ncClosed}</TableCell>
                <TableCell className={`text-right tabular-nums ${r.ncOpen ? "font-semibold text-amber-700" : ""}`}>{r.ncOpen}</TableCell>
                <TableCell className="text-right tabular-nums">{r.avgClosureDays ?? "—"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Section>
    </ReportShell>
  );
}
