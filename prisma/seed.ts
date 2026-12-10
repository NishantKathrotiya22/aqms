import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  PrismaClient,
  type ChecklistResponse,
  type ObservationCategory,
  type Role,
} from "../src/generated/prisma/client";
import { CLAUSES } from "./data/clauses";

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL }),
});

// Deterministic RNG so every reseed produces the same demo story.
let seed = 42;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const pick = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)];
const sample = <T,>(arr: T[], n: number) => [...arr].sort(() => rand() - 0.5).slice(0, n);
const d = (iso: string) => new Date(iso);
const addDays = (date: Date, days: number) => new Date(date.getTime() + days * 86400000);

const FIRST = ["Arjun", "Priya", "Rahul", "Sneha", "Vikram", "Ananya", "Karthik", "Divya", "Suresh", "Meera", "Rohit", "Kavya", "Anil", "Lakshmi", "Manoj", "Pooja", "Naveen", "Swati", "Deepak", "Asha", "Ganesh", "Nisha", "Harish", "Rekha", "Srinivas", "Bhavana", "Prakash", "Shalini", "Venkat", "Usha", "Ajay", "Keerthi", "Ramesh", "Sunita", "Kiran", "Aditi", "Mohan", "Jyothi", "Sanjay", "Radha"];
const LAST = ["Rao", "Sharma", "Iyer", "Reddy", "Nair", "Kulkarni", "Menon", "Gupta", "Pillai", "Hegde", "Joshi", "Murthy", "Patil", "Krishnan", "Bhat", "Verma", "Naidu", "Shetty", "Agarwal", "Desai"];
let nameIdx = 0;
const nextName = () => {
  const n = `${FIRST[nameIdx % FIRST.length]} ${LAST[Math.floor(nameIdx / 2) % LAST.length]}`;
  nameIdx++;
  return n;
};

type UnitSpec = { code: string; name: string; type: "GROUP" | "DIVISION" | "SECTION"; parent?: string; fn?: string; clauses?: string[] };

const COMMON = ["5.3", "6.1", "6.2", "7.2", "7.3", "7.5", "10.2"];
const UNITS: UnitSpec[] = [
  { code: "SEG", name: "Systems Engineering Group", type: "GROUP" },
  { code: "SDD", name: "System Design Division", type: "DIVISION", parent: "SEG", fn: "System requirements, architecture and design reviews", clauses: ["8.1", "8.2", "8.3"] },
  { code: "SDD-REQ", name: "Requirements Engineering Section", type: "SECTION", parent: "SDD", fn: "Requirement capture, review and traceability", clauses: ["8.2", "8.3.3"] },
  { code: "SDD-IVV", name: "Integration & Test Section", type: "SECTION", parent: "SDD", fn: "System integration, verification and validation testing", clauses: ["8.3.4", "8.5.2", "7.1.5"] },
  { code: "SWD", name: "Software Division", type: "DIVISION", parent: "SEG", fn: "Embedded and ground software development", clauses: ["8.3", "8.1.2", "8.5.1.1"] },
  { code: "SWD-EMB", name: "Embedded Software Section", type: "SECTION", parent: "SWD", fn: "Airborne embedded software (DO-178C aligned)", clauses: ["8.3", "8.1.2"] },

  { code: "AVG", name: "Avionics Group", type: "GROUP" },
  { code: "RED", name: "Radar Electronics Division", type: "DIVISION", parent: "AVG", fn: "Radar hardware design and assembly", clauses: ["8.3", "8.5.1", "8.1.4"] },
  { code: "RED-RF", name: "RF & Microwave Section", type: "SECTION", parent: "RED", fn: "RF module design, assembly and testing", clauses: ["8.5.1", "8.5.4", "7.1.4", "7.1.5"] },
  { code: "MSD", name: "Mission Systems Division", type: "DIVISION", parent: "AVG", fn: "Mission computer and display systems", clauses: ["8.3", "8.1.3"] },

  { code: "MIG", name: "Mechanical & Integration Group", type: "GROUP" },
  { code: "STD", name: "Structures Division", type: "DIVISION", parent: "MIG", fn: "Mechanical design and fabrication", clauses: ["8.3", "8.5", "8.7"] },
  { code: "STD-FAB", name: "Fabrication Section", type: "SECTION", parent: "STD", fn: "Machining, special processes and assembly", clauses: ["8.5.1", "8.5.2", "8.7", "7.1.3"] },
  { code: "AID", name: "Aircraft Integration Division", type: "DIVISION", parent: "MIG", fn: "Aircraft integration and flight trials", clauses: ["8.1.3", "8.3.4", "8.5.5"] },

  { code: "QRG", name: "Quality & Reliability Group", type: "GROUP" },
  { code: "QAD", name: "Quality Assurance Division", type: "DIVISION", parent: "QRG", fn: "Inspection, release and nonconformance control", clauses: ["8.6", "8.7", "8.4.2", "9.1", "9.2"] },
  { code: "QAD-CAL", name: "Calibration Laboratory", type: "SECTION", parent: "QAD", fn: "Calibration of monitoring and measuring equipment", clauses: ["7.1.5"] },
  { code: "RLD", name: "Reliability Division", type: "DIVISION", parent: "QRG", fn: "Reliability analysis, FMEA and product safety", clauses: ["8.1.1", "8.1.3", "9.1.3"] },

  { code: "TSG", name: "Technical Services Group", type: "GROUP" },
  { code: "MMD", name: "Materials Management Division", type: "DIVISION", parent: "TSG", fn: "Purchase, stores and supplier management", clauses: ["8.4", "8.1.4", "8.5.4"] },
  { code: "MMD-PUR", name: "Purchase Section", type: "SECTION", parent: "MMD", fn: "Procurement and external provider control", clauses: ["8.4"] },
  { code: "MMD-STR", name: "Stores Section", type: "SECTION", parent: "MMD", fn: "Receipt, storage, preservation and issue of material", clauses: ["8.5.2", "8.5.4", "8.1.4", "8.4.2"] },
  { code: "HRD", name: "HR & Training Division", type: "DIVISION", parent: "TSG", fn: "Manpower, competence and training", clauses: ["7.1.2", "7.2", "7.3"] },
];

async function reset() {
  // Children first; Prisma has no TRUNCATE CASCADE that works on both SQLite and Postgres.
  await db.activityLog.deleteMany();
  await db.notification.deleteMany();
  await db.deviation.deleteMany();
  await db.nonConformity.deleteMany();
  await db.observation.deleteMany();
  await db.evidence.deleteMany();
  await db.checklistItem.deleteMany();
  await db.meetingAttendance.deleteMany();
  await db.meeting.deleteMany();
  await db.auditUnit.deleteMany();
  await db.auditClause.deleteMany();
  await db.audit.deleteMany();
  await db.orgUnitClause.deleteMany();
  await db.checklistQuestion.deleteMany();
  await db.formatTemplate.deleteMany();
  await db.orgUnit.updateMany({ data: { headId: null } });
  await db.user.deleteMany();
  await db.orgUnit.deleteMany();
  await db.clause.updateMany({ data: { parentId: null } });
  await db.clause.deleteMany();
}

async function seedClauses() {
  const ids = new Map<string, string>();
  for (const [i, c] of CLAUSES.entries()) {
    const parentNo = c.number.includes(".") ? c.number.slice(0, c.number.lastIndexOf(".")) : null;
    const created = await db.clause.create({
      data: {
        number: c.number,
        title: c.title,
        guidance: c.guidance,
        auditorTips: c.tips,
        expectedEvidence: c.evidence,
        level: c.number.split(".").length,
        sortOrder: i,
        parentId: parentNo ? ids.get(parentNo) : null,
        questions: {
          create: (c.questions ?? (c.guidance ? [`Is there objective evidence that "${c.title}" requirements are implemented and effective?`] : [])).map((q, n) => ({ question: q, sortOrder: n })),
        },
      },
    });
    ids.set(c.number, created.id);
  }
  return db.clause.findMany({ orderBy: { sortOrder: "asc" } });
}

async function main() {
  await reset();
  const clauses = await seedClauses();
  const leafClauses = clauses.filter((c) => !clauses.some((o) => o.parentId === c.id));
  const clauseByNo = new Map(clauses.map((c) => [c.number, c]));
  const matches = (prefixes: string[]) =>
    leafClauses.filter((c) => prefixes.some((p) => c.number === p || c.number.startsWith(p + ".")));

  // ── Organisation ──
  const unitIds = new Map<string, string>();
  for (const u of UNITS) {
    const unit = await db.orgUnit.create({
      data: {
        code: u.code,
        name: u.name,
        type: u.type,
        function: u.fn,
        auditable: u.type !== "GROUP",
        parentId: u.parent ? unitIds.get(u.parent) : null,
      },
    });
    unitIds.set(u.code, unit.id);
    if (u.clauses) {
      const applicable = matches([...COMMON, ...u.clauses]);
      await db.orgUnitClause.createMany({ data: applicable.map((c) => ({ orgUnitId: unit.id, clauseId: c.id })) });
    }
  }

  // ── Users ──
  const passwordHash = await bcrypt.hash("Demo@123", 10);
  let staff = 1000;
  const mkUser = (role: Role, email: string, name: string, designation: string, unitCode?: string, extra: object = {}) =>
    db.user.create({
      data: {
        staffNo: `CABS${staff++}`,
        role,
        email,
        name,
        designation,
        passwordHash,
        orgUnitId: unitCode ? unitIds.get(unitCode) : null,
        ...extra,
      },
    });

  const director = await mkUser("TOP_MANAGEMENT", "director@lab.demo", "Dr. Raghavendra Prasad", "Director");
  const admin = await mkUser("ADMIN", "admin@lab.demo", "Smt. Geetha Ramesh", "Admin – AS9100 QMS", "QAD");
  const mr = await mkUser("MR", "mr@lab.demo", "Shri. Venugopal Iyer", "Management Representative", "QAD");
  const mrTeam = await Promise.all(
    ["Kavitha Menon", "Sudhir Kulkarni", "Fathima Begum"].map((n, i) => mkUser("MR_TEAM", `mrteam${i + 1}@lab.demo`, n, "MR Team Member", "QAD"))
  );

  const unitHead = new Map<string, string>();
  for (const u of UNITS) {
    const role: Role = u.type === "GROUP" ? "GROUP_DIRECTOR" : u.type === "DIVISION" ? "DIVISION_HEAD" : "TEAM_HEAD";
    const prefix = u.type === "GROUP" ? "gd" : u.type === "DIVISION" ? "dh" : "th";
    const designation = u.type === "GROUP" ? "Group Director" : u.type === "DIVISION" ? "Division Head" : "Team Head";
    const head = await mkUser(role, `${prefix}.${u.code.toLowerCase()}@lab.demo`, nextName(), `${designation}, ${u.name}`, u.code);
    unitHead.set(u.code, head.id);
    await db.orgUnit.update({ where: { code: u.code }, data: { headId: head.id } });
  }

  const auditable = UNITS.filter((u) => u.type !== "GROUP");
  const groupOf = (code: string): string => {
    const u = UNITS.find((x) => x.code === code)!;
    return u.parent ? groupOf(u.parent) : u.code;
  };

  const auditors: { id: string; unit: string }[] = [];
  for (let i = 1; i <= 75; i++) {
    const unit = auditable[i % auditable.length].code;
    const trained = addDays(d("2023-01-15"), Math.floor(rand() * 900));
    const valid = addDays(trained, 3 * 365);
    const u = await mkUser("AUDITOR", `auditor${String(i).padStart(3, "0")}@lab.demo`, nextName(), pick(["Scientist 'D'", "Scientist 'E'", "Technical Officer 'B'", "Scientist 'C'"]), unit, {
      auditorCertNo: `IA-CERT-${String(i).padStart(3, "0")}`,
      auditorTrainedOn: trained,
      // a few certifications expired / expiring to show validity tracking
      auditorValidUntil: i % 17 === 0 ? addDays(d("2026-12-08"), -20) : i % 11 === 0 ? addDays(d("2026-12-08"), 25) : valid,
      auditorQualifiedClauses: pick(["4–10 (full standard)", "7, 8.4, 8.5", "8.1, 8.3", "9, 10"]),
    });
    auditors.push({ id: u.id, unit });
  }

  const auditees = new Map<string, string[]>();
  for (let i = 1; i <= 100; i++) {
    const unit = auditable[i % auditable.length].code;
    const u = await mkUser("AUDITEE", `auditee${String(i).padStart(3, "0")}@lab.demo`, nextName(), pick(["Scientist 'C'", "Technical Officer 'A'", "Senior Technical Assistant", "Scientist 'B'"]), unit);
    auditees.set(unit, [...(auditees.get(unit) ?? []), u.id]);
  }

  // ── Formats (B.ii–iv) ──
  await db.formatTemplate.createMany({
    data: [
      { type: "CHECKLIST", title: "Internal Audit Checklist", docNo: "QF-IA-02", revision: "03", issueDate: d("2025-04-01"), header: "Centre for Airborne Systems — Quality Management System (AS9100D)", footer: "Controlled copy when printed from AQMS" },
      { type: "NC", title: "Non-Conformance Report", docNo: "QF-IA-04", revision: "02", issueDate: d("2025-04-01"), header: "Centre for Airborne Systems — Quality Management System (AS9100D)" },
      { type: "ION", title: "Inter Office Note", docNo: "QF-GN-01", revision: "01", issueDate: d("2024-07-01"), header: "Centre for Airborne Systems" },
      { type: "AUDIT_REPORT", title: "Internal Audit Report", docNo: "QF-IA-05", revision: "02", issueDate: d("2025-04-01"), header: "Centre for Airborne Systems — Quality Management System (AS9100D)" },
    ],
  });

  // ── Audits ──
  let obsCounter = 0;
  const ncCounter = new Map<number, number>();

  type ObsPlan = { unit: string; clause: string; category: ObservationCategory; stage?: "SUBMITTED" | "APPROVED" | "OPEN" | "OVERDUE" | "CAPA_SUBMITTED" | "IN_IMPLEMENTATION" | "PENDING_VERIFICATION" | "CLOSED" };

  async function createAudit(opts: {
    code: string; title: string; year: number; start: string; end: string;
    status: "CLOSED" | "IN_PROGRESS"; units: string[]; doneUnits?: string[]; forced?: ObsPlan[];
  }) {
    const start = d(opts.start);
    const scopeClauses = leafClauses;
    const lead = auditors[opts.year % 7];
    const audit = await db.audit.create({
      data: {
        code: opts.code,
        title: opts.title,
        year: opts.year,
        objective: "To verify conformity of the QMS to AS9100D and lab procedures, and its effective implementation.",
        status: opts.status,
        startDate: start,
        endDate: d(opts.end),
        releasedAt: addDays(start, -10),
        leadAuditorId: lead.id,
        createdById: mr.id,
        scope: { create: scopeClauses.map((c) => ({ clauseId: c.id })) },
      },
    });

    const allParticipants = new Set<string>([mr.id, ...mrTeam.map((m) => m.id), director.id]);
    const unitRows: { id: string; code: string; auditorIds: string[]; auditeeIds: string[] }[] = [];

    for (const [i, code] of opts.units.entries()) {
      const slotStart = addDays(start, Math.floor(i / 2));
      slotStart.setHours(i % 2 === 0 ? 9 : 14, 0, 0, 0);
      const slotEnd = new Date(slotStart.getTime() + 3 * 3600000);
      const independent = auditors.filter((a) => groupOf(a.unit) !== groupOf(code));
      const team = [lead.id, ...sample(independent.filter((a) => a.id !== lead.id), 1).map((a) => a.id)];
      const unitAuditees = [unitHead.get(code)!, ...sample(auditees.get(code) ?? [], 3)];
      const done = opts.status === "CLOSED" || opts.doneUnits?.includes(code);
      const au = await db.auditUnit.create({
        data: {
          auditId: audit.id,
          orgUnitId: unitIds.get(code)!,
          scheduledStart: slotStart,
          scheduledEnd: slotEnd,
          completedAt: done ? slotEnd : null,
          auditors: { connect: team.map((id) => ({ id })) },
          auditees: { connect: unitAuditees.map((id) => ({ id })) },
        },
      });
      team.forEach((t) => allParticipants.add(t));
      unitAuditees.forEach((t) => allParticipants.add(t));
      unitRows.push({ id: au.id, code, auditorIds: team, auditeeIds: unitAuditees });

      // Auto-generated checklist = unit's applicable clauses ∩ audit scope.
      const applicable = await db.orgUnitClause.findMany({
        where: { orgUnitId: unitIds.get(code)! },
        include: { clause: { include: { questions: { orderBy: { sortOrder: "asc" } } } } },
      });
      const items = applicable
        .sort((a, b) => a.clause.sortOrder - b.clause.sortOrder)
        .flatMap((ac) => ac.clause.questions.map((q) => ({ clauseId: ac.clauseId, question: q.question })));
      const forcedHere = (opts.forced ?? []).filter((f) => f.unit === code);
      await db.checklistItem.createMany({
        data: items.map((it, n) => {
          let response: ChecklistResponse = "PENDING";
          if (done) {
            const forced = forcedHere.find((f) => clauseByNo.get(f.clause)?.id === it.clauseId);
            response = forced ? (forced.category === "OFI" ? "OBSERVATION" : "NON_COMPLIANT") : rand() < 0.08 ? "NOT_APPLICABLE" : "COMPLIANT";
          }
          return { auditUnitId: au.id, clauseId: it.clauseId, question: it.question, sortOrder: n, response, remarks: response === "COMPLIANT" ? "Verified records; found satisfactory." : null };
        }),
      });

      if (!done) continue;

      // Observations: forced story items + random extras for closed audits.
      const plans: ObsPlan[] = [...forcedHere];
      if (opts.status === "CLOSED") {
        if (rand() < 0.55) plans.push({ unit: code, clause: pick(applicable).clause.number, category: rand() < 0.2 ? "NC_MAJOR" : "NC_MINOR", stage: "CLOSED" });
        if (rand() < 0.5) plans.push({ unit: code, clause: pick(applicable).clause.number, category: "OFI", stage: "CLOSED" });
        plans.push({ unit: code, clause: pick(applicable).clause.number, category: "CONFORMANCE", stage: "CLOSED" });
      }

      for (const p of plans) {
        const clause = clauseByNo.get(p.clause)!;
        obsCounter++;
        const stage = p.stage ?? "CLOSED";
        const approved = stage !== "SUBMITTED";
        const communicated = !["SUBMITTED", "APPROVED"].includes(stage);
        const obsDate = addDays(slotStart, 1);
        const obs = await db.observation.create({
          data: {
            code: `OBS/${opts.code.replace(/\//g, "-")}/${String(obsCounter).padStart(3, "0")}`,
            auditUnitId: au.id,
            clauseId: clause.id,
            category: p.category,
            statement: STATEMENTS[p.category](clause.number, clause.title),
            objectiveEvidence: EVIDENCE_TEXT[p.category],
            status: communicated ? "COMMUNICATED" : approved ? "APPROVED" : "SUBMITTED",
            raisedById: team[0],
            approvedById: approved ? mr.id : null,
            approvedAt: approved ? addDays(obsDate, 1) : null,
            communicatedAt: communicated ? addDays(obsDate, 2) : null,
            createdAt: obsDate,
          },
        });

        if (!communicated || (p.category !== "NC_MAJOR" && p.category !== "NC_MINOR")) continue;
        const n = (ncCounter.get(opts.year) ?? 0) + 1;
        ncCounter.set(opts.year, n);
        const raised = addDays(obsDate, 2);
        const due = stage === "OVERDUE" ? addDays(d("2026-12-08"), -6) : addDays(raised, 30);
        const hasCapa = ["CAPA_SUBMITTED", "IN_IMPLEMENTATION", "PENDING_VERIFICATION", "CLOSED"].includes(stage);
        const capaApproved = ["IN_IMPLEMENTATION", "PENDING_VERIFICATION", "CLOSED"].includes(stage);
        const implemented = ["PENDING_VERIFICATION", "CLOSED"].includes(stage);
        const useFishbone = n % 3 === 0;
        // Workflow timestamps for the in-progress audit must not land in the future.
        const NOW = d("2026-12-08T10:00:00");
        const at = (days: number) => new Date(Math.min(addDays(raised, days).getTime(), NOW.getTime() - (60 - days) * 3600000));
        await db.nonConformity.create({
          data: {
            code: `NC/${opts.year}/${String(n).padStart(3, "0")}`,
            observationId: obs.id,
            status: stage === "OVERDUE" ? "OPEN" : stage === "OPEN" ? "OPEN" : (stage as "CLOSED"),
            ownerId: unitHead.get(code)!,
            responseDue: due,
            rcaMethod: hasCapa ? (useFishbone ? "FISHBONE" : "FIVE_WHY") : null,
            rcaData: hasCapa
              ? useFishbone
                ? { categories: { Man: ["Staff not trained on revised procedure"], Method: ["Procedure lacks verification step"], Machine: [], Material: [], Measurement: ["No periodic check defined"], Environment: [] } }
                : { whys: ["Record was not available at point of use", "Revision was not circulated to the section", "Distribution list was outdated", "No owner assigned for distribution list upkeep", "Document control procedure does not define responsibility"] }
              : undefined,
            rootCause: hasCapa ? "Responsibility for maintaining the controlled distribution was not defined in the procedure." : null,
            correction: hasCapa ? "Obsolete copies withdrawn and current revision issued." : null,
            correctiveAction: hasCapa ? "Revise procedure to assign distribution owner; add monthly master-list verification; brief all section staff." : null,
            actionTargetDate: hasCapa ? addDays(raised, 45) : null,
            submittedAt: hasCapa ? at(10) : null,
            capaApprovedById: capaApproved ? mr.id : null,
            capaApprovedAt: capaApproved ? at(12) : null,
            capaRemarks: capaApproved ? "Action plan accepted." : null,
            implementationNote: implemented ? "Procedure QP-07 revised to Rev 04, staff briefed (attendance attached)." : null,
            implementedAt: implemented ? at(40) : null,
            verifiedById: stage === "CLOSED" ? mrTeam[n % 3].id : null,
            verificationRemarks: stage === "CLOSED" ? "Sampled 10 records, all current revision. Action effective." : null,
            effective: stage === "CLOSED" ? true : null,
            closedAt: stage === "CLOSED" ? at(55) : null,
            createdAt: raised,
          },
        });
      }
    }

    // Opening / closing meetings with attendance capture.
    const participants = [...allParticipants];
    for (const type of ["OPENING", "CLOSING"] as const) {
      const at = type === "OPENING" ? new Date(start.getTime() + 9.5 * 3600000 - 3600000) : addDays(d(opts.end), 0);
      at.setHours(type === "OPENING" ? 9 : 16, 0, 0, 0);
      const held = opts.status === "CLOSED" || type === "OPENING";
      await db.meeting.create({
        data: {
          auditId: audit.id,
          type,
          scheduledAt: at,
          venue: "Conference Hall – Admin Block",
          agenda: type === "OPENING" ? "Audit objective, scope, criteria, schedule, confidentiality, communication channel." : "Presentation of findings, NC classification, timelines for corrective action.",
          notifiedAt: addDays(at, -5),
          heldAt: held ? at : null,
          minutes: held ? (type === "OPENING" ? "Audit plan explained. Auditees briefed on evidence upload in AQMS." : "Findings presented; auditees agreed on CAPA timelines.") : null,
          attendance: { create: participants.map((userId) => ({ userId, present: held ? rand() < 0.88 : false })) },
        },
      });
    }
    return { audit, unitRows };
  }

  await createAudit({
    code: "IA/2025/01", title: "Internal Quality Audit – Cycle 1, 2025", year: 2025, start: "2025-03-10", end: "2025-03-21", status: "CLOSED",
    units: ["SDD", "SWD", "RED", "STD", "QAD", "MMD-PUR", "MMD-STR", "HRD"],
    forced: [{ unit: "MMD-PUR", clause: "8.4.1", category: "NC_MINOR" }, { unit: "MMD-STR", clause: "7.5.3.2", category: "NC_MINOR" }],
  });
  await createAudit({
    code: "IA/2025/02", title: "Internal Quality Audit – Cycle 2, 2025", year: 2025, start: "2025-09-08", end: "2025-09-19", status: "CLOSED",
    units: ["SDD-IVV", "SWD-EMB", "RED-RF", "MSD", "STD-FAB", "QAD-CAL", "RLD", "AID"],
    forced: [{ unit: "STD-FAB", clause: "7.5.3.2", category: "NC_MAJOR" }, { unit: "QAD-CAL", clause: "7.1.5.2", category: "NC_MINOR" }],
  });
  await createAudit({
    code: "IA/2026/01", title: "Internal Quality Audit – Cycle 1, 2026", year: 2026, start: "2026-04-06", end: "2026-04-17", status: "CLOSED",
    units: ["SDD", "SWD", "RED", "STD", "QAD", "MMD-PUR", "MMD-STR", "HRD"],
    forced: [{ unit: "MMD-PUR", clause: "8.4.1", category: "NC_MAJOR" }, { unit: "MMD-STR", clause: "7.5.3.2", category: "NC_MINOR" }, { unit: "HRD", clause: "7.2", category: "NC_MINOR" }],
  });

  const { audit: current, unitRows } = await createAudit({
    code: "IA/2026/02", title: "Internal Quality Audit – Cycle 2, 2026", year: 2026, start: "2026-11-30", end: "2026-12-11", status: "IN_PROGRESS",
    units: ["SDD-REQ", "SDD-IVV", "SWD-EMB", "RED-RF", "STD-FAB", "QAD-CAL", "MMD-STR", "HRD", "RLD", "AID"],
    doneUnits: ["SDD-REQ", "SDD-IVV", "SWD-EMB", "RED-RF", "STD-FAB", "QAD-CAL", "MMD-STR"],
    forced: [
      { unit: "MMD-STR", clause: "7.5.3.2", category: "NC_MINOR", stage: "OVERDUE" },
      { unit: "MMD-STR", clause: "8.1.4", category: "NC_MAJOR", stage: "OPEN" },
      { unit: "STD-FAB", clause: "8.5.1.2", category: "NC_MINOR", stage: "CAPA_SUBMITTED" },
      { unit: "QAD-CAL", clause: "7.1.5.2", category: "NC_MINOR", stage: "IN_IMPLEMENTATION" },
      { unit: "SWD-EMB", clause: "8.1.2", category: "NC_MINOR", stage: "PENDING_VERIFICATION" },
      { unit: "RED-RF", clause: "7.1.4", category: "OFI", stage: "APPROVED" },
      { unit: "SDD-IVV", clause: "8.3.4.1", category: "NC_MINOR", stage: "SUBMITTED" },
      { unit: "SDD-REQ", clause: "8.2.3.1", category: "OFI", stage: "SUBMITTED" },
      { unit: "SDD-REQ", clause: "6.2.1", category: "CONFORMANCE", stage: "SUBMITTED" },
    ],
  });

  // Evidence files for the in-progress audit (gap check demo: Stores has partial evidence).
  const uploadDir = path.resolve(process.env.UPLOAD_DIR ?? "./uploads");
  fs.rmSync(uploadDir, { recursive: true, force: true });
  fs.mkdirSync(uploadDir, { recursive: true });
  const evidenceSeeds: { unit: string; clause: string; file: string; desc: string }[] = [
    { unit: "MMD-STR", clause: "8.5.4", file: "Shelf_life_register_2026.pdf", desc: "Shelf life register for adhesives and sealants" },
    { unit: "MMD-STR", clause: "8.5.2", file: "GRN_traceability_sample.pdf", desc: "GRN to issue slip traceability sample, serial number log" },
    { unit: "MMD-STR", clause: "7.2", file: "Stores_training_record.pdf", desc: "Training record and competence matrix for stores staff" },
    { unit: "QAD-CAL", clause: "7.1.5.2", file: "Calibration_certificates_Q3.pdf", desc: "NABL calibration certificate set with traceability" },
    { unit: "QAD-CAL", clause: "7.1.5.1", file: "Instrument_register.xlsx", desc: "Instrument register with calibration due dates" },
    { unit: "SWD-EMB", clause: "8.1.2", file: "CCB_minutes_Oct.pdf", desc: "Configuration control board minutes and baseline list" },
  ];
  for (const e of evidenceSeeds) {
    const row = unitRows.find((r) => r.code === e.unit)!;
    const stored = `seed-${e.file}`;
    fs.writeFileSync(path.join(uploadDir, stored), `Demo evidence placeholder: ${e.desc}\n`);
    await db.evidence.create({
      data: {
        auditUnitId: row.id,
        clauseId: clauseByNo.get(e.clause)!.id,
        uploadedById: row.auditeeIds[1] ?? row.auditeeIds[0],
        fileName: e.file,
        storedName: stored,
        mimeType: e.file.endsWith(".xlsx") ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "application/pdf",
        size: 48213,
        description: e.desc,
        createdAt: d("2026-12-01"),
      },
    });
  }

  // ── Deviations (C.vi, C.vii) ──
  const devs = [
    { title: "Use of expired-shelf-life sealant for ground test fixture", clause: "8.5.4", unit: "STD-FAB", status: "APPROVED", desc: "Sealant batch exceeded shelf life by 20 days; to be used only on non-flight ground test fixture.", just: "Lab test confirms cure properties within limits; non-flight hardware.", risk: "Low – non-flight item, segregated and tagged." },
    { title: "Calibration extension for spectrum analyser SA-12", clause: "7.1.5.2", unit: "QAD-CAL", status: "APPROVED", desc: "Extend calibration validity by 30 days pending OEM service slot.", just: "Intermediate check against reference shows drift within 20% of tolerance.", risk: "Medium – weekly intermediate checks imposed." },
    { title: "Procurement from non-listed source for obsolete connector", clause: "8.4.1", unit: "MMD-PUR", status: "PENDING", desc: "OEM discontinued connector; propose procurement from distributor not in approved list.", just: "Only source available; 100% inspection and CoC traceability to OEM lot.", risk: "High – counterfeit risk mitigated by X-ray and lot traceability." },
    { title: "Waiver of FAI for re-ordered bracket", clause: "8.5.1.3", unit: "STD-FAB", status: "REJECTED", desc: "Request to skip FAI for bracket re-ordered from same supplier after 3 years.", just: "Same drawing revision and supplier.", risk: "Medium" },
  ] as const;
  for (const [i, dv] of devs.entries()) {
    await db.deviation.create({
      data: {
        code: `DEV/2026/${String(i + 1).padStart(3, "0")}`,
        title: dv.title,
        description: dv.desc,
        justification: dv.just,
        riskAssessment: dv.risk,
        clauseId: clauseByNo.get(dv.clause)!.id,
        orgUnitId: unitIds.get(dv.unit)!,
        validFrom: d("2026-06-01"),
        validUntil: addDays(d("2026-06-01"), 90 + i * 30),
        status: dv.status,
        requestedById: unitHead.get(dv.unit)!,
        decidedById: dv.status === "PENDING" ? null : director.id,
        decidedAt: dv.status === "PENDING" ? null : d(`2026-0${6 + i}-10`),
        decisionRemarks: dv.status === "APPROVED" ? "Approved with conditions stated in risk assessment." : dv.status === "REJECTED" ? "FAI is mandatory after 2-year production lapse. Not approved." : null,
        createdAt: d(`2026-0${5 + i}-20`),
      },
    });
  }

  // ── Notifications ──
  await db.notification.createMany({
    data: [
      { userId: mr.id, title: "2 observations awaiting your approval", body: `Audit ${current.code}: observations submitted by auditors need approval before communication.`, link: "/observations", kind: "ACTION", emailedAt: new Date() },
      { userId: mr.id, title: "NC overdue – escalated", body: "NC on clause 7.5.3.2 (Stores Section) response is overdue by 6 days.", link: "/ncs", kind: "ESCALATION", emailedAt: new Date() },
      { userId: director.id, title: "Deviation awaiting your approval", body: "DEV/2026/003 – Procurement from non-listed source for obsolete connector.", link: "/deviations", kind: "ACTION", emailedAt: new Date() },
      { userId: unitHead.get("MMD-STR")!, title: "NC response overdue", body: "Submit root cause and corrective action plan for your open NC.", link: "/ncs", kind: "ESCALATION", emailedAt: new Date() },
    ],
  });

  const counts = await Promise.all([db.user.count(), db.clause.count(), db.audit.count(), db.observation.count(), db.nonConformity.count()]);
  console.log(`Seeded users=${counts[0]} clauses=${counts[1]} audits=${counts[2]} observations=${counts[3]} ncs=${counts[4]}`);
  console.log(`Login with any seeded email, password: Demo@123  (e.g. mr@lab.demo, admin@lab.demo, director@lab.demo, auditor001@lab.demo, dh.mmd@lab.demo)`);
  void admin;
}

const STATEMENTS: Record<ObservationCategory, (no: string, title: string) => string> = {
  NC_MAJOR: (no, t) => `Systemic failure to meet requirement of clause ${no} (${t}). Multiple instances observed indicating the process is not effectively implemented.`,
  NC_MINOR: (no, t) => `Isolated lapse against clause ${no} (${t}) observed during sampling.`,
  OFI: (no, t) => `Opportunity to strengthen ${t.toLowerCase()} (clause ${no}) through digitisation of records.`,
  CONFORMANCE: (no, t) => `Good practice observed for ${t.toLowerCase()} (clause ${no}).`,
};
const EVIDENCE_TEXT: Record<ObservationCategory, string> = {
  NC_MAJOR: "4 of 10 sampled records did not meet the requirement; no evidence of review.",
  NC_MINOR: "1 of 8 sampled records found at superseded revision.",
  OFI: "Records maintained manually in registers; retrieval took considerable time.",
  CONFORMANCE: "All sampled records complete, approved and retrievable.",
};

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
