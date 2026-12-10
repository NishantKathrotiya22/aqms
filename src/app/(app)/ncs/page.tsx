import Link from "next/link";
import type { NcStatus, Prisma } from "@/generated/prisma/client";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { ESCALATION_LABEL, NC_STATUS, OBS_CATEGORY } from "@/lib/labels";
import { QMS_MANAGERS, can } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { currentDue, isOverdue, overdueWhere } from "@/lib/nc-due";

export const metadata = { title: "Non-conformities" };

const str = (v: string | string[] | undefined) => (typeof v === "string" && v !== "all" ? v : undefined);

export default async function NcRegisterPage({ searchParams }: PageProps<"/ncs">) {
  const user = await requireUser();
  const sp = await searchParams;
  const status = str(sp.status) && str(sp.status)! in NC_STATUS ? (sp.status as NcStatus) : undefined;
  const audit = str(sp.audit);
  const unit = str(sp.unit);
  const overdue = sp.filter === "overdue";
  const now = new Date();

  const seesAll = can(user.role, QMS_MANAGERS) || user.role === "TOP_MANAGEMENT" || user.role === "AUDITOR";
  const visibility: Prisma.NonConformityWhereInput = seesAll
    ? {}
    : {
        OR: [
          { ownerId: user.id },
          { observation: { auditUnit: { OR: [{ auditees: { some: { id: user.id } } }, { orgUnit: { headId: user.id } }, ...(user.orgUnitId ? [{ orgUnitId: user.orgUnitId }] : [])] } } },
        ],
      };

  const [ncs, audits, units] = await Promise.all([
    db.nonConformity.findMany({
      where: {
        AND: [
          visibility,
          overdue ? overdueWhere(now) : {},
          { status, observation: { auditUnit: { auditId: audit, orgUnitId: unit } } },
        ],
      },
      include: {
        owner: { select: { name: true } },
        observation: { select: { category: true, clause: { select: { number: true, title: true } }, auditUnit: { select: { audit: { select: { code: true } }, orgUnit: { select: { name: true } } } } } },
      },
      orderBy: { createdAt: "desc" },
    }),
    db.audit.findMany({ select: { id: true, code: true }, orderBy: { startDate: "desc" } }),
    db.orgUnit.findMany({ where: { auditable: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);

  return (
    <>
      <PageHeader title="Non-conformity register" description="All NCs with owner, due date, CAPA status and escalation level (A.xv–A.xxi)." />
      <Card>
        <CardContent className="space-y-4">
          <form className="flex flex-wrap items-end gap-2">
            <Select name="status" defaultValue={status ?? "all"}>
              <SelectTrigger className="w-52"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {Object.entries(NC_STATUS).map(([k, [label]]) => <SelectItem key={k} value={k}>{label}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select name="audit" defaultValue={audit ?? "all"}>
              <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All audits</SelectItem>
                {audits.map((a) => <SelectItem key={a.id} value={a.id}>{a.code}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select name="unit" defaultValue={unit ?? "all"}>
              <SelectTrigger className="w-64"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All departments</SelectItem>
                {units.map((u) => <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select name="filter" defaultValue={overdue ? "overdue" : "all"}>
              <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Any due date</SelectItem>
                <SelectItem value="overdue">Overdue only</SelectItem>
              </SelectContent>
            </Select>
            <Button type="submit" variant="secondary">Filter</Button>
            {(status || audit || unit || overdue) && <Button variant="ghost" asChild><Link href="/ncs">Clear</Link></Button>}
          </form>

          {ncs.length === 0 ? (
            <EmptyState title="No non-conformities" description="Nothing matches these filters." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead><TableHead>Clause</TableHead><TableHead>Department</TableHead><TableHead>Category</TableHead><TableHead>Owner</TableHead><TableHead>Due</TableHead><TableHead>Status</TableHead><TableHead>Escalation</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ncs.map((nc) => {
                  const due = currentDue(nc);
                  const late = isOverdue(nc, now);
                  return (
                    <TableRow key={nc.id}>
                      <TableCell className="font-medium"><Link href={`/ncs/${nc.id}`} className="text-primary hover:underline">{nc.code}</Link></TableCell>
                      <TableCell className="max-w-56 whitespace-normal">{nc.observation.clause.number} <span className="text-muted-foreground">{nc.observation.clause.title}</span></TableCell>
                      <TableCell>{nc.observation.auditUnit.orgUnit.name}<span className="block text-xs text-muted-foreground">{nc.observation.auditUnit.audit.code}</span></TableCell>
                      <TableCell><StatusBadge value={OBS_CATEGORY[nc.observation.category]} /></TableCell>
                      <TableCell>{nc.owner.name}</TableCell>
                      <TableCell className={cn("text-sm", late && "font-medium text-red-600")}>
                        {due ? fmtDate(due.date) : fmtDate(nc.closedAt)}
                        <span className="block text-xs font-normal text-muted-foreground">{due ? due.label : nc.status === "CLOSED" ? "Closed" : "Verification"}</span>
                      </TableCell>
                      <TableCell><StatusBadge value={NC_STATUS[nc.status]} /></TableCell>
                      <TableCell>{nc.escalationLevel > 0 ? <StatusBadge value={[`L${nc.escalationLevel} · ${ESCALATION_LABEL[nc.escalationLevel]}`, "danger"]} /> : <span className="text-muted-foreground">—</span>}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </>
  );
}
