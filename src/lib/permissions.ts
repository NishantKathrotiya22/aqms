import type { Role } from "@/generated/prisma/client";

// Single place that maps SOW responsibilities to roles.
export const QMS_MANAGERS: Role[] = ["ADMIN", "MR", "MR_TEAM"];
export const AUDIT_PLANNERS: Role[] = ["ADMIN", "MR", "MR_TEAM"]; // A.ii, A.v
export const OBSERVATION_APPROVERS: Role[] = ["MR"]; // A.xiii named competent authority
export const NC_ASSIGNERS: Role[] = ["MR", "MR_TEAM"]; // A.xvi
export const CAPA_APPROVERS: Role[] = ["MR"]; // A.xviii
export const NC_VERIFIERS: Role[] = ["MR", "MR_TEAM"]; // A.xix (plus the audit's lead auditor)
export const DEVIATION_REQUESTERS: Role[] = ["MR", "MR_TEAM", "GROUP_DIRECTOR", "DIVISION_HEAD", "TEAM_HEAD"];
export const DEVIATION_APPROVERS: Role[] = ["TOP_MANAGEMENT"]; // C.vii
export const MASTER_DATA_EDITORS: Role[] = ["ADMIN", "MR"];
export const REPORT_VIEWERS: Role[] = ["TOP_MANAGEMENT", "ADMIN", "MR", "MR_TEAM", "GROUP_DIRECTOR", "DIVISION_HEAD", "TEAM_HEAD", "AUDITOR"];
export const UNIT_HEADS: Role[] = ["GROUP_DIRECTOR", "DIVISION_HEAD", "TEAM_HEAD"];

export const can = (role: Role, allowed: readonly Role[]) => allowed.includes(role);
