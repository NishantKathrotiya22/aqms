import "server-only";
import { db } from "@/lib/db";

/** Natural clause-number order: 7.1.5.2 < 7.2 < 7.10. */
export const cmpClause = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });

/** Clause.sortOrder drives tree order everywhere; recompute it after clauses are added. */
export async function resequenceClauses() {
  const all = await db.clause.findMany({ select: { id: true, number: true, sortOrder: true } });
  all.sort((a, b) => cmpClause(a.number, b.number));
  const changed = all.flatMap((c, i) => (c.sortOrder === i ? [] : [db.clause.update({ where: { id: c.id }, data: { sortOrder: i } })]));
  if (changed.length) await db.$transaction(changed);
}
