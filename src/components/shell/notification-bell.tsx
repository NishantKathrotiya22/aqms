"use client";

import { useEffect } from "react";
import Link from "next/link";
import { BellIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

type Pop = { id: string; title: string; body: string; link: string | null; kind: string };

/** Bell with unread count + pop-up for escalations/actions (SOW A.xxi), shown once per browser session. */
export function NotificationBell({ unread, popups }: { unread: number; popups: Pop[] }) {
  useEffect(() => {
    let seen: string[] = [];
    try { seen = JSON.parse(sessionStorage.getItem("aqms-popped") ?? "[]"); } catch {}
    const fresh = popups.filter((p) => !seen.includes(p.id));
    fresh.slice(0, 3).forEach((p) => {
      const opts = { description: p.body, duration: 8000, action: p.link ? { label: "Open", onClick: () => (window.location.href = p.link!) } : undefined };
      if (p.kind === "ESCALATION") toast.warning(p.title, opts);
      else toast.info(p.title, opts);
    });
    try { sessionStorage.setItem("aqms-popped", JSON.stringify([...seen, ...fresh.map((p) => p.id)])); } catch {}
  }, [popups]);

  return (
    <Button variant="ghost" size="icon" asChild className="relative">
      <Link href="/notifications" aria-label={`${unread} unread notifications`}>
        <BellIcon />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-white">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </Link>
    </Button>
  );
}
