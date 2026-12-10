import { runEscalations } from "@/server/escalation";

// Call daily from the host scheduler: curl -H "Authorization: Bearer $CRON_SECRET" /api/cron/escalate
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  return Response.json({ escalated: await runEscalations() });
}
