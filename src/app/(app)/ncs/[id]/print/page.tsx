import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { NC_STATUS, OBS_CATEGORY } from "@/lib/labels";
import { PrintFields, PrintSheet } from "../../print-kit";
import type { RcaData } from "../rca-form";
import { loadNcDetail } from "../data";

export const metadata = { title: "NC report" };

export default async function NcPrintPage({ params }: PageProps<"/ncs/[id]/print">) {
  await requireUser();
  const { id } = await params;
  const [nc, format] = await Promise.all([loadNcDetail(id), db.formatTemplate.findUnique({ where: { type: "NC" } })]);
  if (!nc) notFound();
  const obs = nc.observation;
  const unit = obs.auditUnit;
  const rca = nc.rcaData as RcaData;
  const rcaText =
    nc.rcaMethod === "FIVE_WHY"
      ? (rca?.whys ?? []).map((w, i) => `Why ${i + 1}: ${w}`).join("\n")
      : nc.rcaMethod === "FISHBONE"
        ? Object.entries(rca?.categories ?? {}).filter(([, c]) => c?.length).map(([k, c]) => `${k}: ${c!.join("; ")}`).join("\n")
        : "—";

  return (
    <PrintSheet format={format} fallbackTitle="Non-Conformance Report">
      <PrintFields
        rows={[
          ["NC No.", `${nc.code}  (status: ${NC_STATUS[nc.status][0]})`],
          ["Audit", `${unit.audit.code} – ${unit.audit.title}`],
          ["Department", `${unit.orgUnit.name} (${unit.orgUnit.code})`],
          ["AS9100D clause", `${obs.clause.number} ${obs.clause.title}`],
          ["Category", OBS_CATEGORY[obs.category][0]],
          ["Statement of non-conformity", obs.statement],
          ["Objective evidence", obs.objectiveEvidence ?? "—"],
          ["Raised by (auditor)", `${obs.raisedBy.name}, ${fmtDate(obs.createdAt)}`],
          ["Approved by", obs.approvedBy ? `${obs.approvedBy.name}, ${fmtDate(obs.approvedAt)}` : "—"],
          ["NC owner / response due", `${nc.owner.name} / ${fmtDate(nc.responseDue)}`],
        ]}
      />
      <p className="font-semibold">Part B – Root cause and corrective action (by auditee)</p>
      <PrintFields
        rows={[
          [`RCA method${nc.rcaMethod ? ` (${nc.rcaMethod === "FIVE_WHY" ? "5-Why" : "Fishbone"})` : ""}`, rcaText],
          ["Root cause", nc.rootCause ?? "—"],
          ["Correction", nc.correction ?? "—"],
          ["Corrective action", nc.correctiveAction ?? "—"],
          ["Target date", fmtDate(nc.actionTargetDate)],
          ["Submitted", fmtDate(nc.submittedAt)],
        ]}
      />
      <p className="font-semibold">Part C – Approval, implementation and verification</p>
      <PrintFields
        rows={[
          ["CAPA approved by", nc.capaApprovedBy ? `${nc.capaApprovedBy.name}, ${fmtDate(nc.capaApprovedAt)}${nc.capaRemarks ? ` – ${nc.capaRemarks}` : ""}` : "—"],
          ["Implementation", nc.implementationNote ? `${nc.implementationNote} (${fmtDate(nc.implementedAt)})` : "—"],
          ["Effectiveness verification", nc.verifiedBy ? `${nc.effective ? "Effective" : "Not effective"} – ${nc.verificationRemarks ?? ""} (${nc.verifiedBy.name})` : "—"],
          ["Closed on", fmtDate(nc.closedAt)],
        ]}
      />
      <div className="grid grid-cols-3 gap-8 pt-10 text-xs">
        <p className="border-t border-black pt-1">Auditor</p>
        <p className="border-t border-black pt-1">Auditee / NC owner</p>
        <p className="border-t border-black pt-1">Management Representative</p>
      </div>
    </PrintSheet>
  );
}
