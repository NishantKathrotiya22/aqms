import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { readSession } from "@/lib/session";
import type { Role } from "@/generated/prisma/client";

export const getCurrentUser = cache(async () => {
  const session = await readSession();
  if (!session) return null;
  return db.user.findFirst({
    where: { id: session.userId, active: true },
    select: { id: true, name: true, email: true, role: true, designation: true, orgUnitId: true, orgUnit: { select: { id: true, name: true, code: true } } },
  });
});

export type CurrentUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

/** For pages: redirect to login when signed out, to dashboard when role not allowed. */
export async function requireUser(roles?: readonly Role[]) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (roles && !roles.includes(user.role)) redirect("/dashboard?denied=1");
  return user;
}

/** For server actions: throw instead of redirecting so the caller gets an error result. */
export async function assertUser(roles?: readonly Role[]) {
  const user = await getCurrentUser();
  if (!user) throw new Error("Your session has expired. Please sign in again.");
  if (roles && !roles.includes(user.role)) throw new Error("You are not authorised to perform this action.");
  return user;
}
