"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { assertUser } from "@/lib/auth";
import { CAPA_APPROVERS, NC_VERIFIERS, can } from "@/lib/permissions";
import { run } from "@/server/action";
import { notify, usersWithRole, logActivity } from "@/server/notify";

const loadNc = async (id: string) => {
  const nc = await db.nonConformity.findUnique({
    where: { id },
    include: { observation: { select: { clause: { select: { number: true } }, auditUnit: { select: { orgUnit: { select: { name: true, headId: true } }, audit: { select: { leadAuditorId: true } } } } } } },
  });
  if (!nc) throw new Error("Non-conformity not found");
  return nc;
};
const subject = (nc: Awaited<ReturnType<typeof loadNc>>) => `${nc.code} (${nc.observation.auditUnit.orgUnit.name}, clause ${nc.observation.clause.number})`;

const text = (max = 4000) => z.string().trim().max(max);
const RCA_CATEGORIES = ["Man", "Machine", "Method", "Material", "Measurement", "Environment"] as const;
const rcaDataSchema = z.union([
  z.object({ whys: z.array(text(500)).max(5) }),
  z.object({ categories: z.record(z.enum(RCA_CATEGORIES), z.array(text(300)).max(10)) }),
]);

/** A.xv: NC owner records RCA (5-Why / Fishbone) + correction + corrective action; intent=submit sends to MR. */
export async function saveCapa(id: string, fd: FormData) {
  return run(async () => {
    const user = await assertUser();
    const nc = await loadNc(id);
    if (nc.ownerId !== user.id) throw new Error("Only the NC owner can record the root cause and corrective action.");
    if (nc.status !== "OPEN" && nc.status !== "CAPA_REJECTED") throw new Error("RCA and CAPA can only be edited while the NC is open or returned.");

    const submit = fd.get("intent") === "submit";
    let rcaJson: unknown;
    try { rcaJson = JSON.parse(String(fd.get("rcaData") ?? "{}")); } catch { throw new Error("Invalid RCA data"); }
    const d = z
      .object({
        rcaMethod: z.enum(["FIVE_WHY", "FISHBONE"]),
        rcaData: rcaDataSchema,
        rootCause: text().optional(),
        correction: text().optional(),
        correctiveAction: text().optional(),
        actionTargetDate: z.coerce.date().optional(),
      })
      .parse({
        rcaMethod: fd.get("rcaMethod"),
        rcaData: rcaJson,
        rootCause: fd.get("rootCause") || undefined,
        correction: fd.get("correction") || undefined,
        correctiveAction: fd.get("correctiveAction") || undefined,
        actionTargetDate: fd.get("actionTargetDate") || undefined,
      });
    if (submit) {
      const missing = [!d.rootCause && "root cause", !d.correction && "correction", !d.correctiveAction && "corrective action", !d.actionTargetDate && "target date"].filter(Boolean);
      if (missing.length) throw new Error(`Complete before submitting: ${missing.join(", ")}`);
      if (d.actionTargetDate! < new Date(new Date().toDateString())) throw new Error("Target date cannot be in the past.");
    }
    await db.nonConformity.update({
      where: { id },
      data: {
        rcaMethod: d.rcaMethod,
        rcaData: d.rcaData,
        rootCause: d.rootCause ?? null,
        correction: d.correction ?? null,
        correctiveAction: d.correctiveAction ?? null,
        actionTargetDate: d.actionTargetDate ?? null,
        ...(submit ? { status: "CAPA_SUBMITTED" as const, submittedAt: new Date() } : {}),
      },
    });
    if (submit) {
      await notify(await usersWithRole("MR"), { kind: "ACTION", title: `CAPA submitted: ${nc.code}`, body: `${user.name} submitted RCA and corrective action for ${subject(nc)}. Review and approve.`, link: `/ncs/${id}` });
    }
    await logActivity(user.id, submit ? "CAPA_SUBMITTED" : "CAPA_DRAFT_SAVED", "NonConformity", id, d.rcaMethod);
  }, fd.get("intent") === "submit" ? "Submitted to MR for approval" : "Draft saved");
}

/** A.xviii: MR approves the CAPA or returns it with remarks. */
export async function decideCapa(id: string, approve: boolean, fd: FormData) {
  return run(async () => {
    const user = await assertUser(CAPA_APPROVERS);
    const remarks = text(1000).parse(fd.get("remarks") ?? "");
    if (!approve && remarks.length < 5) throw new Error("Give remarks explaining why the CAPA is returned.");
    const nc = await loadNc(id);
    if (nc.status !== "CAPA_SUBMITTED") throw new Error("This CAPA is not awaiting approval.");
    await db.nonConformity.update({
      where: { id },
      data: approve
        ? { status: "IN_IMPLEMENTATION", capaApprovedById: user.id, capaApprovedAt: new Date(), capaRemarks: remarks || null }
        : { status: "CAPA_REJECTED", capaRemarks: remarks },
    });
    await notify([nc.ownerId], {
      kind: "ACTION",
      title: approve ? `CAPA approved: ${nc.code}` : `CAPA returned: ${nc.code}`,
      body: approve ? `Implement the corrective action for ${subject(nc)} and report completion.${remarks ? ` Remarks: ${remarks}` : ""}` : `Revise the RCA / corrective action for ${subject(nc)}. Remarks: ${remarks}`,
      link: `/ncs/${id}`,
    });
    await logActivity(user.id, approve ? "CAPA_APPROVED" : "CAPA_RETURNED", "NonConformity", id, remarks || undefined);
  }, approve ? "CAPA approved" : "CAPA returned to owner");
}

/** Owner reports the corrective action as implemented → effectiveness verification. */
export async function reportImplementation(id: string, fd: FormData) {
  return run(async () => {
    const user = await assertUser();
    const note = text(2000).min(5, "Describe what was implemented").parse(fd.get("note"));
    const nc = await loadNc(id);
    if (nc.ownerId !== user.id) throw new Error("Only the NC owner can report implementation.");
    if (nc.status !== "IN_IMPLEMENTATION") throw new Error("The NC is not in implementation.");
    await db.nonConformity.update({ where: { id }, data: { status: "PENDING_VERIFICATION", implementationNote: note, implementedAt: new Date() } });
    await notify([...(await usersWithRole("MR_TEAM")), nc.observation.auditUnit.audit.leadAuditorId], {
      kind: "ACTION",
      title: `Verify effectiveness: ${nc.code}`,
      body: `${user.name} reports the corrective action for ${subject(nc)} as implemented.`,
      link: `/ncs/${id}`,
    });
    await logActivity(user.id, "CAPA_IMPLEMENTED", "NonConformity", id);
  }, "Reported for verification");
}

/** A.xix: MR / MR team / the audit's lead auditor verify effectiveness and close, or send back. */
export async function verifyNc(id: string, effective: boolean, fd: FormData) {
  return run(async () => {
    const user = await assertUser();
    const nc = await loadNc(id);
    if (!can(user.role, NC_VERIFIERS) && nc.observation.auditUnit.audit.leadAuditorId !== user.id) throw new Error("You are not authorised to verify this NC.");
    if (nc.status !== "PENDING_VERIFICATION") throw new Error("The NC is not awaiting verification.");
    const remarks = text(2000).parse(fd.get("remarks") ?? "");
    if (remarks.length < 5) throw new Error("Record verification remarks (what was checked).");
    const now = new Date();
    await db.nonConformity.update({
      where: { id },
      data: effective
        ? { status: "CLOSED", effective: true, verifiedById: user.id, verificationRemarks: remarks, closedAt: now }
        : { status: "IN_IMPLEMENTATION", effective: false, verifiedById: user.id, verificationRemarks: remarks, implementedAt: null },
    });
    const mrs = await usersWithRole("MR", "MR_TEAM");
    await notify([nc.ownerId, nc.observation.auditUnit.orgUnit.headId], {
      kind: effective ? "INFO" : "ACTION",
      title: effective ? `${nc.code} closed` : `${nc.code} not effective – rework needed`,
      body: effective ? `Corrective action for ${subject(nc)} verified effective by ${user.name}.` : `Verification of ${subject(nc)} found the action not effective: ${remarks}`,
      link: `/ncs/${id}`,
    });
    await notify(mrs, {
      title: effective ? `Closing the NC: ${nc.code}` : `NC reopened: ${nc.code}`,
      body: effective ? `${subject(nc)} verified effective and closed by ${user.name}.` : `${subject(nc)} returned to implementation by ${user.name}.`,
      link: `/ncs/${id}`,
    });
    await logActivity(user.id, effective ? "NC_CLOSED" : "NC_VERIFICATION_FAILED", "NonConformity", id, remarks);
  }, effective ? "NC closed" : "Returned to implementation");
}
