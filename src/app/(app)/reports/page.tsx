import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { REPORT_VIEWERS } from "@/lib/permissions";

export const metadata = { title: "Reports" };

const REPORTS = [
  ["consolidated", "C.i", "Consolidated audit report", "Objective, scope, team, all observations, NC status and conclusion for one audit."],
  ["department", "C.ii", "Department-wise audit report", "Per department: slot, auditors, auditees, checklist completion and observations."],
  ["clause", "C.iii", "Clause-wise observation report", "Matrix of AS9100D clauses against observation categories for one audit."],
  ["nc-trend", "C.iv", "NC trend report", "NCs per audit, department and clause with recurring-clause detection."],
  ["year-summary", "C.v", "Year-wise audit summary", "Audits, departments, observations and NC closure performance per year."],
  ["deviations", "C.vi", "Deviation report", "All deviations with status, unit, clause and validity."],
  ["approvals", "C.vii", "Top Management approvals register", "Record of special approvals / rejections of deviations by Top Management."],
  ["attendance", "C.viii", "Meeting attendance report", "Opening and closing meeting attendance with attendance percentage."],
] as const;

export default async function ReportsPage() {
  await requireUser(REPORT_VIEWERS);
  return (
    <>
      <PageHeader title="Reports" description="SOW Para C — printable reports with CSV export." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {REPORTS.map(([slug, ref, title, desc]) => (
          <Link key={slug} href={`/reports/${slug}`}>
            <Card className="h-full transition-colors hover:border-primary/40">
              <CardHeader>
                <p className="text-xs font-medium text-muted-foreground">SOW {ref}</p>
                <CardTitle>{title}</CardTitle>
                <CardDescription>{desc}</CardDescription>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}
