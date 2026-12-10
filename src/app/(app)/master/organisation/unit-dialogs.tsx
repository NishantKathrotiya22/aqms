"use client";

import { useState, type ReactNode } from "react";
import { ActionForm, SubmitButton, type ActionResult } from "@/components/action-form";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

type Option = { id: string; label: string };
type Action = (fd: FormData) => Promise<ActionResult>;
export type UnitValues = { code: string; name: string; type: string; parentId: string | null; headId: string | null; function: string | null; auditable: boolean };

export function UnitDialog({
  trigger, action, unit, units, heads,
}: { trigger: ReactNode; action: Action; unit?: UnitValues; units: Option[]; heads: Option[] }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{unit ? `Edit ${unit.code}` : "Add organisation unit"}</DialogTitle>
          <DialogDescription>Group → Division → Section hierarchy (SOW B.v).</DialogDescription>
        </DialogHeader>
        <ActionForm action={action} onSuccess={() => setOpen(false)} className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
            <div className="grid gap-2">
              <Label htmlFor="code">Code</Label>
              <Input id="code" name="code" defaultValue={unit?.code} required />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="name">Name</Label>
              <Input id="name" name="name" defaultValue={unit?.name} required />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label>Type</Label>
              <Select name="type" defaultValue={unit?.type ?? "SECTION"}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="GROUP">Group</SelectItem>
                  <SelectItem value="DIVISION">Division</SelectItem>
                  <SelectItem value="SECTION">Section</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label>Parent</Label>
              <Select name="parentId" defaultValue={unit?.parentId ?? "none"}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">— None (top level) —</SelectItem>
                  {units.map((u) => <SelectItem key={u.id} value={u.id}>{u.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid gap-2">
            <Label>Head</Label>
            <Select name="headId" defaultValue={unit?.headId ?? "none"}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">— Not assigned —</SelectItem>
                {heads.map((h) => <SelectItem key={h.id} value={h.id}>{h.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="function">Function</Label>
            <Textarea id="function" name="function" rows={3} defaultValue={unit?.function ?? ""} placeholder="What the unit does — used to suggest applicable clauses" />
          </div>
          <div className="flex items-center gap-2">
            <Switch id="auditable" name="auditable" defaultChecked={unit?.auditable ?? true} />
            <Label htmlFor="auditable">Auditable unit</Label>
          </div>
          <DialogFooter><SubmitButton>Save</SubmitButton></DialogFooter>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}

type ClauseGroup = { number: string; title: string; leaves: { id: string; number: string; title: string }[] };

/** A.vii assistance mapping: checkbox tree of leaf clauses grouped by top-level clause. */
export function ClausesDialog({
  trigger, title, action, groups, selected,
}: { trigger: ReactNode; title: string; action: Action; groups: ClauseGroup[]; selected: string[] }) {
  const [open, setOpen] = useState(false);
  const [checked, setChecked] = useState(() => new Set(selected));
  const toggle = (ids: string[], on: boolean) =>
    setChecked((prev) => {
      const next = new Set(prev);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) setChecked(new Set(selected)); }}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Applicable clauses — {title}</DialogTitle>
          <DialogDescription>{checked.size} clauses selected. The audit checklist for this unit is generated from these.</DialogDescription>
        </DialogHeader>
        <ActionForm action={action} onSuccess={() => setOpen(false)} className="grid gap-4">
          {[...checked].map((id) => <input key={id} type="hidden" name="clauseId" value={id} />)}
          <ScrollArea className="h-[55vh] pr-3">
            <div className="space-y-4">
              {groups.map((g) => {
                const ids = g.leaves.map((l) => l.id);
                const all = ids.every((id) => checked.has(id));
                const some = !all && ids.some((id) => checked.has(id));
                return (
                  <div key={g.number}>
                    <label className="flex items-center gap-2 text-sm font-semibold">
                      <Checkbox checked={all ? true : some ? "indeterminate" : false} onCheckedChange={(v) => toggle(ids, v === true)} />
                      {g.number}. {g.title}
                    </label>
                    <div className="mt-2 grid gap-1.5 pl-6 sm:grid-cols-2">
                      {g.leaves.map((l) => (
                        <label key={l.id} className="flex items-start gap-2 text-sm">
                          <Checkbox className="mt-0.5" checked={checked.has(l.id)} onCheckedChange={(v) => toggle([l.id], v === true)} />
                          <span><span className="font-medium">{l.number}</span> <span className="text-muted-foreground">{l.title}</span></span>
                        </label>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </ScrollArea>
          <DialogFooter><SubmitButton>Save clauses</SubmitButton></DialogFooter>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}
