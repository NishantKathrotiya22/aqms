"use client";

import { useState, type ReactNode } from "react";
import { ActionForm, SubmitButton, type ActionResult } from "@/components/action-form";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

/** Dialog wrapping an ActionForm; closes on success. */
export function FormDialog({
  trigger, title, description, action, submitLabel = "Save", children,
}: { trigger: ReactNode; title: string; description?: ReactNode; action: (fd: FormData) => Promise<ActionResult>; submitLabel?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <ActionForm action={action} onSuccess={() => setOpen(false)} className="space-y-4">
          {children}
          <DialogFooter>
            <SubmitButton>{submitLabel}</SubmitButton>
          </DialogFooter>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}
