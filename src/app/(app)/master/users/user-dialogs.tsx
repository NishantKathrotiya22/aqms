"use client";

import { useState, type ReactNode } from "react";
import { ActionForm, SubmitButton, type ActionResult } from "@/components/action-form";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { ROLE_LABEL } from "@/lib/labels";
import { ROLES } from "./roles";

type Action = (fd: FormData) => Promise<ActionResult>;
export type UserValues = { staffNo: string; name: string; email: string; role: string; designation: string | null; orgUnitId: string | null; active: boolean };

function FormDialog({ trigger, title, description, action, children }: { trigger: ReactNode; title: string; description?: string; action: Action; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <ActionForm action={action} onSuccess={() => setOpen(false)} className="grid gap-4">
          {children}
          <DialogFooter><SubmitButton>Save</SubmitButton></DialogFooter>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}

const Field = ({ id, label, children }: { id?: string; label: string; children: ReactNode }) => (
  <div className="grid gap-2">
    <Label htmlFor={id}>{label}</Label>
    {children}
  </div>
);

export function UserDialog({ trigger, action, user, units }: { trigger: ReactNode; action: Action; user?: UserValues; units: { id: string; label: string }[] }) {
  return (
    <FormDialog trigger={trigger} title={user ? `Edit ${user.name}` : "Add user"} description="Users are deactivated, never deleted, to preserve audit traceability." action={action}>
      <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
        <Field id="staffNo" label="Staff No."><Input id="staffNo" name="staffNo" defaultValue={user?.staffNo} required /></Field>
        <Field id="name" label="Name"><Input id="name" name="name" defaultValue={user?.name} required /></Field>
      </div>
      <Field id="email" label="Email"><Input id="email" name="email" type="email" defaultValue={user?.email} required /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Role">
          <Select name="role" defaultValue={user?.role ?? "AUDITEE"}>
            <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>{ROLES.map((r) => <SelectItem key={r} value={r}>{ROLE_LABEL[r]}</SelectItem>)}</SelectContent>
          </Select>
        </Field>
        <Field id="designation" label="Designation"><Input id="designation" name="designation" defaultValue={user?.designation ?? ""} /></Field>
      </div>
      <Field label="Unit">
        <Select name="orgUnitId" defaultValue={user?.orgUnitId ?? "none"}>
          <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="none">— No unit —</SelectItem>
            {units.map((u) => <SelectItem key={u.id} value={u.id}>{u.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </Field>
      <Field id="password" label={user ? "New password (leave blank to keep)" : "Initial password"}>
        <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required={!user} />
      </Field>
      <div className="flex items-center gap-2">
        <Switch id="active" name="active" defaultChecked={user?.active ?? true} />
        <Label htmlFor="active">Active</Label>
      </div>
    </FormDialog>
  );
}

export type CertValues = { name: string; auditorCertNo: string | null; auditorTrainedOn: string; auditorValidUntil: string; auditorQualifiedClauses: string | null };

export function CertDialog({ trigger, action, cert }: { trigger: ReactNode; action: Action; cert: CertValues }) {
  return (
    <FormDialog trigger={trigger} title={`Certification — ${cert.name}`} description="Internal auditor qualification record (SOW B.vii)." action={action}>
      <Field id="auditorCertNo" label="Certificate No."><Input id="auditorCertNo" name="auditorCertNo" defaultValue={cert.auditorCertNo ?? ""} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="auditorTrainedOn" label="Trained on"><Input id="auditorTrainedOn" name="auditorTrainedOn" type="date" defaultValue={cert.auditorTrainedOn} /></Field>
        <Field id="auditorValidUntil" label="Valid until"><Input id="auditorValidUntil" name="auditorValidUntil" type="date" defaultValue={cert.auditorValidUntil} /></Field>
      </div>
      <Field id="auditorQualifiedClauses" label="Qualified clauses"><Input id="auditorQualifiedClauses" name="auditorQualifiedClauses" defaultValue={cert.auditorQualifiedClauses ?? ""} placeholder="e.g. 7, 8.4, 8.5" /></Field>
    </FormDialog>
  );
}
