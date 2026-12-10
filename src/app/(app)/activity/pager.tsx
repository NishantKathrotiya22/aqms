import Link from "next/link";
import { Button } from "@/components/ui/button";

/** Previous/Next links preserving the given query params. */
export function Pager({ page, pages, params }: { page: number; pages: number; params: Record<string, string | undefined> }) {
  const href = (p: number) => `?${new URLSearchParams(Object.entries({ ...params, page: String(p) }).filter((e): e is [string, string] => !!e[1]))}`;
  const link = (label: string, p: number) =>
    p >= 1 && p <= pages ? (
      <Button variant="outline" size="sm" asChild><Link href={href(p)}>{label}</Link></Button>
    ) : (
      <Button variant="outline" size="sm" disabled>{label}</Button>
    );
  return (
    <div className="flex items-center justify-end gap-2 text-sm">
      <span className="text-muted-foreground">Page {page} of {pages}</span>
      {link("Previous", page - 1)}
      {link("Next", page + 1)}
    </div>
  );
}
