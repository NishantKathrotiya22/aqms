import Link from "next/link";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDateTime, fmtTime } from "@/lib/format";
import { AUDIT_STATUS } from "@/lib/labels";
import { can } from "@/lib/permissions";
import { ChecklistTab } from "./checklist-tab";
import { EvidenceTab } from "./evidence-tab";
import { ObservationsTab } from "./observations-tab";
import { groupByClause, loadUnit } from "./data";
import type { PriorNc } from "./observation-dialog";

export const metadata = { title: "Department audit" };

export default async function UnitWorkspacePage({ params, searchParams }: PageProps<"/audits/[id]/units/[unitId]">) {
  const user = await requireUser();
  const { id, unitId } = await params;
  const { tab } = await searchParams;
  const unit = await loadUnit(unitId);
  if (!unit || unit.auditId !== id) notFound();

  const groups = groupByClause(unit.checklistItems);
  const clauseIds = groups.map((g) => g.clause.id);
  const [allClauses, priorNcs] = await Promise.all([
    db.clause.findMany({ select: { id: true, number: true, title: true, parentId: true } }),
    db.nonConformity.findMany({
      where: { observation: { clauseId: { in: clauseIds } } },
      orderBy: { createdAt: "desc" },
      select: { code: true, observation: { select: { clauseId: true, category: true, auditUnit: { select: { orgUnit: { select: { name: true } }, audit: { select: { code: true } } } } } } },
    }),
  ]);

  const byId = new Map(allClauses.map((c) => [c.id, c]));
  const clausePath = (cid: string) => {
    const parts: string[] = [];
    for (let c = byId.get(cid); c; c = c.parentId ? byId.get(c.parentId) : undefined) parts.unshift(`${c.number} ${c.title}`);
    return parts.join(" › ");
  };
  const prior: Record<string, PriorNc[]> = {};
  for (const nc of priorNcs) {
    (prior[nc.observation.clauseId] ??= []).push({
      code: nc.code,
      auditCode: nc.observation.auditUnit.audit.code,
      unitName: nc.observation.auditUnit.orgUnit.name,
      major: nc.observation.category === "NC_MAJOR",
    });
  }

  const locked = unit.audit.status === "CLOSED" || unit.audit.status === "CANCELLED";
  const isManager = can(user.role, ["MR", "MR_TEAM"]);
  const isAuditor = unit.auditors.some((a) => a.id === user.id);
  const isAuditee = unit.auditees.some((a) => a.id === user.id) || unit.orgUnit.headId === user.id;
  const pendingObs = unit.observations.filter((o) => o.status === "DRAFT" || o.status === "REJECTED").length;

  return (
    <>
      <PageHeader
        title={<>{unit.orgUnit.name} <span className="text-muted-foreground">· {unit.audit.code}</span></>}
        description={<>Department audit workspace · <Link href={`/audits/${unit.auditId}`} className="text-primary hover:underline">{unit.audit.title}</Link></>}
        actions={<StatusBadge value={AUDIT_STATUS[unit.audit.status]} />}
      />

      <Card className="mb-6">
        <CardContent className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <Info label="Slot">{fmtDateTime(unit.scheduledStart)} – {fmtTime(unit.scheduledEnd)}</Info>
          <Info label="Auditors">{unit.auditors.map((a) => a.name).join(", ")}</Info>
          <Info label="Auditees">{unit.auditees.map((a) => a.name).join(", ")}</Info>
          <Info label="Unit function">{unit.orgUnit.function ?? "—"}{unit.orgUnit.head && <span className="block text-xs text-muted-foreground">Head: {unit.orgUnit.head.name}</span>}</Info>
        </CardContent>
      </Card>

      <Tabs defaultValue={typeof tab === "string" ? tab : "checklist"}>
        <TabsList>
          <TabsTrigger value="checklist">Checklist</TabsTrigger>
          <TabsTrigger value="evidence">Evidence ({unit.evidences.length})</TabsTrigger>
          <TabsTrigger value="observations">Observations ({unit.observations.length}){pendingObs > 0 && isAuditor ? " •" : ""}</TabsTrigger>
        </TabsList>
        <TabsContent value="checklist" className="mt-4">
          <ChecklistTab unit={unit} groups={groups} clausePath={clausePath} canRespond={!locked && !unit.completedAt && (isAuditor || isManager)} canComplete={!locked && isAuditor} />
        </TabsContent>
        <TabsContent value="evidence" className="mt-4">
          <EvidenceTab unit={unit} groups={groups} canUpload={!locked && (isAuditee || isManager)} locked={locked} userId={user.id} isMr={user.role === "MR"} />
        </TabsContent>
        <TabsContent value="observations" className="mt-4">
          <ObservationsTab unit={unit} groups={groups} prior={prior} canRaise={!locked && isAuditor} userId={user.id} />
        </TabsContent>
      </Tabs>
    </>
  );
}

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1">{children}</p>
    </div>
  );
}
