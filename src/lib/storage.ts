import { randomUUID } from "crypto";
import { mkdir, readFile, rm, writeFile } from "fs/promises";
import path from "path";
import { del, get, put } from "@vercel/blob";

// Private file storage for verification documents (IDs and CAC
// certificates). These are sensitive personal data, so nothing here is ever
// public: files are only read back through the admin-only route at
// /api/admin/documents/[id].
//
// In production this is a *private* Vercel Blob store (connect one to the
// project in Vercel's Storage tab, which sets BLOB_READ_WRITE_TOKEN).
// Locally, without that token, files go to .data/uploads, which is
// gitignored. Production without a store refuses uploads outright rather
// than writing to a serverless function's throwaway disk, where files would
// silently vanish.

// Each file has to fit, with the other one, inside a single request:
// Vercel caps request bodies at 4.5MB, and next.config.ts raises Next's own
// Server Action limit to 4MB to match. The registration form shrinks phone
// photos before upload, so in practice only large PDFs come near this.
export const MAX_DOCUMENT_BYTES = 1.8 * 1024 * 1024;

const LOCAL_DIR = path.join(process.cwd(), ".data", "uploads");

type Detected = { contentType: string; ext: string };

// Identify the file from its first bytes, never from the name or the type the
// browser reports, since both are whatever the uploader says they are.
function detectType(bytes: Buffer): Detected | null {
  if (bytes.subarray(0, 5).toString("latin1") === "%PDF-") return { contentType: "application/pdf", ext: "pdf" };
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { contentType: "image/jpeg", ext: "jpg" };
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { contentType: "image/png", ext: "png" };
  }
  return null;
}

export type CheckedDocument = { bytes: Buffer; contentType: string; ext: string; originalName: string };

/** Validates an uploaded file. Returns the checked file, or an error message for the form. */
export async function checkDocument(file: FormDataEntryValue | null, label: string): Promise<CheckedDocument | string> {
  if (!(file instanceof File) || file.size === 0) return `Upload your ${label}.`;
  if (file.size > MAX_DOCUMENT_BYTES) {
    return `Your ${label} is too large (max 1.8MB). Upload a photo of it instead, or a smaller PDF.`;
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  const detected = detectType(bytes);
  if (!detected) return `Your ${label} must be a PDF, JPG or PNG.`;
  // Keep the name only for the admin's reference, stripped of anything that
  // could break a header or a path.
  const originalName = file.name.replace(/[^\w.\- ]+/g, "_").slice(0, 120) || `document.${detected.ext}`;
  return { bytes, originalName, ...detected };
}

function blobEnabled(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
}

export function isStorageConfigured(): boolean {
  return blobEnabled() || process.env.NODE_ENV !== "production";
}

/** Stores a checked document and returns the key to save on the database row. */
export async function saveDocument(doc: CheckedDocument): Promise<string> {
  // Random, so a key reveals nothing about whose document it is.
  const key = `verification/${randomUUID()}.${doc.ext}`;

  if (blobEnabled()) {
    await put(key, doc.bytes, { access: "private", contentType: doc.contentType });
    return key;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("No private file store is configured (BLOB_READ_WRITE_TOKEN).");
  }
  const file = path.join(LOCAL_DIR, key);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, doc.bytes);
  return key;
}

/** Reads a stored document back, or null if it no longer exists. */
export async function readDocument(key: string): Promise<ReadableStream<Uint8Array> | Buffer | null> {
  if (blobEnabled()) {
    const result = await get(key, { access: "private", useCache: false });
    return result?.statusCode === 200 ? result.stream : null;
  }
  try {
    return await readFile(path.join(LOCAL_DIR, key));
  } catch {
    return null;
  }
}

/** Deletes stored documents. Missing files are ignored. */
export async function deleteDocuments(keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  if (blobEnabled()) {
    await del(keys);
    return;
  }
  await Promise.all(keys.map((key) => rm(path.join(LOCAL_DIR, key), { force: true })));
}
