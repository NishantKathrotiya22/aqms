import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeftIcon, DownloadIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { PrintButton } from "./controls";

const LAB = "Centre for Airborne Systems — Quality Management System (AS9100D)";
// Hide the app sidebar and page padding when printing a report.
/** Print-friendly report frame: controls bar (hidden on print) + document header. */
export async function ReportShell({
  title, subtitle, generatedBy, csvHref, controls, withDocNo, children,
}: {
  title: string;
  subtitle?: ReactNode;
  generatedBy: string;
  csvHref?: string;
  controls?: ReactNode;
  withDocNo?: boolean;
  children: ReactNode;
}) {
  const fmt = await db.formatTemplate.findUnique({ where: { type: "AUDIT_REPORT" } });
  return (
    <>
      <div className="no-print mb-4 flex flex-wrap items-center gap-2">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/reports"><ArrowLeftIcon /> Reports</Link>
        </Button>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {controls}
          {csvHref && (
            <Button variant="outline" asChild>
              <a href={csvHref}><DownloadIcon /> Download CSV</a>
            </Button>
          )}
          <PrintButton />
        </div>
      </div>
      <article className="rounded-lg border bg-card p-6 print:border-0 print:p-0">
        <header className="mb-6 flex flex-wrap items-start justify-between gap-4 border-b pb-4">
          <div className="space-y-1">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{fmt?.header ?? LAB}</p>
            <h1 className="text-xl font-semibold">{title}</h1>
            {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
          </div>
          <dl className="grid grid-cols-[auto_auto] gap-x-3 gap-y-0.5 text-xs">
            {withDocNo && fmt && (
              <>
                <dt className="text-muted-foreground">Doc No.</dt><dd>{fmt.docNo}</dd>
                <dt className="text-muted-foreground">Revision</dt><dd>{fmt.revision} ({fmtDate(fmt.issueDate)})</dd>
              </>
            )}
            <dt className="text-muted-foreground">Generated</dt><dd>{fmtDateTime(new Date())}</dd>
            <dt className="text-muted-foreground">By</dt><dd>{generatedBy}</dd>
          </dl>
        </header>
        <div className="space-y-8">{children}</div>
        {fmt?.footer && withDocNo && <footer className="mt-8 border-t pt-2 text-xs text-muted-foreground">{fmt.footer}</footer>}
      </article>
    </>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 break-inside-avoid-page">
      <h2 className="text-base font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/** Small label/value grid used for audit particulars. */
export function Facts({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
      {items.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted-foreground">{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Tiles({ items }: { items: [string, ReactNode][] }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {items.map(([k, v]) => (
        <div key={k} className="rounded-md border p-3">
          <p className="text-xs text-muted-foreground">{k}</p>
          <p className="text-2xl font-semibold tabular-nums">{v}</p>
        </div>
      ))}
    </div>
  );
}
