"use client";

import { usePathname, useRouter } from "next/navigation";
import { PrinterIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/**
 * Select that navigates to `?name=value`, keeping the other params. Value "all"
 * clears the param; page is reset. Also used by the activity and user pages.
 */
export function ParamSelect({
  name, value, options, params = {}, placeholder, className,
}: {
  name: string;
  value: string;
  options: { value: string; label: string }[];
  params?: Record<string, string | undefined>;
  placeholder?: string;
  className?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  return (
    <Select
      value={value}
      onValueChange={(v) => {
        const next = Object.entries({ ...params, [name]: v, page: undefined }).filter((e): e is [string, string] => !!e[1] && e[1] !== "all");
        router.push(`${pathname}?${new URLSearchParams(next)}`);
      }}
    >
      <SelectTrigger className={className ?? "min-w-44"} aria-label={placeholder ?? name}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function PrintButton() {
  return (
    <Button variant="outline" onClick={() => window.print()}>
      <PrinterIcon /> Print / Save as PDF
    </Button>
  );
}
