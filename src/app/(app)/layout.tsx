import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { AppSidebar } from "@/components/shell/app-sidebar";
import { UserMenu } from "@/components/shell/user-menu";
import { NotificationBell } from "@/components/shell/notification-bell";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ROLE_LABEL } from "@/lib/labels";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const [unread, popups, pendingObs, openNcs] = await Promise.all([
    db.notification.count({ where: { userId: user.id, readAt: null } }),
    db.notification.findMany({
      where: { userId: user.id, readAt: null, kind: { in: ["ACTION", "ESCALATION"] } },
      orderBy: { createdAt: "desc" },
      take: 3,
      select: { id: true, title: true, body: true, link: true, kind: true },
    }),
    user.role === "MR" ? db.observation.count({ where: { status: "SUBMITTED" } }) : Promise.resolve(0),
    db.nonConformity.count({ where: { ownerId: user.id, status: { in: ["OPEN", "CAPA_REJECTED", "IN_IMPLEMENTATION"] } } }),
  ]);

  return (
    <SidebarProvider>
      <AppSidebar role={user.role} badges={{ "/observations": pendingObs, "/ncs": openNcs }} />
      <SidebarInset>
        <header className="sticky top-0 z-10 flex h-14 items-center gap-2 border-b bg-background/95 px-4 backdrop-blur no-print">
          <SidebarTrigger />
          <Separator orientation="vertical" className="h-5" />
          <span className="text-sm text-muted-foreground">{user.orgUnit?.name ?? "Centre for Airborne Systems"}</span>
          <div className="ml-auto flex items-center gap-1">
            <NotificationBell unread={unread} popups={popups} />
            <UserMenu name={user.name} email={user.email} roleLabel={ROLE_LABEL[user.role]} unit={user.orgUnit?.name} />
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 md:p-6">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  );
}
