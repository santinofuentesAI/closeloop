import { z } from "zod";
import {
  BusinessScopedFieldsSchema,
  MoneyValueSchema,
  NonEmptyString,
  UtcTimestampSchema,
} from "./common.js";

export const LeadQualificationStatusSchema = z.enum([
  "received",
  "validated",
  "contact_attempted",
  "contacted",
  "qualified",
  "quoted",
  "won",
  "lost",
  "invalid",
  "duplicate",
  "unreachable",
  "pending_customer",
  "disqualified",
]);

/** O24 Lead */
export const LeadSchema = BusinessScopedFieldsSchema.extend({
  provider_lead_id: NonEmptyString.nullable(),
  contact_reference: NonEmptyString,
  received_at: UtcTimestampSchema,
  source_ids: z.array(NonEmptyString).min(1),
  campaign_ids: z.array(NonEmptyString),
  consent_basis: NonEmptyString,
  dedup_status: z.enum(["unique", "merged_duplicate", "suspected_duplicate", "test_lead"]),
  qualification_status: LeadQualificationStatusSchema,
  owner: NonEmptyString,
  self_reported_attribution: NonEmptyString.nullable().optional(),
  qualification_notes: z.record(z.unknown()).optional(),
});
export type Lead = z.infer<typeof LeadSchema>;

/** O25 LeadEvent */
export const LeadEventSchema = BusinessScopedFieldsSchema.extend({
  lead_id: NonEmptyString,
  event_type: NonEmptyString,
  occurred_at: UtcTimestampSchema,
  actor: NonEmptyString,
  evidence_reference: NonEmptyString,
  previous_state: LeadQualificationStatusSchema.nullable(),
  new_state: LeadQualificationStatusSchema,
  idempotency_key: NonEmptyString,
});
export type LeadEvent = z.infer<typeof LeadEventSchema>;

export const VerifiableSaleBasisSchema = z.enum([
  "crm_human_confirmed_invoice",
  "payment_gateway_receipt",
  "pos_or_erp_sync",
  "signed_contract_verified",
  "synthetic_test_sale",
]);

/** O26 Sale — chat interest alone is never accepted as confirmation_basis */
export const SaleSchema = BusinessScopedFieldsSchema.extend({
  lead_ids: z.array(NonEmptyString).min(1),
  external_sale_key: NonEmptyString,
  new_customer_status: z.enum(["new", "returning", "unknown"]),
  confirmed_at: UtcTimestampSchema,
  confirmation_basis: VerifiableSaleBasisSchema,
  net_revenue: MoneyValueSchema,
  variable_cost: MoneyValueSchema.nullable(),
  refunds: MoneyValueSchema,
  attribution_records: z.array(z.record(z.unknown())),
});
export type Sale = z.infer<typeof SaleSchema>;

/** O27 CostEntry */
export const CostEntrySchema = BusinessScopedFieldsSchema.extend({
  experiment_id: NonEmptyString.nullable(),
  category: z.enum([
    "ad_spend",
    "media_production",
    "ai_api_credits",
    "scraping_credits",
    "agency_labor",
    "tooling",
    "other",
  ]),
  amount: MoneyValueSchema,
  incurred_at: UtcTimestampSchema,
  provider_expense_key: NonEmptyString,
  allocation_method: NonEmptyString,
  reconciliation_status: z.enum(["pending", "reconciled", "disputed"]),
});
export type CostEntry = z.infer<typeof CostEntrySchema>;
