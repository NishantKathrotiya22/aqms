"use client";

import { useRef, useState } from "react";
import { PlusIcon, XIcon } from "lucide-react";
import { ActionForm, SubmitButton, type ActionResult } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";

export const SIX_M = ["Man", "Machine", "Method", "Material", "Measurement", "Environment"] as const;
type Categories = Record<(typeof SIX_M)[number], string[]>;
export type RcaData = { whys?: string[]; categories?: Partial<Categories> } | null;

type Initial = {
  rcaMethod: "FIVE_WHY" | "FISHBONE" | null;
  rcaData: RcaData;
  rootCause: string | null;
  correction: string | null;
  correctiveAction: string | null;
  actionTargetDate: string;
};

export function RcaForm({ action, initial, effect }: { action: (fd: FormData) => Promise<ActionResult>; initial: Initial; effect: string }) {
  const [method, setMethod] = useState<string>(initial.rcaMethod ?? "FIVE_WHY");
  const [whys, setWhys] = useState<string[]>(initial.rcaData?.whys?.length ? initial.rcaData.whys : [""]);
  const [cats, setCats] = useState<Categories>(() => Object.fromEntries(SIX_M.map((m) => [m, initial.rcaData?.categories?.[m] ?? []])) as Categories);
  const intent = useRef<HTMLInputElement>(null);

  const rcaData = method === "FIVE_WHY" ? { whys: whys.map((w) => w.trim()).filter(Boolean) } : { categories: Object.fromEntries(SIX_M.map((m) => [m, cats[m].map((c) => c.trim()).filter(Boolean)])) };
  const setCause = (m: keyof Categories, i: number, v: string | null) =>
    setCats((c) => ({ ...c, [m]: v === null ? c[m].filter((_, j) => j !== i) : c[m].map((x, j) => (j === i ? v : x)) }));

  return (
    <ActionForm action={action} className="space-y-5">
      <input ref={intent} type="hidden" name="intent" defaultValue="draft" />
      <input type="hidden" name="rcaMethod" value={method} />
      <input type="hidden" name="rcaData" value={JSON.stringify(rcaData)} />

      <Tabs value={method} onValueChange={setMethod}>
        <TabsList>
          <TabsTrigger value="FIVE_WHY">5-Why analysis</TabsTrigger>
          <TabsTrigger value="FISHBONE">Fishbone (Ishikawa)</TabsTrigger>
        </TabsList>
        <TabsContent value="FIVE_WHY" className="mt-4 space-y-2">
          {whys.map((w, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className="w-16 shrink-0 text-sm font-medium text-muted-foreground">Why {i + 1}?</span>
              <Input value={w} onChange={(e) => setWhys(whys.map((x, j) => (j === i ? e.target.value : x)))} placeholder={i === 0 ? "Why did the non-conformity occur?" : "Why did that happen?"} />
              {whys.length > 1 && (
                <Button type="button" variant="ghost" size="icon-sm" aria-label="Remove" onClick={() => setWhys(whys.filter((_, j) => j !== i))}><XIcon /></Button>
              )}
            </div>
          ))}
          {whys.length < 5 && (
            <Button type="button" variant="outline" size="sm" onClick={() => setWhys([...whys, ""])}><PlusIcon /> Ask why again</Button>
          )}
        </TabsContent>
        <TabsContent value="FISHBONE" className="mt-4 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {SIX_M.map((m) => (
              <div key={m} className="space-y-1.5 rounded-md border p-3">
                <p className="text-sm font-medium">{m}</p>
                {cats[m].map((c, i) => (
                  <div key={i} className="flex gap-1">
                    <Input value={c} onChange={(e) => setCause(m, i, e.target.value)} placeholder="Cause" className="h-7 text-xs" />
                    <Button type="button" variant="ghost" size="icon-xs" aria-label="Remove" onClick={() => setCause(m, i, null)}><XIcon /></Button>
                  </div>
                ))}
                <Button type="button" variant="ghost" size="xs" onClick={() => setCats((x) => ({ ...x, [m]: [...x[m], ""] }))}><PlusIcon /> Add cause</Button>
              </div>
            ))}
          </div>
          <Fishbone categories={cats} effect={effect} />
        </TabsContent>
      </Tabs>

      <div className="grid gap-4 md:grid-cols-2">
        <Field className="md:col-span-2">
          <FieldLabel htmlFor="rootCause">Root cause</FieldLabel>
          <Textarea id="rootCause" name="rootCause" rows={2} defaultValue={initial.rootCause ?? ""} />
        </Field>
        <Field>
          <FieldLabel htmlFor="correction">Correction (immediate containment)</FieldLabel>
          <Textarea id="correction" name="correction" rows={3} defaultValue={initial.correction ?? ""} />
        </Field>
        <Field>
          <FieldLabel htmlFor="correctiveAction">Corrective action (prevent recurrence)</FieldLabel>
          <Textarea id="correctiveAction" name="correctiveAction" rows={3} defaultValue={initial.correctiveAction ?? ""} />
        </Field>
        <Field>
          <FieldLabel htmlFor="actionTargetDate">Target date for implementation</FieldLabel>
          <Input id="actionTargetDate" name="actionTargetDate" type="date" defaultValue={initial.actionTargetDate} className="w-48" />
        </Field>
      </div>
      <div className="flex gap-2">
        <SubmitButton variant="outline" onClick={() => { intent.current!.value = "draft"; }}>Save draft</SubmitButton>
        <SubmitButton onClick={() => { intent.current!.value = "submit"; }}>Submit to MR</SubmitButton>
      </div>
    </ActionForm>
  );
}

/** Ishikawa diagram: three bones above and three below a spine that points to the effect. */
export function Fishbone({ categories, effect }: { categories: Partial<Categories>; effect: string }) {
  const bone = (m: (typeof SIX_M)[number], top: boolean) => {
    const causes = (categories[m] ?? []).filter((c) => c.trim());
    return (
      <div key={m} className={`flex min-h-28 border-r-2 border-slate-500 pr-3 ${top ? "skew-x-[25deg] flex-col" : "-skew-x-[25deg] flex-col-reverse"}`}>
        <div className={`${top ? "-skew-x-[25deg]" : "skew-x-[25deg]"} flex flex-col items-end gap-0.5 text-right ${top ? "" : "flex-col-reverse"}`}>
          <span className="rounded bg-slate-700 px-2 py-0.5 text-xs font-semibold text-white">{m}</span>
          {causes.length === 0 ? <span className="text-[11px] italic text-muted-foreground">—</span> : causes.map((c, i) => <span key={i} className="text-[11px] leading-tight">{c}</span>)}
        </div>
      </div>
    );
  };
  return (
    <div className="overflow-x-auto rounded-md border bg-slate-50 p-4">
      <div className="flex min-w-[640px] items-center">
        <div className="flex-1 pl-6">
          <div className="grid grid-cols-3 gap-6">{SIX_M.slice(0, 3).map((m) => bone(m, true))}</div>
          <div className="h-0.5 bg-slate-700" />
          <div className="grid grid-cols-3 gap-6">{SIX_M.slice(3).map((m) => bone(m, false))}</div>
        </div>
        <div className="size-0 border-y-8 border-l-12 border-y-transparent border-l-slate-700" />
        <div className="ml-1 max-w-48 rounded-md border-2 border-red-300 bg-red-50 p-2 text-xs font-medium text-red-900">{effect}</div>
      </div>
    </div>
  );
}
