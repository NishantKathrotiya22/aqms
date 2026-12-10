import { PencilIcon, PlusIcon, SearchIcon } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate, toInputDate } from "@/lib/format";
import { ROLE_LABEL } from "@/lib/labels";
import { MASTER_DATA_EDITORS } from "@/lib/permissions";
import type { Prisma } from "@/generated/prisma/client";
import { ParamSelect } from "../../reports/controls";
import { Pager } from "../../activity/pager";
import { saveCertification, saveUser } from "./actions";
import { ROLES, certStatus } from "./roles";
import { CertDialog, UserDialog } from "./user-dialogs";

export const metadata = { title: "Users & registers" };

const PAGE_SIZE = 25;
const TABS = ["users", "auditors", "auditees"] as const;

export default async function UsersPage({ searchParams }: PageProps<"/master/users">) {
  await requireUser(MASTER_DATA_EDITORS);
  const sp = await searchParams;
  const str = (v: unknown) => (typeof v === "string" ? v : undefined);
  const tab = TABS.find((t) => t === sp.tab) ?? "users";
  const q = str(sp.q)?.trim();
  const role = ROLES.find((r) => r === sp.role);
  const page = Math.max(1, Number(str(sp.page)) || 1);

  const where: Prisma.UserWhereInput = {
    role,
    OR: q ? [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }, { staffNo: { contains: q, mode: "insensitive" } }] : undefined,
  };
  const [total, users, units, auditors, auditeeUnits, counts] = await Promise.all([
    db.user.count({ where }),
    db.user.findMany({ where, orderBy: [{ active: "desc" }, { name: "asc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE, include: { orgUnit: { select: { code: true } } } }),
    db.orgUnit.findMany({ orderBy: { code: "asc" }, select: { id: true, code: true, name: true } }),
    db.user.findMany({ where: { OR: [{ role: "AUDITOR" }, { auditorCertNo: { not: null } }] }, orderBy: { auditorCertNo: "asc" }, include: { orgUnit: { select: { name: true } } } }),
    db.orgUnit.findMany({
      where: { members: { some: { role: "AUDITEE", active: true } } },
      orderBy: { code: "asc" },
      include: { parent: { select: { name: true } }, members: { where: { role: "AUDITEE", active: true }, orderBy: { name: "asc" }, select: { id: true, name: true, designation: true } } },
    }),
    db.user.groupBy({ by: ["role"], where: { active: true }, _count: true }),
  ]);

  const countOf = (r: string) => counts.find((c) => c.role === r)?._count ?? 0;
  const now = new Date();
  const statuses = auditors.map((a) => certStatus(a.auditorValidUntil, now)[1]);
  const unitOptions = units.map((u) => ({ id: u.id, label: `${u.code} · ${u.name}` }));
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const params = { tab: "users", q, role };

  return (
    <>
      <PageHeader
        title="Users & registers"
        description="User master, internal auditor register (B.vii) and auditee register (B.viii)."
        actions={<UserDialog trigger={<Button><PlusIcon /> Add user</Button>} action={saveUser.bind(null, null)} units={unitOptions} />}
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Active users" value={counts.reduce((s, c) => s + c._count, 0)} />
        <StatCard label="Internal auditors" value={countOf("AUDITOR")} hint="SOW A.i capacity: 75" />
        <StatCard label="Auditees" value={countOf("AUDITEE")} hint="SOW A.i capacity: 100" />
        <StatCard label="Certifications expired / expiring" value={`${statuses.filter((s) => s === "danger").length} / ${statuses.filter((s) => s === "warning").length}`} tone={statuses.includes("danger") ? "danger" : undefined} />
      </div>

      <Tabs defaultValue={tab}>
        <TabsList>
          <TabsTrigger value="users">All users</TabsTrigger>
          <TabsTrigger value="auditors">Auditor register</TabsTrigger>
          <TabsTrigger value="auditees">Auditee register</TabsTrigger>
        </TabsList>

        <TabsContent value="users">
          <Card>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <form className="flex items-center gap-2">
                  <input type="hidden" name="tab" value="users" />
                  {role && <input type="hidden" name="role" value={role} />}
                  <Input name="q" defaultValue={q} placeholder="Name, email or staff no." className="w-64" />
                  <Button type="submit" variant="outline" size="icon" aria-label="Search"><SearchIcon /></Button>
                </form>
                <ParamSelect name="role" value={role ?? "all"} params={params} options={[{ value: "all", label: "All roles" }, ...ROLES.map((r) => ({ value: r, label: ROLE_LABEL[r] }))]} />
                <span className="ml-auto text-sm text-muted-foreground">{total} user(s)</span>
              </div>
              <Table>
                <TableHeader>
                  <TableRow><TableHead>Staff No.</TableHead><TableHead>Name</TableHead><TableHead>Email</TableHead><TableHead>Role</TableHead><TableHead>Unit</TableHead><TableHead>Status</TableHead><TableHead /></TableRow>
                </TableHeader>
                <TableBody>
                  {users.map((u) => (
                    <TableRow key={u.id} className={u.active ? undefined : "text-muted-foreground"}>
                      <TableCell>{u.staffNo}</TableCell>
                      <TableCell className="font-medium">{u.name}<span className="block text-xs font-normal text-muted-foreground">{u.designation}</span></TableCell>
                      <TableCell>{u.email}</TableCell>
                      <TableCell>{ROLE_LABEL[u.role]}</TableCell>
                      <TableCell>{u.orgUnit?.code ?? "—"}</TableCell>
                      <TableCell><StatusBadge value={u.active ? ["Active", "success"] : ["Inactive", "neutral"]} /></TableCell>
                      <TableCell className="text-right">
                        <UserDialog
                          trigger={<Button variant="ghost" size="icon" aria-label={`Edit ${u.name}`}><PencilIcon /></Button>}
                          action={saveUser.bind(null, u.id)}
                          units={unitOptions}
                          user={{ staffNo: u.staffNo, name: u.name, email: u.email, role: u.role, designation: u.designation, orgUnitId: u.orgUnitId, active: u.active }}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <Pager page={page} pages={pages} params={params} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="auditors">
          <Card>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow><TableHead>Cert. No.</TableHead><TableHead>Name</TableHead><TableHead>Unit</TableHead><TableHead>Trained on</TableHead><TableHead>Valid until</TableHead><TableHead>Qualified clauses</TableHead><TableHead>Status</TableHead><TableHead /></TableRow>
                </TableHeader>
                <TableBody>
                  {auditors.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell>{a.auditorCertNo ?? "—"}</TableCell>
                      <TableCell className="font-medium">{a.name}<span className="block text-xs font-normal text-muted-foreground">{a.staffNo} · {a.designation}</span></TableCell>
                      <TableCell>{a.orgUnit?.name ?? "—"}</TableCell>
                      <TableCell>{fmtDate(a.auditorTrainedOn)}</TableCell>
                      <TableCell>{fmtDate(a.auditorValidUntil)}</TableCell>
                      <TableCell>{a.auditorQualifiedClauses ?? "—"}</TableCell>
                      <TableCell><StatusBadge value={certStatus(a.auditorValidUntil, now)} /></TableCell>
                      <TableCell className="text-right">
                        <CertDialog
                          trigger={<Button variant="ghost" size="icon" aria-label={`Edit certification of ${a.name}`}><PencilIcon /></Button>}
                          action={saveCertification.bind(null, a.id)}
                          cert={{ name: a.name, auditorCertNo: a.auditorCertNo, auditorTrainedOn: toInputDate(a.auditorTrainedOn), auditorValidUntil: toInputDate(a.auditorValidUntil), auditorQualifiedClauses: a.auditorQualifiedClauses }}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="auditees">
          <Card>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow><TableHead>Department / Section</TableHead><TableHead className="text-right">Auditees</TableHead><TableHead>Names</TableHead></TableRow>
                </TableHeader>
                <TableBody>
                  {auditeeUnits.map((u) => (
                    <TableRow key={u.id}>
                      <TableCell className="align-top font-medium">{u.name}<span className="block text-xs font-normal text-muted-foreground">{u.code}{u.parent && ` · ${u.parent.name}`}</span></TableCell>
                      <TableCell className="text-right align-top tabular-nums">{u.members.length}</TableCell>
                      <TableCell className="whitespace-normal text-sm">{u.members.map((m) => m.name).join(", ")}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </>
  );
}
