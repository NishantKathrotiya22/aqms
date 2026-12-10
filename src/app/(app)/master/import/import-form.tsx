"use client";

import { useState } from "react";
import { UploadIcon } from "lucide-react";
import { ActionForm, SubmitButton, type ActionResult } from "@/components/action-form";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import type { ImportResult } from "./templates";

export function ImportForm({ action }: { action: (fd: FormData) => Promise<ActionResult> }) {
  const [result, setResult] = useState<ImportResult | null>(null);
  return (
    <div className="space-y-3">
      <ActionForm action={action} resetOnSuccess onSuccess={(r) => r.ok && setResult(r.data as ImportResult)} className="flex flex-wrap items-center gap-2">
        <Input type="file" name="file" accept=".csv,text/csv" required className="max-w-xs" aria-label="CSV file" />
        <SubmitButton variant="outline"><UploadIcon /> Import</SubmitButton>
      </ActionForm>
      {result && (
        <Alert variant={result.errors.length ? "destructive" : "default"}>
          <AlertTitle>
            {result.created} created · {result.updated} updated{result.skipped ? ` · ${result.skipped} skipped` : ""} · {result.errors.length} error(s)
          </AlertTitle>
          {result.errors.length > 0 && (
            <AlertDescription>
              <ul className="max-h-40 list-disc space-y-0.5 overflow-auto pl-4">
                {result.errors.map((e) => <li key={e.row}>Row {e.row}: {e.message}</li>)}
              </ul>
            </AlertDescription>
          )}
        </Alert>
      )}
    </div>
  );
}
