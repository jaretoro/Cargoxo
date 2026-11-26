"use client";

import { useActionState, useState } from "react";
import { registerLogisticsAction, type RegisterState } from "@/app/actions/register";
import { PasswordField } from "@/components/PasswordField";
import { PERSONAL_ID_TYPES } from "@/lib/validation";

const inputClass =
  "mt-1 w-full border border-rule px-3 py-2 outline-none focus:border-ink";

const fileInputClass =
  "mt-1 block w-full text-sm text-ink-soft file:mr-3 file:border-0 file:bg-paper-deep file:px-3 file:py-2 file:font-medium file:text-ink hover:file:bg-rule";

// Matches MAX_DOCUMENT_BYTES in src/lib/storage.ts (not imported: that file
// is server-only). The server re-checks; this just avoids a wasted upload.
const MAX_DOCUMENT_BYTES = 1.8 * 1024 * 1024;
const ACCEPT = ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png";

// Phone camera photos are often 3–5MB, too big to send two of in one
// request. Re-encode large images to a JPEG that is still easily readable
// but a fraction of the size. PDFs are left alone.
async function shrinkImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.size <= 1024 * 1024) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file; // the server's size check will say if it's still too big
  }
}

export function RegisterLogisticsForm() {
  const [state, formAction, pending] = useActionState<RegisterState | undefined, FormData>(
    registerLogisticsAction,
    undefined
  );
  const v = state?.values ?? {};
  const [hasAncla, setHasAncla] = useState<"yes" | "no" | null>(
    v.hasAncla === "yes" || v.hasAncla === "no" ? v.hasAncla : null
  );
  const [fileError, setFileError] = useState<string | null>(null);

  async function submit(formData: FormData) {
    setFileError(null);
    for (const [field, label] of [["personalId", "ID document"], ["cacCertificate", "CAC certificate"]] as const) {
      const file = formData.get(field);
      if (!(file instanceof File) || file.size === 0) continue;
      const small = await shrinkImage(file);
      if (small.size > MAX_DOCUMENT_BYTES) {
        setFileError(`Your ${label} is too large (max 1.8MB). Upload a photo of it instead, or a smaller PDF.`);
        return;
      }
      formData.set(field, small);
    }
    formAction(formData);
  }

  const error = fileError ?? state?.error;

  return (
    <form action={submit} className="space-y-4">
      {error && (
        <p role="alert" className="bg-bad-tint px-3 py-2 text-sm text-bad">
          {error}
          {state?.error && !fileError && " Please choose your documents again."}
        </p>
      )}

      <div>
        <label htmlFor="name" className="block text-sm font-medium text-ink-soft">Contact person&apos;s name</label>
        <input id="name" name="name" required autoComplete="name" defaultValue={v.name ?? ""} className={inputClass} />
      </div>
      <div>
        <label htmlFor="companyName" className="block text-sm font-medium text-ink-soft">Company name</label>
        <input id="companyName" name="companyName" required autoComplete="organization" defaultValue={v.companyName ?? ""} className={inputClass} />
      </div>
      <div>
        <label htmlFor="email" className="block text-sm font-medium text-ink-soft">Email</label>
        <input id="email" name="email" type="email" required autoComplete="email" defaultValue={v.email ?? ""} className={inputClass} />
      </div>
      <div>
        <label htmlFor="phone" className="block text-sm font-medium text-ink-soft">Phone number</label>
        <input
          id="phone"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="08012345678"
          required
          defaultValue={v.phone ?? ""}
          className={inputClass}
        />
      </div>

      <fieldset>
        <legend className="block text-sm font-medium text-ink-soft">Is your company an ANCLA member?</legend>
        <div className="mt-2 flex flex-wrap gap-4 text-sm text-ink">
          <label className="flex items-center gap-2">
            <input
              type="radio"
              name="hasAncla"
              value="yes"
              required
              checked={hasAncla === "yes"}
              onChange={() => setHasAncla("yes")}
              className="accent-ochre"
            />
            Yes, we have an ANCLA number
          </label>
          <label className="flex items-center gap-2">
            <input
              type="radio"
              name="hasAncla"
              value="no"
              checked={hasAncla === "no"}
              onChange={() => setHasAncla("no")}
              className="accent-ochre"
            />
            No, we&apos;re not ANCLA members
          </label>
        </div>
      </fieldset>

      {hasAncla === "yes" && (
        <div>
          <label htmlFor="anclaNumber" className="block text-sm font-medium text-ink-soft">ANCLA number</label>
          <input
            id="anclaNumber"
            name="anclaNumber"
            placeholder="ANCLA/LAG/00123"
            required
            defaultValue={v.anclaNumber ?? ""}
            className={inputClass}
          />
        </div>
      )}

      <div>
        <label htmlFor="address" className="block text-sm font-medium text-ink-soft">Business address</label>
        <input id="address" name="address" required autoComplete="street-address" defaultValue={v.address ?? ""} className={inputClass} />
      </div>
      <div>
        <label htmlFor="location" className="block text-sm font-medium text-ink-soft">Location (state/city)</label>
        <input
          id="location"
          name="location"
          placeholder="Lagos"
          required
          autoComplete="address-level1"
          defaultValue={v.location ?? ""}
          className={inputClass}
        />
      </div>

      <fieldset className="space-y-4 border border-rule p-4">
        <legend className="px-1 text-sm font-medium text-ink">Verification documents</legend>
        <p className="text-xs text-muted">
          Only Cargoxo admins see these, to verify your company. PDF, JPG or PNG, up to 1.8MB each. Photos are
          fine as long as every detail is readable.
        </p>
        <div>
          <label htmlFor="idType" className="block text-sm font-medium text-ink-soft">Your ID type</label>
          <select id="idType" name="idType" required defaultValue={v.idType ?? ""} className={inputClass}>
            <option value="" disabled>Choose one…</option>
            {Object.entries(PERSONAL_ID_TYPES).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="personalId" className="block text-sm font-medium text-ink-soft">Your ID document</label>
          <input id="personalId" name="personalId" type="file" required accept={ACCEPT} className={fileInputClass} />
        </div>
        <div>
          <label htmlFor="cacCertificate" className="block text-sm font-medium text-ink-soft">Company CAC certificate</label>
          <input id="cacCertificate" name="cacCertificate" type="file" required accept={ACCEPT} className={fileInputClass} />
        </div>
      </fieldset>

      <PasswordField autoComplete="new-password" minLength={8} hint="At least 8 characters." />

      <button
        type="submit"
        disabled={pending}
        className="w-full bg-ink px-4 py-2 font-semibold text-paper hover:bg-ink-hover disabled:opacity-50"
      >
        {pending ? "Submitting…" : "Submit for verification"}
      </button>
    </form>
  );
}
