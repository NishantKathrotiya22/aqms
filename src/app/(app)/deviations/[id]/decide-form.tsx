"use client";

import { ActionForm, SubmitButton } from "@/components/action-form";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/components/action-form";

export function DecideForm({ action }: { action: (fd: FormData) => Promise<ActionResult> }) {
  return (
    <ActionForm action={action} className="grid gap-4">
      <RadioGroup name="decision" required className="flex gap-6">
        <div className="flex items-center gap-2">
          <RadioGroupItem value="APPROVED" id="approve" />
          <Label htmlFor="approve">Approve</Label>
        </div>
        <div className="flex items-center gap-2">
          <RadioGroupItem value="REJECTED" id="reject" />
          <Label htmlFor="reject">Reject</Label>
        </div>
      </RadioGroup>
      <div className="grid gap-2">
        <Label htmlFor="remarks">Remarks / conditions</Label>
        <Textarea id="remarks" name="remarks" required rows={3} />
      </div>
      <div>
        <SubmitButton>Record decision</SubmitButton>
      </div>
    </ActionForm>
  );
}
