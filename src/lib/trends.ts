// Recurring non-conformance detection (SOW A.xvii, C.iv).
// A clause is "recurring" when NCs were raised against it in more than one audit,
// or in more than one department.

export type TrendNc = { clauseNumber: string; clauseTitle: string; auditCode: string; unitName: string; major: boolean };
export type Recurrence = {
  clauseNumber: string;
  clauseTitle: string;
  total: number;
  major: number;
  audits: string[];
  units: string[];
  recurring: boolean;
};

export function detectRecurrence(ncs: TrendNc[]): Recurrence[] {
  const byClause = new Map<string, Recurrence>();
  for (const nc of ncs) {
    const r = byClause.get(nc.clauseNumber) ?? { clauseNumber: nc.clauseNumber, clauseTitle: nc.clauseTitle, total: 0, major: 0, audits: [], units: [], recurring: false };
    r.total++;
    if (nc.major) r.major++;
    if (!r.audits.includes(nc.auditCode)) r.audits.push(nc.auditCode);
    if (!r.units.includes(nc.unitName)) r.units.push(nc.unitName);
    byClause.set(nc.clauseNumber, r);
  }
  return [...byClause.values()]
    .map((r) => ({ ...r, recurring: r.audits.length > 1 || r.units.length > 1 }))
    .sort((a, b) => Number(b.recurring) - Number(a.recurring) || b.total - a.total);
}
