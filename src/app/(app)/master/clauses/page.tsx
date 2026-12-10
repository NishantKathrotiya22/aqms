import Link from "next/link";
import { ArrowDownIcon, ArrowUpIcon, EyeIcon, EyeOffIcon } from "lucide-react";
import { ActionButton, ActionForm, SubmitButton } from "@/components/action-form";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { OBS_CATEGORY } from "@/lib/labels";
import { MASTER_DATA_EDITORS } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import type { ObservationCategory } from "@/generated/prisma/client";
import { addChildClause, addQuestion, moveQuestion, saveClause, saveQuestion, toggleQuestion } from "./actions";

export const metadata = { title: "Clauses & checklist" };

// B.ix observation categories (fixed by the audit procedure).
const CATEGORY_TEXT: Record<ObservationCategory, string> = {
  NC_MAJOR: "Absence or total breakdown of a required process, or a lapse that could result in nonconforming product reaching the customer.",
  NC_MINOR: "Isolated or single lapse in meeting a requirement that does not indicate a systemic failure.",
  OFI: "Requirement is met, but the process could be made more effective or efficient.",
  CONFORMANCE: "Requirement met with objective evidence; good practice noted.",
};

export default async function ClausesMasterPage({ searchParams }: PageProps<"/master/clauses">) {
  await requireUser(MASTER_DATA_EDITORS);
  const { clause: selectedId } = await searchParams;
  const clauses = await db.clause.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, number: true, title: true, level: true, _count: { select: { questions: true } } } });
  const id = typeof selectedId === "string" ? selectedId : clauses[0]?.id;
  const clause = id
    ? await db.clause.findUnique({ where: { id }, include: { parent: { select: { number: true } }, questions: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }, _count: { select: { children: true } } } })
    : null;

  return (
    <>
      <PageHeader title="Clauses & checklist" description="AS9100D clause hierarchy, auditor guidance and checklist question bank (SOW B.i, B.ii, B.ix)." />
      <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
        <Card className="self-start">
          <CardHeader>
            <CardTitle>Clause hierarchy</CardTitle>
            <CardDescription>{clauses.length} clauses</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="max-h-[70vh] overflow-y-auto pr-1">
              <nav className="space-y-0.5 text-sm">
                {clauses.map((c) => (
                  <Link
                    key={c.id}
                    href={`?clause=${c.id}`}
                    scroll={false}
                    className={cn("flex gap-2 rounded px-2 py-1 hover:bg-accent", c.id === clause?.id && "bg-accent font-medium", c.level === 1 && "font-semibold")}
                    style={{ paddingLeft: `${(c.level - 1) * 0.9 + 0.5}rem` }}
                  >
                    <span className="shrink-0">{c.number}</span>
                    <span className="truncate text-muted-foreground">{c.title}</span>
                    {c._count.questions > 0 && <span className="ml-auto shrink-0 text-xs text-muted-foreground tabular-nums">{c._count.questions}</span>}
                  </Link>
                ))}
              </nav>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-6">
          {clause && (
            <div key={clause.id} className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>Clause {clause.number}</CardTitle>
                  <CardDescription>Level {clause.level}{clause.parent && ` · under ${clause.parent.number}`} · {clause._count.children} sub-clause(s)</CardDescription>
                </CardHeader>
                <CardContent>
                  <ActionForm action={saveClause.bind(null, clause.id)} className="grid gap-4">
                    <div className="grid gap-2">
                      <Label htmlFor="title">Title</Label>
                      <Input id="title" name="title" defaultValue={clause.title} required />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="guidance">Guidance (requirement summary)</Label>
                      <Textarea id="guidance" name="guidance" rows={3} defaultValue={clause.guidance ?? ""} />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="auditorTips">Auditor tips</Label>
                      <Textarea id="auditorTips" name="auditorTips" rows={2} defaultValue={clause.auditorTips ?? ""} />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="expectedEvidence">Expected evidence keywords</Label>
                      <Input id="expectedEvidence" name="expectedEvidence" defaultValue={clause.expectedEvidence ?? ""} placeholder="comma separated, used by the evidence gap check" />
                    </div>
                    <div><SubmitButton>Save clause</SubmitButton></div>
                  </ActionForm>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Checklist questions</CardTitle>
                  <CardDescription>Questions copied into the audit checklist for units where this clause applies.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {clause.questions.length === 0 && <p className="text-sm text-muted-foreground">No questions yet.</p>}
                  {clause.questions.map((q, i) => (
                    <div key={q.id} className={cn("flex items-start gap-2", !q.active && "opacity-60")}>
                      <ActionForm action={saveQuestion.bind(null, q.id)} className="flex flex-1 items-start gap-2">
                        <Textarea name="question" defaultValue={q.question} rows={2} className="min-h-0" aria-label={`Question ${i + 1}`} />
                        <SubmitButton variant="outline" size="sm">Save</SubmitButton>
                      </ActionForm>
                      <ActionButton action={moveQuestion.bind(null, q.id, -1)} variant="ghost" size="icon" disabled={i === 0} aria-label="Move up"><ArrowUpIcon /></ActionButton>
                      <ActionButton action={moveQuestion.bind(null, q.id, 1)} variant="ghost" size="icon" disabled={i === clause.questions.length - 1} aria-label="Move down"><ArrowDownIcon /></ActionButton>
                      <ActionButton action={toggleQuestion.bind(null, q.id)} variant="ghost" size="icon" aria-label={q.active ? "Deactivate" : "Activate"} title={q.active ? "Deactivate" : "Activate"}>
                        {q.active ? <EyeOffIcon /> : <EyeIcon />}
                      </ActionButton>
                    </div>
                  ))}
                  <ActionForm action={addQuestion.bind(null, clause.id)} resetOnSuccess className="flex items-start gap-2 border-t pt-4">
                    <Textarea name="question" rows={2} placeholder="New checklist question" required aria-label="New question" />
                    <SubmitButton size="sm">Add</SubmitButton>
                  </ActionForm>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Add sub-clause</CardTitle>
                  <CardDescription>Creates a child of {clause.number}.</CardDescription>
                </CardHeader>
                <CardContent>
                  <ActionForm action={addChildClause.bind(null, clause.id)} resetOnSuccess className="flex flex-wrap items-end gap-2">
                    <div className="grid gap-2">
                      <Label htmlFor="child-number">Number</Label>
                      <Input id="child-number" name="number" placeholder={`${clause.number}.${clause._count.children + 1}`} className="w-32" required />
                    </div>
                    <div className="grid flex-1 gap-2">
                      <Label htmlFor="child-title">Title</Label>
                      <Input id="child-title" name="title" required />
                    </div>
                    <SubmitButton>Add sub-clause</SubmitButton>
                  </ActionForm>
                </CardContent>
              </Card>
            </div>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Observation categories</CardTitle>
              <CardDescription>Reference (SOW B.ix) — read only.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {(Object.keys(CATEGORY_TEXT) as ObservationCategory[]).map((c) => (
                <div key={c} className="flex flex-wrap items-start gap-3 text-sm">
                  <StatusBadge value={OBS_CATEGORY[c]} className="mt-0.5" />
                  <p className="flex-1">{CATEGORY_TEXT[c]}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
