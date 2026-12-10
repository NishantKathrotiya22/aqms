import Link from "next/link";
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { ActionButton } from "@/components/action-form";
import { EmptyState } from "@/components/empty-state";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { fmtDate } from "@/lib/format";
import { OBS_CATEGORY, OBS_STATUS } from "@/lib/labels";
import { deleteObservation, saveObservation } from "./actions";
import type { ChecklistGroup, Unit } from "./data";
import { ObservationDialog, type PriorNc } from "./observation-dialog";

export function ObservationsTab({
  unit, groups, prior, canRaise, userId,
}: { unit: Unit; groups: ChecklistGroup[]; prior: Record<string, PriorNc[]>; canRaise: boolean; userId: string }) {
  const clauses = groups.map((g) => ({ id: g.clause.id, number: g.clause.number, title: g.clause.title }));
  // Drafts are private to the auditor who wrote them.
  const visible = unit.observations.filter((o) => o.status !== "DRAFT" || o.raisedById === userId);

  return (
    <div className="space-y-4">
      {canRaise && (
        <div className="flex justify-end">
          <ObservationDialog
            title="Raise observation"
            action={saveObservation.bind(null, unit.id, null)}
            clauses={clauses}
            prior={prior}
            trigger={<Button><PlusIcon /> Raise observation</Button>}
          />
        </div>
      )}
      {visible.length === 0 ? (
        <EmptyState title="No observations yet" description="Assigned auditors record conformance, non-conformities and opportunities for improvement here." />
      ) : (
        visible.map((o) => {
          const editable = canRaise && o.raisedById === userId && (o.status === "DRAFT" || o.status === "REJECTED");
          return (
            <Card key={o.id}>
              <CardContent className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{o.code}</span>
                  <StatusBadge value={OBS_CATEGORY[o.category]} />
                  <StatusBadge value={OBS_STATUS[o.status]} />
                  <span className="text-sm text-muted-foreground">Clause {o.clause.number} {o.clause.title}</span>
                  {o.nc && <Link href={`/ncs/${o.nc.id}`} className="text-sm font-medium text-primary hover:underline">{o.nc.code} →</Link>}
                  {editable && (
                    <span className="ml-auto flex gap-1">
                      <ObservationDialog
                        title={`Edit ${o.code}`}
                        action={saveObservation.bind(null, unit.id, o.id)}
                        clauses={clauses}
                        prior={prior}
                        defaults={{ clauseId: o.clauseId, category: o.category, statement: o.statement, objectiveEvidence: o.objectiveEvidence }}
                        trigger={<Button variant="outline" size="sm"><PencilIcon /> {o.status === "REJECTED" ? "Revise & resubmit" : "Edit"}</Button>}
                      />
                      <ActionButton variant="ghost" size="sm" action={deleteObservation.bind(null, o.id)} confirm={`Delete ${o.code}?`}>
                        <Trash2Icon />
                      </ActionButton>
                    </span>
                  )}
                </div>
                {o.status === "REJECTED" && o.rejectionReason && (
                  <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">Returned by MR: {o.rejectionReason}</p>
                )}
                <p className="text-sm">{o.statement}</p>
                {o.objectiveEvidence && <p className="text-sm text-muted-foreground"><span className="font-medium text-foreground">Objective evidence: </span>{o.objectiveEvidence}</p>}
                <p className="text-xs text-muted-foreground">Raised by {o.raisedBy.name} · {fmtDate(o.createdAt)}</p>
              </CardContent>
            </Card>
          );
        })
      )}
    </div>
  );
}
