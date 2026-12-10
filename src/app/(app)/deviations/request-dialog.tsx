"use client";

import { useState } from "react";
import { PlusIcon } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { requestDeviation } from "./actions";

type Option = { id: string; label: string };

export function RequestDeviationDialog({ units, clauses, defaultUnitId }: { units: Option[]; clauses: Option[]; defaultUnitId?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button><PlusIcon /> Request deviation</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Request deviation</DialogTitle>
          <DialogDescription>Submitted to Top Management for special approval (SOW C.vi, C.vii).</DialogDescription>
        </DialogHeader>
        <ActionForm action={requestDeviation} onSuccess={() => setOpen(false)} className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="title">Title</Label>
            <Input id="title" name="title" required minLength={5} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="description">Description of deviation</Label>
            <Textarea id="description" name="description" required rows={3} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="justification">Justification</Label>
            <Textarea id="justification" name="justification" required rows={2} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="riskAssessment">Risk assessment</Label>
            <Textarea id="riskAssessment" name="riskAssessment" rows={2} placeholder="Risk level, mitigation and controls" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="orgUnitId">Unit</Label>
              <Select name="orgUnitId" defaultValue={defaultUnitId} required>
                <SelectTrigger id="orgUnitId" className="w-full"><SelectValue placeholder="Select unit" /></SelectTrigger>
                <SelectContent>{units.map((u) => <SelectItem key={u.id} value={u.id}>{u.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="clauseId">AS9100D clause (optional)</Label>
              <Select name="clauseId">
                <SelectTrigger id="clauseId" className="w-full"><SelectValue placeholder="Not clause specific" /></SelectTrigger>
                <SelectContent>{clauses.map((c) => <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="validFrom">Valid from</Label>
              <Input id="validFrom" name="validFrom" type="date" required />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="validUntil">Valid until</Label>
              <Input id="validUntil" name="validUntil" type="date" required />
            </div>
          </div>
          <DialogFooter>
            <SubmitButton>Submit request</SubmitButton>
          </DialogFooter>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}
