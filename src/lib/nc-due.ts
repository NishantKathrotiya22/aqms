import type { NcStatus, Prisma } from "@/generated/prisma/client";

// Same due-date rule as the escalation job: RCA/CAPA response while open, target date while implementing.
export const overdueWhere = (now: Date): Prisma.NonConformityWhereInput => ({
  OR: [
    { status: { in: ["OPEN", "CAPA_REJECTED"] }, responseDue: { lt: now } },
    { status: "IN_IMPLEMENTATION", actionTargetDate: { lt: now } },
  ],
});

export function currentDue(nc: { status: NcStatus; responseDue: Date; actionTargetDate: Date | null }) {
  if (nc.status === "OPEN" || nc.status === "CAPA_REJECTED" || nc.status === "CAPA_SUBMITTED") return { label: "RCA & CAPA due", date: nc.responseDue };
  if (nc.status === "IN_IMPLEMENTATION") return { label: "Implementation target", date: nc.actionTargetDate };
  return null;
}

export function isOverdue(nc: { status: NcStatus; responseDue: Date; actionTargetDate: Date | null }, now = new Date()) {
  const due = currentDue(nc);
  return nc.status !== "CAPA_SUBMITTED" && !!due?.date && due.date < now;
}
