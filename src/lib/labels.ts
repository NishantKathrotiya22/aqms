import type {
  AuditStatus, ChecklistResponse, DeviationStatus, NcStatus, ObservationCategory, ObservationStatus, Role,
} from "@/generated/prisma/client";

export const ROLE_LABEL: Record<Role, string> = {
  TOP_MANAGEMENT: "Top Management",
  ADMIN: "Admin – AS9100 QMS",
  MR: "Management Representative",
  MR_TEAM: "MR Team",
  GROUP_DIRECTOR: "Group Director",
  DIVISION_HEAD: "Division Head",
  TEAM_HEAD: "Team Head",
  AUDITOR: "Internal Auditor",
  AUDITEE: "Auditee",
};

// Tone maps to the StatusBadge colours.
export type Tone = "neutral" | "info" | "warning" | "danger" | "success" | "purple";

export const AUDIT_STATUS: Record<AuditStatus, [string, Tone]> = {
  DRAFT: ["Draft", "neutral"],
  SCHEDULED: ["Schedule released", "info"],
  IN_PROGRESS: ["In progress", "warning"],
  REPORTING: ["Reporting", "purple"],
  CLOSED: ["Closed", "success"],
  CANCELLED: ["Cancelled", "neutral"],
};

export const OBS_CATEGORY: Record<ObservationCategory, [string, Tone]> = {
  CONFORMANCE: ["Conformance", "success"],
  NC_MAJOR: ["NC – Major", "danger"],
  NC_MINOR: ["NC – Minor", "warning"],
  OFI: ["Opportunity for Improvement", "info"],
};

export const OBS_STATUS: Record<ObservationStatus, [string, Tone]> = {
  DRAFT: ["Draft", "neutral"],
  SUBMITTED: ["Awaiting approval", "warning"],
  APPROVED: ["Approved", "info"],
  REJECTED: ["Returned", "danger"],
  COMMUNICATED: ["Communicated", "success"],
};

export const NC_STATUS: Record<NcStatus, [string, Tone]> = {
  OPEN: ["Awaiting RCA & CAPA", "warning"],
  CAPA_SUBMITTED: ["CAPA awaiting approval", "purple"],
  CAPA_REJECTED: ["CAPA returned", "danger"],
  IN_IMPLEMENTATION: ["Implementation", "info"],
  PENDING_VERIFICATION: ["Awaiting verification", "purple"],
  CLOSED: ["Closed", "success"],
};

export const CHECKLIST_RESPONSE: Record<ChecklistResponse, [string, Tone]> = {
  PENDING: ["Pending", "neutral"],
  COMPLIANT: ["Compliant", "success"],
  NON_COMPLIANT: ["Non-compliant", "danger"],
  OBSERVATION: ["Observation", "info"],
  NOT_APPLICABLE: ["N/A", "neutral"],
};

export const DEVIATION_STATUS: Record<DeviationStatus, [string, Tone]> = {
  PENDING: ["Pending decision", "warning"],
  APPROVED: ["Approved", "success"],
  REJECTED: ["Rejected", "danger"],
};

export const ESCALATION_LABEL = ["None", "Unit head", "Management Representative", "Top Management"];
