import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { EmptyState } from "@/components/empty-state";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { DEVIATION_STATUS } from "@/lib/labels";
import { DEVIATION_REQUESTERS, can } from "@/lib/permissions";
import { ParamSelect } from "../reports/controls";
import { DEVIATION_STATUSES, parseStatus } from "../reports/data";
import { RequestDeviationDialog } from "./request-dialog";
import { DEVIATION_VIEWERS } from "./access";

export const metadata = { title: "Deviations" };

export default async function DeviationsPage({ searchParams }: PageProps<"/deviations">) {
  const user = await requireUser(DEVIATION_VIEWERS);
  const status = parseStatus((await searchParams).status);
  const canRequest = can(user.role, DEVIATION_REQUESTERS);

  const [rows, units, clauses] = await Promise.all([
    db.deviation.findMany({
      where: { status },
      orderBy: { createdAt: "desc" },
      include: { orgUnit: { select: { name: true } }, clause: { select: { number: true } }, requestedBy: { select: { name: true } } },
    }),
    canRequest ? db.orgUnit.findMany({ orderBy: { code: "asc" }, select: { id: true, code: true, name: true } }) : [],
    canRequest ? db.clause.findMany({ where: { children: { none: {} } }, orderBy: { sortOrder: "asc" }, select: { id: true, number: true, title: true } }) : [],
  ]);

  return (
    <>
      <PageHeader
        title="Deviations"
        description="Requests for deviation from QMS requirements and their Top Management decisions."
        actions={
          <>
            <ParamSelect name="status" value={status ?? "all"} options={[{ value: "all", label: "All statuses" }, ...DEVIATION_STATUSES.map((s) => ({ value: s, label: DEVIATION_STATUS[s][0] }))]} />
            {canRequest && (
              <RequestDeviationDialog
                defaultUnitId={user.orgUnitId ?? undefined}
                units={units.map((u) => ({ id: u.id, label: `${u.code} · ${u.name}` }))}
                clauses={clauses.map((c) => ({ id: c.id, label: `${c.number} ${c.title}` }))}
              />
            )}
          </>
        }
      />
      {rows.length === 0 ? (
        <EmptyState title="No deviations" description="Deviation requests raised by unit heads and the MR appear here." />
      ) : (
        <Card>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow><TableHead>Dev. No.</TableHead><TableHead>Subject</TableHead><TableHead>Unit</TableHead><TableHead>Clause</TableHead><TableHead>Valid</TableHead><TableHead>Requested by</TableHead><TableHead>Status</TableHead></TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell className="whitespace-nowrap font-medium"><Link className="text-primary hover:underline" href={`/deviations/${d.id}`}>{d.code}</Link></TableCell>
                    <TableCell className="min-w-64 whitespace-normal">{d.title}</TableCell>
                    <TableCell>{d.orgUnit.name}</TableCell>
                    <TableCell>{d.clause?.number ?? "—"}</TableCell>
                    <TableCell className="whitespace-nowrap">{fmtDate(d.validFrom)} – {fmtDate(d.validUntil)}</TableCell>
                    <TableCell>{d.requestedBy.name}</TableCell>
                    <TableCell><StatusBadge value={DEVIATION_STATUS[d.status]} /></TableCell>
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
