import "server-only";
import { db } from "@/lib/db";
import { detectRecurrence } from "@/lib/trends";
import type { DeviationStatus, ObservationCategory, Prisma } from "@/generated/prisma/client";

// Data loaders shared by the report pages and their CSV route (/api/reports/[report]).

export const NC_SERIES = [
  { key: "major", label: "Major NC", color: "var(--chart-2)" },
  { key: "minor", label: "Minor NC", color: "var(--chart-3)" },
];

export const CATEGORIES: ObservationCategory[] = ["NC_MAJOR", "NC_MINOR", "OFI", "CONFORMANCE"];
/** Observations that count in reports: everything past draft that was not returned. */
const reportable = { status: { notIn: ["DRAFT", "REJECTED"] } } satisfies Prisma.ObservationWhereInput;

/** Options for the audit selector. */
export async function auditOptions() {
  const rows = await db.audit.findMany({ where: { status: { not: "CANCELLED" } }, orderBy: { startDate: "desc" }, select: { id: true, code: true, title: true } });
  return rows.map((a) => ({ value: a.id, label: `${a.code} · ${a.title}` }));
}

export async function auditYears() {
  const rows = await db.audit.findMany({ select: { year: true }, distinct: ["year"] });
  return rows.map((r) => r.year).sort((a, b) => b - a);
}

const person = { select: { name: true, designation: true } } as const;
const auditInclude = {
  leadAuditor: person,
  scope: { include: { clause: { select: { number: true } } } },
  units: {
    orderBy: { scheduledStart: "asc" },
    include: {
      orgUnit: { select: { code: true, name: true } },
      auditors: person,
      auditees: person,
      checklistItems: { select: { response: true } },
      observations: {
        where: reportable,
        orderBy: { code: "asc" },
        include: {
          clause: { select: { number: true, title: true, sortOrder: true } },
          nc: { select: { code: true, status: true, responseDue: true, closedAt: true } },
        },
      },
    },
  },
  meetings: {
    orderBy: { scheduledAt: "asc" },
    include: { attendance: { include: { user: { select: { name: true, role: true, designation: true, orgUnit: { select: { name: true } } } } } } },
  },
} satisfies Prisma.AuditInclude;

/** One audit with everything the audit-scoped reports need; latest audit when no id. */
export function loadAudit(id?: string) {
  return id
    ? db.audit.findUnique({ where: { id }, include: auditInclude })
    : db.audit.findFirst({ where: { status: { not: "CANCELLED" } }, orderBy: { startDate: "desc" }, include: auditInclude });
}
export type AuditReport = NonNullable<Awaited<ReturnType<typeof loadAudit>>>;

export const observationsOf = (a: AuditReport) => a.units.flatMap((u) => u.observations.map((o) => ({ ...o, unit: u.orgUnit })));

export function countBy<T>(items: T[], key: (t: T) => string) {
  const out: Record<string, number> = {};
  for (const i of items) out[key(i)] = (out[key(i)] ?? 0) + 1;
  return out;
}

export const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);

export function clauseMatrix(a: AuditReport) {
  const byClause = new Map<string, { number: string; title: string; sortOrder: number; counts: Record<string, number>; total: number }>();
  for (const o of observationsOf(a)) {
    const r = byClause.get(o.clause.number) ?? { ...o.clause, counts: {}, total: 0 };
    r.counts[o.category] = (r.counts[o.category] ?? 0) + 1;
    r.total++;
    byClause.set(o.clause.number, r);
  }
  return [...byClause.values()].sort((x, y) => x.sortOrder - y.sortOrder);
}

export function meetingAttendance(a: AuditReport) {
  return a.meetings.map((m) => {
    const present = m.attendance.filter((x) => x.present).length;
    return { ...m, invited: m.attendance.length, present, percent: pct(present, m.attendance.length) };
  });
}

// ── C.iv NC trend ──
export async function ncTrend(year?: number) {
  const [ncs, topClauses] = await Promise.all([
    db.nonConformity.findMany({
      where: year ? { observation: { auditUnit: { audit: { year } } } } : {},
      include: {
        observation: {
          select: {
            category: true,
            clause: { select: { number: true, title: true } },
            auditUnit: { select: { orgUnit: { select: { code: true, name: true } }, audit: { select: { code: true, startDate: true } } } },
          },
        },
      },
    }),
    db.clause.findMany({ where: { level: 1 }, select: { number: true, title: true } }),
  ]);

  type Row = { name: string; major: number; minor: number; total: number; sort: number };
  const bucket = (map: Map<string, Row>, name: string, major: boolean, sort = 0) => {
    const r = map.get(name) ?? { name, major: 0, minor: 0, total: 0, sort };
    if (major) r.major++;
    else r.minor++;
    r.total++;
    map.set(name, r);
  };
  const perAudit = new Map<string, Row>();
  const perUnit = new Map<string, Row>();
  const perClause = new Map<string, Row>(topClauses.map((c) => [c.number, { name: c.number, major: 0, minor: 0, total: 0, sort: Number(c.number) }]));
  for (const nc of ncs) {
    const { category, clause, auditUnit } = nc.observation;
    const major = category === "NC_MAJOR";
    bucket(perAudit, auditUnit.audit.code, major, auditUnit.audit.startDate.getTime());
    bucket(perUnit, auditUnit.orgUnit.code, major);
    bucket(perClause, clause.number.split(".")[0], major);
  }
  const recurrence = detectRecurrence(
    ncs.map((nc) => ({
      clauseNumber: nc.observation.clause.number,
      clauseTitle: nc.observation.clause.title,
      auditCode: nc.observation.auditUnit.audit.code,
      unitName: nc.observation.auditUnit.orgUnit.name,
      major: nc.observation.category === "NC_MAJOR",
    }))
  );
  const clauseTitle = new Map(topClauses.map((c) => [c.number, c.title]));
  const unitName = new Map(ncs.map((nc) => [nc.observation.auditUnit.orgUnit.code, nc.observation.auditUnit.orgUnit.name]));
  return {
    total: ncs.length,
    open: ncs.filter((n) => n.status !== "CLOSED").length,
    perAudit: [...perAudit.values()].sort((a, b) => a.sort - b.sort),
    perUnit: [...perUnit.values()].sort((a, b) => b.total - a.total).map((r) => ({ ...r, label: unitName.get(r.name) ?? r.name })),
    perClause: [...perClause.values()].sort((a, b) => a.sort - b.sort).map((r) => ({ ...r, label: clauseTitle.get(r.name) ?? "" })),
    recurrence,
  };
}

// ── C.v Year-wise summary ──
export async function yearSummary() {
  const audits = await db.audit.findMany({
    where: { status: { not: "CANCELLED" } },
    select: {
      year: true,
      units: { select: { orgUnitId: true, observations: { where: reportable, select: { category: true, nc: { select: { status: true, createdAt: true, closedAt: true } } } } } },
    },
  });
  const years = [...new Set(audits.map((a) => a.year))].sort((a, b) => a - b);
  return years.map((year) => {
    const ofYear = audits.filter((a) => a.year === year);
    const units = ofYear.flatMap((a) => a.units);
    const obs = units.flatMap((u) => u.observations);
    const ncs = obs.flatMap((o) => (o.nc ? [o.nc] : []));
    const closed = ncs.filter((n) => n.status === "CLOSED" && n.closedAt);
    const days = closed.map((n) => (n.closedAt!.getTime() - n.createdAt.getTime()) / 86_400_000);
    const cat = countBy(obs, (o) => o.category);
    return {
      year: String(year),
      audits: ofYear.length,
      departments: new Set(units.map((u) => u.orgUnitId)).size,
      NC_MAJOR: cat.NC_MAJOR ?? 0,
      NC_MINOR: cat.NC_MINOR ?? 0,
      OFI: cat.OFI ?? 0,
      CONFORMANCE: cat.CONFORMANCE ?? 0,
      ncRaised: ncs.length,
      ncClosed: closed.length,
      ncOpen: ncs.length - closed.length,
      avgClosureDays: days.length ? Math.round(days.reduce((s, d) => s + d, 0) / days.length) : null,
    };
  });
}

// ── C.vi / C.vii Deviations ──
export function loadDeviations(filter: { status?: DeviationStatus; year?: number; decided?: boolean }) {
  return db.deviation.findMany({
    where: {
      status: filter.decided ? { not: "PENDING" } : filter.status,
      createdAt: filter.year ? { gte: new Date(filter.year, 0, 1), lt: new Date(filter.year + 1, 0, 1) } : undefined,
    },
    orderBy: filter.decided ? { decidedAt: "asc" } : { createdAt: "desc" },
    include: {
      clause: { select: { number: true, title: true } },
      orgUnit: { select: { code: true, name: true } },
      requestedBy: person,
      decidedBy: person,
    },
  });
}

export const DEVIATION_STATUSES: DeviationStatus[] = ["PENDING", "APPROVED", "REJECTED"];
export const parseYear = (v?: string | string[]) => (typeof v === "string" && /^\d{4}$/.test(v) ? Number(v) : undefined);
export const parseStatus = (v?: string | string[]) => DEVIATION_STATUSES.find((s) => s === v);
