import Link from "next/link";
import { PlusIcon } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { AUDIT_STATUS } from "@/lib/labels";
import { AUDIT_PLANNERS, can } from "@/lib/permissions";
import type { AuditStatus } from "@/generated/prisma/client";

export const metadata = { title: "Audits" };

const STATUSES = Object.keys(AUDIT_STATUS) as AuditStatus[];

export default async function AuditsPage({ searchParams }: PageProps<"/audits">) {
  const user = await requireUser();
  const sp = await searchParams;
  const year = Number(sp.year) || undefined;
  const status = STATUSES.find((s) => s === sp.status);

  const [audits, years, openNcs] = await Promise.all([
    db.audit.findMany({
      where: { year, status },
      orderBy: [{ year: "desc" }, { startDate: "desc" }],
      include: { leadAuditor: { select: { name: true } }, _count: { select: { units: true } } },
    }),
    db.audit.findMany({ distinct: ["year"], select: { year: true }, orderBy: { year: "desc" } }),
    db.nonConformity.findMany({ where: { status: { not: "CLOSED" } }, select: { observation: { select: { auditUnit: { select: { auditId: true } } } } } }),
  ]);
  const ncCount = new Map<string, number>();
  for (const nc of openNcs) {
    const id = nc.observation.auditUnit.auditId;
    ncCount.set(id, (ncCount.get(id) ?? 0) + 1);
  }

  return (
    <>
      <PageHeader
        title="Internal audits"
        description="Audit programme: planning, schedule release, meetings and status (AS9100D 9.2)."
        actions={
          can(user.role, AUDIT_PLANNERS) && (
            <Button asChild>
              <Link href="/audits/new"><PlusIcon /> Plan new audit</Link>
            </Button>
          )
        }
      />

      <form className="mb-4 flex flex-wrap items-center gap-2">
        <Select name="year" defaultValue={year ? String(year) : "all"}>
          <SelectTrigger className="w-36"><SelectValue placeholder="Year" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All years</SelectItem>
            {years.map((y) => <SelectItem key={y.year} value={String(y.year)}>{y.year}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select name="status" defaultValue={status ?? "all"}>
          <SelectTrigger className="w-48"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {STATUSES.map((s) => <SelectItem key={s} value={s}>{AUDIT_STATUS[s][0]}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button type="submit" variant="outline">Filter</Button>
        {(year || status) && <Button asChild variant="ghost"><Link href="/audits">Clear</Link></Button>}
      </form>

      {audits.length === 0 ? (
        <EmptyState title="No audits found" description="Change the filters or plan a new audit." />
      ) : (
        <Card>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Title</TableHead>
                  <TableHead>Dates</TableHead>
                  <TableHead>Lead auditor</TableHead>
                  <TableHead className="text-right">Departments</TableHead>
                  <TableHead className="text-right">Open NCs</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {audits.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell className="font-medium">
                      <Link href={`/audits/${a.id}`} className="text-primary hover:underline">{a.code}</Link>
                    </TableCell>
                    <TableCell>{a.title}</TableCell>
                    <TableCell className="whitespace-nowrap">{fmtDate(a.startDate)} – {fmtDate(a.endDate)}</TableCell>
                    <TableCell>{a.leadAuditor?.name ?? "—"}</TableCell>
                    <TableCell className="text-right tabular-nums">{a._count.units}</TableCell>
                    <TableCell className={`text-right tabular-nums ${ncCount.get(a.id) ? "font-medium text-amber-700" : ""}`}>{ncCount.get(a.id) ?? 0}</TableCell>
                    <TableCell><StatusBadge value={AUDIT_STATUS[a.status]} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </>
  );
}
