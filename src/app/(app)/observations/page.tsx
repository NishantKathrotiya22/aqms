import Link from "next/link";
import type { ReactNode } from "react";
import { addDays } from "date-fns";
import type { Prisma } from "@/generated/prisma/client";
import { ActionButton } from "@/components/action-form";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate, toInputDate } from "@/lib/format";
import { OBS_CATEGORY, OBS_STATUS } from "@/lib/labels";
import { NC_ASSIGNERS, OBSERVATION_APPROVERS, QMS_MANAGERS, can } from "@/lib/permissions";
import { approveObservation, communicateObservation, returnObservation } from "./actions";
import { CommunicateDialog, ReturnDialog } from "./dialogs";

export const metadata = { title: "Observations" };

const include = {
  clause: { select: { number: true, title: true } },
  raisedBy: { select: { name: true } },
  approvedBy: { select: { name: true } },
  nc: { select: { id: true, code: true } },
  auditUnit: { select: { id: true, auditId: true, orgUnitId: true, audit: { select: { code: true } }, orgUnit: { select: { name: true, headId: true } } } },
} satisfies Prisma.ObservationInclude;
type Obs = Prisma.ObservationGetPayload<{ include: typeof include }>;

export default async function ObservationsPage({ searchParams }: PageProps<"/observations">) {
  const user = await requireUser();
  const sp = await searchParams;
  const audit = typeof sp.audit === "string" && sp.audit !== "all" ? sp.audit : undefined;
  const category = typeof sp.category === "string" && sp.category in OBS_CATEGORY ? (sp.category as Obs["category"]) : undefined;

  const isApprover = can(user.role, OBSERVATION_APPROVERS);
  const isAssigner = can(user.role, NC_ASSIGNERS);
  const seesAll = can(user.role, QMS_MANAGERS) || user.role === "TOP_MANAGEMENT";

  const relevant: Prisma.ObservationWhereInput = seesAll
    ? { OR: [{ status: { not: "DRAFT" } }, { raisedById: user.id }] }
    : {
        OR: [
          { raisedById: user.id },
          {
            status: { not: "DRAFT" },
            auditUnit: { OR: [{ auditors: { some: { id: user.id } } }, { auditees: { some: { id: user.id } } }, { orgUnit: { headId: user.id } }] },
          },
        ],
      };

  const [queue, toCommunicate, list, audits] = await Promise.all([
    isApprover ? db.observation.findMany({ where: { status: "SUBMITTED" }, include, orderBy: { createdAt: "asc" } }) : [],
    isAssigner ? db.observation.findMany({ where: { status: "APPROVED" }, include, orderBy: { approvedAt: "asc" } }) : [],
    db.observation.findMany({
      where: { AND: [relevant, { auditUnit: audit ? { auditId: audit } : undefined, category }] },
      include,
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    db.audit.findMany({ select: { id: true, code: true }, orderBy: { startDate: "desc" } }),
  ]);

  const owners = await Promise.all(
    toCommunicate.map((o) =>
      db.user.findMany({
        where: { active: true, OR: [{ orgUnitId: o.auditUnit.orgUnitId }, { headOf: { some: { id: o.auditUnit.orgUnitId } } }, { auditeeOf: { some: { id: o.auditUnit.id } } }] },
        select: { id: true, name: true, designation: true },
        orderBy: { name: "asc" },
      })
    )
  );
  const defaultDue = toInputDate(addDays(new Date(), 30));

  return (
    <>
      <PageHeader title="Observations" description="Approval by the competent authority (A.xiii), communication to departments and NC assignment (A.xiv, A.xvi)." />

      <div className="space-y-6">
        {isApprover && (
          <Card>
            <CardHeader>
              <CardTitle>Awaiting your approval ({queue.length})</CardTitle>
              <CardDescription>Approve to release for communication, or return to the auditor with a reason.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {queue.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nothing awaiting approval.</p>
              ) : (
                queue.map((o) => (
                  <ObsCard key={o.id} o={o}>
                    <ReturnDialog code={o.code} action={returnObservation.bind(null, o.id)} />
                    <ActionButton size="sm" action={approveObservation.bind(null, o.id)}>Approve</ActionButton>
                  </ObsCard>
                ))
              )}
            </CardContent>
          </Card>
        )}

        {isAssigner && (
          <Card>
            <CardHeader>
              <CardTitle>Approved – to communicate ({toCommunicate.length})</CardTitle>
              <CardDescription>Non-conformities need an owner and a response due date; they are then tracked in the NC register.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {toCommunicate.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nothing waiting to be communicated.</p>
              ) : (
                toCommunicate.map((o, i) => (
                  <ObsCard key={o.id} o={o}>
                    <CommunicateDialog
                      code={o.code}
                      isNc={o.category === "NC_MAJOR" || o.category === "NC_MINOR"}
                      action={communicateObservation.bind(null, o.id)}
                      owners={owners[i]}
                      defaultOwnerId={o.auditUnit.orgUnit.headId ?? undefined}
                      defaultDue={defaultDue}
                    />
                  </ObsCard>
                ))
              )}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle>{seesAll ? "All observations" : "My observations"}</CardTitle>
            <CardDescription>{seesAll ? "Every observation raised across audits." : "Raised by you, or on departments where you are auditor, auditee or head."}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form className="flex flex-wrap items-end gap-2">
              <Select name="audit" defaultValue={audit ?? "all"}>
                <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All audits</SelectItem>
                  {audits.map((a) => <SelectItem key={a.id} value={a.id}>{a.code}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select name="category" defaultValue={category ?? "all"}>
                <SelectTrigger className="w-56"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All categories</SelectItem>
                  {Object.entries(OBS_CATEGORY).map(([k, [label]]) => <SelectItem key={k} value={k}>{label}</SelectItem>)}
                </SelectContent>
              </Select>
              <Button type="submit" variant="secondary">Filter</Button>
              {(audit || category) && <Button variant="ghost" asChild><Link href="/observations">Clear</Link></Button>}
            </form>
            {list.length === 0 ? (
              <EmptyState title="No observations" description="Nothing matches these filters." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Code</TableHead><TableHead>Department</TableHead><TableHead>Clause</TableHead><TableHead>Category</TableHead><TableHead>Status</TableHead><TableHead>Raised</TableHead><TableHead>NC</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {list.map((o) => (
                    <TableRow key={o.id}>
                      <TableCell className="font-medium">
                        <Link href={`/audits/${o.auditUnit.auditId}/units/${o.auditUnit.id}?tab=observations`} className="hover:underline">{o.code}</Link>
                      </TableCell>
                      <TableCell>{o.auditUnit.orgUnit.name}<span className="block text-xs text-muted-foreground">{o.auditUnit.audit.code}</span></TableCell>
                      <TableCell>{o.clause.number}</TableCell>
                      <TableCell><StatusBadge value={OBS_CATEGORY[o.category]} /></TableCell>
                      <TableCell><StatusBadge value={OBS_STATUS[o.status]} /></TableCell>
                      <TableCell className="text-xs">{o.raisedBy.name}<span className="block text-muted-foreground">{fmtDate(o.createdAt)}</span></TableCell>
                      <TableCell>{o.nc ? <Link href={`/ncs/${o.nc.id}`} className="text-primary hover:underline">{o.nc.code}</Link> : "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function ObsCard({ o, children }: { o: Obs; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start gap-4 rounded-md border p-4">
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/audits/${o.auditUnit.auditId}/units/${o.auditUnit.id}?tab=observations`} className="font-medium hover:underline">{o.code}</Link>
          <StatusBadge value={OBS_CATEGORY[o.category]} />
          <span className="text-sm text-muted-foreground">{o.auditUnit.orgUnit.name} · Clause {o.clause.number} {o.clause.title}</span>
        </div>
        <p className="text-sm">{o.statement}</p>
        {o.objectiveEvidence && <p className="text-sm text-muted-foreground">Evidence: {o.objectiveEvidence}</p>}
        <p className="text-xs text-muted-foreground">
          Raised by {o.raisedBy.name} on {fmtDate(o.createdAt)}
          {o.approvedBy && ` · Approved by ${o.approvedBy.name} on ${fmtDate(o.approvedAt)}`}
        </p>
      </div>
      <div className="flex gap-2">{children}</div>
    </div>
  );
}
