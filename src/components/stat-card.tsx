import Link from "next/link";
import type { ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function StatCard({ label, value, hint, icon, href, tone }: { label: string; value: ReactNode; hint?: string; icon?: ReactNode; href?: string; tone?: "danger" | "warning" }) {
  const body = (
    <Card className={cn("h-full transition-colors", href && "hover:border-primary/40")}>
      <CardContent className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className={cn("text-3xl font-semibold tabular-nums", tone === "danger" && "text-red-600", tone === "warning" && "text-amber-600")}>{value}</p>
          {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        </div>
        {icon && <div className="rounded-md bg-accent p-2 text-accent-foreground [&_svg]:size-5">{icon}</div>}
      </CardContent>
    </Card>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}
