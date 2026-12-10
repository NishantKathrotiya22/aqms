import { PageHeader } from "@/components/page-header";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { AUDIT_PLANNERS } from "@/lib/permissions";
import { PlanForm } from "./plan-form";

export const metadata = { title: "Plan new audit" };

export default async function NewAuditPage() {
  await requireUser(AUDIT_PLANNERS);
  const [clauses, units, auditors] = await Promise.all([
    db.clause.findMany({ where: { children: { none: {} } }, orderBy: { sortOrder: "asc" }, select: { id: true, number: true, title: true } }),
    db.orgUnit.findMany({ where: { auditable: true }, orderBy: { code: "asc" }, select: { id: true, code: true, name: true, parent: { select: { name: true } } } }),
    db.user.findMany({
      where: { role: "AUDITOR", active: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, designation: true, auditorValidUntil: true, orgUnit: { select: { code: true } } },
    }),
  ]);
  const tops = await db.clause.findMany({ where: { level: 1 }, orderBy: { sortOrder: "asc" }, select: { number: true, title: true } });

  return (
    <>
      <PageHeader title="Plan new audit" description="Define objective, criteria, scope, departments and lead auditor (AS9100D 9.2.2 a–b). Slots and teams can be refined after creation." />
      <PlanForm
        groups={tops.map((t) => ({ ...t, clauses: clauses.filter((c) => c.number.split(".")[0] === t.number) })).filter((g) => g.clauses.length)}
        units={units.map((u) => ({ id: u.id, code: u.code, name: u.name, parent: u.parent?.name ?? "" }))}
        auditors={auditors.map((a) => ({ id: a.id, name: a.name, designation: a.designation, unit: a.orgUnit?.code ?? "", validUntil: a.auditorValidUntil?.toISOString() ?? null }))}
      />
    </>
  );
}
