"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { assertUser } from "@/lib/auth";
import { MASTER_DATA_EDITORS } from "@/lib/permissions";
import { run } from "@/server/action";
import { logActivity } from "@/server/notify";

const optional = z.string().trim().optional().transform((v) => v || null);

const formatSchema = z.object({
  title: z.string().trim().min(3, "Title is required"),
  docNo: z.string().trim().min(2, "Document number is required"),
  revision: z.string().trim().min(1, "Revision is required"),
  issueDate: z.coerce.date({ error: "Issue date is required" }),
  header: optional,
  footer: optional,
});

export async function saveFormat(id: string, fd: FormData) {
  return run(async () => {
    const user = await assertUser(MASTER_DATA_EDITORS);
    const data = formatSchema.parse(Object.fromEntries(fd));
    const f = await db.formatTemplate.update({ where: { id }, data });
    await logActivity(user.id, "UPDATED", "FormatTemplate", id, `${f.type}: ${f.docNo} rev ${f.revision}`);
  }, "Format saved");
}
