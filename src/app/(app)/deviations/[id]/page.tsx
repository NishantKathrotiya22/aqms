import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { DEVIATION_STATUS } from "@/lib/labels";
import { DEVIATION_APPROVERS, can } from "@/lib/permissions";
import { Facts } from "../../reports/report-shell";
import { decideDeviation } from "../actions";
import { DEVIATION_VIEWERS } from "../access";
import { DecideForm } from "./decide-form";

export const metadata = { title: "Deviation" };

export default async function DeviationPage({ params }: PageProps<"/deviations/[id]">) {
  const user = await requireUser(DEVIATION_VIEWERS);
  const { id } = await params;
  const d = await db.deviation.findUnique({
    where: { id },
    include: {
      orgUnit: { select: { code: true, name: true } },
      clause: { select: { number: true, title: true } },
      requestedBy: { select: { name: true, designation: true } },
      decidedBy: { select: { name: true, designation: true } },
    },
  });
  if (!d) notFound();

  return (
    <>
      <Button variant="ghost" size="sm" asChild className="mb-2">
        <Link href="/deviations"><ArrowLeftIcon /> Deviations</Link>
      </Button>
      <PageHeader title={<span className="flex flex-wrap items-center gap-3">{d.code} <StatusBadge value={DEVIATION_STATUS[d.status]} /></span>} description={d.title} />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Request</CardTitle></CardHeader>
          <CardContent>
            <Facts
              items={[
                ["Unit", `${d.orgUnit.name} (${d.orgUnit.code})`],
                ["Clause", d.clause ? `${d.clause.number} ${d.clause.title}` : "Not clause specific"],
                ["Validity", `${fmtDate(d.validFrom)} – ${fmtDate(d.validUntil)}`],
                ["Requested by", `${d.requestedBy.name}${d.requestedBy.designation ? `, ${d.requestedBy.designation}` : ""} on ${fmtDateTime(d.createdAt)}`],
                ["Description", <p key="d" className="whitespace-pre-line">{d.description}</p>],
                ["Justification", <p key="j" className="whitespace-pre-line">{d.justification}</p>],
                ["Risk assessment", <p key="r" className="whitespace-pre-line">{d.riskAssessment ?? "—"}</p>],
              ]}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Top Management decision</CardTitle>
            <CardDescription>Special approval per SOW C.vii.</CardDescription>
          </CardHeader>
          <CardContent>
            {d.status !== "PENDING" ? (
              <Facts
                items={[
                  ["Decision", <StatusBadge key="s" value={DEVIATION_STATUS[d.status]} />],
                  ["Decided by", d.decidedBy?.name ?? "—"],
                  ["Decided on", fmtDateTime(d.decidedAt)],
                  ["Remarks", d.decisionRemarks ?? "—"],
                ]}
              />
            ) : can(user.role, DEVIATION_APPROVERS) ? (
              <DecideForm action={decideDeviation.bind(null, d.id)} />
            ) : (
              <p className="text-sm text-muted-foreground">Awaiting decision by Top Management.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
