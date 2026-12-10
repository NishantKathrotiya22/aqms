import { getCurrentUser } from "@/lib/auth";
import { MASTER_DATA_EDITORS, can } from "@/lib/permissions";
import { csvResponse } from "@/app/(app)/reports/csv";
import { IMPORTS, isImportKind } from "@/app/(app)/master/import/templates";

/** CSV template (header + one sample row) for master-data import. */
export async function GET(_: Request, ctx: RouteContext<"/api/master/template/[kind]">) {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  if (!can(user.role, MASTER_DATA_EDITORS)) return new Response("Forbidden", { status: 403 });
  const { kind } = await ctx.params;
  if (!isImportKind(kind)) return new Response("Unknown template", { status: 404 });
  const spec = IMPORTS[kind];
  return csvResponse(`${kind}-template`, [[...spec.columns], [...spec.sample]]);
}
