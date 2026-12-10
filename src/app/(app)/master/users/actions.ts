"use server";

import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "@/lib/db";
import { assertUser } from "@/lib/auth";
import { MASTER_DATA_EDITORS } from "@/lib/permissions";
import { run } from "@/server/action";
import { logActivity } from "@/server/notify";
import { ROLES } from "./roles";

const optional = z.string().trim().optional().transform((v) => v || null);

const userSchema = z.object({
  staffNo: z.string().trim().min(2, "Staff number is required"),
  name: z.string().trim().min(3, "Name is required"),
  email: z.email("Enter a valid email").trim().toLowerCase(),
  role: z.enum(ROLES),
  designation: optional,
  orgUnitId: z.string().optional().transform((v) => (v && v !== "none" ? v : null)),
  active: z.string().optional().transform((v) => v === "on"),
  password: z.string().optional().transform((v) => v || null).refine((v) => !v || v.length >= 8, "Password must be at least 8 characters"),
});

export async function saveUser(id: string | null, fd: FormData) {
  return run(async () => {
    const me = await assertUser(MASTER_DATA_EDITORS);
    const { password, ...data } = userSchema.parse(Object.fromEntries(fd));
    if (!id && !password) throw new Error("Set an initial password for the new user");
    if (id === me.id && !data.active) throw new Error("You cannot deactivate your own account");
    const clash = await db.user.findFirst({ where: { OR: [{ email: data.email }, { staffNo: data.staffNo }], NOT: id ? { id } : undefined } });
    if (clash) throw new Error(clash.email === data.email ? "Email already in use" : "Staff number already in use");

    const passwordHash = password ? await bcrypt.hash(password, 10) : undefined;
    const user = id
      ? await db.user.update({ where: { id }, data: { ...data, passwordHash } })
      : await db.user.create({ data: { ...data, passwordHash: passwordHash! } });
    await logActivity(me.id, id ? "UPDATED" : "CREATED", "User", user.id, `${user.staffNo} ${user.name} (${user.role}${user.active ? "" : ", inactive"})${password && id ? " – password reset" : ""}`);
  }, id ? "User updated" : "User added");
}

const certSchema = z.object({
  auditorCertNo: optional,
  auditorTrainedOn: z.string().optional().transform((v) => (v ? new Date(v) : null)),
  auditorValidUntil: z.string().optional().transform((v) => (v ? new Date(v) : null)),
  auditorQualifiedClauses: optional,
});

/** B.vii auditor register entry. */
export async function saveCertification(userId: string, fd: FormData) {
  return run(async () => {
    const me = await assertUser(MASTER_DATA_EDITORS);
    const data = certSchema.parse(Object.fromEntries(fd));
    if (data.auditorTrainedOn && data.auditorValidUntil && data.auditorValidUntil < data.auditorTrainedOn) throw new Error("Validity must end after the training date");
    const user = await db.user.update({ where: { id: userId }, data });
    await logActivity(me.id, "UPDATED_CERTIFICATION", "User", userId, `${user.name}: ${data.auditorCertNo ?? "no cert"} valid until ${data.auditorValidUntil?.toISOString().slice(0, 10) ?? "—"}`);
  }, "Certification saved");
}
