"use client";

import type { ReactNode } from "react";
import { PrinterIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fmtDate } from "@/lib/format";

type Format = { title: string; docNo: string; revision: string; issueDate: Date; header: string | null; footer: string | null } | null;

// ponytail: the shell sidebar has no .no-print hook yet, so print views hide it here.
/** Controlled-format sheet (B.ii–iv): organisation header, doc no / revision box, body, footer. */
export function PrintSheet({ format, fallbackTitle, children }: { format: Format; fallbackTitle: string; children: ReactNode }) {
  return (
    <>
      <div className="no-print mb-4 flex justify-end">
        <Button onClick={() => window.print()}>
          <PrinterIcon /> Print / Save as PDF
        </Button>
      </div>
      <div className="mx-auto max-w-4xl bg-white text-sm text-black">
        <table className="w-full border-collapse border border-black">
          <tbody>
            <tr>
              <td className="border border-black p-3 text-center" rowSpan={2}>
                <p className="text-xs">{format?.header ?? "Centre for Airborne Systems"}</p>
                <p className="mt-1 text-lg font-semibold">{format?.title ?? fallbackTitle}</p>
              </td>
              <td className="w-44 border border-black px-2 py-1 text-xs">Doc No: <b>{format?.docNo ?? "—"}</b></td>
            </tr>
            <tr>
              <td className="border border-black px-2 py-1 text-xs">
                Rev: <b>{format?.revision ?? "—"}</b> · Issue: {fmtDate(format?.issueDate)}
              </td>
            </tr>
          </tbody>
        </table>
        <div className="mt-4 space-y-4">{children}</div>
        {format?.footer && <p className="mt-8 border-t border-black pt-2 text-center text-xs">{format.footer}</p>}
      </div>
    </>
  );
}

/** Label/value grid row used by print views. */
export function PrintFields({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <table className="w-full border-collapse border border-black">
      <tbody>
        {rows.map(([k, v]) => (
          <tr key={k}>
            <th className="w-48 border border-black bg-neutral-100 px-2 py-1 text-left align-top font-medium">{k}</th>
            <td className="whitespace-pre-wrap border border-black px-2 py-1">{v}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
