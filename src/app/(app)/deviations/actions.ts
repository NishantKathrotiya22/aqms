"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { assertUser } from "@/lib/auth";
import { DEVIATION_APPROVERS, DEVIATION_REQUESTERS } from "@/lib/permissions";
import { run } from "@/server/action";
import { nextDeviationCode } from "@/server/codes";
import { logActivity, notify, usersWithRole } from "@/server/notify";

const optional = z.string().trim().optional().transform((v) => v || null);

const requestSchema = z
  .object({
    title: z.string().trim().min(5, "Title must be at least 5 characters"),
    description: z.string().trim().min(10, "Describe the deviation (min 10 characters)"),
    justification: z.string().trim().min(10, "Give a justification (min 10 characters)"),
    riskAssessment: optional,
    clauseId: optional,
    orgUnitId: z.string().min(1, "Select the unit"),
    validFrom: z.coerce.date({ error: "Valid-from date is required" }),
    validUntil: z.coerce.date({ error: "Valid-until date is required" }),
  })
  .refine((d) => d.validUntil >= d.validFrom, { message: "Valid-until must not be before valid-from" });

export async function requestDeviation(fd: FormData) {
  return run(async () => {
    const user = await assertUser(DEVIATION_REQUESTERS);
    const data = requestSchema.parse(Object.fromEntries(fd));
    const unit = await db.orgUnit.findUnique({ where: { id: data.orgUnitId }, select: { name: true } });
    if (!unit) throw new Error("Unit not found");
    const code = await nextDeviationCode(new Date().getFullYear());
    const dev = await db.deviation.create({ data: { ...data, code, requestedById: user.id } });
    await notify(await usersWithRole("TOP_MANAGEMENT"), {
      title: `Deviation ${code} awaiting your approval`,
      body: `${data.title} — ${unit.name}. Requested by ${user.name}.`,
      link: `/deviations/${dev.id}`,
      kind: "ACTION",
    });
    await logActivity(user.id, "REQUESTED", "Deviation", dev.id, code);
  }, "Deviation request submitted to Top Management");
}

const decideSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"], { error: "Choose approve or reject" }),
  remarks: z.string().trim().min(3, "Remarks are required"),
});

export async function decideDeviation(id: string, fd: FormData) {
  return run(async () => {
    const user = await assertUser(DEVIATION_APPROVERS);
    const { decision, remarks } = decideSchema.parse(Object.fromEntries(fd));
    const dev = await db.deviation.findUnique({ where: { id } });
    if (!dev) throw new Error("Deviation not found");
    if (dev.status !== "PENDING") throw new Error("This deviation has already been decided");
    await db.deviation.update({ where: { id }, data: { status: decision, decidedById: user.id, decidedAt: new Date(), decisionRemarks: remarks } });
    const verb = decision === "APPROVED" ? "approved" : "rejected";
    await notify([dev.requestedById, ...(await usersWithRole("MR"))], {
      title: `Deviation ${dev.code} ${verb}`,
      body: `${dev.title} was ${verb} by ${user.name}: ${remarks}`,
      link: `/deviations/${id}`,
    });
    await logActivity(user.id, decision, "Deviation", id, `${dev.code}: ${remarks}`);
  }, "Decision recorded");
}
