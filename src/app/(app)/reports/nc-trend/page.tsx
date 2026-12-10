import { StatusBadge } from "@/components/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireUser } from "@/lib/auth";
import { REPORT_VIEWERS } from "@/lib/permissions";
import { NC_SERIES, auditYears, ncTrend, parseYear } from "../data";
import { ReportShell, Section, Tiles } from "../report-shell";
import { ParamSelect } from "../controls";
import { SimpleBarChart } from "../bar-chart";

export const metadata = { title: "NC trend report" };

export default async function NcTrendReport({ searchParams }: PageProps<"/reports/nc-trend">) {
  const user = await requireUser(REPORT_VIEWERS);
  const year = parseYear((await searchParams).year);
  const [years, t] = await Promise.all([auditYears(), ncTrend(year)]);
  const recurring = t.recurrence.filter((r) => r.recurring);

  return (
    <ReportShell
      title="Non-Conformity Trend Report"
      subtitle={year ? `Audits of ${year}` : "All audits"}
      generatedBy={user.name}
      csvHref={`/api/reports/nc-trend${year ? `?year=${year}` : ""}`}
      controls={
        <ParamSelect name="year" value={year ? String(year) : "all"} options={[{ value: "all", label: "All years" }, ...years.map((y) => ({ value: String(y), label: String(y) }))]} />
      }
    >
      <Tiles items={[["NCs raised", t.total], ["Still open", t.open], ["Clauses with NCs", t.recurrence.length], ["Recurring clauses", recurring.length]]} />

      <div className="grid gap-8 lg:grid-cols-2">
        <Section title="NCs per audit">
          <SimpleBarChart data={t.perAudit} xKey="name" series={NC_SERIES} stacked />
        </Section>
        <Section title="NCs per AS9100D clause (4–10)">
          <SimpleBarChart data={t.perClause} xKey="name" series={NC_SERIES} stacked />
        </Section>
      </div>

      <Section title="NCs per department">
        <SimpleBarChart data={t.perUnit} xKey="name" series={NC_SERIES} stacked className="h-72 w-full" />
      </Section>

      <Section title="Clause-wise recurrence">
        <p className="text-sm text-muted-foreground">A clause is recurring when NCs were raised against it in more than one audit or more than one department.</p>
        <Table>
          <TableHeader>
            <TableRow><TableHead>Clause</TableHead><TableHead className="text-right">NCs</TableHead><TableHead className="text-right">Major</TableHead><TableHead>Audits</TableHead><TableHead>Departments</TableHead><TableHead /></TableRow>
          </TableHeader>
          <TableBody>
            {t.recurrence.map((r) => (
              <TableRow key={r.clauseNumber} className={r.recurring ? "bg-amber-50 hover:bg-amber-100/70" : undefined}>
                <TableCell className="whitespace-normal"><span className="font-medium">{r.clauseNumber}</span> <span className="text-muted-foreground">{r.clauseTitle}</span></TableCell>
                <TableCell className="text-right tabular-nums">{r.total}</TableCell>
                <TableCell className="text-right tabular-nums">{r.major}</TableCell>
                <TableCell className="text-xs">{r.audits.join(", ")}</TableCell>
                <TableCell className="whitespace-normal text-xs">{r.units.join(", ")}</TableCell>
                <TableCell>{r.recurring && <StatusBadge value={["Recurring", "warning"]} />}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Section>
    </ReportShell>
  );
}
