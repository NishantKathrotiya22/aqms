import "server-only";
import { db } from "@/lib/db";

export async function loadUnit(unitId: string) {
  return db.auditUnit.findUnique({
    where: { id: unitId },
    include: {
      audit: { select: { id: true, code: true, title: true, status: true, year: true } },
      orgUnit: { select: { id: true, code: true, name: true, function: true, headId: true, head: { select: { name: true, designation: true } } } },
      auditors: { select: { id: true, name: true, designation: true } },
      auditees: { select: { id: true, name: true, designation: true } },
      checklistItems: { orderBy: { sortOrder: "asc" }, include: { clause: true } },
      evidences: {
        orderBy: { createdAt: "desc" },
        include: { uploadedBy: { select: { id: true, name: true } }, clause: { select: { number: true, title: true } } },
      },
      observations: {
        orderBy: { createdAt: "desc" },
        include: { clause: { select: { number: true, title: true } }, raisedBy: { select: { name: true } }, nc: { select: { id: true, code: true } } },
      },
    },
  });
}

export type Unit = NonNullable<Awaited<ReturnType<typeof loadUnit>>>;

export type ChecklistGroup = { clause: Unit["checklistItems"][number]["clause"]; items: Unit["checklistItems"] };

/** Checklist items grouped by clause, preserving checklist order. */
export function groupByClause(items: Unit["checklistItems"]): ChecklistGroup[] {
  const groups = new Map<string, ChecklistGroup>();
  for (const it of items) {
    const g = groups.get(it.clauseId) ?? { clause: it.clause, items: [] };
    g.items.push(it);
    groups.set(it.clauseId, g);
  }
  return [...groups.values()];
}
