"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { assertUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { run } from "@/server/action";
import { notify, usersWithRole, logActivity } from "@/server/notify";
import { nextObservationCode } from "@/server/codes";
import { saveUpload, deleteUpload } from "@/server/storage";

const MANAGERS = ["MR", "MR_TEAM"] as const;

/** Loads the department slot with membership data and refuses writes on closed/cancelled audits. */
async function openUnit(unitId: string) {
  const unit = await db.auditUnit.findUnique({
    where: { id: unitId },
    include: {
      audit: { select: { code: true, status: true } },
      orgUnit: { select: { name: true, headId: true } },
      auditors: { select: { id: true } },
      auditees: { select: { id: true } },
    },
  });
  if (!unit) throw new Error("Department audit not found");
  if (unit.audit.status === "CLOSED" || unit.audit.status === "CANCELLED") throw new Error("This audit is closed; its records are read-only.");
  return {
    unit,
    isAuditor: (uid: string) => unit.auditors.some((a) => a.id === uid),
    isAuditee: (uid: string) => unit.auditees.some((a) => a.id === uid) || unit.orgUnit.headId === uid,
  };
}

async function checklistClauseIds(unitId: string) {
  const rows = await db.checklistItem.findMany({ where: { auditUnitId: unitId }, select: { clauseId: true }, distinct: ["clauseId"] });
  return new Set(rows.map((r) => r.clauseId));
}

// ── Checklist (A.xi) ──

const itemSchema = z.object({
  response: z.enum(["COMPLIANT", "NON_COMPLIANT", "OBSERVATION", "NOT_APPLICABLE"], "Select a response"),
  remarks: z.string().trim().max(2000).optional(),
});

export async function saveChecklistItem(itemId: string, fd: FormData) {
  return run(async () => {
    const user = await assertUser();
    const item = await db.checklistItem.findUnique({ where: { id: itemId }, select: { auditUnitId: true } });
    if (!item) throw new Error("Checklist item not found");
    const { unit, isAuditor } = await openUnit(item.auditUnitId);
    if (!isAuditor(user.id) && !can(user.role, MANAGERS)) throw new Error("Only the assigned auditors can record checklist responses.");
    if (unit.completedAt) throw new Error("This department audit is already marked complete.");
    const data = itemSchema.parse({ response: fd.get("response"), remarks: fd.get("remarks") || undefined });
    await db.checklistItem.update({ where: { id: itemId }, data: { response: data.response, remarks: data.remarks ?? null } });
    await logActivity(user.id, "CHECKLIST_RESPONSE", "ChecklistItem", itemId, data.response);
  }, "Response saved");
}

export async function completeUnit(unitId: string) {
  return run(async () => {
    const user = await assertUser();
    const { unit, isAuditor } = await openUnit(unitId);
    if (!isAuditor(user.id)) throw new Error("Only the assigned auditors can complete this department audit.");
    if (unit.completedAt) throw new Error("Already marked complete.");
    const pending = await db.checklistItem.count({ where: { auditUnitId: unitId, response: "PENDING" } });
    if (pending) throw new Error(`${pending} checklist item(s) still pending.`);
    await db.auditUnit.update({ where: { id: unitId }, data: { completedAt: new Date() } });
    await logActivity(user.id, "UNIT_AUDIT_COMPLETED", "AuditUnit", unitId, `${unit.audit.code} – ${unit.orgUnit.name}`);
  }, "Department audit marked complete");
}

// ── Evidence (A.iv) ──

export async function uploadEvidence(unitId: string, fd: FormData) {
  return run(async () => {
    const user = await assertUser();
    const { isAuditee } = await openUnit(unitId);
    if (!isAuditee(user.id) && !can(user.role, MANAGERS)) throw new Error("Only auditees of this department can upload evidence.");
    const data = z
      .object({ clauseId: z.string().min(1, "Select a clause"), description: z.string().trim().max(500).optional(), file: z.instanceof(File, { message: "Choose a file" }) })
      .parse({ clauseId: fd.get("clauseId"), description: fd.get("description") || undefined, file: fd.get("file") });
    if (!(await checklistClauseIds(unitId)).has(data.clauseId)) throw new Error("Clause is not on this department's checklist.");
    const stored = await saveUpload(data.file);
    const ev = await db.evidence.create({
      data: { ...stored, auditUnitId: unitId, clauseId: data.clauseId, uploadedById: user.id, description: data.description ?? null },
    });
    await logActivity(user.id, "EVIDENCE_UPLOADED", "Evidence", ev.id, stored.fileName);
  }, "Evidence uploaded");
}

export async function deleteEvidence(evidenceId: string) {
  return run(async () => {
    const user = await assertUser();
    const ev = await db.evidence.findUnique({ where: { id: evidenceId } });
    if (!ev) throw new Error("Evidence not found");
    await openUnit(ev.auditUnitId);
    if (ev.uploadedById !== user.id && user.role !== "MR") throw new Error("Only the uploader or the MR can delete evidence.");
    await db.evidence.delete({ where: { id: evidenceId } });
    await deleteUpload(ev.storedName);
    await logActivity(user.id, "EVIDENCE_DELETED", "Evidence", evidenceId, ev.fileName);
  }, "Evidence deleted");
}

// ── Observations (A.xii) ──

const obsSchema = z
  .object({
    intent: z.enum(["draft", "submit"]),
    clauseId: z.string().min(1, "Select a clause"),
    category: z.enum(["CONFORMANCE", "NC_MAJOR", "NC_MINOR", "OFI"], "Select a category"),
    statement: z.string().trim().min(10, "Statement must be at least 10 characters").max(2000),
    objectiveEvidence: z.string().trim().max(2000).optional(),
  })
  .refine((o) => o.intent === "draft" || !o.category.startsWith("NC_") || !!o.objectiveEvidence, { message: "Objective evidence is required for a non-conformity" });

/** Create (obsId null) or edit an own DRAFT/REJECTED observation; intent=submit sends it to the MR. */
export async function saveObservation(unitId: string, obsId: string | null, fd: FormData) {
  return run(async () => {
    const user = await assertUser();
    const { unit, isAuditor } = await openUnit(unitId);
    if (!isAuditor(user.id)) throw new Error("Only the assigned auditors can raise observations.");
    const data = obsSchema.parse({
      intent: fd.get("intent"),
      clauseId: fd.get("clauseId"),
      category: fd.get("category"),
      statement: fd.get("statement"),
      objectiveEvidence: fd.get("objectiveEvidence") || undefined,
    });
    if (!(await checklistClauseIds(unitId)).has(data.clauseId)) throw new Error("Clause is not on this department's checklist.");

    const fields = {
      clauseId: data.clauseId,
      category: data.category,
      statement: data.statement,
      objectiveEvidence: data.objectiveEvidence ?? null,
      status: data.intent === "submit" ? ("SUBMITTED" as const) : ("DRAFT" as const),
    };
    let id = obsId;
    if (obsId) {
      const obs = await db.observation.findUnique({ where: { id: obsId } });
      if (!obs || obs.auditUnitId !== unitId) throw new Error("Observation not found");
      if (obs.raisedById !== user.id) throw new Error("You can only edit your own observations.");
      if (obs.status !== "DRAFT" && obs.status !== "REJECTED") throw new Error("Only draft or returned observations can be edited.");
      await db.observation.update({ where: { id: obsId }, data: { ...fields, rejectionReason: data.intent === "submit" ? null : obs.rejectionReason } });
    } else {
      const created = await db.observation.create({
        data: { ...fields, code: await nextObservationCode(unit.audit.code), auditUnitId: unitId, raisedById: user.id },
      });
      id = created.id;
    }

    if (data.intent === "submit") {
      await notify(await usersWithRole("MR"), {
        kind: "ACTION",
        title: "Observation awaiting approval",
        body: `${unit.audit.code} · ${unit.orgUnit.name}: ${user.name} submitted an observation for approval.`,
        link: "/observations",
      });
    }
    await logActivity(user.id, data.intent === "submit" ? "OBSERVATION_SUBMITTED" : "OBSERVATION_SAVED", "Observation", id!, data.category);
  }, fd.get("intent") === "submit" ? "Submitted for approval" : "Draft saved");
}

export async function deleteObservation(obsId: string) {
  return run(async () => {
    const user = await assertUser();
    const obs = await db.observation.findUnique({ where: { id: obsId } });
    if (!obs) throw new Error("Observation not found");
    await openUnit(obs.auditUnitId);
    if (obs.raisedById !== user.id) throw new Error("You can only delete your own observations.");
    if (obs.status !== "DRAFT" && obs.status !== "REJECTED") throw new Error("Only draft or returned observations can be deleted.");
    await db.observation.delete({ where: { id: obsId } });
    await logActivity(user.id, "OBSERVATION_DELETED", "Observation", obsId, obs.code);
  }, "Observation deleted");
}
