import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

// Local-disk storage. At deployment swap these two functions for S3/Blob/on-prem object store.
// Runtime-configured directory; excluded from build tracing.
const ROOT = path.resolve(/*turbopackIgnore: true*/ process.env.UPLOAD_DIR ?? "./uploads");
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const ALLOWED = /\.(pdf|docx?|xlsx?|pptx?|png|jpe?g|txt|csv|zip)$/i;

export async function saveUpload(file: File) {
  if (!file.size) throw new Error("Choose a file to upload");
  if (file.size > MAX_UPLOAD_BYTES) throw new Error("File exceeds the 10 MB limit");
  if (!ALLOWED.test(file.name)) throw new Error("Unsupported file type");
  await fs.mkdir(ROOT, { recursive: true });
  const storedName = `${randomUUID()}${path.extname(file.name).toLowerCase()}`;
  await fs.writeFile(path.join(/*turbopackIgnore: true*/ ROOT, storedName), Buffer.from(await file.arrayBuffer()));
  return { storedName, fileName: path.basename(file.name), mimeType: file.type || "application/octet-stream", size: file.size };
}

export async function readUpload(storedName: string) {
  // storedName comes from the DB, but guard against traversal anyway.
  const full = path.join(/*turbopackIgnore: true*/ ROOT, path.basename(storedName));
  return fs.readFile(full);
}

export async function deleteUpload(storedName: string) {
  await fs.rm(path.join(/*turbopackIgnore: true*/ ROOT, path.basename(storedName)), { force: true });
}
