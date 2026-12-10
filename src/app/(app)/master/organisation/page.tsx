import { ListChecksIcon, PencilIcon, PlusIcon } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ROLE_LABEL } from "@/lib/labels";
import { MASTER_DATA_EDITORS } from "@/lib/permissions";
import type { Role } from "@/generated/prisma/client";
import { saveUnit, setUnitClauses } from "./actions";
import { ClausesDialog, UnitDialog } from "./unit-dialogs";

export const metadata = { title: "Organisation" };

// B.vi: functionality of each organisational role, as implemented in lib/permissions.ts.
const ROLE_FUNCTIONS: [Role, string][] = [
  ["TOP_MANAGEMENT", "Reviews audit outcomes and NC trends; grants or rejects special approvals for deviations (C.vii)."],
  ["ADMIN", "Administers the AS9100 QMS application: master data, users, formats; plans and schedules audits."],
  ["MR", "Named competent authority: plans audits, approves observations and CAPA, assigns NC owners, verifies closure."],
  ["MR_TEAM", "Supports the MR: audit planning and scheduling, meeting notices, NC assignment and effectiveness verification."],
  ["GROUP_DIRECTOR", "Head of a group: receives audit schedule and NC escalations for the group; may request deviations."],
  ["DIVISION_HEAD", "Head of a division: auditee head for the division; owns NC responses and may request deviations."],
  ["TEAM_HEAD", "Head of a section: auditee head; owns RCA and corrective action for section NCs; may request deviations."],
];

type UnitRow = Awaited<ReturnType<typeof loadUnits>>[number];
const loadUnits = () =>
  db.orgUnit.findMany({
    orderBy: { code: "asc" },
    include: {
      head: { select: { name: true } },
      applicableClauses: { select: { clauseId: true } },
      _count: { select: { members: true } },
    },
  });

export default async function OrganisationPage() {
  await requireUser(MASTER_DATA_EDITORS);
  const [units, leaves, tops, heads, holders] = await Promise.all([
    loadUnits(),
    db.clause.findMany({ where: { children: { none: {} } }, orderBy: { sortOrder: "asc" }, select: { id: true, number: true, title: true } }),
    db.clause.findMany({ where: { level: 1 }, orderBy: { sortOrder: "asc" }, select: { number: true, title: true } }),
    db.user.findMany({
      where: { active: true, role: { in: ["TOP_MANAGEMENT", "MR", "GROUP_DIRECTOR", "DIVISION_HEAD", "TEAM_HEAD"] } },
      orderBy: { name: "asc" },
      select: { id: true, name: true, designation: true },
    }),
    db.user.findMany({
      where: { active: true, role: { in: ROLE_FUNCTIONS.map(([r]) => r) } },
      orderBy: { name: "asc" },
      select: { id: true, name: true, role: true, designation: true },
    }),
  ]);

  const groups = tops.map((t) => ({ ...t, leaves: leaves.filter((l) => l.number.split(".")[0] === t.number) }));
  const unitOptions = units.filter((u) => u.type !== "SECTION").map((u) => ({ id: u.id, label: `${u.code} · ${u.name}` }));
  const headOptions = heads.map((h) => ({ id: h.id, label: `${h.name}${h.designation ? ` — ${h.designation}` : ""}` }));

  // Depth-first ordering of the tree for an indented table.
  const ordered: { unit: UnitRow; depth: number }[] = [];
  const walk = (parentId: string | null, depth: number) =>
    units.filter((u) => u.parentId === parentId).forEach((unit) => { ordered.push({ unit, depth }); walk(unit.id, depth + 1); });
  walk(null, 0);

  return (
    <>
      <PageHeader
        title="Organisation"
        description="Organisation structure, unit heads and applicable AS9100D clauses (SOW B.v, B.vi, A.vii)."
        actions={<UnitDialog trigger={<Button><PlusIcon /> Add unit</Button>} action={saveUnit.bind(null, null)} units={unitOptions} heads={headOptions} />}
      />

      <Card>
        <CardHeader>
          <CardTitle>Organisation tree</CardTitle>
          <CardDescription>{units.length} units · {units.filter((u) => u.auditable).length} auditable</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow><TableHead>Unit</TableHead><TableHead>Type</TableHead><TableHead>Head</TableHead><TableHead>Function</TableHead><TableHead className="text-right">Staff</TableHead><TableHead className="text-right">Clauses</TableHead><TableHead /></TableRow>
            </TableHeader>
            <TableBody>
              {ordered.map(({ unit: u, depth }) => (
                <TableRow key={u.id}>
                  <TableCell style={{ paddingLeft: `${depth * 1.5 + 0.5}rem` }}>
                    <span className={depth === 0 ? "font-semibold" : "font-medium"}>{u.name}</span>
                    <span className="block text-xs text-muted-foreground">{u.code}{!u.auditable && " · not auditable"}</span>
                  </TableCell>
                  <TableCell><StatusBadge value={u.type === "GROUP" ? ["Group", "purple"] : u.type === "DIVISION" ? ["Division", "info"] : ["Section", "neutral"]} /></TableCell>
                  <TableCell>{u.head?.name ?? <span className="text-muted-foreground">—</span>}</TableCell>
                  <TableCell className="max-w-80 truncate text-sm text-muted-foreground" title={u.function ?? undefined}>{u.function ?? "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">{u._count.members}</TableCell>
                  <TableCell className="text-right tabular-nums">{u.applicableClauses.length}</TableCell>
                  <TableCell className="whitespace-nowrap text-right">
                    <ClausesDialog
                      trigger={<Button variant="ghost" size="sm"><ListChecksIcon /> Clauses</Button>}
                      title={u.name}
                      action={setUnitClauses.bind(null, u.id)}
                      groups={groups}
                      selected={u.applicableClauses.map((c) => c.clauseId)}
                    />
                    <UnitDialog
                      trigger={<Button variant="ghost" size="icon" aria-label={`Edit ${u.code}`}><PencilIcon /></Button>}
                      action={saveUnit.bind(null, u.id)}
                      unit={{ code: u.code, name: u.name, type: u.type, parentId: u.parentId, headId: u.headId, function: u.function, auditable: u.auditable }}
                      units={unitOptions.filter((o) => o.id !== u.id)}
                      heads={headOptions}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Organisation roles</CardTitle>
          <CardDescription>Role holders and their functionality in the internal audit process (SOW B.vi).</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow><TableHead className="w-48">Role</TableHead><TableHead>Functionality</TableHead><TableHead>Holders</TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {ROLE_FUNCTIONS.map(([role, text]) => {
                const people = holders.filter((h) => h.role === role);
                return (
                  <TableRow key={role}>
                    <TableCell className="align-top font-medium">{ROLE_LABEL[role]}<span className="block text-xs font-normal text-muted-foreground">{people.length} holder(s)</span></TableCell>
                    <TableCell className="min-w-64 whitespace-normal align-top text-sm">{text}</TableCell>
                    <TableCell className="whitespace-normal align-top text-sm">
                      {people.slice(0, 6).map((p) => p.name).join(", ")}
                      {people.length > 6 && <span className="text-muted-foreground"> and {people.length - 6} more</span>}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </>
  );
}
