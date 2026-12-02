import { z } from "zod";
import {
  BusinessScopedFieldsSchema,
  MoneyValueSchema,
  NonEmptyString,
  UtcTimestampSchema,
} from "./common.js";

/** O22 CampaignDraft */
export const CampaignDraftSchema = BusinessScopedFieldsSchema.extend({
  experiment_id: NonEmptyString,
  account_ids: z.array(NonEmptyString).min(1),
  objective: NonEmptyString,
  optimization_event: NonEmptyString,
  audience: z.record(z.unknown()),
  placements: z.array(NonEmptyString).min(1),
  creative_ids: z.array(NonEmptyString).min(1),
  destination: z.record(z.unknown()),
  budget: z.record(MoneyValueSchema),
  schedule: z.object({
    start_at: UtcTimestampSchema,
    end_at: UtcTimestampSchema.nullable(),
  }),
  policy_id: NonEmptyString,
  draft_hash: NonEmptyString,
});
export type CampaignDraft = z.infer<typeof CampaignDraftSchema>;

/** O23 CampaignDeployment */
export const CampaignDeploymentSchema = BusinessScopedFieldsSchema.extend({
  draft_id: NonEmptyString,
  approved_hash: NonEmptyString,
  remote_ids: z.record(NonEmptyString),
  provider_status: NonEmptyString,
  delivery_status: NonEmptyString,
  submitted_at: UtcTimestampSchema,
  verified_at: UtcTimestampSchema.nullable(),
  receipt_ids: z.array(NonEmptyString).min(1),
});
export type CampaignDeployment = z.infer<typeof CampaignDeploymentSchema>;
