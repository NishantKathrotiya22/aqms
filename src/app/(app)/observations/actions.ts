"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { assertUser } from "@/lib/auth";
import { NC_ASSIGNERS, OBSERVATION_APPROVERS } from "@/lib/permissions";
import { OBS_CATEGORY } from "@/lib/labels";
import { fmtDate } from "@/lib/format";
import { run } from "@/server/action";
import { notify, usersWithRole, logActivity } from "@/server/notify";
import { nextNcCode } from "@/server/codes";

const loadObs = (id: string) =>
  db.observation.findUnique({
    where: { id },
    include: {
      clause: { select: { number: true } },
      auditUnit: { select: { id: true, auditId: true, orgUnitId: true, audit: { select: { code: true, year: true } }, orgUnit: { select: { name: true, headId: true } }, auditees: { select: { id: true } } } },
    },
  });

const unitLink = (o: NonNullable<Awaited<ReturnType<typeof loadObs>>>) => `/audits/${o.auditUnit.auditId}/units/${o.auditUnit.id}?tab=observations`;

/** A.xiii: the MR (named competent authority) approves a submitted observation. */
export async function approveObservation(id: string) {
  return run(async () => {
    const user = await assertUser(OBSERVATION_APPROVERS);
    const obs = await loadObs(id);
    if (!obs) throw new Error("Observation not found");
    if (obs.status !== "SUBMITTED") throw new Error("Only submitted observations can be approved.");
    await db.observation.update({ where: { id }, data: { status: "APPROVED", approvedById: user.id, approvedAt: new Date(), rejectionReason: null } });
    await notify([obs.raisedById], { title: `${obs.code} approved`, body: `Your observation on clause ${obs.clause.number} was approved by ${user.name}.`, link: unitLink(obs) });
    await notify(await usersWithRole("MR_TEAM"), {
      kind: "ACTION",
      title: `${obs.code} ready to communicate`,
      body: `${obs.auditUnit.audit.code} · ${obs.auditUnit.orgUnit.name}: approved ${OBS_CATEGORY[obs.category][0]} awaiting communication to the department.`,
      link: "/observations",
    });
    await logActivity(user.id, "OBSERVATION_APPROVED", "Observation", id, obs.code);
  }, "Observation approved");
}

export async function returnObservation(id: string, fd: FormData) {
  return run(async () => {
    const user = await assertUser(OBSERVATION_APPROVERS);
    const reason = z.string().trim().min(5, "Give a reason (at least 5 characters)").max(1000).parse(fd.get("reason"));
    const obs = await loadObs(id);
    if (!obs) throw new Error("Observation not found");
    if (obs.status !== "SUBMITTED") throw new Error("Only submitted observations can be returned.");
    await db.observation.update({ where: { id }, data: { status: "REJECTED", rejectionReason: reason } });
    await notify([obs.raisedById], { kind: "ACTION", title: `${obs.code} returned for revision`, body: reason, link: unitLink(obs) });
    await logActivity(user.id, "OBSERVATION_RETURNED", "Observation", id, reason);
  }, "Returned to auditor");
}

/** Users who may own an NC for this observation's department: unit head, unit members, slot auditees. */
async function ncOwnerIds(orgUnitId: string, auditUnitId: string) {
  const users = await db.user.findMany({
    where: { active: true, OR: [{ orgUnitId }, { headOf: { some: { id: orgUnitId } } }, { auditeeOf: { some: { id: auditUnitId } } }] },
    select: { id: true },
  });
  return new Set(users.map((u) => u.id));
}

/** A.xiv / A.xvi: communicate an approved observation; NC categories create the NC with owner and due date. */
export async function communicateObservation(id: string, fd: FormData) {
  return run(async () => {
    const user = await assertUser(NC_ASSIGNERS);
    const obs = await loadObs(id);
    if (!obs) throw new Error("Observation not found");
    if (obs.status !== "APPROVED") throw new Error("Only approved observations can be communicated.");
    const unit = obs.auditUnit;
    const dept = [unit.orgUnit.headId, ...unit.auditees.map((a) => a.id)];
    const now = new Date();

    if (obs.category === "NC_MAJOR" || obs.category === "NC_MINOR") {
      const today = new Date(now.toDateString());
      const data = z
        .object({ ownerId: z.string().min(1, "Select the NC owner"), responseDue: z.coerce.date().min(today, "Response due date cannot be in the past") })
        .parse({ ownerId: fd.get("ownerId"), responseDue: fd.get("responseDue") });
      if (!(await ncOwnerIds(unit.orgUnitId, unit.id)).has(data.ownerId)) throw new Error("NC owner must belong to the audited department.");
      const code = await nextNcCode(unit.audit.year);
      const [, nc] = await db.$transaction([
        db.observation.update({ where: { id }, data: { status: "COMMUNICATED", communicatedAt: now } }),
        db.nonConformity.create({ data: { code, observationId: id, ownerId: data.ownerId, responseDue: data.responseDue } }),
      ]);
      const link = `/ncs/${nc.id}`;
      await notify([data.ownerId, ...dept], {
        kind: "ACTION",
        title: `${code} raised – ${unit.orgUnit.name}`,
        body: `${OBS_CATEGORY[obs.category][0]} on clause ${obs.clause.number}. Submit root cause analysis and corrective action by ${fmtDate(data.responseDue)}.`,
        link,
      });
      await notify(await usersWithRole("MR", "MR_TEAM"), {
        title: `NC assigned: ${code}`,
        body: `${unit.orgUnit.name}, clause ${obs.clause.number}. Owner assigned by ${user.name}; response due ${fmtDate(data.responseDue)}.`,
        link,
      });
      await logActivity(user.id, "NC_RAISED", "NonConformity", nc.id, `${code} from ${obs.code}`);
    } else {
      await db.observation.update({ where: { id }, data: { status: "COMMUNICATED", communicatedAt: now } });
      await notify(dept, {
        title: `${OBS_CATEGORY[obs.category][0]} communicated – ${unit.audit.code}`,
        body: `Clause ${obs.clause.number}: ${obs.statement}`,
        link: unitLink(obs),
      });
    }
    await logActivity(user.id, "OBSERVATION_COMMUNICATED", "Observation", id, obs.code);
  }, "Communicated to the department");
}
