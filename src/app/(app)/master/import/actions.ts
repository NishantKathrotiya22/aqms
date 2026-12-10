"use server";

import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "@/lib/db";
import { assertUser } from "@/lib/auth";
import { MASTER_DATA_EDITORS } from "@/lib/permissions";
import { run } from "@/server/action";
import { logActivity } from "@/server/notify";
import { parseCsv } from "../../reports/csv";
import { cmpClause, resequenceClauses } from "../clauses/order";
import { PARENT_TYPE } from "../organisation/hierarchy";
import { ROLES } from "../users/roles";
import { IMPORTS, isImportKind, type ImportResult } from "./templates";

type Rec = Record<string, string> & { __row: number };
type Outcome = "created" | "updated" | "skipped";

const optional = z.string().trim().optional().transform((v) => v || undefined);
const errorText = (e: unknown) =>
  e instanceof z.ZodError ? e.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") : e instanceof Error ? e.message : String(e);

/** Validate and apply each row independently; a bad row is reported, never aborts the file. */
async function eachRow<T>(records: Rec[], schema: z.ZodType<T>, result: ImportResult, apply: (row: T) => Promise<Outcome>) {
  for (const rec of records) {
    try {
      result[await apply(schema.parse(rec))]++;
    } catch (e) {
      result.errors.push({ row: rec.__row, message: errorText(e) });
    }
  }
}

const clauseRow = z.object({
  number: z.string().trim().regex(/^\d+(\.\d+)*$/, "number must look like 8.5.1"),
  title: z.string().trim().min(1, "title is required"),
  guidance: optional,
  auditorTips: optional,
  expectedEvidence: optional,
});

async function importClauses(records: Rec[], result: ImportResult) {
  records.sort((a, b) => cmpClause(a.number ?? "", b.number ?? "")); // parents before children
  await eachRow(records, clauseRow, result, async ({ number, ...data }) => {
    const existing = await db.clause.findUnique({ where: { number } });
    if (existing) {
      await db.clause.update({ where: { number }, data });
      return "updated";
    }
    const parentNo = number.includes(".") ? number.slice(0, number.lastIndexOf(".")) : null;
    const parent = parentNo ? await db.clause.findUnique({ where: { number: parentNo } }) : null;
    if (parentNo && !parent) throw new Error(`parent clause ${parentNo} not found`);
    await db.clause.create({ data: { number, ...data, parentId: parent?.id, level: number.split(".").length, sortOrder: 0 } });
    return "created";
  });
  if (result.created) await resequenceClauses();
}

const questionRow = z.object({ clauseNumber: z.string().trim().min(1, "clauseNumber is required"), question: z.string().trim().min(10, "question must be at least 10 characters") });

async function importQuestions(records: Rec[], result: ImportResult) {
  await eachRow(records, questionRow, result, async ({ clauseNumber, question }) => {
    const clause = await db.clause.findUnique({ where: { number: clauseNumber }, include: { questions: { select: { question: true, sortOrder: true } } } });
    if (!clause) throw new Error(`clause ${clauseNumber} not found`);
    if (clause.questions.some((q) => q.question === question)) return "skipped";
    const sortOrder = Math.max(-1, ...clause.questions.map((q) => q.sortOrder)) + 1;
    await db.checklistQuestion.create({ data: { clauseId: clause.id, question, sortOrder } });
    return "created";
  });
}

const userRow = z.object({
  staffNo: z.string().trim().min(2, "staffNo is required"),
  name: z.string().trim().min(3, "name is required"),
  email: z.email("invalid email").trim().toLowerCase(),
  role: z.string().trim().toUpperCase().pipe(z.enum(ROLES, { error: "unknown role" })),
  designation: optional,
  unitCode: optional,
});

async function importUsers(records: Rec[], result: ImportResult) {
  const passwordHash = await bcrypt.hash("Demo@123", 10);
  await eachRow(records, userRow, result, async ({ unitCode, ...data }) => {
    const unit = unitCode ? await db.orgUnit.findUnique({ where: { code: unitCode.toUpperCase() } }) : null;
    if (unitCode && !unit) throw new Error(`unit ${unitCode} not found`);
    const existing = await db.user.findUnique({ where: { email: data.email } });
    const staffClash = await db.user.findFirst({ where: { staffNo: data.staffNo, NOT: existing ? { id: existing.id } : undefined } });
    if (staffClash) throw new Error(`staffNo ${data.staffNo} belongs to ${staffClash.email}`);
    const fields = { ...data, orgUnitId: unit?.id ?? null };
    if (existing) {
      await db.user.update({ where: { id: existing.id }, data: fields });
      return "updated";
    }
    await db.user.create({ data: { ...fields, passwordHash } });
    return "created";
  });
}

const unitRow = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{2,20}$/, "code: 2–20 letters, digits or hyphens"),
  name: z.string().trim().min(3, "name is required"),
  type: z.string().trim().toUpperCase().pipe(z.enum(["GROUP", "DIVISION", "SECTION"], { error: "type must be GROUP, DIVISION or SECTION" })),
  parentCode: optional,
  function: optional,
  auditable: z.string().trim().toLowerCase().optional().transform((v) => !v || ["yes", "y", "true", "1"].includes(v)),
});

async function importUnits(records: Rec[], result: ImportResult) {
  await eachRow(records, unitRow, result, async ({ parentCode, ...data }) => {
    const parent = parentCode ? await db.orgUnit.findUnique({ where: { code: parentCode.toUpperCase() } }) : null;
    if (parentCode && !parent) throw new Error(`parent unit ${parentCode} not found`);
    const expected = PARENT_TYPE[data.type];
    if (expected ? parent?.type !== expected : parent) throw new Error(expected ? `a ${data.type} needs a ${expected} parent` : "a GROUP has no parent");
    const fields = { ...data, parentId: parent?.id ?? null };
    const existing = await db.orgUnit.findUnique({ where: { code: data.code } });
    if (existing) {
      await db.orgUnit.update({ where: { id: existing.id }, data: fields });
      return "updated";
    }
    await db.orgUnit.create({ data: fields });
    return "created";
  });
}

const IMPORTERS = { clauses: importClauses, questions: importQuestions, users: importUsers, units: importUnits };

export async function importCsv(kind: string, fd: FormData) {
  return run<ImportResult>(async () => {
    const user = await assertUser(MASTER_DATA_EDITORS);
    if (!isImportKind(kind)) throw new Error("Unknown import type");
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) throw new Error("Choose a CSV file to upload");
    if (file.size > 2 * 1024 * 1024) throw new Error("CSV must be under 2 MB");

    const [header = [], ...rows] = parseCsv(await file.text());
    const cols = header.map((h) => h.trim());
    const missing = IMPORTS[kind].columns.filter((c) => !cols.includes(c));
    if (missing.length) throw new Error(`Missing column(s): ${missing.join(", ")}. Download the template for the expected header.`);
    if (!rows.length) throw new Error("The file has no data rows");

    const records = rows.map((r, i) => Object.assign(Object.fromEntries(cols.map((c, j) => [c, r[j] ?? ""])), { __row: i + 2 }) as Rec);
    const result: ImportResult = { created: 0, updated: 0, skipped: 0, errors: [] };
    await IMPORTERS[kind](records, result);
    result.errors.sort((a, b) => a.row - b.row);
    await logActivity(user.id, "IMPORTED", "MasterData", undefined, `${IMPORTS[kind].title} from ${file.name}: ${result.created} created, ${result.updated} updated, ${result.skipped} skipped, ${result.errors.length} errors`);
    return result;
  }, "Import finished");
}
