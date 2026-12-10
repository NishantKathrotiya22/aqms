"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export type AuditorOption = { id: string; name: string; unit: string; conflict: boolean; certExpired: boolean };
type Person = { id: string; name: string; designation: string | null };

export function SlotFields({
  date, start, end, released, auditors, selectedAuditors, auditees, selectedAuditees,
}: {
  date: string; start: string; end: string; released: boolean;
  auditors: AuditorOption[]; selectedAuditors: string[]; auditees: Person[]; selectedAuditees: string[];
}) {
  const [q, setQ] = useState("");
  const match = (a: AuditorOption) => !q || `${a.name} ${a.unit}`.toLowerCase().includes(q.toLowerCase());

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-2">
          <Label htmlFor="date">Date</Label>
          <Input id="date" name="date" type="date" required defaultValue={date} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="start">From</Label>
          <Input id="start" name="start" type="time" required defaultValue={start} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="end">To</Label>
          <Input id="end" name="end" type="time" required defaultValue={end} />
        </div>
      </div>
      {released && (
        <div className="space-y-2">
          <Label htmlFor="rescheduleNote">Reason for rescheduling</Label>
          <Textarea id="rescheduleNote" name="rescheduleNote" rows={2} placeholder="Required if the date or time changes – sent to auditors, auditees and the unit head." />
        </div>
      )}

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <Label>Auditors</Label>
          <Input className="h-8 max-w-56" placeholder="Search auditors…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <p className="text-xs text-muted-foreground">Auditors from the same group as this department are blocked (AS9100D 9.2.2 – objectivity and impartiality).</p>
        <div className="max-h-56 space-y-1.5 overflow-y-auto rounded-md border p-2">
          {auditors.map((a) => (
            <label key={a.id} className={`flex items-center gap-2 text-sm ${match(a) ? "" : "hidden"} ${a.conflict ? "text-muted-foreground" : ""}`}>
              <Checkbox name="auditorIds" value={a.id} defaultChecked={selectedAuditors.includes(a.id)} disabled={a.conflict} />
              <span>{a.name} <span className="text-muted-foreground">· {a.unit}</span></span>
              {a.conflict && <Badge variant="destructive">Same group – not independent</Badge>}
              {a.certExpired && <Badge variant="outline">Certification expired</Badge>}
            </label>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <Label>Auditees (members of the department)</Label>
        <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-md border p-2">
          {auditees.length === 0 && <p className="text-sm text-muted-foreground">No members recorded for this department.</p>}
          {auditees.map((p) => (
            <label key={p.id} className="flex items-center gap-2 text-sm">
              <Checkbox name="auditeeIds" value={p.id} defaultChecked={selectedAuditees.includes(p.id)} />
              <span>{p.name} <span className="text-muted-foreground">· {p.designation}</span></span>
            </label>
          ))}
        </div>
      </div>
    </>
  );
}
