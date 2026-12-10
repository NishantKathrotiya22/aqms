"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { assertUser } from "@/lib/auth";
import { run } from "@/server/action";
import { logActivity } from "@/server/notify";

export async function markRead(id: string) {
  return run(async () => {
    const user = await assertUser();
    z.string().min(1).parse(id);
    // Scoped to the current user, so nobody can touch another user's notifications.
    await db.notification.updateMany({ where: { id, userId: user.id, readAt: null }, data: { readAt: new Date() } });
  });
}

export async function markAllRead() {
  return run(async () => {
    const user = await assertUser();
    const { count } = await db.notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
    await logActivity(user.id, "NOTIFICATIONS_READ", "Notification", undefined, `${count} marked read`);
  }, "All notifications marked read");
}
