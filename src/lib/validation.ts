import { z } from "zod";

// Shared between the registration Server Actions and (if reused later)
// any client-side form validation.

const email = z.string().trim().toLowerCase().email("Enter a valid email address.");
const password = z.string().min(8, "Password must be at least 8 characters.");
const name = z.string().trim().min(2, "Enter your full name.");
// Loose Nigerian phone check: optional +234 or leading 0, then 10 digits.
const phone = z
  .string()
  .trim()
  .regex(/^(\+234|0)\d{10}$/, "Enter a valid Nigerian phone number, e.g. 08012345678.");

export const passwordResetRequestSchema = z.object({ email });

export const passwordResetSchema = z
  .object({
    token: z.string().min(1, "This reset link is invalid."),
    password,
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "Those passwords don't match.",
    path: ["confirmPassword"],
  });

export const exporterRegisterSchema = z.object({
  name,
  email,
  phone,
  password,
  companyName: z.string().trim().optional(),
  address: z.string().trim().optional(),
});

export const PERSONAL_ID_TYPES = {
  NIN: "NIN slip or card",
  PASSPORT: "International passport",
  DRIVERS_LICENCE: "Driver's licence",
  VOTERS_CARD: "Voter's card",
} as const;

// Companies are either ANCLA members, who give their number, or not, in
// which case the ID and CAC certificate uploads (checked in the action) are
// what the admin verifies against. The number is dropped entirely for
// non-members so a stray value in the hidden field can't be stored.
export const logisticsRegisterSchema = z
  .object({
    name,
    email,
    phone,
    password,
    companyName: z.string().trim().min(2, "Enter your company name."),
    hasAncla: z.enum(["yes", "no"], { error: "Say whether your company has an ANCLA number." }),
    anclaNumber: z.string().trim().optional(),
    idType: z.enum(Object.keys(PERSONAL_ID_TYPES) as [keyof typeof PERSONAL_ID_TYPES], {
      error: "Choose the type of ID you're uploading.",
    }),
    address: z.string().trim().min(4, "Enter your business address."),
    location: z.string().trim().min(2, "Enter your state/city."),
  })
  .refine((d) => d.hasAncla === "no" || (d.anclaNumber?.length ?? 0) >= 4, {
    message: "Enter a valid ANCLA number.",
    path: ["anclaNumber"],
  })
  .transform((d) => ({ ...d, anclaNumber: d.hasAncla === "yes" ? d.anclaNumber! : null }));

// What a logistics company may change about itself after signing up.
// Deliberately excludes anclaNumber (it's what verification was granted
// against), verificationStatus, and shipmentCount — a company vouching for
// its own shipment volume would be a trust claim, not a fact, so it stays
// out of self-service.
export const logisticsProfileUpdateSchema = z.object({
  companyName: z.string().trim().min(2, "Enter your company name."),
  address: z.string().trim().min(4, "Enter your business address."),
  location: z.string().trim().min(2, "Enter your state/city."),
  establishedYear: z
    .union([z.literal(""), z.coerce.number().int().min(1900, "Year looks too early.").max(new Date().getFullYear(), "Year can't be in the future.")])
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : v)),
});
