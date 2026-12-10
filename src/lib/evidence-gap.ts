// Evidence review assistance (SOW A.xx): rule-based, runs offline.
// Each clause carries expected-evidence keywords; uploaded evidence linked to the
// clause is matched on file name + description. A clause is flagged when it has
// no evidence at all, or when none of its expected keywords appear.

export type GapClause = { id: string; number: string; title: string; expectedEvidence: string | null };
export type GapEvidence = { clauseId: string | null; fileName: string; description: string | null };
export type GapResult = {
  clause: GapClause;
  status: "MISSING" | "WEAK" | "OK";
  matched: string[];
  expected: string[];
  evidenceCount: number;
};

const norm = (s: string) => s.toLowerCase().replace(/[_\-.]+/g, " ");

export function analyseEvidenceGaps(clauses: GapClause[], evidence: GapEvidence[]): GapResult[] {
  return clauses.map((clause) => {
    const expected = (clause.expectedEvidence ?? "").split(",").map((k) => k.trim().toLowerCase()).filter(Boolean);
    const linked = evidence.filter((e) => e.clauseId === clause.id);
    const text = linked.map((e) => norm(`${e.fileName} ${e.description ?? ""}`)).join(" ");
    const matched = expected.filter((k) => text.includes(norm(k)));
    const status = linked.length === 0 ? "MISSING" : expected.length && matched.length === 0 ? "WEAK" : "OK";
    return { clause, status, matched, expected, evidenceCount: linked.length };
  });
}
