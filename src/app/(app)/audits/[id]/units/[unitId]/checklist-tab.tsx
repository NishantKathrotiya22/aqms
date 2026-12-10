import Link from "next/link";
import type { ReactNode } from "react";
import { CheckCircle2Icon, FileTextIcon, LightbulbIcon, PrinterIcon } from "lucide-react";
import { ActionButton, ActionForm, SubmitButton } from "@/components/action-form";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardAction } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { CHECKLIST_RESPONSE } from "@/lib/labels";
import { fmtBytes, fmtDate } from "@/lib/format";
import { completeUnit, saveChecklistItem } from "./actions";
import type { ChecklistGroup, Unit } from "./data";

const RESPONSES = ["COMPLIANT", "NON_COMPLIANT", "OBSERVATION", "NOT_APPLICABLE"] as const;

export function ChecklistTab({
  unit, groups, clausePath, canRespond, canComplete,
}: { unit: Unit; groups: ChecklistGroup[]; clausePath: (id: string) => string; canRespond: boolean; canComplete: boolean }) {
  const total = unit.checklistItems.length;
  const pending = unit.checklistItems.filter((i) => i.response === "PENDING").length;
  const done = total - pending;

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-wrap items-center gap-4">
          <div className="min-w-60 flex-1 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="font-medium">Checklist progress</span>
              <span className="tabular-nums text-muted-foreground">{done} / {total} answered</span>
            </div>
            <Progress value={total ? (done / total) * 100 : 0} />
          </div>
          <Button variant="outline" asChild>
            <Link href={`/audits/${unit.auditId}/units/${unit.id}/print`}><PrinterIcon /> Print checklist</Link>
          </Button>
          {unit.completedAt ? (
            <span className="flex items-center gap-1 text-sm font-medium text-emerald-700"><CheckCircle2Icon className="size-4" /> Completed {fmtDate(unit.completedAt)}</span>
          ) : (
            canComplete && (
              <ActionButton action={completeUnit.bind(null, unit.id)} disabled={pending > 0} confirm="Mark this department audit complete? Checklist responses will be locked.">
                <CheckCircle2Icon /> Mark department audit complete
              </ActionButton>
            )
          )}
        </CardContent>
      </Card>

      {groups.map(({ clause, items }) => {
        const evidence = unit.evidences.filter((e) => e.clauseId === clause.id);
        return (
          <Card key={clause.id}>
            <CardHeader>
              <CardTitle className="text-base">{clause.number} {clause.title}</CardTitle>
              <CardAction>
                <Sheet>
                  <SheetTrigger asChild>
                    <Button variant="outline" size="sm"><LightbulbIcon /> Assist</Button>
                  </SheetTrigger>
                  <SheetContent className="overflow-y-auto sm:max-w-lg">
                    <SheetHeader>
                      <SheetTitle>{clause.number} {clause.title}</SheetTitle>
                      <SheetDescription>{clausePath(clause.id)}</SheetDescription>
                    </SheetHeader>
                    <div className="space-y-5 px-4 pb-6 text-sm">
                      <AssistBlock title="What the clause requires">{clause.guidance ?? "No guidance recorded."}</AssistBlock>
                      <AssistBlock title="Auditor tips">{clause.auditorTips ?? "—"}</AssistBlock>
                      <div>
                        <p className="mb-1.5 font-medium">Expected evidence</p>
                        <div className="flex flex-wrap gap-1.5">
                          {(clause.expectedEvidence ?? "").split(",").map((k) => k.trim()).filter(Boolean).map((k) => (
                            <span key={k} className="rounded-md border bg-muted px-2 py-0.5 text-xs">{k}</span>
                          ))}
                        </div>
                      </div>
                      <div>
                        <p className="mb-1.5 font-medium">Evidence uploaded by the department ({evidence.length})</p>
                        {evidence.length === 0 ? (
                          <p className="text-muted-foreground">None yet for this clause.</p>
                        ) : (
                          <ul className="space-y-1.5">
                            {evidence.map((e) => (
                              <li key={e.id} className="flex items-start gap-2">
                                <FileTextIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                                <span>
                                  <a href={`/api/evidence/${e.id}`} target="_blank" rel="noreferrer" className="font-medium text-primary hover:underline">{e.fileName}</a>
                                  <span className="block text-xs text-muted-foreground">{e.description} · {fmtBytes(e.size)}</span>
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  </SheetContent>
                </Sheet>
              </CardAction>
            </CardHeader>
            <CardContent className="divide-y">
              {items.map((it, n) => (
                <div key={it.id} className="grid gap-2 py-3 first:pt-0 last:pb-0 lg:grid-cols-[1fr_auto] lg:items-center">
                  <p className="text-sm"><span className="mr-1 text-muted-foreground">{n + 1}.</span>{it.question}</p>
                  {canRespond ? (
                    <ActionForm action={saveChecklistItem.bind(null, it.id)} className="flex flex-wrap items-center gap-2">
                      <Select name="response" defaultValue={it.response === "PENDING" ? undefined : it.response}>
                        <SelectTrigger className="w-40"><SelectValue placeholder="Response" /></SelectTrigger>
                        <SelectContent>
                          {RESPONSES.map((r) => <SelectItem key={r} value={r}>{CHECKLIST_RESPONSE[r][0]}</SelectItem>)}
                        </SelectContent>
                      </Select>
                      <Input name="remarks" defaultValue={it.remarks ?? ""} placeholder="Remarks" className="w-56" />
                      <SubmitButton size="sm" variant="secondary">Save</SubmitButton>
                    </ActionForm>
                  ) : (
                    <div className="flex items-center gap-2 text-sm">
                      <StatusBadge value={CHECKLIST_RESPONSE[it.response]} />
                      {it.remarks && <span className="text-muted-foreground">{it.remarks}</span>}
                    </div>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

function AssistBlock({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1 font-medium">{title}</p>
      <p className="whitespace-pre-line text-muted-foreground">{children}</p>
    </div>
  );
}
