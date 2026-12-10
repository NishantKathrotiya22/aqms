import "server-only";
import { db } from "@/lib/db";

/** Map of org unit id → id of its top-level group (used for AS9100D 9.2.2 auditor independence). */
export async function topGroupMap() {
  const units = await db.orgUnit.findMany({ select: { id: true, parentId: true } });
  const parent = new Map(units.map((u) => [u.id, u.parentId]));
  const top = (id: string): string => {
    const p = parent.get(id);
    return p ? top(p) : id;
  };
  return new Map(units.map((u) => [u.id, top(u.id)]));
}

/** Default slot: two per day (09:00–12:00, 14:00–17:00), spread across the audit days. */
export function defaultSlot(startDate: Date, endDate: Date, index: number) {
  const days = Math.max(1, Math.round((endDate.getTime() - startDate.getTime()) / 86400000) + 1);
  const start = new Date(startDate);
  start.setDate(start.getDate() + (Math.floor(index / 2) % days));
  start.setHours(index % 2 === 0 ? 9 : 14, 0, 0, 0);
  return { scheduledStart: start, scheduledEnd: new Date(start.getTime() + 3 * 3600000) };
}

/**
 * A.x: create checklist items for each audit unit = questions of (unit's applicable clauses ∩ audit scope),
 * ordered by clause order. Units that already have items are skipped.
 */
export async function generateChecklists(auditId: string) {
  const [scope, units] = await Promise.all([
    db.auditClause.findMany({ where: { auditId }, select: { clauseId: true } }),
    db.auditUnit.findMany({ where: { auditId, checklistItems: { none: {} } }, select: { id: true, orgUnitId: true } }),
  ]);
  const inScope = new Set(scope.map((s) => s.clauseId));
  let created = 0;
  for (const unit of units) {
    const applicable = await db.orgUnitClause.findMany({
      where: { orgUnitId: unit.orgUnitId },
      include: { clause: { select: { sortOrder: true, questions: { where: { active: true }, orderBy: { sortOrder: "asc" } } } } },
    });
    const items = applicable
      .filter((a) => inScope.has(a.clauseId))
      .sort((a, b) => a.clause.sortOrder - b.clause.sortOrder)
      .flatMap((a) => a.clause.questions.map((q) => ({ clauseId: a.clauseId, question: q.question })));
    if (!items.length) continue;
    await db.checklistItem.createMany({ data: items.map((it, n) => ({ ...it, auditUnitId: unit.id, sortOrder: n })) });
    created += items.length;
  }
  return created;
}

/** Everyone with a stake in the audit: QMS office, top management, lead, auditors, auditees, unit heads. */
export async function auditStakeholders(auditId: string, withManagement = true) {
  const audit = await db.audit.findUniqueOrThrow({
    where: { id: auditId },
    select: {
      leadAuditorId: true,
      units: { select: { auditors: { select: { id: true } }, auditees: { select: { id: true } }, orgUnit: { select: { headId: true } } } },
    },
  });
  const ids = new Set<string>();
  if (audit.leadAuditorId) ids.add(audit.leadAuditorId);
  for (const u of audit.units) {
    u.auditors.forEach((a) => ids.add(a.id));
    u.auditees.forEach((a) => ids.add(a.id));
    if (u.orgUnit.headId) ids.add(u.orgUnit.headId);
  }
  if (withManagement) {
    const mgmt = await db.user.findMany({ where: { role: { in: ["MR", "MR_TEAM", "TOP_MANAGEMENT"] }, active: true }, select: { id: true } });
    mgmt.forEach((m) => ids.add(m.id));
  }
  return [...ids];
}

/** Parse "yyyy-MM-dd" as a local date and "yyyy-MM-ddTHH:mm" as local date-time. */
export const localDate = (s: string, time = "00:00") => new Date(`${s}T${time}`);

/** Reasons a status transition is blocked; shared by the action and the page. */
export async function statusBlockers(auditId: string, to: "IN_PROGRESS" | "REPORTING" | "CLOSED" | "CANCELLED") {
  const meetings = await db.meeting.findMany({ where: { auditId }, select: { type: true, heldAt: true } });
  const held = (t: "OPENING" | "CLOSING") => meetings.some((m) => m.type === t && m.heldAt);
  const blockers: string[] = [];
  if (to === "IN_PROGRESS" && !held("OPENING")) blockers.push("The opening meeting must be held (attendance recorded) first.");
  if (to === "CLOSED") {
    const open = await db.observation.count({ where: { auditUnit: { auditId }, status: { notIn: ["COMMUNICATED", "REJECTED"] } } });
    if (open) blockers.push(`${open} observation(s) are not yet communicated or rejected.`);
    if (!held("CLOSING")) blockers.push("The closing meeting must be held (attendance recorded) first.");
  }
  return blockers;
}
