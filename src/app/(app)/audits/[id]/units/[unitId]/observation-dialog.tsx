"use client";

import { useRef, useState, type ReactNode } from "react";
import { RepeatIcon } from "lucide-react";
import { ActionForm, SubmitButton, type ActionResult } from "@/components/action-form";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { OBS_CATEGORY } from "@/lib/labels";

export type PriorNc = { code: string; auditCode: string; unitName: string; major: boolean };
type Defaults = { clauseId: string; category: string; statement: string; objectiveEvidence: string | null };

/** Raise / edit an observation. Shows prior NCs on the selected clause when an NC category is chosen (A.xvii). */
export function ObservationDialog({
  trigger, title, action, clauses, prior, defaults,
}: {
  trigger: ReactNode;
  title: string;
  action: (fd: FormData) => Promise<ActionResult>;
  clauses: { id: string; number: string; title: string }[];
  prior: Record<string, PriorNc[]>;
  defaults?: Defaults;
}) {
  const [open, setOpen] = useState(false);
  const [clauseId, setClauseId] = useState(defaults?.clauseId ?? "");
  const [category, setCategory] = useState(defaults?.category ?? "");
  const intent = useRef<HTMLInputElement>(null);
  const history = category.startsWith("NC_") ? prior[clauseId] ?? [] : [];

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>Record the finding against a checklist clause. Submitted observations go to the MR for approval.</DialogDescription>
        </DialogHeader>
        <ActionForm action={action} onSuccess={() => setOpen(false)} className="space-y-4">
          <input ref={intent} type="hidden" name="intent" defaultValue="draft" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel>Clause</FieldLabel>
              <Select name="clauseId" value={clauseId} onValueChange={setClauseId} required>
                <SelectTrigger className="w-full"><SelectValue placeholder="Select clause" /></SelectTrigger>
                <SelectContent>
                  {clauses.map((c) => <SelectItem key={c.id} value={c.id}>{c.number} {c.title}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel>Category</FieldLabel>
              <Select name="category" value={category} onValueChange={setCategory} required>
                <SelectTrigger className="w-full"><SelectValue placeholder="Select category" /></SelectTrigger>
                <SelectContent>
                  {Object.entries(OBS_CATEGORY).map(([k, [label]]) => <SelectItem key={k} value={k}>{label}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
          </div>

          {history.length > 0 && (
            <Alert className="border-amber-200 bg-amber-50 text-amber-900">
              <RepeatIcon />
              <AlertTitle>Recurring clause – {history.length} previous NC{history.length > 1 ? "s" : ""}</AlertTitle>
              <AlertDescription className="text-amber-900">
                <ul className="list-disc pl-4">
                  {history.map((h) => (
                    <li key={h.code}>{h.code} · {h.auditCode} · {h.unitName}{h.major ? " (major)" : ""}</li>
                  ))}
                </ul>
                Consider whether earlier corrective actions were effective (AS9100D 10.2).
              </AlertDescription>
            </Alert>
          )}

          <Field>
            <FieldLabel htmlFor="statement">Statement of finding</FieldLabel>
            <Textarea id="statement" name="statement" rows={3} required minLength={10} defaultValue={defaults?.statement} />
          </Field>
          <Field>
            <FieldLabel htmlFor="objectiveEvidence">Objective evidence</FieldLabel>
            <Textarea id="objectiveEvidence" name="objectiveEvidence" rows={3} defaultValue={defaults?.objectiveEvidence ?? ""} placeholder="Records sampled, document numbers, what was seen" />
          </Field>
          <DialogFooter>
            <SubmitButton variant="outline" onClick={() => { intent.current!.value = "draft"; }}>Save draft</SubmitButton>
            <SubmitButton onClick={() => { intent.current!.value = "submit"; }}>Submit for approval</SubmitButton>
          </DialogFooter>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}
