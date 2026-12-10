import { ActionForm, SubmitButton } from "@/components/action-form";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate, fmtDateTime, toInputDate } from "@/lib/format";
import { MASTER_DATA_EDITORS } from "@/lib/permissions";
import type { FormatType } from "@/generated/prisma/client";
import { saveFormat } from "./actions";

export const metadata = { title: "Formats" };

const TYPE_LABEL: Record<FormatType, string> = {
  CHECKLIST: "Audit checklist (B.ii)",
  NC: "Non-conformance report (B.iii)",
  ION: "Inter Office Note (B.iv)",
  AUDIT_REPORT: "Audit report",
};
const ORDER: FormatType[] = ["CHECKLIST", "NC", "ION", "AUDIT_REPORT"];

export default async function FormatsPage() {
  await requireUser(MASTER_DATA_EDITORS);
  const formats = (await db.formatTemplate.findMany()).sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type));

  return (
    <>
      <PageHeader title="Formats" description="Controlled formats printed on checklists, NC reports, IONs and audit reports (SOW B.ii–B.iv)." />
      <div className="grid gap-6 xl:grid-cols-2">
        {formats.map((f) => (
          <Card key={f.id}>
            <CardHeader>
              <CardTitle>{TYPE_LABEL[f.type]}</CardTitle>
              <CardDescription>Last updated {fmtDateTime(f.updatedAt)}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="rounded-md border p-3 text-xs" aria-label="Printed header preview">
                <div className="flex items-start justify-between gap-4 border-b pb-2">
                  <div>
                    <p className="uppercase tracking-wide text-muted-foreground">{f.header ?? "—"}</p>
                    <p className="mt-1 text-sm font-semibold">{f.title}</p>
                  </div>
                  <table className="shrink-0 border-collapse">
                    <tbody>
                      {[["Doc No.", f.docNo], ["Rev.", f.revision], ["Issue", fmtDate(f.issueDate)]].map(([k, v]) => (
                        <tr key={k}><td className="border px-1.5 py-0.5 text-muted-foreground">{k}</td><td className="border px-1.5 py-0.5">{v}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="pt-2 text-muted-foreground">{f.footer ?? "No footer"}</p>
              </div>

              <ActionForm action={saveFormat.bind(null, f.id)} className="grid gap-3">
                <div className="grid gap-2">
                  <Label htmlFor={`title-${f.id}`}>Title</Label>
                  <Input id={`title-${f.id}`} name="title" defaultValue={f.title} required />
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="grid gap-2">
                    <Label htmlFor={`doc-${f.id}`}>Doc No.</Label>
                    <Input id={`doc-${f.id}`} name="docNo" defaultValue={f.docNo} required />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor={`rev-${f.id}`}>Revision</Label>
                    <Input id={`rev-${f.id}`} name="revision" defaultValue={f.revision} required />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor={`issue-${f.id}`}>Issue date</Label>
                    <Input id={`issue-${f.id}`} name="issueDate" type="date" defaultValue={toInputDate(f.issueDate)} required />
                  </div>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor={`header-${f.id}`}>Header line</Label>
                  <Input id={`header-${f.id}`} name="header" defaultValue={f.header ?? ""} />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor={`footer-${f.id}`}>Footer line</Label>
                  <Input id={`footer-${f.id}`} name="footer" defaultValue={f.footer ?? ""} />
                </div>
                <div><SubmitButton>Save format</SubmitButton></div>
              </ActionForm>
            </CardContent>
          </Card>
        ))}
      </div>
    </>
  );
}
