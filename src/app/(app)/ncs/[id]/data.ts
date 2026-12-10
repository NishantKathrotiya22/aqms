import "server-only";
import { db } from "@/lib/db";

export async function loadNcDetail(id: string) {
  return db.nonConformity.findUnique({
    where: { id },
    include: {
      owner: { select: { id: true, name: true, designation: true } },
      capaApprovedBy: { select: { name: true } },
      verifiedBy: { select: { name: true } },
      observation: {
        include: {
          clause: { select: { number: true, title: true } },
          raisedBy: { select: { name: true } },
          approvedBy: { select: { name: true, designation: true } },
          auditUnit: {
            include: {
              audit: { select: { id: true, code: true, title: true, leadAuditorId: true, leadAuditor: { select: { name: true } } } },
              orgUnit: { select: { name: true, code: true, head: { select: { name: true, designation: true } } } },
              evidences: { orderBy: { createdAt: "desc" }, include: { uploadedBy: { select: { name: true } }, clause: { select: { number: true } } } },
            },
          },
        },
      },
    },
  });
}
