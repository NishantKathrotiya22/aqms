"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { fmtDate } from "@/lib/format";
import { createAudit } from "../actions";

type ClauseGroup = { number: string; title: string; clauses: { id: string; number: string; title: string }[] };
type Unit = { id: string; code: string; name: string; parent: string };
type Auditor = { id: string; name: string; designation: string | null; unit: string; validUntil: string | null };

const toggle = (set: Set<string>, ids: string[], on: boolean) => {
  const next = new Set(set);
  ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
  return next;
};

export function PlanForm({ groups, units, auditors }: { groups: ClauseGroup[]; units: Unit[]; auditors: Auditor[] }) {
  const router = useRouter();
  const [endDate, setEndDate] = useState("");
  const [clauses, setClauses] = useState(() => new Set(groups.flatMap((g) => g.clauses.map((c) => c.id))));
  const [depts, setDepts] = useState(() => new Set<string>());
  const end = endDate ? new Date(`${endDate}T00:00`) : null;
  const certValid = (a: Auditor) => !!a.validUntil && (!end || new Date(a.validUntil) >= end);

  return (
    <ActionForm
      action={createAudit}
      onSuccess={(r) => r.ok && router.push(`/audits/${(r.data as { id: string }).id}`)}
      className="grid gap-6 lg:grid-cols-3"
    >
      {[...clauses].map((id) => <input key={id} type="hidden" name="clauseIds" value={id} />)}
      {[...depts].map((id) => <input key={id} type="hidden" name="orgUnitIds" value={id} />)}

      <div className="space-y-6 lg:col-span-2">
        <Card>
          <CardHeader><CardTitle>Audit details</CardTitle></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="title">Title</Label>
              <Input id="title" name="title" required placeholder="Internal audit – second half 2027" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="year">Programme year</Label>
              <Input id="year" name="year" type="number" required defaultValue={new Date().getFullYear()} />
            </div>
            <div />
            <div className="space-y-2">
              <Label htmlFor="startDate">Start date</Label>
              <Input id="startDate" name="startDate" type="date" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="endDate">End date</Label>
              <Input id="endDate" name="endDate" type="date" required value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="objective">Objective</Label>
              <Textarea id="objective" name="objective" required rows={2} defaultValue="To verify conformity of the QMS to AS9100D and lab procedures, and its effective implementation." />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="criteria">Audit criteria</Label>
              <Textarea id="criteria" name="criteria" required rows={2} defaultValue="AS9100D:2016, QMS Manual, applicable procedures" />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>Lead auditor</Label>
              <Select name="leadAuditorId" required>
                <SelectTrigger className="w-full"><SelectValue placeholder="Select a certified auditor" /></SelectTrigger>
                <SelectContent>
                  {auditors.map((a) => (
                    <SelectItem key={a.id} value={a.id} disabled={!certValid(a)}>
                      {a.name} · {a.unit}
                      <span className="text-muted-foreground">
                        {certValid(a) ? ` · certified to ${fmtDate(a.validUntil)}` : ` · certification ${a.validUntil ? `expires ${fmtDate(a.validUntil)}` : "missing"} – not eligible`}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">Only auditors whose certification is valid through the audit end date can lead.</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Scope – AS9100D clauses</CardTitle>
            <CardDescription>{clauses.size} clauses selected. Checklists are generated from each department&apos;s applicable clauses within this scope.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {groups.map((g) => {
              const ids = g.clauses.map((c) => c.id);
              const n = ids.filter((id) => clauses.has(id)).length;
              return (
                <div key={g.number} className="space-y-2">
                  <label className="flex items-center gap-2 font-medium">
                    <Checkbox
                      checked={n === ids.length ? true : n ? "indeterminate" : false}
                      onCheckedChange={(v) => setClauses(toggle(clauses, ids, v === true))}
                    />
                    {g.number}. {g.title}
                    <span className="text-xs font-normal text-muted-foreground">({n}/{ids.length})</span>
                  </label>
                  <div className="grid gap-x-4 gap-y-1.5 pl-6 sm:grid-cols-2">
                    {g.clauses.map((c) => (
                      <label key={c.id} className="flex items-start gap-2 text-sm">
                        <Checkbox className="mt-0.5" checked={clauses.has(c.id)} onCheckedChange={(v) => setClauses(toggle(clauses, [c.id], v === true))} />
                        <span><span className="font-medium">{c.number}</span> {c.title}</span>
                      </label>
                    ))}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Departments</CardTitle>
            <CardDescription>{depts.size} selected. Default slots: 09:00–12:00 and 14:00–17:00, spread over the audit days.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <label className="flex items-center gap-2 border-b pb-2 text-sm font-medium">
              <Checkbox
                checked={depts.size === units.length ? true : depts.size ? "indeterminate" : false}
                onCheckedChange={(v) => setDepts(toggle(depts, units.map((u) => u.id), v === true))}
              />
              Select all
            </label>
            {units.map((u) => (
              <label key={u.id} className="flex items-start gap-2 text-sm">
                <Checkbox className="mt-0.5" checked={depts.has(u.id)} onCheckedChange={(v) => setDepts(toggle(depts, [u.id], v === true))} />
                <span>
                  {u.name} <span className="text-muted-foreground">({u.code})</span>
                  <span className="block text-xs text-muted-foreground">{u.parent}</span>
                </span>
              </label>
            ))}
          </CardContent>
        </Card>
        <SubmitButton className="w-full">Create audit plan</SubmitButton>
      </div>
    </ActionForm>
  );
}
