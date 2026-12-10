"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { assertUser } from "@/lib/auth";
import { MASTER_DATA_EDITORS } from "@/lib/permissions";
import { run } from "@/server/action";
import { logActivity } from "@/server/notify";
import { resequenceClauses } from "./order";

const optional = z.string().trim().optional().transform((v) => v || null);

const clauseSchema = z.object({
  title: z.string().trim().min(3, "Title is required"),
  guidance: optional,
  auditorTips: optional,
  expectedEvidence: optional,
});

export async function saveClause(id: string, fd: FormData) {
  return run(async () => {
    const user = await assertUser(MASTER_DATA_EDITORS);
    const data = clauseSchema.parse(Object.fromEntries(fd));
    const c = await db.clause.update({ where: { id }, data });
    await logActivity(user.id, "UPDATED", "Clause", id, `${c.number} ${c.title}`);
  }, "Clause saved");
}

const childSchema = z.object({
  number: z.string().trim().regex(/^\d+(\.\d+)*$/, "Number like 8.5.1.4"),
  title: z.string().trim().min(3, "Title is required"),
});

export async function addChildClause(parentId: string, fd: FormData) {
  return run(async () => {
    const user = await assertUser(MASTER_DATA_EDITORS);
    const data = childSchema.parse(Object.fromEntries(fd));
    const parent = await db.clause.findUnique({ where: { id: parentId } });
    if (!parent) throw new Error("Parent clause not found");
    if (data.number.slice(0, data.number.lastIndexOf(".")) !== parent.number) throw new Error(`Number must be ${parent.number}.<n>`);
    if (await db.clause.findUnique({ where: { number: data.number } })) throw new Error(`Clause ${data.number} already exists`);
    const c = await db.clause.create({ data: { ...data, parentId, level: parent.level + 1, sortOrder: 0 } });
    await resequenceClauses();
    await logActivity(user.id, "CREATED", "Clause", c.id, `${c.number} ${c.title}`);
  }, "Clause added");
}

const questionSchema = z.object({ question: z.string().trim().min(10, "Question must be at least 10 characters") });

export async function addQuestion(clauseId: string, fd: FormData) {
  return run(async () => {
    const user = await assertUser(MASTER_DATA_EDITORS);
    const { question } = questionSchema.parse(Object.fromEntries(fd));
    const last = await db.checklistQuestion.findFirst({ where: { clauseId }, orderBy: { sortOrder: "desc" } });
    const q = await db.checklistQuestion.create({ data: { clauseId, question, sortOrder: (last?.sortOrder ?? -1) + 1 } });
    await logActivity(user.id, "CREATED", "ChecklistQuestion", q.id, question);
  }, "Question added");
}

export async function saveQuestion(id: string, fd: FormData) {
  return run(async () => {
    const user = await assertUser(MASTER_DATA_EDITORS);
    const { question } = questionSchema.parse(Object.fromEntries(fd));
    await db.checklistQuestion.update({ where: { id }, data: { question } });
    await logActivity(user.id, "UPDATED", "ChecklistQuestion", id, question);
  }, "Question saved");
}

export async function toggleQuestion(id: string) {
  return run(async () => {
    const user = await assertUser(MASTER_DATA_EDITORS);
    const q = await db.checklistQuestion.findUnique({ where: { id } });
    if (!q) throw new Error("Question not found");
    await db.checklistQuestion.update({ where: { id }, data: { active: !q.active } });
    await logActivity(user.id, q.active ? "DEACTIVATED" : "ACTIVATED", "ChecklistQuestion", id, q.question);
  }, "Question updated");
}

/** Swap with the neighbouring question (dir -1 = up, 1 = down). */
export async function moveQuestion(id: string, dir: -1 | 1) {
  return run(async () => {
    const user = await assertUser(MASTER_DATA_EDITORS);
    const q = await db.checklistQuestion.findUnique({ where: { id } });
    if (!q) throw new Error("Question not found");
    const siblings = await db.checklistQuestion.findMany({ where: { clauseId: q.clauseId }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] });
    const i = siblings.findIndex((s) => s.id === id);
    const j = i + dir;
    if (j < 0 || j >= siblings.length) return;
    [siblings[i], siblings[j]] = [siblings[j], siblings[i]];
    await db.$transaction(siblings.map((s, n) => db.checklistQuestion.update({ where: { id: s.id }, data: { sortOrder: n } })));
    await logActivity(user.id, "REORDERED", "ChecklistQuestion", id);
  }, "Order updated");
}
