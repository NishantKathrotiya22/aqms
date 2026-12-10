"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpenIcon, CalendarCheckIcon, ChartColumnIcon, ClipboardCheckIcon, FileTextIcon, FileWarningIcon, HistoryIcon,
  LayoutDashboardIcon, ListChecksIcon, NetworkIcon, ShieldCheckIcon, TriangleAlertIcon, UploadIcon, UsersIcon,
} from "lucide-react";
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu,
  SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem, SidebarRail,
} from "@/components/ui/sidebar";
import type { Role } from "@/generated/prisma/client";
import { NAV } from "./nav";

const ICONS: Record<string, React.ComponentType> = {
  "layout-dashboard": LayoutDashboardIcon, "calendar-check": CalendarCheckIcon, "clipboard-check": ClipboardCheckIcon,
  "triangle-alert": TriangleAlertIcon, "file-warning": FileWarningIcon, "chart-column": ChartColumnIcon, "book-open": BookOpenIcon,
  history: HistoryIcon, network: NetworkIcon, users: UsersIcon, "list-checks": ListChecksIcon, "file-text": FileTextIcon, upload: UploadIcon,
};

export function AppSidebar({ role, badges }: { role: Role; badges: Record<string, number> }) {
  const pathname = usePathname();
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <Link href="/dashboard" className="flex items-center gap-2 px-2 py-1.5">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <ShieldCheckIcon className="size-4" />
          </div>
          <div className="grid leading-tight group-data-[collapsible=icon]:hidden">
            <span className="font-semibold">AQMS</span>
            <span className="text-xs text-muted-foreground">AS9100D Internal Audit</span>
          </div>
        </Link>
      </SidebarHeader>
      <SidebarContent>
        {NAV.map((group) => {
          const items = group.items.filter((i) => !i.roles || i.roles.includes(role));
          if (!items.length) return null;
          return (
            <SidebarGroup key={group.label}>
              <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {items.map((item) => {
                    const Icon = ICONS[item.icon];
                    const active = pathname === item.href || pathname.startsWith(item.href + "/");
                    return (
                      <SidebarMenuItem key={item.href}>
                        <SidebarMenuButton asChild isActive={active} tooltip={item.title}>
                          <Link href={item.href}>
                            <Icon />
                            <span>{item.title}</span>
                          </Link>
                        </SidebarMenuButton>
                        {!!badges[item.href] && <SidebarMenuBadge>{badges[item.href]}</SidebarMenuBadge>}
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          );
        })}
      </SidebarContent>
      <SidebarRail />
    </Sidebar>
  );
}
