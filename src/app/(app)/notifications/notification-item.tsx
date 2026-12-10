"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { BellIcon, CircleAlertIcon, ClipboardListIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fromNow } from "@/lib/format";
import { cn } from "@/lib/utils";
import { markRead } from "./actions";

type N = { id: string; title: string; body: string; link: string | null; kind: string; readAt: Date | null; createdAt: Date };

const ICON = { ESCALATION: CircleAlertIcon, ACTION: ClipboardListIcon } as Record<string, typeof BellIcon>;

/** Clicking opens the link and marks the notification read. */
export function NotificationItem({ n }: { n: N }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const Icon = ICON[n.kind] ?? BellIcon;
  const open = () =>
    start(async () => {
      if (!n.readAt) await markRead(n.id);
      if (n.link) router.push(n.link);
      else router.refresh();
    });

  return (
    <li className={cn("flex items-start gap-3 rounded-md border p-3", !n.readAt && "border-primary/30 bg-primary/5", pending && "opacity-60")}>
      <Icon className={cn("mt-0.5 size-4 shrink-0", n.kind === "ESCALATION" ? "text-red-600" : n.kind === "ACTION" ? "text-amber-600" : "text-muted-foreground")} />
      <button type="button" onClick={open} className="min-w-0 flex-1 text-left">
        <p className={cn("text-sm", !n.readAt && "font-semibold")}>{n.title}</p>
        <p className="text-sm text-muted-foreground">{n.body}</p>
        <p className="mt-1 text-xs text-muted-foreground">{fromNow(n.createdAt)}</p>
      </button>
      {!n.readAt && (
        <Button variant="ghost" size="xs" disabled={pending} onClick={() => start(async () => { await markRead(n.id); router.refresh(); })}>
          Mark read
        </Button>
      )}
    </li>
  );
}
