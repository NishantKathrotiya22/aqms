import "server-only";
import { db } from "@/lib/db";

// Next number = highest existing suffix + 1 (not row count) so deleted drafts never cause collisions.
// Suffixes are zero-padded, so lexical order on `code` equals numeric order.
const nextIn = async (prefix: string, latest: { code: string } | null, width = 3) => {
  const n = latest ? Number(latest.code.slice(prefix.length)) + 1 : 1;
  return prefix + String(n).padStart(width, "0");
};

export async function nextAuditCode(year: number) {
  const prefix = `IA/${year}/`;
  return nextIn(prefix, await db.audit.findFirst({ where: { code: { startsWith: prefix } }, orderBy: { code: "desc" }, select: { code: true } }), 2);
}

export async function nextObservationCode(auditCode: string) {
  const prefix = `OBS/${auditCode.replace(/\//g, "-")}/`;
  return nextIn(prefix, await db.observation.findFirst({ where: { code: { startsWith: prefix } }, orderBy: { code: "desc" }, select: { code: true } }));
}

export async function nextNcCode(year: number) {
  const prefix = `NC/${year}/`;
  return nextIn(prefix, await db.nonConformity.findFirst({ where: { code: { startsWith: prefix } }, orderBy: { code: "desc" }, select: { code: true } }));
}

export async function nextDeviationCode(year: number) {
  const prefix = `DEV/${year}/`;
  return nextIn(prefix, await db.deviation.findFirst({ where: { code: { startsWith: prefix } }, orderBy: { code: "desc" }, select: { code: true } }));
}
