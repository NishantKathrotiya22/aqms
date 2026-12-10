import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { readUpload } from "@/server/storage";

export async function GET(_: Request, ctx: RouteContext<"/api/evidence/[id]">) {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const { id } = await ctx.params;
  const ev = await db.evidence.findUnique({ where: { id } });
  if (!ev) return new Response("Not found", { status: 404 });
  try {
    const body = await readUpload(ev.storedName);
    return new Response(new Uint8Array(body), {
      headers: {
        "Content-Type": ev.mimeType,
        "Content-Disposition": `inline; filename="${encodeURIComponent(ev.fileName)}"`,
      },
    });
  } catch {
    return new Response("File missing from storage", { status: 410 });
  }
}
