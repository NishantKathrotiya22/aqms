// CSV master-data import specs, shared by the import page, action and template download route.

export const IMPORTS = {
  clauses: {
    title: "AS9100D clauses",
    note: "Upsert by number. Parent is inferred from the number (8.5.1.4 → 8.5.1) and must exist or appear earlier.",
    columns: ["number", "title", "guidance", "auditorTips", "expectedEvidence"],
    sample: ["8.5.1.4", "Example sub-clause", "What the clause requires", "What the auditor should look for", "keyword one,keyword two"],
  },
  questions: {
    title: "Checklist questions",
    note: "Adds a question to the clause; identical existing questions are skipped.",
    columns: ["clauseNumber", "question"],
    sample: ["8.4.1", "Is the approved supplier list reviewed at the defined frequency?"],
  },
  users: {
    title: "Users",
    note: "Upsert by email. New users get the password Demo@123. Role is one of TOP_MANAGEMENT, ADMIN, MR, MR_TEAM, GROUP_DIRECTOR, DIVISION_HEAD, TEAM_HEAD, AUDITOR, AUDITEE.",
    columns: ["staffNo", "name", "email", "role", "designation", "unitCode"],
    sample: ["CABS2001", "Shri. A. Kumar", "a.kumar@lab.demo", "AUDITEE", "Scientist 'C'", "MMD-STR"],
  },
  units: {
    title: "Organisation units",
    note: "Upsert by code. Type is GROUP, DIVISION or SECTION; parentCode must exist or appear earlier. auditable: yes/no.",
    columns: ["code", "name", "type", "parentCode", "function", "auditable"],
    sample: ["MMD-NEW", "New Section", "SECTION", "MMD", "What the section does", "yes"],
  },
} as const;

export type ImportKind = keyof typeof IMPORTS;
export const isImportKind = (k: string): k is ImportKind => k in IMPORTS;
export type ImportResult = { created: number; updated: number; skipped: number; errors: { row: number; message: string }[] };
