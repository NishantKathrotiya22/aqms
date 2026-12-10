import Link from "next/link";
import type { ReactNode } from "react";
import { SearchIcon } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { NC_STATUS } from "@/lib/labels";
import { cn } from "@/lib/utils";

export const metadata = { title: "Clause library" };

export default async function ClauseLibraryPage({ searchParams }: PageProps<"/clauses">) {
  await requireUser();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().toLowerCase() : "";
  const sel = typeof sp.c === "string" ? sp.c : undefined;

  const clauses = await db.clause.findMany({ orderBy: { sortOrder: "asc" } });
  const byId = new Map(clauses.map((c) => [c.id, c]));

  // Search keeps matches plus their ancestors so the tree stays readable.
  let visible = clauses;
  if (q) {
    const keep = new Set<string>();
    for (const c of clauses) {
      if (![c.number, c.title, c.guidance ?? "", c.expectedEvidence ?? ""].some((s) => s.toLowerCase().includes(q))) continue;
      for (let p: typeof c | undefined = c; p; p = p.parentId ? byId.get(p.parentId) : undefined) keep.add(p.id);
    }
    visible = clauses.filter((c) => keep.has(c.id));
  }

  const selected = clauses.find((c) => c.number === sel);
  const subtree = selected ? clauses.filter((c) => c.number === selected.number || c.number.startsWith(selected.number + ".")) : [];
  const [questions, ncs] = selected
    ? await Promise.all([
        db.checklistQuestion.findMany({ where: { clauseId: selected.id, active: true }, orderBy: { sortOrder: "asc" } }),
        db.nonConformity.findMany({
          where: { observation: { clauseId: { in: subtree.map((c) => c.id) } } },
          select: { id: true, code: true, status: true, observation: { select: { clause: { select: { number: true } }, auditUnit: { select: { audit: { select: { code: true } }, orgUnit: { select: { name: true } } } } } } },
          orderBy: { createdAt: "desc" },
        }),
      ])
    : [[], []];
  const path = [];
  for (let p = selected; p; p = p.parentId ? byId.get(p.parentId) : undefined) path.unshift(p);
  const href = (number: string) => `/clauses?${new URLSearchParams({ ...(q ? { q } : {}), c: number })}`;

  return (
    <>
      <PageHeader title="AS9100D clause library" description="Requirements, auditor guidance, expected evidence and checklist questions for every clause (A.viii)." />
      <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
        <Card className="h-fit">
          <CardContent className="space-y-3">
            <form className="relative">
              <SearchIcon className="absolute left-2.5 top-2 size-4 text-muted-foreground" />
              <Input name="q" defaultValue={q} placeholder="Search clauses, e.g. calibration" className="pl-8" />
              {sel && <input type="hidden" name="c" value={sel} />}
            </form>
            <ScrollArea className="h-[65vh] pr-2">
              {visible.length === 0 ? (
                <p className="p-2 text-sm text-muted-foreground">No clause matches “{q}”.</p>
              ) : (
                <ul className="space-y-0.5 text-sm">
                  {visible.map((c) => (
                    <li key={c.id}>
                      <Link
                        href={href(c.number)}
                        style={{ paddingLeft: `${(c.level - 1) * 14 + 8}px` }}
                        className={cn("block rounded-md py-1 pr-2 hover:bg-muted", c.level === 1 && "mt-2 font-semibold", c.id === selected?.id && "bg-primary/10 font-medium text-primary")}
                      >
                        <span className="tabular-nums">{c.number}</span> {c.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </ScrollArea>
          </CardContent>
        </Card>

        {!selected ? (
          <EmptyState title="Select a clause" description="Pick a clause from the tree to see what it requires, what to look for and the evidence auditees should provide." />
        ) : (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardDescription>
                  {path.map((p, i) => (
                    <span key={p.id}>{i > 0 && " › "}<Link href={href(p.number)} className="hover:underline">{p.number} {p.title}</Link></span>
                  ))}
                </CardDescription>
                <CardTitle className="text-xl">{selected.number} {selected.title}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-5 text-sm">
                <Section title="What the clause requires">{selected.guidance ?? "Covered by its sub-clauses."}</Section>
                {selected.auditorTips && <Section title="Auditor tips">{selected.auditorTips}</Section>}
                {selected.expectedEvidence && (
                  <Section title="Expected evidence">
                    <span className="flex flex-wrap gap-1.5">
                      {selected.expectedEvidence.split(",").map((k) => k.trim()).filter(Boolean).map((k) => (
                        <span key={k} className="rounded-md border bg-muted px-2 py-0.5 text-xs text-foreground">{k}</span>
                      ))}
                    </span>
                  </Section>
                )}
                {questions.length > 0 && (
                  <Section title="Checklist questions">
                    <ol className="list-decimal space-y-1 pl-5">{questions.map((x) => <li key={x.id}>{x.question}</li>)}</ol>
                  </Section>
                )}
                {subtree.length > 1 && (
                  <Section title="Sub-clauses">
                    <span className="flex flex-wrap gap-1.5">
                      {subtree.filter((c) => c.parentId === selected.id).map((c) => (
                        <Link key={c.id} href={href(c.number)} className="rounded-md border px-2 py-0.5 text-xs text-foreground hover:border-primary/40">{c.number} {c.title}</Link>
                      ))}
                    </span>
                  </Section>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Non-conformity history</CardTitle>
                <CardDescription>NCs raised against this clause{subtree.length > 1 ? " and its sub-clauses" : ""} across all audits.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-3 gap-3 text-center">
                  <Stat label="Total NCs" value={ncs.length} />
                  <Stat label="Open" value={ncs.filter((n) => n.status !== "CLOSED").length} />
                  <Stat label="Audits" value={new Set(ncs.map((n) => n.observation.auditUnit.audit.code)).size} />
                </div>
                {ncs.length > 0 && (
                  <ul className="divide-y text-sm">
                    {ncs.map((n) => (
                      <li key={n.id} className="flex flex-wrap items-center gap-2 py-2">
                        <Link href={`/ncs/${n.id}`} className="font-medium text-primary hover:underline">{n.code}</Link>
                        <span className="text-muted-foreground">{n.observation.clause.number} · {n.observation.auditUnit.orgUnit.name} · {n.observation.auditUnit.audit.code}</span>
                        <StatusBadge className="ml-auto" value={NC_STATUS[n.status]} />
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1 font-medium">{title}</p>
      <div className="whitespace-pre-line text-muted-foreground">{children}</div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md border p-3">
      <p className="text-2xl font-semibold tabular-nums">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}
