import type { Role } from "@/generated/prisma/client";

export const ROLES = ["TOP_MANAGEMENT", "ADMIN", "MR", "MR_TEAM", "GROUP_DIRECTOR", "DIVISION_HEAD", "TEAM_HEAD", "AUDITOR", "AUDITEE"] as const satisfies readonly Role[];

/** B.vii validity status of an auditor certification. */
export function certStatus(validUntil: Date | null, now = new Date()): [string, "success" | "warning" | "danger" | "neutral"] {
  if (!validUntil) return ["Not certified", "neutral"];
  const days = (validUntil.getTime() - now.getTime()) / 86_400_000;
  if (days < 0) return ["Expired", "danger"];
  if (days <= 30) return [`Expiring in ${Math.ceil(days)} d`, "warning"];
  return ["Valid", "success"];
}
