import { MailIcon } from "lucide-react";
import { ActionButton } from "@/components/action-form";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { markAllRead } from "./actions";
import { NotificationItem } from "./notification-item";

export const metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const user = await requireUser();
  const seesOutbox = user.role === "MR" || user.role === "ADMIN";
  const [mine, outbox] = await Promise.all([
    db.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 200 }),
    seesOutbox
      ? db.notification.findMany({ where: { emailedAt: { not: null } }, include: { user: { select: { name: true, email: true } } }, orderBy: { emailedAt: "desc" }, take: 300 })
      : [],
  ]);
  // Unread first, newest first within each group.
  const sorted = [...mine.filter((n) => !n.readAt), ...mine.filter((n) => n.readAt)];
  const unread = mine.filter((n) => !n.readAt).length;

  const inbox = (
    <Card>
      <CardContent className="space-y-3">
        {unread > 0 && (
          <div className="flex justify-end">
            <ActionButton variant="outline" size="sm" action={markAllRead}>Mark all read ({unread})</ActionButton>
          </div>
        )}
        {sorted.length === 0 ? (
          <EmptyState title="No notifications" description="Workflow hand-offs, approvals and escalations will appear here." />
        ) : (
          <ul className="space-y-2">{sorted.map((n) => <NotificationItem key={n.id} n={n} />)}</ul>
        )}
      </CardContent>
    </Card>
  );

  return (
    <>
      <PageHeader title="Notifications" description="In-app alerts for actions assigned to you and escalations (A.xxi)." />
      {!seesOutbox ? (
        inbox
      ) : (
        <Tabs defaultValue="inbox">
          <TabsList>
            <TabsTrigger value="inbox">My notifications{unread ? ` (${unread})` : ""}</TabsTrigger>
            <TabsTrigger value="outbox">Email outbox</TabsTrigger>
          </TabsList>
          <TabsContent value="inbox" className="mt-4">{inbox}</TabsContent>
          <TabsContent value="outbox" className="mt-4 space-y-4">
            <Alert>
              <MailIcon />
              <AlertTitle>Email copies</AlertTitle>
              <AlertDescription>Every notification is also queued as an email. The lab network is air-gapped, so messages are held in this outbox; the SMTP relay is configured at deployment.</AlertDescription>
            </Alert>
            <Card>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow><TableHead>Recipient</TableHead><TableHead>Subject</TableHead><TableHead>Queued</TableHead></TableRow>
                  </TableHeader>
                  <TableBody>
                    {outbox.map((n) => (
                      <TableRow key={n.id}>
                        <TableCell>{n.user.name}<span className="block text-xs text-muted-foreground">{n.user.email}</span></TableCell>
                        <TableCell className="max-w-md whitespace-normal">{n.title}</TableCell>
                        <TableCell className="text-sm">{fmtDateTime(n.emailedAt)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}
    </>
  );
}
