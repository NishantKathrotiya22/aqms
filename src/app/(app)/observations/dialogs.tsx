"use client";

import { useState, type ReactNode } from "react";
import { ActionForm, SubmitButton, type ActionResult } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

type Action = (fd: FormData) => Promise<ActionResult>;

function FormDialog({ trigger, title, description, action, submit, children }: { trigger: ReactNode; title: string; description: string; action: Action; submit: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <ActionForm action={action} onSuccess={() => setOpen(false)} className="space-y-4">
          {children}
          <DialogFooter><SubmitButton>{submit}</SubmitButton></DialogFooter>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}

export function ReturnDialog({ code, action }: { code: string; action: Action }) {
  return (
    <FormDialog trigger={<Button variant="outline" size="sm">Return</Button>} title={`Return ${code}`} description="The auditor will be asked to revise and resubmit." action={action} submit="Return to auditor">
      <Field>
        <FieldLabel htmlFor="reason">Reason</FieldLabel>
        <Textarea id="reason" name="reason" rows={3} required minLength={5} />
      </Field>
    </FormDialog>
  );
}

export function CommunicateDialog({
  code, isNc, action, owners, defaultOwnerId, defaultDue,
}: { code: string; isNc: boolean; action: Action; owners: { id: string; name: string; designation: string | null }[]; defaultOwnerId?: string; defaultDue: string }) {
  return (
    <FormDialog
      trigger={<Button size="sm">Communicate</Button>}
      title={`Communicate ${code}`}
      description={isNc ? "Raises a non-conformity, assigns its owner and the date by which RCA and corrective action are due." : "Sends the finding to the department head and auditees."}
      action={action}
      submit={isNc ? "Raise NC & notify" : "Communicate"}
    >
      {isNc && (
        <>
          <Field>
            <FieldLabel>NC owner</FieldLabel>
            <Select name="ownerId" defaultValue={defaultOwnerId} required>
              <SelectTrigger className="w-full"><SelectValue placeholder="Select owner" /></SelectTrigger>
              <SelectContent>
                {owners.map((u) => <SelectItem key={u.id} value={u.id}>{u.name}{u.designation ? ` – ${u.designation}` : ""}</SelectItem>)}
              </SelectContent>
            </Select>
            <FieldDescription>Defaults to the head of the audited department.</FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="responseDue">RCA &amp; CAPA response due</FieldLabel>
            <Input id="responseDue" name="responseDue" type="date" defaultValue={defaultDue} required />
          </Field>
        </>
      )}
    </FormDialog>
  );
}
