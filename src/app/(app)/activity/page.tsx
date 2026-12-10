import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { QMS_MANAGERS } from "@/lib/permissions";
import { ParamSelect } from "../reports/controls";
import { Pager } from "./pager";

export const metadata = { title: "Activity log" };

const PAGE_SIZE = 30;

export default async function ActivityPage({ searchParams }: PageProps<"/activity">) {
  await requireUser([...QMS_MANAGERS, "TOP_MANAGEMENT"]);
  const sp = await searchParams;
  const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);
  const entity = str(sp.entity);
  const userId = str(sp.user);
  const page = Math.max(1, Number(str(sp.page)) || 1);
  const where = { entity, userId };

  const [total, rows, entities, actorIds] = await Promise.all([
    db.activityLog.count({ where }),
    db.activityLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE, include: { user: { select: { name: true } } } }),
    db.activityLog.findMany({ distinct: ["entity"], select: { entity: true }, orderBy: { entity: "asc" } }),
    db.activityLog.findMany({ distinct: ["userId"], where: { userId: { not: null } }, select: { userId: true } }),
  ]);
  const actors = await db.user.findMany({ where: { id: { in: actorIds.map((a) => a.userId!) } }, orderBy: { name: "asc" }, select: { id: true, name: true } });
  const params = { entity, user: userId };

  return (
    <>
      <PageHeader
        title="Activity log"
        description="Traceability of every change made in the system (AS9100D 7.5)."
        actions={
          <>
            <ParamSelect name="entity" value={entity ?? "all"} params={params} options={[{ value: "all", label: "All records" }, ...entities.map((e) => ({ value: e.entity, label: e.entity }))]} />
            <ParamSelect name="user" value={userId ?? "all"} params={params} className="min-w-56" options={[{ value: "all", label: "All users" }, ...actors.map((u) => ({ value: u.id, label: u.name }))]} />
          </>
        }
      />
      {rows.length === 0 ? (
        <EmptyState title="No activity" description="No log entries match the filter." />
      ) : (
        <Card>
          <CardContent className="space-y-4">
            <Table>
              <TableHeader>
                <TableRow><TableHead>Time</TableHead><TableHead>User</TableHead><TableHead>Action</TableHead><TableHead>Record</TableHead><TableHead>Details</TableHead></TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="whitespace-nowrap">{fmtDateTime(r.createdAt)}</TableCell>
                    <TableCell>{r.user?.name ?? "System"}</TableCell>
                    <TableCell className="font-medium">{r.action}</TableCell>
                    <TableCell>{r.entity}</TableCell>
                    <TableCell className="min-w-64 whitespace-normal text-sm text-muted-foreground">{r.details ?? "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pager page={page} pages={Math.max(1, Math.ceil(total / PAGE_SIZE))} params={params} />
          </CardContent>
        </Card>
      )}
    </>
  );
}
