import { cn } from "@/lib/utils";
import type { Tone } from "@/lib/labels";

const TONES: Record<Tone, string> = {
  neutral: "bg-slate-100 text-slate-700 border-slate-200",
  info: "bg-blue-50 text-blue-700 border-blue-200",
  warning: "bg-amber-50 text-amber-800 border-amber-200",
  danger: "bg-red-50 text-red-700 border-red-200",
  success: "bg-emerald-50 text-emerald-700 border-emerald-200",
  purple: "bg-violet-50 text-violet-700 border-violet-200",
};

/** Pass an entry from one of the label maps in lib/labels.ts, e.g. <StatusBadge value={NC_STATUS[nc.status]} /> */
export function StatusBadge({ value, className }: { value: [string, Tone]; className?: string }) {
  return (
    <span className={cn("inline-flex h-5 items-center whitespace-nowrap rounded-full border px-2 text-xs font-medium", TONES[value[1]], className)}>
      {value[0]}
    </span>
  );
}
