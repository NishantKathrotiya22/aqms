import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { CHECKLIST_RESPONSE, DEVIATION_STATUS, NC_STATUS, OBS_CATEGORY, OBS_STATUS, ROLE_LABEL } from "@/lib/labels";
import { REPORT_VIEWERS, can } from "@/lib/permissions";
import type { ChecklistResponse } from "@/generated/prisma/client";
import { csvResponse, type Cell } from "@/app/(app)/reports/csv";
import {
  CATEGORIES, clauseMatrix, countBy, loadAudit, loadDeviations, meetingAttendance, ncTrend, observationsOf, parseStatus, parseYear, pct, yearSummary,
} from "@/app/(app)/reports/data";

const AUDIT_REPORTS = ["consolidated", "department", "clause", "attendance"];

/** CSV export of each report page (same loaders, same filters). */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/reports/[report]">) {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  if (!can(user.role, REPORT_VIEWERS)) return new Response("Forbidden", { status: 403 });
  const { report } = await ctx.params;
  const q = req.nextUrl.searchParams;

  if (AUDIT_REPORTS.includes(report)) {
    const audit = await loadAudit(q.get("audit") ?? undefined);
    if (!audit) return new Response("Audit not found", { status: 404 });
    const name = `${report}-${audit.code.replace(/\//g, "-")}`;
    const obs = observationsOf(audit);
    switch (report) {
      case "consolidated":
        return csvResponse(name, [
          ["Audit", "Observation", "Department", "Clause", "Clause title", "Category", "Statement", "Observation status", "NC", "NC status"],
          ...obs.map((o): Cell[] => [audit.code, o.code, o.unit.name, o.clause.number, o.clause.title, OBS_CATEGORY[o.category][0], o.statement, OBS_STATUS[o.status][0], o.nc?.code, o.nc && NC_STATUS[o.nc.status][0]]),
        ]);
      case "department": {
        const resp: ChecklistResponse[] = ["COMPLIANT", "NON_COMPLIANT", "OBSERVATION", "NOT_APPLICABLE", "PENDING"];
        return csvResponse(name, [
          ["Department", "Code", "Slot start", "Slot end", "Completed", "Auditors", "Auditees", "Checklist items", ...resp.map((r) => CHECKLIST_RESPONSE[r][0]), "Completion %", ...CATEGORIES.map((c) => OBS_CATEGORY[c][0])],
          ...audit.units.map((u): Cell[] => {
            const r = countBy(u.checklistItems, (c) => c.response);
            const c = countBy(u.observations, (o) => o.category);
            const total = u.checklistItems.length;
            return [
              u.orgUnit.name, u.orgUnit.code, u.scheduledStart.toISOString(), u.scheduledEnd.toISOString(), u.completedAt?.toISOString(),
              u.auditors.map((a) => a.name).join("; "), u.auditees.map((a) => a.name).join("; "), total,
              ...resp.map((x) => r[x] ?? 0), pct(total - (r.PENDING ?? 0), total), ...CATEGORIES.map((x) => c[x] ?? 0),
            ];
          }),
        ]);
      }
      case "clause":
        return csvResponse(name, [
          ["Clause", "Title", ...CATEGORIES.map((c) => OBS_CATEGORY[c][0]), "Total"],
          ...clauseMatrix(audit).map((r): Cell[] => [r.number, r.title, ...CATEGORIES.map((c) => r.counts[c] ?? 0), r.total]),
        ]);
      default:
        return csvResponse(name, [
          ["Meeting", "Scheduled", "Venue", "Name", "Designation", "Role", "Unit", "Present", "Meeting attendance %"],
          ...meetingAttendance(audit).flatMap((m) =>
            m.attendance.map((a): Cell[] => [m.type, m.scheduledAt.toISOString(), m.venue, a.user.name, a.user.designation, ROLE_LABEL[a.user.role], a.user.orgUnit?.name, m.heldAt ? (a.present ? "Yes" : "No") : "Not held", m.heldAt ? m.percent : ""])
          ),
        ]);
    }
  }

  switch (report) {
    case "nc-trend": {
      const year = parseYear(q.get("year") ?? undefined);
      const t = await ncTrend(year);
      return csvResponse(`nc-trend-${year ?? "all"}`, [
        ["Clause", "Title", "NCs", "Major", "Audits", "Departments", "Recurring"],
        ...t.recurrence.map((r): Cell[] => [r.clauseNumber, r.clauseTitle, r.total, r.major, r.audits.join("; "), r.units.join("; "), r.recurring ? "Yes" : "No"]),
      ]);
    }
    case "year-summary":
      return csvResponse("year-summary", [
        ["Year", "Audits", "Departments audited", ...CATEGORIES.map((c) => OBS_CATEGORY[c][0]), "NCs raised", "NCs closed", "NCs open", "Avg closure days"],
        ...(await yearSummary()).map((r): Cell[] => [r.year, r.audits, r.departments, ...CATEGORIES.map((c) => r[c]), r.ncRaised, r.ncClosed, r.ncOpen, r.avgClosureDays]),
      ]);
    case "deviations":
    case "approvals": {
      const rows = await loadDeviations(
        report === "approvals" ? { decided: true } : { status: parseStatus(q.get("status") ?? undefined), year: parseYear(q.get("year") ?? undefined) }
      );
      return csvResponse(report, [
        ["Dev. No.", "Subject", "Unit", "Clause", "Valid from", "Valid until", "Requested by", "Requested on", "Status", "Decided by", "Decided on", "Remarks", "Justification", "Risk assessment"],
        ...rows.map((d): Cell[] => [
          d.code, d.title, d.orgUnit.name, d.clause?.number, d.validFrom, d.validUntil, d.requestedBy.name, d.createdAt, DEVIATION_STATUS[d.status][0],
          d.decidedBy?.name, d.decidedAt, d.decisionRemarks, d.justification, d.riskAssessment,
        ]),
      ]);
    }
  }
  return new Response("Unknown report", { status: 404 });
}
