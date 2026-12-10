// Run: npm test   (node's built-in test runner via tsx)
import { test } from "node:test";
import assert from "node:assert/strict";
import { analyseEvidenceGaps } from "../src/lib/evidence-gap";
import { detectRecurrence } from "../src/lib/trends";
import { nextEscalationLevel } from "../src/lib/escalation-rules";

test("evidence gap: missing, weak and ok", () => {
  const clauses = [
    { id: "a", number: "7.2", title: "Competence", expectedEvidence: "training record,competence matrix" },
    { id: "b", number: "8.4.1", title: "General", expectedEvidence: "approved supplier" },
    { id: "c", number: "8.6", title: "Release", expectedEvidence: "release" },
  ];
  const ev = [
    { clauseId: "a", fileName: "Training_record_2026.pdf", description: null },
    { clauseId: "b", fileName: "photo.jpg", description: "misc" },
  ];
  const r = analyseEvidenceGaps(clauses, ev);
  assert.equal(r[0].status, "OK");
  assert.deepEqual(r[0].matched, ["training record"]);
  assert.equal(r[1].status, "WEAK");
  assert.equal(r[2].status, "MISSING");
});

test("recurrence: same clause across audits is recurring", () => {
  const r = detectRecurrence([
    { clauseNumber: "7.5.3.2", clauseTitle: "x", auditCode: "IA/1", unitName: "Stores", major: false },
    { clauseNumber: "7.5.3.2", clauseTitle: "x", auditCode: "IA/2", unitName: "Stores", major: true },
    { clauseNumber: "8.6", clauseTitle: "y", auditCode: "IA/2", unitName: "QA", major: false },
  ]);
  assert.equal(r[0].clauseNumber, "7.5.3.2");
  assert.equal(r[0].recurring, true);
  assert.equal(r[0].major, 1);
  assert.equal(r[1].recurring, false);
});

test("escalation ladder: overdue days drive level, never downgrade", () => {
  const due = new Date("2026-12-01");
  assert.equal(nextEscalationLevel(due, new Date("2026-11-30"), 0), 0);
  assert.equal(nextEscalationLevel(due, new Date("2026-12-02"), 0), 1);
  assert.equal(nextEscalationLevel(due, new Date("2026-12-09"), 0), 2);
  assert.equal(nextEscalationLevel(due, new Date("2026-12-20"), 1), 3);
  assert.equal(nextEscalationLevel(due, new Date("2026-12-02"), 2), 2);
});
