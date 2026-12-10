import { format, formatDistanceToNowStrict } from "date-fns";

export const fmtDate = (d?: Date | string | null) => (d ? format(new Date(d), "dd MMM yyyy") : "—");
export const fmtDateTime = (d?: Date | string | null) => (d ? format(new Date(d), "dd MMM yyyy, HH:mm") : "—");
export const fmtTime = (d?: Date | string | null) => (d ? format(new Date(d), "HH:mm") : "—");
export const fromNow = (d: Date | string) => formatDistanceToNowStrict(new Date(d), { addSuffix: true });
export const toInputDate = (d?: Date | null) => (d ? format(d, "yyyy-MM-dd") : "");
export const toInputDateTime = (d?: Date | null) => (d ? format(d, "yyyy-MM-dd'T'HH:mm") : "");
export const fmtBytes = (n: number) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1048576).toFixed(1)} MB`);
