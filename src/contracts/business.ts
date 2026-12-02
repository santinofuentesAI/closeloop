import { z } from "zod";
import {
  BusinessScopedFieldsSchema,
  CommonFieldsSchema,
  MoneyValueSchema,
  NonEmptyString,
  UtcTimestampSchema,
} from "./common.js";

export const ApprovalStatusSchema = z.enum(["draft", "approved", "suspended", "revoked"]);

/** O01 Business */
export const BusinessSchema = CommonFieldsSchema.extend({
  business_id: NonEmptyString,
  name: NonEmptyString,
  sector: NonEmptyString,
  country: NonEmptyString,
  timezone: NonEmptyString,
  reporting_currency: z.string().regex(/^[A-Z]{3}$/),
  commercial_owner: NonEmptyString,
  capacity: z.record(z.unknown()),
  objectives: z.array(NonEmptyString).min(1),
  sales_cycle: z.record(z.unknown()),
  digital_presence: z.record(z.unknown()).optional(),
  missing_fields: z.array(NonEmptyString),
});
export type Business = z.infer<typeof BusinessSchema>;

/** O02 BrandProfile */
export const BrandProfileSchema = BusinessScopedFieldsSchema.extend({
  version: z.number().int().positive(),
  logo_asset_ids: z.array(NonEmptyString),
  palette: z.array(NonEmptyString),
  tone: NonEmptyString,
  approved_claim_ids: z.array(NonEmptyString),
  examples: z.array(NonEmptyString),
  visual_system: z.record(z.unknown()).optional(),
  approval_status: ApprovalStatusSchema,
});
export type BrandProfile = z.infer<typeof BrandProfileSchema>;

/** O03 Offer */
export const OfferSchema = BusinessScopedFieldsSchema.extend({
  audience: NonEmptyString,
  problem: NonEmptyString,
  deliverable: NonEmptyString,
  price_basis: MoneyValueSchema.nullable(),
  variable_cost_basis: MoneyValueSchema.nullable(),
  eligibility: z.array(NonEmptyString),
  proof_ids: z.array(NonEmptyString),
  availability: NonEmptyString,
  approval_status: ApprovalStatusSchema,
});
export type Offer = z.infer<typeof OfferSchema>;

const FORBIDDEN_SECRET_PATTERNS = [/^(EAAB|EAAG|EAA|sk-|pat-|Bearer\s+)/i];

/** O04 Connection — stores references, never raw passwords or tokens */
export const ConnectionSchema = BusinessScopedFieldsSchema.extend({
  provider: NonEmptyString,
  account_ids: z.array(NonEmptyString),
  credential_reference: NonEmptyString.refine(
    (val) => !FORBIDDEN_SECRET_PATTERNS.some((re) => re.test(val)),
    "credential_reference must be a reference (e.g. env:VAR), never a raw secret token"
  ),
  status: z.enum([
    "configured_unverified",
    "verified_read",
    "verified_write",
    "auth_required",
    "revoked",
    "error",
  ]),
  last_checked_at: UtcTimestampSchema.nullable(),
  error_category: NonEmptyString.nullable(),
});
export type Connection = z.infer<typeof ConnectionSchema>;

/** O05 CapabilityProof */
export const CapabilityProofSchema = BusinessScopedFieldsSchema.extend({
  connection_id: NonEmptyString,
  operation_key: NonEmptyString,
  surface: z.enum(["api", "mcp", "browser_ui", "desktop_ui", "cli"]),
  entity_scope: z.array(NonEmptyString).min(1),
  provider_version: NonEmptyString,
  tested_at: UtcTimestampSchema,
  review_due_at: UtcTimestampSchema,
  evidence_ids: z.array(NonEmptyString).min(1),
  result: z.enum(["passed", "failed", "limited"]),
});
export type CapabilityProof = z.infer<typeof CapabilityProofSchema>;

/** O06 AuthorizationPolicy */
export const AuthorizationPolicySchema = BusinessScopedFieldsSchema.extend({
  version: z.number().int().positive(),
  allowed_operations: z.array(NonEmptyString),
  asset_scope: z.array(NonEmptyString),
  budget_limits: z.record(MoneyValueSchema),
  valid_from: UtcTimestampSchema,
  valid_until: UtcTimestampSchema,
  approved_by: NonEmptyString,
  revoked_at: UtcTimestampSchema.nullable(),
});
export type AuthorizationPolicy = z.infer<typeof AuthorizationPolicySchema>;
