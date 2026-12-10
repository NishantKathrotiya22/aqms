// Escalation ladder for overdue NC actions (SOW A.xxi).
// Overdue 1+ day → unit head, 7+ days → MR, 14+ days → Top Management.
export const ESCALATION_DAYS = [1, 7, 14] as const;

export function nextEscalationLevel(dueDate: Date, now: Date, current: number) {
  const overdueDays = Math.floor((now.getTime() - dueDate.getTime()) / 86400000);
  const level = ESCALATION_DAYS.filter((d) => overdueDays >= d).length;
  return Math.max(level, current);
}
