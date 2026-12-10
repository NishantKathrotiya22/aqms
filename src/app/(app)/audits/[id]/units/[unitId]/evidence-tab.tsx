import { CheckIcon, SearchCheckIcon, Trash2Icon, UploadIcon } from "lucide-react";
import { ActionButton, ActionForm, SubmitButton } from "@/components/action-form";
import { EmptyState } from "@/components/empty-state";
import { StatusBadge } from "@/components/status-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { analyseEvidenceGaps, type GapResult } from "@/lib/evidence-gap";
import { fmtBytes, fmtDateTime } from "@/lib/format";
import type { Tone } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { deleteEvidence, uploadEvidence } from "./actions";
import type { ChecklistGroup, Unit } from "./data";

const GAP: Record<GapResult["status"], [string, Tone]> = {
  MISSING: ["Missing", "danger"],
  WEAK: ["Weak", "warning"],
  OK: ["Adequate", "success"],
};

export function EvidenceTab({
  unit, groups, canUpload, locked, userId, isMr,
}: { unit: Unit; groups: ChecklistGroup[]; canUpload: boolean; locked: boolean; userId: string; isMr: boolean }) {
  const clauses = groups.map((g) => g.clause);
  const gaps = analyseEvidenceGaps(clauses, unit.evidences);
  const count = (s: GapResult["status"]) => gaps.filter((g) => g.status === s).length;
  const order = { MISSING: 0, WEAK: 1, OK: 2 };
  const pct = (n: number) => (gaps.length ? (n / gaps.length) * 100 : 0);

  return (
    <div className="grid gap-6 xl:grid-cols-5">
      <div className="space-y-6 xl:col-span-3">
        {canUpload && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Upload evidence</CardTitle>
              <CardDescription>PDF, Office, image, text or zip files up to 10 MB. Link each file to the clause it demonstrates.</CardDescription>
            </CardHeader>
            <CardContent>
              <ActionForm action={uploadEvidence.bind(null, unit.id)} resetOnSuccess className="grid gap-4 sm:grid-cols-2">
                <Field>
                  <FieldLabel>Clause</FieldLabel>
                  <Select name="clauseId" required>
                    <SelectTrigger className="w-full"><SelectValue placeholder="Select clause" /></SelectTrigger>
                    <SelectContent>
                      {clauses.map((c) => <SelectItem key={c.id} value={c.id}>{c.number} {c.title}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </Field>
                <Field>
                  <FieldLabel htmlFor="file">File</FieldLabel>
                  <Input id="file" name="file" type="file" required />
                </Field>
                <Field className="sm:col-span-2">
                  <FieldLabel htmlFor="description">Description</FieldLabel>
                  <Input id="description" name="description" placeholder="e.g. Calibration certificates with traceability, Q3" />
                </Field>
                <div className="sm:col-span-2">
                  <SubmitButton><UploadIcon /> Upload</SubmitButton>
                </div>
              </ActionForm>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Uploaded evidence ({unit.evidences.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {unit.evidences.length === 0 ? (
              <EmptyState title="No evidence uploaded" description="Auditees of this department upload records here before the audit slot." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow><TableHead>File</TableHead><TableHead>Clause</TableHead><TableHead>Uploaded</TableHead><TableHead className="text-right">Size</TableHead><TableHead /></TableRow>
                </TableHeader>
                <TableBody>
                  {unit.evidences.map((e) => (
                    <TableRow key={e.id}>
                      <TableCell className="max-w-64 whitespace-normal">
                        <a href={`/api/evidence/${e.id}`} target="_blank" rel="noreferrer" className="font-medium text-primary hover:underline">{e.fileName}</a>
                        {e.description && <p className="text-xs text-muted-foreground">{e.description}</p>}
                      </TableCell>
                      <TableCell>{e.clause?.number ?? "—"}</TableCell>
                      <TableCell className="text-xs">{e.uploadedBy.name}<br /><span className="text-muted-foreground">{fmtDateTime(e.createdAt)}</span></TableCell>
                      <TableCell className="text-right tabular-nums">{fmtBytes(e.size)}</TableCell>
                      <TableCell className="text-right">
                        {!locked && (e.uploadedById === userId || isMr) && (
                          <ActionButton variant="ghost" size="icon-sm" aria-label="Delete" action={deleteEvidence.bind(null, e.id)} confirm={`Delete ${e.fileName}?`}>
                            <Trash2Icon />
                          </ActionButton>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="xl:col-span-2">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base"><SearchCheckIcon className="size-4" /> Evidence gap analysis</CardTitle>
          <CardDescription>Each checklist clause is checked for linked evidence and for the expected-evidence keywords in file names and descriptions.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-3 gap-2 text-center">
            {(["MISSING", "WEAK", "OK"] as const).map((s) => (
              <div key={s} className={cn("rounded-md border p-2", s === "MISSING" && "border-red-200 bg-red-50", s === "WEAK" && "border-amber-200 bg-amber-50", s === "OK" && "border-emerald-200 bg-emerald-50")}>
                <p className="text-2xl font-semibold tabular-nums">{count(s)}</p>
                <p className="text-xs">{GAP[s][0]}</p>
              </div>
            ))}
          </div>
          <div className="flex h-2 overflow-hidden rounded-full bg-muted" title="Coverage">
            <div className="bg-emerald-500" style={{ width: `${pct(count("OK"))}%` }} />
            <div className="bg-amber-400" style={{ width: `${pct(count("WEAK"))}%` }} />
            <div className="bg-red-500" style={{ width: `${pct(count("MISSING"))}%` }} />
          </div>
          <ul className="divide-y">
            {[...gaps].sort((a, b) => order[a.status] - order[b.status]).map((g) => (
              <li key={g.clause.id} className="space-y-1.5 py-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm"><span className="font-medium">{g.clause.number}</span> {g.clause.title}</p>
                  <StatusBadge value={GAP[g.status]} />
                </div>
                <p className="text-xs text-muted-foreground">{g.evidenceCount} file{g.evidenceCount === 1 ? "" : "s"} linked · {g.matched.length}/{g.expected.length} expected keywords found</p>
                {g.expected.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {g.expected.map((k) => {
                      const hit = g.matched.includes(k);
                      return (
                        <span key={k} className={cn("inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 text-[11px]", hit ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-dashed text-muted-foreground")}>
                          {hit && <CheckIcon className="size-3" />}{k}
                        </span>
                      );
                    })}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
