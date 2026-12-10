"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { assertUser } from "@/lib/auth";
import { MASTER_DATA_EDITORS } from "@/lib/permissions";
import { run } from "@/server/action";
import { logActivity } from "@/server/notify";
import { PARENT_TYPE } from "./hierarchy";

const unitSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{2,20}$/, "Code: 2–20 letters, digits or hyphens"),
  name: z.string().trim().min(3, "Name is required"),
  type: z.enum(["GROUP", "DIVISION", "SECTION"]),
  parentId: z.string().optional().transform((v) => (v && v !== "none" ? v : null)),
  headId: z.string().optional().transform((v) => (v && v !== "none" ? v : null)),
  function: z.string().trim().optional().transform((v) => v || null),
  auditable: z.string().optional().transform((v) => v === "on"),
});

export async function saveUnit(id: string | null, fd: FormData) {
  return run(async () => {
    const user = await assertUser(MASTER_DATA_EDITORS);
    const data = unitSchema.parse(Object.fromEntries(fd));
    const parent = data.parentId ? await db.orgUnit.findUnique({ where: { id: data.parentId } }) : null;
    const expected = PARENT_TYPE[data.type];
    if (expected && parent?.type !== expected) throw new Error(`A ${data.type.toLowerCase()} must sit under a ${expected.toLowerCase()}`);
    if (!expected && data.parentId) throw new Error("A group is a top-level unit and has no parent");
    if (id && data.parentId === id) throw new Error("A unit cannot be its own parent");
    const clash = await db.orgUnit.findFirst({ where: { code: data.code, NOT: id ? { id } : undefined } });
    if (clash) throw new Error(`Code ${data.code} is already used by ${clash.name}`);

    const unit = id ? await db.orgUnit.update({ where: { id }, data }) : await db.orgUnit.create({ data });
    await logActivity(user.id, id ? "UPDATED" : "CREATED", "OrgUnit", unit.id, `${unit.code} ${unit.name}`);
  }, id ? "Unit updated" : "Unit added");
}

/** A.vii: clauses applicable to a unit, used to auto-generate its audit checklist. */
export async function setUnitClauses(unitId: string, fd: FormData) {
  return run(async () => {
    const user = await assertUser(MASTER_DATA_EDITORS);
    const ids = z.array(z.string()).parse(fd.getAll("clauseId"));
    const unit = await db.orgUnit.findUnique({ where: { id: unitId }, select: { code: true } });
    if (!unit) throw new Error("Unit not found");
    await db.$transaction([
      db.orgUnitClause.deleteMany({ where: { orgUnitId: unitId } }),
      db.orgUnitClause.createMany({ data: ids.map((clauseId) => ({ orgUnitId: unitId, clauseId })) }),
    ]);
    await logActivity(user.id, "UPDATED_CLAUSES", "OrgUnit", unitId, `${unit.code}: ${ids.length} applicable clauses`);
  }, "Applicable clauses saved");
}
