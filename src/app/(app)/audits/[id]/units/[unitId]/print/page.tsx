import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate, fmtDateTime, fmtTime } from "@/lib/format";
import { CHECKLIST_RESPONSE } from "@/lib/labels";
import { PrintFields, PrintSheet } from "@/app/(app)/ncs/print-kit";
import { groupByClause, loadUnit } from "../data";

export const metadata = { title: "Audit checklist" };

export default async function ChecklistPrintPage({ params }: PageProps<"/audits/[id]/units/[unitId]/print">) {
  await requireUser();
  const { id, unitId } = await params;
  const [unit, format] = await Promise.all([loadUnit(unitId), db.formatTemplate.findUnique({ where: { type: "CHECKLIST" } })]);
  if (!unit || unit.auditId !== id) notFound();

  return (
    <PrintSheet format={format} fallbackTitle="Internal Audit Checklist">
      <PrintFields
        rows={[
          ["Audit", `${unit.audit.code} – ${unit.audit.title}`],
          ["Department", `${unit.orgUnit.name} (${unit.orgUnit.code})`],
          ["Date / time", `${fmtDateTime(unit.scheduledStart)} – ${fmtTime(unit.scheduledEnd)}`],
          ["Auditors", unit.auditors.map((a) => a.name).join(", ")],
          ["Auditees", unit.auditees.map((a) => a.name).join(", ")],
        ]}
      />
      <table className="w-full border-collapse border border-black text-xs">
        <thead>
          <tr className="bg-neutral-100">
            <th className="w-8 border border-black p-1">#</th>
            <th className="w-16 border border-black p-1">Clause</th>
            <th className="border border-black p-1 text-left">Checklist question</th>
            <th className="w-24 border border-black p-1">Response</th>
            <th className="w-48 border border-black p-1 text-left">Remarks / evidence seen</th>
          </tr>
        </thead>
        <tbody>
          {groupByClause(unit.checklistItems).flatMap((g) =>
            g.items.map((it, n) => (
              <tr key={it.id} className="break-inside-avoid">
                <td className="border border-black p-1 text-center">{it.sortOrder + 1}</td>
                {n === 0 && <td className="border border-black p-1 text-center align-top" rowSpan={g.items.length}>{g.clause.number}</td>}
                <td className="border border-black p-1">{it.question}</td>
                <td className="border border-black p-1 text-center">{it.response === "PENDING" ? "" : CHECKLIST_RESPONSE[it.response][0]}</td>
                <td className="border border-black p-1">{it.remarks}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
      <div className="grid grid-cols-2 gap-8 pt-10 text-xs">
        <p className="border-t border-black pt-1">Auditor signature &amp; date</p>
        <p className="border-t border-black pt-1">Auditee signature &amp; date {unit.completedAt && `(completed ${fmtDate(unit.completedAt)})`}</p>
      </div>
    </PrintSheet>
  );
}
