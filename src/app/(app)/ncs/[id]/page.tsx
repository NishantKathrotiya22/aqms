import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { CheckIcon, FileTextIcon, MailIcon, PrinterIcon, TriangleAlertIcon } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtBytes, fmtDate, fmtDateTime, toInputDate } from "@/lib/format";
import { ESCALATION_LABEL, NC_STATUS, OBS_CATEGORY } from "@/lib/labels";
import { CAPA_APPROVERS, NC_VERIFIERS, can } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { currentDue, isOverdue } from "@/lib/nc-due";
import { loadNcDetail } from "./data";
import { decideCapa, reportImplementation, saveCapa, verifyNc } from "./actions";
import { Fishbone, RcaForm, type RcaData } from "./rca-form";

export const metadata = { title: "Non-conformity" };

export default async function NcDetailPage({ params }: PageProps<"/ncs/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const nc = await loadNcDetail(id);
  if (!nc) notFound();
  const obs = nc.observation;
  const unit = obs.auditUnit;
  const activity = await db.activityLog.findMany({
    where: { OR: [{ entity: "NonConformity", entityId: nc.id }, { entity: "Observation", entityId: obs.id }] },
    include: { user: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
  });

  const isOwner = nc.ownerId === user.id;
  const canVerify = can(user.role, NC_VERIFIERS) || unit.audit.leadAuditorId === user.id;
  const due = currentDue(nc);
  const overdue = isOverdue(nc);
  const rca = nc.rcaData as RcaData;
  const effect = `${obs.clause.number} – ${obs.statement.slice(0, 90)}${obs.statement.length > 90 ? "…" : ""}`;

  const steps = [
    { label: "Raised", at: nc.createdAt },
    { label: "RCA / CAPA submitted", at: nc.submittedAt },
    { label: "CAPA approved", at: nc.capaApprovedAt },
    { label: "Implemented", at: nc.implementedAt },
    { label: "Verified & closed", at: nc.closedAt },
  ];
  const reached = { OPEN: 0, CAPA_REJECTED: 0, CAPA_SUBMITTED: 1, IN_IMPLEMENTATION: 2, PENDING_VERIFICATION: 3, CLOSED: 4 }[nc.status];

  return (
    <>
      <PageHeader
        title={<span className="flex flex-wrap items-center gap-2">{nc.code} <StatusBadge value={NC_STATUS[nc.status]} /> <StatusBadge value={OBS_CATEGORY[obs.category]} />{nc.escalationLevel > 0 && <StatusBadge value={[`Escalated L${nc.escalationLevel} · ${ESCALATION_LABEL[nc.escalationLevel]}`, "danger"]} />}</span>}
        description={<>{unit.orgUnit.name} · Clause {obs.clause.number} {obs.clause.title} · <Link className="text-primary hover:underline" href={`/audits/${unit.audit.id}/units/${unit.id}`}>{unit.audit.code}</Link></>}
        actions={
          <>
            <Button variant="outline" asChild><Link href={`/ncs/${nc.id}/print`}><PrinterIcon /> NC report</Link></Button>
            <Button variant="outline" asChild><Link href={`/ncs/${nc.id}/ion`}><MailIcon /> Inter Office Note</Link></Button>
          </>
        }
      />

      {overdue && due?.date && (
        <Alert variant="destructive" className="mb-6">
          <TriangleAlertIcon />
          <AlertTitle>Overdue</AlertTitle>
          <AlertDescription>{due.label} was {fmtDate(due.date)}. The NC is escalated automatically until resolved.</AlertDescription>
        </Alert>
      )}

      <Card className="mb-6">
        <CardContent>
          <ol className="grid gap-4 sm:grid-cols-5">
            {steps.map((s, i) => {
              const done = i <= reached;
              const current = i === reached + 1;
              return (
                <li key={s.label} className="flex items-start gap-2 sm:flex-col">
                  <div className="flex w-full items-center gap-2">
                    <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-semibold", done ? "border-emerald-600 bg-emerald-600 text-white" : current ? "border-primary text-primary" : "border-muted text-muted-foreground")}>
                      {done ? <CheckIcon className="size-4" /> : i + 1}
                    </span>
                    {i < steps.length - 1 && <span className={cn("hidden h-0.5 flex-1 sm:block", done ? "bg-emerald-600" : "bg-muted")} />}
                  </div>
                  <div>
                    <p className={cn("text-sm font-medium", !done && !current && "text-muted-foreground")}>{s.label}</p>
                    <p className="text-xs text-muted-foreground">{s.at ? fmtDate(s.at) : current ? "In progress" : "—"}</p>
                  </div>
                </li>
              );
            })}
          </ol>
          {nc.status === "CAPA_REJECTED" && nc.capaRemarks && <p className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">CAPA returned by MR: {nc.capaRemarks}</p>}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* ── Action panels by role and status ── */}
          {isOwner && (nc.status === "OPEN" || nc.status === "CAPA_REJECTED") && (
            <Card className="border-primary/40">
              <CardHeader>
                <CardTitle>Root cause analysis &amp; corrective action</CardTitle>
                <CardDescription>Due {fmtDate(nc.responseDue)}. Save a draft any time; submit when complete for MR approval.</CardDescription>
              </CardHeader>
              <CardContent>
                <RcaForm
                  action={saveCapa.bind(null, nc.id)}
                  effect={effect}
                  initial={{ rcaMethod: nc.rcaMethod, rcaData: rca, rootCause: nc.rootCause, correction: nc.correction, correctiveAction: nc.correctiveAction, actionTargetDate: toInputDate(nc.actionTargetDate) }}
                />
              </CardContent>
            </Card>
          )}

          {can(user.role, CAPA_APPROVERS) && nc.status === "CAPA_SUBMITTED" && (
            <ActionPanel title="CAPA approval" description="Review the analysis below. Approving moves the NC to implementation.">
              <div className="grid gap-4 md:grid-cols-2">
                <ActionForm action={decideCapa.bind(null, nc.id, true)} className="space-y-2 rounded-md border border-emerald-200 p-3">
                  <Textarea name="remarks" rows={3} placeholder="Remarks (optional)" />
                  <SubmitButton className="w-full">Approve CAPA</SubmitButton>
                </ActionForm>
                <ActionForm action={decideCapa.bind(null, nc.id, false)} className="space-y-2 rounded-md border border-red-200 p-3">
                  <Textarea name="remarks" rows={3} required minLength={5} placeholder="What must be revised" />
                  <SubmitButton variant="destructive" className="w-full">Return to owner</SubmitButton>
                </ActionForm>
              </div>
            </ActionPanel>
          )}

          {isOwner && nc.status === "IN_IMPLEMENTATION" && (
            <ActionPanel title="Report implementation" description={`Target date ${fmtDate(nc.actionTargetDate)}. Describe what was done; the MR team and lead auditor will verify effectiveness.`}>
              {nc.effective === false && nc.verificationRemarks && <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">Previous verification found the action not effective: {nc.verificationRemarks}</p>}
              <ActionForm action={reportImplementation.bind(null, nc.id)} className="space-y-3">
                <Textarea name="note" rows={3} required minLength={5} placeholder="e.g. Procedure revised to Rev 04, staff briefed, records attached in evidence" />
                <SubmitButton>Mark implemented</SubmitButton>
              </ActionForm>
            </ActionPanel>
          )}

          {canVerify && nc.status === "PENDING_VERIFICATION" && (
            <ActionPanel title="Verify effectiveness" description="Record what was checked. Effective closes the NC; not effective returns it to implementation.">
              <VerifyForms id={nc.id} />
            </ActionPanel>
          )}

          {/* ── Finding ── */}
          <Card>
            <CardHeader><CardTitle>Finding</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p>{obs.statement}</p>
              {obs.objectiveEvidence && <p className="text-muted-foreground"><span className="font-medium text-foreground">Objective evidence: </span>{obs.objectiveEvidence}</p>}
              <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
                <Def k="Observation">{obs.code}</Def>
                <Def k="Raised by">{obs.raisedBy.name}, {fmtDate(obs.createdAt)}</Def>
                <Def k="Approved by">{obs.approvedBy ? `${obs.approvedBy.name}, ${fmtDate(obs.approvedAt)}` : "—"}</Def>
                <Def k="Communicated">{fmtDate(obs.communicatedAt)}</Def>
                <Def k="NC owner">{nc.owner.name}{nc.owner.designation && <span className="text-muted-foreground"> · {nc.owner.designation}</span>}</Def>
                <Def k="Response due">{fmtDate(nc.responseDue)}</Def>
              </dl>
            </CardContent>
          </Card>

          {/* ── RCA / CAPA record (read-only unless the owner is editing above) ── */}
          {nc.rcaMethod && !(isOwner && (nc.status === "OPEN" || nc.status === "CAPA_REJECTED")) && (
            <Card>
              <CardHeader>
                <CardTitle>Root cause analysis – {nc.rcaMethod === "FIVE_WHY" ? "5-Why" : "Fishbone"}</CardTitle>
                {nc.submittedAt && <CardDescription>Submitted {fmtDateTime(nc.submittedAt)}</CardDescription>}
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                {nc.rcaMethod === "FIVE_WHY" ? (
                  <ol className="space-y-1.5">
                    {(rca?.whys ?? []).map((w, i) => (
                      <li key={i} className="flex gap-2" style={{ paddingLeft: i * 16 }}>
                        <span className="shrink-0 font-medium text-muted-foreground">Why {i + 1}?</span>{w}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <Fishbone categories={rca?.categories ?? {}} effect={effect} />
                )}
                <dl className="grid gap-3 sm:grid-cols-2">
                  <Def k="Root cause" wide>{nc.rootCause ?? "—"}</Def>
                  <Def k="Correction">{nc.correction ?? "—"}</Def>
                  <Def k="Corrective action">{nc.correctiveAction ?? "—"}</Def>
                  <Def k="Target date">{fmtDate(nc.actionTargetDate)}</Def>
                  <Def k="CAPA approval">{nc.capaApprovedBy ? `${nc.capaApprovedBy.name}, ${fmtDate(nc.capaApprovedAt)}${nc.capaRemarks ? ` – ${nc.capaRemarks}` : ""}` : "—"}</Def>
                  {nc.implementationNote && <Def k="Implementation" wide>{nc.implementationNote} ({fmtDate(nc.implementedAt)})</Def>}
                  {nc.verifiedBy && <Def k="Verification" wide>{nc.effective ? "Effective" : "Not effective"} – {nc.verificationRemarks} ({nc.verifiedBy.name})</Def>}
                </dl>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Department evidence</CardTitle>
              <CardDescription>{unit.orgUnit.name}, {unit.audit.code}</CardDescription>
            </CardHeader>
            <CardContent>
              {unit.evidences.length === 0 ? (
                <p className="text-sm text-muted-foreground">No evidence uploaded.</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {unit.evidences.map((e) => (
                    <li key={e.id} className="flex gap-2">
                      <FileTextIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0">
                        <a href={`/api/evidence/${e.id}`} target="_blank" rel="noreferrer" className="break-all font-medium text-primary hover:underline">{e.fileName}</a>
                        <span className="block text-xs text-muted-foreground">Clause {e.clause?.number ?? "—"} · {e.uploadedBy.name} · {fmtBytes(e.size)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Activity</CardTitle></CardHeader>
            <CardContent>
              {activity.length === 0 ? (
                <p className="text-sm text-muted-foreground">No activity recorded.</p>
              ) : (
                <ol className="space-y-3 border-l pl-4">
                  {activity.map((a) => (
                    <li key={a.id} className="relative text-sm">
                      <span className="absolute -left-[21px] top-1.5 size-2 rounded-full bg-primary" />
                      <p className="font-medium">{a.action.replaceAll("_", " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase())}</p>
                      <p className="text-xs text-muted-foreground">{a.user?.name ?? "System"} · {fmtDateTime(a.createdAt)}</p>
                      {a.details && <p className="text-xs">{a.details}</p>}
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}

function ActionPanel({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <Card className="border-primary/40">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function VerifyForms({ id }: { id: string }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <ActionForm action={verifyNc.bind(null, id, true)} className="space-y-2 rounded-md border border-emerald-200 p-3">
        <Textarea name="remarks" rows={3} required minLength={5} placeholder="e.g. Sampled 10 records, all at current revision" />
        <SubmitButton className="w-full">Effective – close NC</SubmitButton>
      </ActionForm>
      <ActionForm action={verifyNc.bind(null, id, false)} className="space-y-2 rounded-md border border-red-200 p-3">
        <Textarea name="remarks" rows={3} required minLength={5} placeholder="What was found not effective" />
        <SubmitButton variant="destructive" className="w-full">Not effective – return</SubmitButton>
      </ActionForm>
    </div>
  );
}

function Def({ k, children, wide }: { k: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={cn(wide && "sm:col-span-2")}>
      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{k}</dt>
      <dd className="mt-0.5 whitespace-pre-line">{children}</dd>
    </div>
  );
}
