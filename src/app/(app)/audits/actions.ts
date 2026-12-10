"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { assertUser } from "@/lib/auth";
import { AUDIT_PLANNERS } from "@/lib/permissions";
import { AUDIT_STATUS } from "@/lib/labels";
import { fmtDate, fmtDateTime, fmtTime } from "@/lib/format";
import { run } from "@/server/action";
import { logActivity, notify, usersWithRole } from "@/server/notify";
import { nextAuditCode } from "@/server/codes";
import type { AuditStatus, MeetingType } from "@/generated/prisma/client";
import { auditStakeholders, defaultSlot, generateChecklists, localDate, statusBlockers, topGroupMap } from "./shared";

const EDITABLE: AuditStatus[] = ["DRAFT", "SCHEDULED", "IN_PROGRESS"];
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date");
const timeStr = z.string().regex(/^\d{2}:\d{2}$/, "Enter a valid time");
const dateTimeStr = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Enter a valid date and time");
const all = (fd: FormData, key: string) => fd.getAll(key).map(String).filter(Boolean);
const text = (fd: FormData, key: string) => String(fd.get(key) ?? "");
const slotLabel = (s: { scheduledStart: Date; scheduledEnd: Date }) => `${fmtDateTime(s.scheduledStart)}–${fmtTime(s.scheduledEnd)}`;

async function loadAudit(id: string, allowed?: AuditStatus[]) {
  const audit = await db.audit.findUnique({ where: { id } });
  if (!audit) throw new Error("Audit not found.");
  if (allowed && !allowed.includes(audit.status)) throw new Error(`Not allowed while the audit is "${AUDIT_STATUS[audit.status][0]}".`);
  return audit;
}

// ───────────── Plan (A.ii, A.v) ─────────────

const planSchema = z
  .object({
    title: z.string().trim().min(3, "Title is required"),
    year: z.coerce.number().int().min(2000).max(2100),
    startDate: dateStr,
    endDate: dateStr,
    objective: z.string().trim().min(3, "Objective is required"),
    criteria: z.string().trim().min(3, "Audit criteria are required"),
    leadAuditorId: z.string().min(1, "Select a lead auditor"),
    clauseIds: z.array(z.string()).min(1, "Select at least one clause for the scope"),
    orgUnitIds: z.array(z.string()).min(1, "Select at least one department"),
  })
  .refine((d) => d.endDate >= d.startDate, "End date must be on or after the start date");

export async function createAudit(fd: FormData) {
  return run(async () => {
    const user = await assertUser(AUDIT_PLANNERS);
    const data = planSchema.parse({
      title: text(fd, "title"), year: text(fd, "year"), startDate: text(fd, "startDate"), endDate: text(fd, "endDate"),
      objective: text(fd, "objective"), criteria: text(fd, "criteria"), leadAuditorId: text(fd, "leadAuditorId"),
      clauseIds: all(fd, "clauseIds"), orgUnitIds: all(fd, "orgUnitIds"),
    });
    const startDate = localDate(data.startDate);
    const endDate = localDate(data.endDate);

    const lead = await db.user.findFirst({ where: { id: data.leadAuditorId, role: "AUDITOR", active: true } });
    if (!lead) throw new Error("Lead auditor must be an active internal auditor.");
    if (!lead.auditorValidUntil || lead.auditorValidUntil < endDate) throw new Error(`${lead.name}'s auditor certification is not valid until the audit end date.`);

    const [clauses, units] = await Promise.all([
      db.clause.findMany({ where: { id: { in: data.clauseIds }, children: { none: {} } }, select: { id: true } }),
      db.orgUnit.findMany({ where: { id: { in: data.orgUnitIds }, auditable: true }, orderBy: { code: "asc" }, select: { id: true } }),
    ]);
    if (!clauses.length || !units.length) throw new Error("Select valid clauses and departments.");

    const audit = await db.audit.create({
      data: {
        code: await nextAuditCode(data.year),
        title: data.title, year: data.year, objective: data.objective, criteria: data.criteria,
        startDate, endDate, leadAuditorId: lead.id, createdById: user.id, status: "DRAFT",
        scope: { create: clauses.map((c) => ({ clauseId: c.id })) },
        units: { create: units.map((u, i) => ({ orgUnitId: u.id, ...defaultSlot(startDate, endDate, i) })) },
      },
    });
    await logActivity(user.id, "PLANNED", "Audit", audit.id, `${audit.code}: ${units.length} departments, ${clauses.length} clauses`);
    return { id: audit.id };
  }, "Audit plan created");
}

// ───────────── Schedule & team ─────────────

export async function addAuditUnit(auditId: string, fd: FormData) {
  return run(async () => {
    const user = await assertUser(AUDIT_PLANNERS);
    const orgUnitId = z.string().min(1, "Select a department").parse(text(fd, "orgUnitId"));
    const audit = await loadAudit(auditId, ["DRAFT"]);
    const unit = await db.orgUnit.findFirst({ where: { id: orgUnitId, auditable: true } });
    if (!unit) throw new Error("Department not found or not auditable.");
    if (await db.auditUnit.findUnique({ where: { auditId_orgUnitId: { auditId, orgUnitId } } })) throw new Error("Department is already in this audit.");
    const index = await db.auditUnit.count({ where: { auditId } });
    await db.auditUnit.create({ data: { auditId, orgUnitId, ...defaultSlot(audit.startDate, audit.endDate, index) } });
    await logActivity(user.id, "UNIT_ADDED", "Audit", auditId, unit.name);
  }, "Department added");
}

export async function removeAuditUnit(auditUnitId: string) {
  return run(async () => {
    const user = await assertUser(AUDIT_PLANNERS);
    const au = await db.auditUnit.findUnique({ where: { id: auditUnitId }, include: { orgUnit: true } });
    if (!au) throw new Error("Department slot not found.");
    await loadAudit(au.auditId, ["DRAFT"]);
    await db.auditUnit.delete({ where: { id: auditUnitId } });
    await logActivity(user.id, "UNIT_REMOVED", "Audit", au.auditId, au.orgUnit.name);
  }, "Department removed");
}

const slotSchema = z.object({
  date: dateStr,
  start: timeStr,
  end: timeStr,
  auditorIds: z.array(z.string()),
  auditeeIds: z.array(z.string()),
  rescheduleNote: z.string().trim(),
});

export async function updateSlot(auditUnitId: string, fd: FormData) {
  return run(async () => {
    const user = await assertUser(AUDIT_PLANNERS);
    const data = slotSchema.parse({
      date: text(fd, "date"), start: text(fd, "start"), end: text(fd, "end"),
      auditorIds: all(fd, "auditorIds"), auditeeIds: all(fd, "auditeeIds"), rescheduleNote: text(fd, "rescheduleNote"),
    });
    const au = await db.auditUnit.findUnique({
      where: { id: auditUnitId },
      include: { orgUnit: true, auditors: { select: { id: true } }, auditees: { select: { id: true } } },
    });
    if (!au) throw new Error("Department slot not found.");
    const audit = await loadAudit(au.auditId, EDITABLE);

    const scheduledStart = localDate(data.date, data.start);
    const scheduledEnd = localDate(data.date, data.end);
    if (scheduledEnd <= scheduledStart) throw new Error("End time must be after start time.");

    // AS9100D 9.2.2: auditors must not audit their own work → no auditor from the same top-level group.
    const auditors = await db.user.findMany({ where: { id: { in: data.auditorIds }, role: "AUDITOR", active: true } });
    if (auditors.length !== data.auditorIds.length) throw new Error("Only active internal auditors can be assigned.");
    const group = await topGroupMap();
    const unitGroup = group.get(au.orgUnitId);
    const conflicts = auditors.filter((a) => a.orgUnitId && group.get(a.orgUnitId) === unitGroup);
    if (conflicts.length) throw new Error(`Independence conflict (AS9100D 9.2.2): ${conflicts.map((a) => a.name).join(", ")} belong to the same group as ${au.orgUnit.name}.`);

    const auditeeCount = await db.user.count({ where: { id: { in: data.auditeeIds }, orgUnitId: au.orgUnitId, active: true } });
    if (auditeeCount !== data.auditeeIds.length) throw new Error("Auditees must be members of the audited department.");

    const moved = scheduledStart.getTime() !== au.scheduledStart.getTime() || scheduledEnd.getTime() !== au.scheduledEnd.getTime();
    const reschedule = moved && !!audit.releasedAt;
    if (reschedule && data.rescheduleNote.length < 3) throw new Error("Give a reason for rescheduling a released slot.");

    await db.auditUnit.update({
      where: { id: auditUnitId },
      data: {
        scheduledStart, scheduledEnd,
        auditors: { set: data.auditorIds.map((id) => ({ id })) },
        auditees: { set: data.auditeeIds.map((id) => ({ id })) },
        ...(reschedule && { rescheduleCount: { increment: 1 }, rescheduleNote: data.rescheduleNote }),
      },
    });

    const link = `/audits/${audit.id}`;
    const slot = slotLabel({ scheduledStart, scheduledEnd });
    if (reschedule) {
      await notify([...data.auditorIds, ...data.auditeeIds, au.orgUnit.headId], {
        title: `${audit.code}: ${au.orgUnit.name} rescheduled`,
        body: `New slot ${slot}. Reason: ${data.rescheduleNote}`,
        link, kind: "ACTION",
      });
    } else if (audit.releasedAt) {
      const before = new Set([...au.auditors, ...au.auditees].map((u) => u.id));
      await notify([...data.auditorIds, ...data.auditeeIds].filter((id) => !before.has(id)), {
        title: `${audit.code}: you are assigned to ${au.orgUnit.name}`,
        body: `Audit slot ${slot}.`,
        link, kind: "ACTION",
      });
    }
    await logActivity(user.id, reschedule ? "RESCHEDULED" : "SLOT_UPDATED", "AuditUnit", auditUnitId, `${audit.code} ${au.orgUnit.name}: ${slot}${reschedule ? ` – ${data.rescheduleNote}` : ""}`);
  }, "Slot saved");
}

// ───────────── Checklists (A.x) ─────────────

export async function generateAuditChecklists(auditId: string, regenerate: boolean) {
  return run(async () => {
    const user = await assertUser(AUDIT_PLANNERS);
    const audit = await loadAudit(auditId, ["DRAFT", "SCHEDULED"]);
    if (regenerate) {
      const answered = await db.checklistItem.count({ where: { auditUnit: { auditId }, response: { not: "PENDING" } } });
      if (answered) throw new Error("Checklists cannot be regenerated after responses have been recorded.");
      await db.checklistItem.deleteMany({ where: { auditUnit: { auditId } } });
    }
    const created = await generateChecklists(auditId);
    await logActivity(user.id, regenerate ? "CHECKLISTS_REGENERATED" : "CHECKLISTS_GENERATED", "Audit", auditId, `${audit.code}: ${created} items`);
    return created;
  }, "Checklists generated");
}

// ───────────── Release (A.iii, A.vi) ─────────────

export async function releaseSchedule(auditId: string) {
  return run(async () => {
    const user = await assertUser(AUDIT_PLANNERS);
    const audit = await loadAudit(auditId, ["DRAFT"]);
    const units = await db.auditUnit.findMany({
      where: { auditId },
      orderBy: { scheduledStart: "asc" },
      include: { orgUnit: { select: { name: true, headId: true } }, auditors: { select: { id: true } }, auditees: { select: { id: true } } },
    });
    const problems = [
      !audit.leadAuditorId && "lead auditor not set",
      !units.length && "no departments selected",
      ...units.filter((u) => !u.auditors.length).map((u) => `${u.orgUnit.name} has no auditor`),
      ...units.filter((u) => !u.auditees.length).map((u) => `${u.orgUnit.name} has no auditee`),
    ].filter(Boolean);
    if (problems.length) throw new Error(`Cannot release: ${problems.join("; ")}.`);

    await generateChecklists(auditId);
    await db.audit.update({ where: { id: auditId }, data: { status: "SCHEDULED", releasedAt: new Date() } });

    // One message per person listing their own departments and slots.
    const lines = new Map<string, string[]>();
    const add = (id: string | null, line: string) => id && lines.set(id, [...(lines.get(id) ?? []), line]);
    for (const u of units) {
      const slot = slotLabel(u);
      u.auditors.forEach((a) => add(a.id, `Auditor – ${u.orgUnit.name}, ${slot}`));
      u.auditees.forEach((a) => add(a.id, `Auditee – ${u.orgUnit.name}, ${slot}`));
      add(u.orgUnit.headId, `Head of audited unit – ${u.orgUnit.name}, ${slot}`);
    }
    if (audit.leadAuditorId) add(audit.leadAuditorId, `Lead auditor for ${audit.code}`);
    const link = `/audits/${auditId}`;
    for (const [id, l] of lines) {
      await notify([id], { title: `Audit schedule released: ${audit.code}`, body: `${audit.title} (${fmtDate(audit.startDate)} – ${fmtDate(audit.endDate)}). ${l.join("; ")}.`, link, kind: "ACTION" });
    }
    await notify((await usersWithRole("MR", "MR_TEAM")).filter((id) => !lines.has(id)), {
      title: `Audit schedule released: ${audit.code}`,
      body: `${units.length} departments, ${fmtDate(audit.startDate)} – ${fmtDate(audit.endDate)}.`,
      link, kind: "ACTION",
    });
    await logActivity(user.id, "RELEASED", "Audit", auditId, `${audit.code}: notified ${lines.size} participants`);
  }, "Schedule released and stakeholders notified");
}

// ───────────── Meetings (A.ix, C.viii) ─────────────

const meetingSchema = z.object({ scheduledAt: dateTimeStr, venue: z.string().trim().min(2, "Venue is required"), agenda: z.string().trim() });
const MEETING_LABEL: Record<MeetingType, string> = { OPENING: "Opening meeting", CLOSING: "Closing meeting" };

export async function saveMeeting(auditId: string, type: MeetingType, fd: FormData) {
  return run(async () => {
    const user = await assertUser(AUDIT_PLANNERS);
    const data = meetingSchema.parse({ scheduledAt: text(fd, "scheduledAt"), venue: text(fd, "venue"), agenda: text(fd, "agenda") });
    const audit = await loadAudit(auditId, ["DRAFT", "SCHEDULED", "IN_PROGRESS", "REPORTING"]);
    const scheduledAt = new Date(data.scheduledAt);
    const fields = { scheduledAt, venue: data.venue, agenda: data.agenda || null };
    const existing = await db.meeting.findUnique({ where: { auditId_type: { auditId, type } }, include: { attendance: { select: { userId: true } } } });
    if (existing?.heldAt) throw new Error("This meeting has already been held.");
    const meeting = existing
      ? await db.meeting.update({ where: { id: existing.id }, data: fields })
      : await db.meeting.create({ data: { auditId, type, ...fields } });
    if (existing?.notifiedAt && (existing.scheduledAt.getTime() !== scheduledAt.getTime() || existing.venue !== data.venue)) {
      await notify(existing.attendance.map((a) => a.userId), {
        title: `${audit.code}: ${MEETING_LABEL[type]} changed`,
        body: `Now on ${fmtDateTime(scheduledAt)} at ${data.venue}.`,
        link: `/audits/${auditId}?tab=meetings`, kind: "ACTION",
      });
    }
    await logActivity(user.id, "MEETING_SAVED", "Meeting", meeting.id, `${audit.code} ${MEETING_LABEL[type]}`);
  }, "Meeting saved");
}

export async function sendMeetingNotice(meetingId: string) {
  return run(async () => {
    const user = await assertUser(AUDIT_PLANNERS);
    const meeting = await db.meeting.findUnique({ where: { id: meetingId }, include: { audit: true, attendance: { select: { userId: true } } } });
    if (!meeting) throw new Error("Meeting not found.");
    await loadAudit(meeting.auditId, ["DRAFT", "SCHEDULED", "IN_PROGRESS", "REPORTING"]);
    if (meeting.heldAt) throw new Error("This meeting has already been held.");
    const invitees = await auditStakeholders(meeting.auditId);
    const existing = new Set(meeting.attendance.map((a) => a.userId));
    await db.meetingAttendance.createMany({ data: invitees.filter((id) => !existing.has(id)).map((userId) => ({ meetingId, userId })) });
    await db.meeting.update({ where: { id: meetingId }, data: { notifiedAt: new Date() } });
    await notify(invitees, {
      title: `${meeting.audit.code}: ${MEETING_LABEL[meeting.type]} notice`,
      body: `${fmtDateTime(meeting.scheduledAt)} at ${meeting.venue}.${meeting.agenda ? ` Agenda: ${meeting.agenda}` : ""}`,
      link: `/audits/${meeting.auditId}?tab=meetings`, kind: "ACTION",
    });
    await logActivity(user.id, "MEETING_NOTICE", "Meeting", meetingId, `${meeting.audit.code} ${MEETING_LABEL[meeting.type]}: ${invitees.length} invitees`);
  }, "Meeting notice sent");
}

const attendanceSchema = z.object({ heldAt: dateTimeStr, minutes: z.string().trim().min(3, "Record the minutes"), present: z.array(z.string()) });

export async function recordAttendance(meetingId: string, fd: FormData) {
  return run(async () => {
    const user = await assertUser(AUDIT_PLANNERS);
    const data = attendanceSchema.parse({ heldAt: text(fd, "heldAt"), minutes: text(fd, "minutes"), present: all(fd, "present") });
    const meeting = await db.meeting.findUnique({ where: { id: meetingId }, include: { audit: true } });
    if (!meeting) throw new Error("Meeting not found.");
    await loadAudit(meeting.auditId, ["SCHEDULED", "IN_PROGRESS", "REPORTING"]);
    if (!meeting.notifiedAt) throw new Error("Send the meeting notice before recording attendance.");
    await db.$transaction([
      db.meetingAttendance.updateMany({ where: { meetingId }, data: { present: false } }),
      db.meetingAttendance.updateMany({ where: { meetingId, userId: { in: data.present } }, data: { present: true } }),
      db.meeting.update({ where: { id: meetingId }, data: { heldAt: new Date(data.heldAt), minutes: data.minutes } }),
    ]);
    await logActivity(user.id, "MEETING_HELD", "Meeting", meetingId, `${meeting.audit.code} ${MEETING_LABEL[meeting.type]}: ${data.present.length} present`);
  }, "Attendance and minutes recorded");
}

// ───────────── Status ─────────────

export async function changeAuditStatus(auditId: string, to: "IN_PROGRESS" | "REPORTING" | "CLOSED" | "CANCELLED") {
  return run(async () => {
    const user = await assertUser(AUDIT_PLANNERS);
    const audit = await db.audit.findUnique({ where: { id: auditId }, include: { meetings: true } });
    if (!audit) throw new Error("Audit not found.");
    const from: Record<typeof to, AuditStatus[]> = {
      IN_PROGRESS: ["SCHEDULED"],
      REPORTING: ["IN_PROGRESS"],
      CLOSED: ["REPORTING"],
      CANCELLED: ["DRAFT", "SCHEDULED", "IN_PROGRESS", "REPORTING"],
    };
    if (!from[to].includes(audit.status)) throw new Error(`Cannot move from "${AUDIT_STATUS[audit.status][0]}" to "${AUDIT_STATUS[to][0]}".`);
    const blockers = await statusBlockers(audit.id, to);
    if (blockers.length) throw new Error(blockers.join(" "));

    await db.audit.update({ where: { id: auditId }, data: { status: to } });
    const recipients = to === "REPORTING" || to === "CLOSED" ? await auditStakeholders(auditId) : await auditStakeholders(auditId, false);
    await notify(recipients.filter((id) => id !== user.id), {
      title: `${audit.code} is now ${AUDIT_STATUS[to][0].toLowerCase()}`,
      body: `${audit.title}: status changed from ${AUDIT_STATUS[audit.status][0]} to ${AUDIT_STATUS[to][0]} by ${user.name}.`,
      link: `/audits/${auditId}`, kind: to === "IN_PROGRESS" ? "ACTION" : "INFO",
    });
    await logActivity(user.id, `STATUS_${to}`, "Audit", auditId, `${audit.code}: ${audit.status} → ${to}`);
  }, "Audit status updated");
}
