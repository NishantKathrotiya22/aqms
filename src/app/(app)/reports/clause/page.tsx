import { notFound } from "next/navigation";
import { StatusBadge } from "@/components/status-badge";
import { EmptyState } from "@/components/empty-state";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireUser } from "@/lib/auth";
import { fmtDate } from "@/lib/format";
import { OBS_CATEGORY } from "@/lib/labels";
import { REPORT_VIEWERS } from "@/lib/permissions";
import { CATEGORIES, auditOptions, clauseMatrix, loadAudit, observationsOf } from "../data";
import { ReportShell, Section } from "../report-shell";
import { ParamSelect } from "../controls";

export const metadata = { title: "Clause-wise observation report" };

export default async function ClauseReport({ searchParams }: PageProps<"/reports/clause">) {
  const user = await requireUser(REPORT_VIEWERS);
  const { audit: id } = await searchParams;
  const [options, audit] = await Promise.all([auditOptions(), loadAudit(typeof id === "string" ? id : undefined)]);
  if (!audit) {
    if (id) notFound();
    return <EmptyState title="No audits yet" />;
  }
  const matrix = clauseMatrix(audit);
  const obs = observationsOf(audit).sort((a, b) => a.clause.sortOrder - b.clause.sortOrder);
  const colTotal = (c: string) => matrix.reduce((s, r) => s + (r.counts[c] ?? 0), 0);

  return (
    <ReportShell
      title={`Clause-wise Observation Report — ${audit.code}`}
      subtitle={`${audit.title} · ${fmtDate(audit.startDate)} – ${fmtDate(audit.endDate)}`}
      generatedBy={user.name}
      csvHref={`/api/reports/clause?audit=${audit.id}`}
      controls={<ParamSelect name="audit" value={audit.id} options={options} />}
    >
      <Section title="Clause × category matrix">
        {matrix.length === 0 ? (
          <p className="text-sm text-muted-foreground">No observations recorded.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Clause</TableHead>
                {CATEGORIES.map((c) => <TableHead key={c} className="text-right">{OBS_CATEGORY[c][0]}</TableHead>)}
                <TableHead className="text-right">Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {matrix.map((r) => (
                <TableRow key={r.number}>
                  <TableCell className="whitespace-normal"><span className="font-medium">{r.number}</span> <span className="text-muted-foreground">{r.title}</span></TableCell>
                  {CATEGORIES.map((c) => (
                    <TableCell key={c} className={`text-right tabular-nums ${r.counts[c] && c.startsWith("NC") ? "font-semibold text-red-600" : ""}`}>{r.counts[c] ?? "·"}</TableCell>
                  ))}
                  <TableCell className="text-right font-medium tabular-nums">{r.total}</TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell>Total</TableCell>
                {CATEGORIES.map((c) => <TableCell key={c} className="text-right tabular-nums">{colTotal(c)}</TableCell>)}
                <TableCell className="text-right tabular-nums">{obs.length}</TableCell>
              </TableRow>
            </TableFooter>
          </Table>
        )}
      </Section>

      {obs.length > 0 && (
        <Section title="Observations by clause">
          <Table>
            <TableHeader>
              <TableRow><TableHead>Clause</TableHead><TableHead>Code</TableHead><TableHead>Department</TableHead><TableHead>Category</TableHead><TableHead>Statement</TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {obs.map((o) => (
                <TableRow key={o.id}>
                  <TableCell className="font-medium">{o.clause.number}</TableCell>
                  <TableCell className="whitespace-nowrap">{o.code}</TableCell>
                  <TableCell>{o.unit.name}</TableCell>
                  <TableCell><StatusBadge value={OBS_CATEGORY[o.category]} /></TableCell>
                  <TableCell className="min-w-72 whitespace-normal">{o.statement}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Section>
      )}
    </ReportShell>
  );
}
