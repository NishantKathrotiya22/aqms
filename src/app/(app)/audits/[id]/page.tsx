import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarClockIcon, PencilIcon, PrinterIcon, Trash2Icon, UsersIcon } from "lucide-react";
import { ActionButton, ActionForm, SubmitButton } from "@/components/action-form";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { StatCard } from "@/components/stat-card";
import { EmptyState } from "@/components/empty-state";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate, fmtDateTime, fmtTime, toInputDate, toInputDateTime } from "@/lib/format";
import { AUDIT_STATUS, NC_STATUS, OBS_CATEGORY, ROLE_LABEL } from "@/lib/labels";
import { AUDIT_PLANNERS, can } from "@/lib/permissions";
import type { AuditStatus, MeetingType, NcStatus, ObservationCategory } from "@/generated/prisma/client";
import {
  addAuditUnit, changeAuditStatus, generateAuditChecklists, recordAttendance, releaseSchedule, removeAuditUnit, saveMeeting, sendMeetingNotice, updateSlot,
} from "../actions";
import { FormDialog } from "../form-dialog";
import { statusBlockers, topGroupMap } from "../shared";
import { SlotFields, type AuditorOption } from "./slot-fields";

const EDITABLE: AuditStatus[] = ["DRAFT", "SCHEDULED", "IN_PROGRESS"];
const TABS = ["schedule", "checklists", "meetings", "status", "findings"] as const;

export async function generateMetadata({ params }: PageProps<"/audits/[id]">) {
  const { id } = await params;
  const audit = await db.audit.findUnique({ where: { id }, select: { code: true } });
  return { title: audit?.code ?? "Audit" };
}

export default async function AuditPage({ params, searchParams }: PageProps<"/audits/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const { tab } = await searchParams;

  const audit = await db.audit.findUnique({
    where: { id },
    include: {
      leadAuditor: { select: { id: true, name: true, designation: true } },
      createdBy: { select: { name: true } },
      scope: { select: { clauseId: true } },
      units: {
        orderBy: { scheduledStart: "asc" },
        include: {
          orgUnit: { select: { id: true, name: true, code: true, function: true, head: { select: { id: true, name: true } }, applicableClauses: { select: { clauseId: true } } } },
          auditors: { select: { id: true, name: true }, orderBy: { name: "asc" } },
          auditees: { select: { id: true, name: true }, orderBy: { name: "asc" } },
          _count: { select: { checklistItems: true } },
          observations: { select: { category: true, status: true, nc: { select: { status: true } } } },
        },
      },
      meetings: { include: { attendance: { include: { user: { select: { id: true, name: true, role: true, designation: true } } }, orderBy: { user: { name: "asc" } } } } },
    },
  });
  if (!audit) notFound();

  const planner = can(user.role, AUDIT_PLANNERS);
  const editable = planner && EDITABLE.includes(audit.status);
  const isDraft = audit.status === "DRAFT";
  const released = !!audit.releasedAt;
  const scope = new Set(audit.scope.map((s) => s.clauseId));
  const inScope = (u: (typeof audit.units)[number]) => u.orgUnit.applicableClauses.filter((c) => scope.has(c.clauseId)).length;
  const mine = (u: (typeof audit.units)[number]) => [...u.auditors, ...u.auditees].some((p) => p.id === user.id) || u.orgUnit.head?.id === user.id;

  // Planner-only lookups for editing.
  const [auditorUsers, members, freeUnits, groupOf, answered] = editable
    ? await Promise.all([
        db.user.findMany({ where: { role: "AUDITOR", active: true }, orderBy: { name: "asc" }, select: { id: true, name: true, orgUnitId: true, auditorValidUntil: true, orgUnit: { select: { code: true } } } }),
        db.user.findMany({ where: { active: true, orgUnitId: { in: audit.units.map((u) => u.orgUnitId) } }, orderBy: { name: "asc" }, select: { id: true, name: true, designation: true, orgUnitId: true } }),
        isDraft ? db.orgUnit.findMany({ where: { auditable: true, id: { notIn: audit.units.map((u) => u.orgUnitId) } }, orderBy: { code: "asc" }, select: { id: true, name: true, code: true } }) : [],
        topGroupMap(),
        db.checklistItem.count({ where: { auditUnit: { auditId: id }, response: { not: "PENDING" } } }),
      ])
    : [[], [], [], new Map<string, string>(), 0];
  const auditorOptions = (orgUnitId: string): AuditorOption[] =>
    auditorUsers.map((a) => ({
      id: a.id, name: a.name, unit: a.orgUnit?.code ?? "",
      conflict: !!a.orgUnitId && groupOf.get(a.orgUnitId) === groupOf.get(orgUnitId),
      certExpired: !a.auditorValidUntil || a.auditorValidUntil < audit.endDate,
    }));

  const releaseProblems = [
    !audit.leadAuditor && "Lead auditor is not set.",
    !audit.units.length && "No departments in the schedule.",
    ...audit.units.filter((u) => !u.auditors.length).map((u) => `${u.orgUnit.name}: no auditor assigned.`),
    ...audit.units.filter((u) => !u.auditees.length).map((u) => `${u.orgUnit.name}: no auditee assigned.`),
  ].filter((x): x is string => !!x);
  const startBlockers = audit.status === "SCHEDULED" ? await statusBlockers(id, "IN_PROGRESS") : [];
  const closeBlockers = audit.status === "REPORTING" ? await statusBlockers(id, "CLOSED") : [];

  const observations = audit.units.flatMap((u) => u.observations);
  const byCategory = (c: ObservationCategory) => observations.filter((o) => o.category === c).length;
  const ncs = observations.flatMap((o) => (o.nc ? [o.nc] : []));
  const byNcStatus = (s: NcStatus) => ncs.filter((n) => n.status === s).length;
  const totalItems = audit.units.reduce((n, u) => n + u._count.checklistItems, 0);
  const defaultTab = TABS.find((t) => t === tab) ?? "schedule";

  return (
    <>
      <PageHeader
        title={<span className="flex flex-wrap items-center gap-3">{audit.code} <StatusBadge value={AUDIT_STATUS[audit.status]} /></span>}
        description={`${audit.title} · ${fmtDate(audit.startDate)} – ${fmtDate(audit.endDate)}`}
        actions={
          <Button asChild variant="outline">
            <Link href={`/audits/${id}/plan`}><PrinterIcon /> Audit plan</Link>
          </Button>
        }
      />

      <Card className="mb-6">
        <CardContent className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2"><p className="text-muted-foreground">Objective</p><p>{audit.objective ?? "—"}</p></div>
          <div className="sm:col-span-2"><p className="text-muted-foreground">Criteria</p><p>{audit.criteria}</p></div>
          <div><p className="text-muted-foreground">Lead auditor</p><p className="font-medium">{audit.leadAuditor?.name ?? "Not set"}</p></div>
          <div><p className="text-muted-foreground">Scope</p><p>{scope.size} clauses · {audit.units.length} departments</p></div>
          <div><p className="text-muted-foreground">Planned by</p><p>{audit.createdBy.name}</p></div>
          <div><p className="text-muted-foreground">Schedule released</p><p>{fmtDateTime(audit.releasedAt)}</p></div>
        </CardContent>
      </Card>

      <Tabs defaultValue={defaultTab}>
        <TabsList className="flex-wrap">
          <TabsTrigger value="schedule">Schedule &amp; team</TabsTrigger>
          <TabsTrigger value="checklists">Checklists</TabsTrigger>
          <TabsTrigger value="meetings">Meetings</TabsTrigger>
          <TabsTrigger value="status">Status</TabsTrigger>
          <TabsTrigger value="findings">Findings</TabsTrigger>
        </TabsList>

        {/* ─── Schedule & team (A.ii, A.v, A.vii) ─── */}
        <TabsContent value="schedule" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Department schedule</CardTitle>
              <CardDescription>
                {editable ? "Edit a slot to change timing or the audit team. Rescheduling a released slot notifies everyone concerned." : "Read-only view."}
                {audit.units.some(mine) && " Your slots are highlighted."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {audit.units.length === 0 ? (
                <EmptyState title="No departments yet" description="Add departments to build the schedule." />
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Department</TableHead>
                        <TableHead>When</TableHead>
                        <TableHead>Auditors</TableHead>
                        <TableHead>Auditees</TableHead>
                        <TableHead>Head</TableHead>
                        <TableHead>Assistance</TableHead>
                        <TableHead />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {audit.units.map((u) => (
                        <TableRow key={u.id} className={mine(u) ? "bg-blue-50/70 hover:bg-blue-50" : undefined}>
                          <TableCell className="align-top">
                            <p className="font-medium">{u.orgUnit.name}</p>
                            <p className="text-xs text-muted-foreground">{u.orgUnit.code}</p>
                            {mine(u) && <Badge className="mt-1">My slot</Badge>}
                          </TableCell>
                          <TableCell className="align-top whitespace-nowrap">
                            <p>{fmtDate(u.scheduledStart)}</p>
                            <p className="text-xs text-muted-foreground">{fmtTime(u.scheduledStart)}–{fmtTime(u.scheduledEnd)}</p>
                            {u.rescheduleCount > 0 && (
                              <p className="mt-1 max-w-48 text-xs whitespace-normal text-amber-700">
                                Rescheduled ×{u.rescheduleCount}{u.rescheduleNote && `: ${u.rescheduleNote}`}
                              </p>
                            )}
                          </TableCell>
                          <TableCell className="align-top text-xs">
                            {u.auditors.length ? u.auditors.map((a) => <p key={a.id}>{a.name}{a.id === audit.leadAuditorId && " (lead)"}</p>) : <span className="text-red-600">None</span>}
                          </TableCell>
                          <TableCell className="align-top text-xs">
                            {u.auditees.length ? u.auditees.map((a) => <p key={a.id}>{a.name}</p>) : <span className="text-red-600">None</span>}
                          </TableCell>
                          <TableCell className="align-top text-xs">{u.orgUnit.head?.name ?? "—"}</TableCell>
                          <TableCell className="max-w-56 align-top text-xs whitespace-normal">
                            <p className="font-medium">{inScope(u)} applicable clauses</p>
                            <p className="text-muted-foreground">{u.orgUnit.function ?? "—"}</p>
                          </TableCell>
                          <TableCell className="align-top">
                            <div className="flex justify-end gap-1">
                              {editable && (
                                <FormDialog
                                  trigger={<Button size="icon-sm" variant="ghost" aria-label="Edit slot"><PencilIcon /></Button>}
                                  title={`${u.orgUnit.name} – slot & team`}
                                  description={`${audit.code} · ${u.orgUnit.function ?? ""}`}
                                  action={updateSlot.bind(null, u.id)}
                                >
                                  <SlotFields
                                    date={toInputDate(u.scheduledStart)} start={fmtTime(u.scheduledStart)} end={fmtTime(u.scheduledEnd)} released={released}
                                    auditors={auditorOptions(u.orgUnitId)} selectedAuditors={u.auditors.map((a) => a.id)}
                                    auditees={members.filter((m) => m.orgUnitId === u.orgUnitId)} selectedAuditees={u.auditees.map((a) => a.id)}
                                  />
                                </FormDialog>
                              )}
                              {editable && isDraft && (
                                <ActionButton size="icon-sm" variant="ghost" aria-label="Remove department" action={removeAuditUnit.bind(null, u.id)} confirm={`Remove ${u.orgUnit.name} from this audit?`}>
                                  <Trash2Icon />
                                </ActionButton>
                              )}
                              <Button asChild size="sm" variant="outline">
                                <Link href={`/audits/${id}/units/${u.id}`}>Open</Link>
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

          {editable && isDraft && freeUnits.length > 0 && (
            <Card>
              <CardHeader><CardTitle>Add department</CardTitle></CardHeader>
              <CardContent>
                <ActionForm action={addAuditUnit.bind(null, id)} className="flex flex-wrap items-center gap-2" resetOnSuccess>
                  <Select name="orgUnitId" required>
                    <SelectTrigger className="w-80"><SelectValue placeholder="Select a department" /></SelectTrigger>
                    <SelectContent>
                      {freeUnits.map((u) => <SelectItem key={u.id} value={u.id}>{u.name} ({u.code})</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <SubmitButton>Add</SubmitButton>
                </ActionForm>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* ─── Checklists (A.x) ─── */}
        <TabsContent value="checklists">
          <Card>
            <CardHeader>
              <CardTitle>Auto-generated checklists</CardTitle>
              <CardDescription>Each department&apos;s checklist = questions for its applicable clauses within the audit scope. Generated automatically on release for departments without one.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {planner && (audit.status === "DRAFT" || audit.status === "SCHEDULED") && (
                <div className="flex flex-wrap gap-2">
                  <ActionButton action={generateAuditChecklists.bind(null, id, false)}>Generate checklists</ActionButton>
                  {totalItems > 0 && (
                    <ActionButton variant="outline" disabled={answered > 0} action={generateAuditChecklists.bind(null, id, true)} confirm="Delete and regenerate all checklists for this audit?">
                      Regenerate all
                    </ActionButton>
                  )}
                  {answered > 0 && <p className="self-center text-xs text-muted-foreground">Regeneration is locked – responses have been recorded.</p>}
                </div>
              )}
              <Table>
                <TableHeader>
                  <TableRow><TableHead>Department</TableHead><TableHead className="text-right">Applicable clauses in scope</TableHead><TableHead className="text-right">Checklist items</TableHead></TableRow>
                </TableHeader>
                <TableBody>
                  {audit.units.map((u) => (
                    <TableRow key={u.id}>
                      <TableCell>{u.orgUnit.name}</TableCell>
                      <TableCell className="text-right tabular-nums">{inScope(u)}</TableCell>
                      <TableCell className="text-right tabular-nums">{u._count.checklistItems || <span className="text-muted-foreground">Not generated</span>}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ─── Meetings (A.ix, C.viii) ─── */}
        <TabsContent value="meetings" className="grid gap-4 lg:grid-cols-2">
          {(["OPENING", "CLOSING"] as const).map((type) => (
            <MeetingCard
              key={type}
              type={type}
              auditId={id}
              meeting={audit.meetings.find((m) => m.type === type)}
              canEdit={planner && !["CLOSED", "CANCELLED"].includes(audit.status)}
              canRecord={planner && ["SCHEDULED", "IN_PROGRESS", "REPORTING"].includes(audit.status)}
              defaultAt={type === "OPENING" ? audit.startDate : audit.endDate}
            />
          ))}
        </TabsContent>

        {/* ─── Status ─── */}
        <TabsContent value="status">
          <Card>
            <CardHeader>
              <CardTitle>Audit workflow</CardTitle>
              <CardDescription>Draft → Schedule released → In progress → Reporting → Closed.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm">Current status: <StatusBadge value={AUDIT_STATUS[audit.status]} /></p>
              {!planner && <p className="text-sm text-muted-foreground">Status changes are made by the MR office.</p>}
              {planner && (
                <>
                  {isDraft && <Transition label="Release schedule" blockers={releaseProblems} action={releaseSchedule.bind(null, id)} hint="Notifies all auditors, auditees, unit heads and the MR team with their department and slot." />}
                  {audit.status === "SCHEDULED" && <Transition label="Start audit" blockers={startBlockers} action={changeAuditStatus.bind(null, id, "IN_PROGRESS")} />}
                  {audit.status === "IN_PROGRESS" && <Transition label="Move to reporting" blockers={[]} action={changeAuditStatus.bind(null, id, "REPORTING")} hint="Fieldwork complete; findings are reviewed, approved and communicated." />}
                  {audit.status === "REPORTING" && <Transition label="Close audit" blockers={closeBlockers} action={changeAuditStatus.bind(null, id, "CLOSED")} />}
                  {!["CLOSED", "CANCELLED"].includes(audit.status) && (
                    <div className="border-t pt-4">
                      <ActionButton variant="destructive" action={changeAuditStatus.bind(null, id, "CANCELLED")} confirm={`Cancel ${audit.code}? All participants will be notified. This cannot be undone.`}>
                        Cancel audit
                      </ActionButton>
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ─── Findings summary ─── */}
        <TabsContent value="findings" className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {(Object.keys(OBS_CATEGORY) as ObservationCategory[]).map((c) => <StatCard key={c} label={OBS_CATEGORY[c][0]} value={byCategory(c)} />)}
          </div>
          <Card>
            <CardHeader><CardTitle>Non-conformities by status</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              {ncs.length === 0 && <p className="text-sm text-muted-foreground">No NCs raised in this audit.</p>}
              {(Object.keys(NC_STATUS) as NcStatus[]).filter(byNcStatus).map((s) => (
                <span key={s} className="flex items-center gap-2 text-sm"><StatusBadge value={NC_STATUS[s]} /> <span className="tabular-nums">{byNcStatus(s)}</span></span>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>By department</CardTitle></CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Department</TableHead><TableHead className="text-right">Observations</TableHead><TableHead className="text-right">NCs</TableHead>
                    <TableHead className="text-right">Open NCs</TableHead><TableHead>Fieldwork</TableHead><TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {audit.units.map((u) => {
                    const unitNcs = u.observations.filter((o) => o.nc);
                    return (
                      <TableRow key={u.id} className={mine(u) ? "bg-blue-50/70 hover:bg-blue-50" : undefined}>
                        <TableCell className="font-medium">{u.orgUnit.name}</TableCell>
                        <TableCell className="text-right tabular-nums">{u.observations.length}</TableCell>
                        <TableCell className="text-right tabular-nums">{unitNcs.length}</TableCell>
                        <TableCell className="text-right tabular-nums">{unitNcs.filter((o) => o.nc!.status !== "CLOSED").length}</TableCell>
                        <TableCell className="text-xs">{u.completedAt ? `Completed ${fmtDate(u.completedAt)}` : "Pending"}</TableCell>
                        <TableCell className="text-right">
                          <Link href={`/audits/${id}/units/${u.id}`} className="text-sm font-medium text-primary hover:underline">Open department</Link>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </>
  );
}

function Transition({ label, blockers, action, hint }: { label: string; blockers: string[]; action: () => ReturnType<typeof releaseSchedule>; hint?: string }) {
  return (
    <div className="space-y-2">
      {blockers.length > 0 && (
        <Alert>
          <AlertTitle>Before you can {label.toLowerCase()}</AlertTitle>
          <AlertDescription><ul className="list-disc pl-4">{blockers.map((b) => <li key={b}>{b}</li>)}</ul></AlertDescription>
        </Alert>
      )}
      <ActionButton action={action} disabled={blockers.length > 0}>{label}</ActionButton>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

type MeetingWithAttendance = {
  id: string; scheduledAt: Date; venue: string; agenda: string | null; minutes: string | null; notifiedAt: Date | null; heldAt: Date | null;
  attendance: { present: boolean; user: { id: string; name: string; role: keyof typeof ROLE_LABEL; designation: string | null } }[];
};

function MeetingCard({ type, auditId, meeting, canEdit, canRecord, defaultAt }: {
  type: MeetingType; auditId: string; meeting?: MeetingWithAttendance; canEdit: boolean; canRecord: boolean; defaultAt: Date;
}) {
  const title = type === "OPENING" ? "Opening meeting" : "Closing meeting";
  const present = meeting?.attendance.filter((a) => a.present).length ?? 0;
  const invited = meeting?.attendance.length ?? 0;
  const pct = invited ? Math.round((present / invited) * 100) : 0;
  const at = meeting?.scheduledAt ?? new Date(new Date(defaultAt).setHours(type === "OPENING" ? 9 : 16, 0, 0, 0));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><CalendarClockIcon className="size-4" /> {title}</CardTitle>
        <CardDescription>
          {!meeting ? "Not scheduled yet." : meeting.heldAt ? `Held ${fmtDateTime(meeting.heldAt)}` : meeting.notifiedAt ? `Notice sent ${fmtDateTime(meeting.notifiedAt)}` : "Scheduled – notice not sent."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {meeting && (
          <div className="space-y-1">
            <p><span className="text-muted-foreground">When:</span> {fmtDateTime(meeting.scheduledAt)}</p>
            <p><span className="text-muted-foreground">Venue:</span> {meeting.venue}</p>
            {meeting.agenda && <p><span className="text-muted-foreground">Agenda:</span> {meeting.agenda}</p>}
          </div>
        )}

        {invited > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5"><UsersIcon className="size-4" /> {invited} invited</span>
              {meeting?.heldAt && <span className="font-medium tabular-nums">{present} present · {pct}%</span>}
            </div>
            {meeting?.heldAt && <Progress value={pct} />}
          </div>
        )}

        {meeting?.minutes && (
          <div>
            <p className="text-muted-foreground">Minutes</p>
            <p className="whitespace-pre-wrap">{meeting.minutes}</p>
          </div>
        )}

        {meeting?.heldAt && invited > 0 && (
          <details className="rounded-md border p-2">
            <summary className="cursor-pointer text-sm font-medium">Attendance register</summary>
            <ul className="mt-2 max-h-64 space-y-1 overflow-y-auto">
              {meeting.attendance.map((a) => (
                <li key={a.user.id} className="flex items-center justify-between gap-2 text-xs">
                  <span>{a.user.name} <span className="text-muted-foreground">· {ROLE_LABEL[a.user.role]}</span></span>
                  <StatusBadge value={a.present ? ["Present", "success"] : ["Absent", "neutral"]} />
                </li>
              ))}
            </ul>
          </details>
        )}

        {!meeting?.heldAt && (
          <div className="flex flex-wrap gap-2">
            {canEdit && (
              <FormDialog
                trigger={<Button variant="outline">{meeting ? "Edit details" : "Schedule meeting"}</Button>}
                title={title}
                action={saveMeeting.bind(null, auditId, type)}
              >
                <div className="space-y-2">
                  <Label htmlFor={`${type}-at`}>Date & time</Label>
                  <Input id={`${type}-at`} name="scheduledAt" type="datetime-local" required defaultValue={toInputDateTime(at)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`${type}-venue`}>Venue</Label>
                  <Input id={`${type}-venue`} name="venue" required defaultValue={meeting?.venue ?? "Conference Hall – Admin Block"} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`${type}-agenda`}>Agenda</Label>
                  <Textarea id={`${type}-agenda`} name="agenda" rows={3} defaultValue={meeting?.agenda ?? (type === "OPENING" ? "Audit objective, scope, criteria, schedule, confidentiality, communication channel." : "Presentation of findings, NC classification, timelines for corrective action.")} />
                </div>
              </FormDialog>
            )}
            {canEdit && meeting && (
              <ActionButton action={sendMeetingNotice.bind(null, meeting.id)} variant={meeting.notifiedAt ? "outline" : "default"}>
                {meeting.notifiedAt ? "Re-send notice" : "Send notice"}
              </ActionButton>
            )}
            {canRecord && meeting?.notifiedAt && (
              <FormDialog
                trigger={<Button>Record attendance & minutes</Button>}
                title={`${title} – attendance & minutes`}
                description="Tick the invitees who attended."
                action={recordAttendance.bind(null, meeting.id)}
              >
                <div className="space-y-2">
                  <Label htmlFor={`${type}-held`}>Held at</Label>
                  <Input id={`${type}-held`} name="heldAt" type="datetime-local" required defaultValue={toInputDateTime(meeting.scheduledAt)} />
                </div>
                <div className="space-y-2">
                  <Label>Attendees ({invited} invited)</Label>
                  <div className="max-h-64 space-y-1.5 overflow-y-auto rounded-md border p-2">
                    {meeting.attendance.map((a) => (
                      <label key={a.user.id} className="flex items-center gap-2 text-sm">
                        <Checkbox name="present" value={a.user.id} defaultChecked={a.present} />
                        <span>{a.user.name} <span className="text-muted-foreground">· {ROLE_LABEL[a.user.role]}</span></span>
                      </label>
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`${type}-minutes`}>Minutes</Label>
                  <Textarea id={`${type}-minutes`} name="minutes" rows={4} required />
                </div>
              </FormDialog>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
