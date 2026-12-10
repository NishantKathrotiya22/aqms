import "server-only";
import { db } from "@/lib/db";
import { nextEscalationLevel } from "@/lib/escalation-rules";
import { ESCALATION_LABEL } from "@/lib/labels";
import { notify, usersWithRole, logActivity } from "@/server/notify";

/**
 * Raises escalation level of overdue NCs and notifies the next level.
 * Idempotent: only acts when the computed level is higher than the stored one.
 * Triggered on dashboard load and by /api/cron/escalate (schedule it daily at deployment).
 */
export async function runEscalations(now = new Date()) {
  const ncs = await db.nonConformity.findMany({
    where: { status: { in: ["OPEN", "CAPA_REJECTED", "IN_IMPLEMENTATION"] } },
    include: { observation: { include: { auditUnit: { include: { orgUnit: true } }, clause: true } } },
  });
  const [mrIds, topIds] = await Promise.all([usersWithRole("MR", "MR_TEAM"), usersWithRole("TOP_MANAGEMENT")]);
  let escalated = 0;

  for (const nc of ncs) {
    const due = nc.status === "IN_IMPLEMENTATION" ? nc.actionTargetDate : nc.responseDue;
    if (!due) continue;
    const level = nextEscalationLevel(due, now, nc.escalationLevel);
    if (level <= nc.escalationLevel) continue;

    const unit = nc.observation.auditUnit.orgUnit;
    const recipients = [nc.ownerId, unit.headId, ...(level >= 2 ? mrIds : []), ...(level >= 3 ? topIds : [])];
    await notify(recipients, {
      kind: "ESCALATION",
      title: `Escalation L${level}: ${nc.code} overdue`,
      body: `${unit.name} – clause ${nc.observation.clause.number}. ${nc.status === "IN_IMPLEMENTATION" ? "Corrective action implementation" : "RCA & corrective action plan"} was due ${due.toDateString()}. Escalated to ${ESCALATION_LABEL[level]}.`,
      link: `/ncs/${nc.id}`,
    });
    await db.nonConformity.update({ where: { id: nc.id }, data: { escalationLevel: level, lastEscalatedAt: now } });
    await logActivity(null, "ESCALATED", "NonConformity", nc.id, `Level ${level}`);
    escalated++;
  }
  return escalated;
}
