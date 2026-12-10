"use client";

import { createContext, useContext, useTransition, type ComponentProps, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";

export type ActionResult = { ok: true; message?: string; data?: unknown } | { ok: false; error: string };
type FormAction = (fd: FormData) => Promise<ActionResult>;

const PendingContext = createContext(false);

/**
 * Form wrapper for server actions returning ActionResult: shows toast, refreshes
 * server components, and exposes pending state to <SubmitButton>.
 */
export function ActionForm({
  action, children, onSuccess, className, resetOnSuccess, redirectTo,
}: { action: FormAction; children: ReactNode; onSuccess?: (r: ActionResult) => void; className?: string; resetOnSuccess?: boolean; redirectTo?: string }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <form
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const fd = new FormData(form);
        start(async () => {
          const r = await action(fd);
          if (!r.ok) {
            toast.error(r.error);
            return;
          }
          toast.success(r.message ?? "Saved");
          if (resetOnSuccess) form.reset();
          onSuccess?.(r);
          if (redirectTo) router.push(redirectTo);
          else router.refresh();
        });
      }}
    >
      <PendingContext.Provider value={pending}>{children}</PendingContext.Provider>
    </form>
  );
}

export function SubmitButton({ children, ...props }: ComponentProps<typeof Button>) {
  const pending = useContext(PendingContext);
  return (
    <Button type="submit" disabled={pending || props.disabled} {...props}>
      {pending && <Loader2Icon className="animate-spin" />}
      {children}
    </Button>
  );
}

/** One-click action button (approve, release, ...) bound to a server action. */
export function ActionButton({
  action, children, confirm, ...props
}: { action: () => Promise<ActionResult>; confirm?: string } & Omit<ComponentProps<typeof Button>, "action">) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <Button
      {...props}
      disabled={pending || props.disabled}
      onClick={() => {
        if (confirm && !window.confirm(confirm)) return;
        start(async () => {
          const r = await action();
          if (!r.ok) return void toast.error(r.error);
          toast.success(r.message ?? "Done");
          router.refresh();
        });
      }}
    >
      {pending && <Loader2Icon className="animate-spin" />}
      {children}
    </Button>
  );
}
