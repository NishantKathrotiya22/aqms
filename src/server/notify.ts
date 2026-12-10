import "server-only";
import { db } from "@/lib/db";

type Message = { title: string; body: string; link?: string; kind?: "INFO" | "ACTION" | "ESCALATION" };

/**
 * In-app notification + email copy (A.xxi). The lab network is closed, so the
 * email copy is written to the outbox (`emailedAt`). Plug an SMTP relay in
 * `dispatchEmail` at deployment.
 */
export async function notify(userIds: (string | null | undefined)[], msg: Message) {
  const ids = [...new Set(userIds.filter((x): x is string => !!x))];
  if (!ids.length) return;
  const now = new Date();
  await db.notification.createMany({
    data: ids.map((userId) => ({ userId, title: msg.title, body: msg.body, link: msg.link, kind: msg.kind ?? "INFO", emailedAt: now })),
  });
}

export async function usersWithRole(...roles: ("MR" | "MR_TEAM" | "TOP_MANAGEMENT" | "ADMIN")[]) {
  const rows = await db.user.findMany({ where: { role: { in: roles }, active: true }, select: { id: true } });
  return rows.map((r) => r.id);
}

export async function logActivity(userId: string | null, action: string, entity: string, entityId?: string, details?: string) {
  await db.activityLog.create({ data: { userId, action, entity, entityId, details } });
}
