import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { OBS_CATEGORY } from "@/lib/labels";
import { PrintSheet } from "../../print-kit";
import { loadNcDetail } from "../data";

export const metadata = { title: "Inter Office Note" };

/** B.iv: Inter Office Note communicating the NC to its owner. */
export default async function NcIonPage({ params }: PageProps<"/ncs/[id]/ion">) {
  await requireUser();
  const { id } = await params;
  const [nc, format] = await Promise.all([loadNcDetail(id), db.formatTemplate.findUnique({ where: { type: "ION" } })]);
  if (!nc) notFound();
  const obs = nc.observation;
  const unit = obs.auditUnit;
  const from = obs.approvedBy ?? { name: "Management Representative", designation: null };

  return (
    <PrintSheet format={format} fallbackTitle="Inter Office Note">
      <div className="grid grid-cols-2 gap-y-1">
        <p>Ref: <b>ION/QMS/{nc.code.replace("NC/", "")}</b></p>
        <p className="text-right">Date: {fmtDate(obs.communicatedAt ?? nc.createdAt)}</p>
        <p>From: {from.name}{from.designation ? `, ${from.designation}` : ""}</p>
        <p className="text-right">To: {nc.owner.name}{nc.owner.designation ? `, ${nc.owner.designation}` : ""}</p>
      </div>
      <p className="font-semibold">Sub: Internal audit {unit.audit.code} – Non-conformity {nc.code} ({OBS_CATEGORY[obs.category][0]}) in {unit.orgUnit.name}</p>
      <div className="space-y-3 leading-relaxed">
        <p>During the internal quality audit {unit.audit.code} ({unit.audit.title}) of {unit.orgUnit.name}, the following non-conformity against AS9100D clause {obs.clause.number} ({obs.clause.title}) was observed and approved by the competent authority:</p>
        <blockquote className="border-l-4 border-black pl-3">
          {obs.statement}
          {obs.objectiveEvidence && <span className="mt-1 block">Objective evidence: {obs.objectiveEvidence}</span>}
        </blockquote>
        <p>You are nominated as the owner of this non-conformity. You are requested to carry out a root cause analysis, record the correction and corrective action in AQMS against {nc.code}, and submit them for approval on or before <b>{fmtDate(nc.responseDue)}</b>.</p>
        <p>Overdue responses are escalated automatically to the unit head, the Management Representative and Top Management as per the QMS procedure.</p>
      </div>
      <div className="pt-12 text-right">
        <p className="font-medium">({from.name})</p>
        <p>{from.designation ?? "Management Representative"}</p>
      </div>
      <p className="text-xs">Copy to: {unit.orgUnit.head ? `${unit.orgUnit.head.name}, ${unit.orgUnit.head.designation ?? "Head"}` : "Unit head"}; Lead auditor{unit.audit.leadAuditor ? ` (${unit.audit.leadAuditor.name})` : ""}; QMS file.</p>
    </PrintSheet>
  );
}
