import type { Role } from "@/generated/prisma/client";
import { MASTER_DATA_EDITORS, QMS_MANAGERS, REPORT_VIEWERS } from "@/lib/permissions";

export type NavItem = { title: string; href: string; icon: string; roles?: Role[] };

export const NAV: { label: string; items: NavItem[] }[] = [
  {
    label: "Audit lifecycle",
    items: [
      { title: "Dashboard", href: "/dashboard", icon: "layout-dashboard" },
      { title: "Audits", href: "/audits", icon: "calendar-check" },
      { title: "Observations", href: "/observations", icon: "clipboard-check" },
      { title: "Non-conformities", href: "/ncs", icon: "triangle-alert" },
      { title: "Deviations", href: "/deviations", icon: "file-warning", roles: ["TOP_MANAGEMENT", "ADMIN", "MR", "MR_TEAM", "GROUP_DIRECTOR", "DIVISION_HEAD", "TEAM_HEAD"] },
    ],
  },
  {
    label: "Insight",
    items: [
      { title: "Reports", href: "/reports", icon: "chart-column", roles: REPORT_VIEWERS },
      { title: "Clause library", href: "/clauses", icon: "book-open" },
      { title: "Activity log", href: "/activity", icon: "history", roles: [...QMS_MANAGERS, "TOP_MANAGEMENT"] },
    ],
  },
  {
    label: "Master data",
    items: [
      { title: "Organisation", href: "/master/organisation", icon: "network", roles: MASTER_DATA_EDITORS },
      { title: "Users & registers", href: "/master/users", icon: "users", roles: MASTER_DATA_EDITORS },
      { title: "Clauses & checklist", href: "/master/clauses", icon: "list-checks", roles: MASTER_DATA_EDITORS },
      { title: "Formats", href: "/master/formats", icon: "file-text", roles: MASTER_DATA_EDITORS },
      { title: "Import", href: "/master/import", icon: "upload", roles: MASTER_DATA_EDITORS },
    ],
  },
];
