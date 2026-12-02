import { z } from "zod";
import { CommonFieldsSchema, NonEmptyString, UtcTimestampSchema } from "./common.js";

export const KnowledgeScopeSchema = z.enum([
  "business_private",
  "workspace_reference",
  "public_reference",
]);

/** O07 KnowledgeSource — business_id null allowed only for workspace_reference/public_reference */
export const KnowledgeSourceSchema = CommonFieldsSchema.extend({
  business_id: NonEmptyString.nullable(),
  scope: KnowledgeScopeSchema,
  kind: NonEmptyString,
  title: NonEmptyString,
  author: NonEmptyString,
  original_uri: NonEmptyString,
  received_at: UtcTimestampSchema,
  published_at: UtcTimestampSchema.nullable(),
  content_hash: NonEmptyString,
  language: NonEmptyString,
  access_status: z.enum(["accessible", "partial", "blocked", "inaccessible"]),
  usage_scope: NonEmptyString,
  raw_asset_id: NonEmptyString.nullable(),
}).superRefine((val, ctx) => {
  if (val.scope === "business_private" && val.business_id === null) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["business_id"],
      message: "business_private knowledge sources must include a non-null business_id",
    });
  }
});
export type KnowledgeSource = z.infer<typeof KnowledgeSourceSchema>;

/** O08 SourceFragment */
export const SourceFragmentSchema = CommonFieldsSchema.extend({
  business_id: NonEmptyString.nullable(),
  source_id: NonEmptyString,
  locator: NonEmptyString,
  original_text_or_asset: NonEmptyString,
  extraction_method: NonEmptyString,
  modality: z.enum(["text", "transcript", "audio", "video", "image", "table", "web_summary"]),
  coverage: NonEmptyString,
  limitations: z.array(NonEmptyString),
});
export type SourceFragment = z.infer<typeof SourceFragmentSchema>;

/** O09 MarketingClaim */
export const MarketingClaimSchema = CommonFieldsSchema.extend({
  business_id: NonEmptyString.nullable(),
  source_fragment_ids: z.array(NonEmptyString).min(1),
  statement: NonEmptyString,
  claim_type: z.enum([
    "technical_fact",
    "observation",
    "causality",
    "recommendation",
    "prediction",
    "opinion",
    "framework",
  ]),
  conditions: z.array(NonEmptyString),
  target_population: NonEmptyString,
  platform: NonEmptyString,
  period: NonEmptyString,
  claimed_outcome: NonEmptyString,
  review_status: z.enum(["unreviewed", "reviewed"]),
});
export type MarketingClaim = z.infer<typeof MarketingClaimSchema>;

/** O10 EvidenceItem */
export const EvidenceItemSchema = CommonFieldsSchema.extend({
  business_id: NonEmptyString.nullable(),
  claim_id: NonEmptyString,
  source_fragment_ids: z.array(NonEmptyString).min(1),
  evidence_kind: NonEmptyString,
  supports_or_challenges: z.enum(["supports", "challenges", "mixed"]),
  method: NonEmptyString,
  population: NonEmptyString,
  period: NonEmptyString,
  limitations: z.array(NonEmptyString),
  accessed_at: UtcTimestampSchema,
});
export type EvidenceItem = z.infer<typeof EvidenceItemSchema>;

/** O11 ClaimReview */
export const ClaimReviewSchema = CommonFieldsSchema.extend({
  business_id: NonEmptyString.nullable(),
  claim_id: NonEmptyString,
  reviewer: NonEmptyString,
  verdict: z.enum([
    "supported_within_scope",
    "needs_context",
    "testable_hypothesis",
    "contradicted_within_scope",
    "unverifiable",
  ]),
  rationale: NonEmptyString,
  evidence_ids: z.array(NonEmptyString),
  applicability: NonEmptyString,
  missing_evidence: z.array(NonEmptyString),
  review_due_at: UtcTimestampSchema,
});
export type ClaimReview = z.infer<typeof ClaimReviewSchema>;

/** O12 OperatingRule */
export const OperatingRuleSchema = CommonFieldsSchema.extend({
  business_id: NonEmptyString.nullable(),
  claim_ids: z.array(NonEmptyString).min(1),
  conditions: z.array(NonEmptyString).min(1),
  allowed_recommendation: NonEmptyString,
  exceptions: z.array(NonEmptyString),
  evidence_ids: z.array(NonEmptyString),
  approval_status: z.enum(["draft", "approved", "suspended", "superseded", "withdrawn"]),
  version: z.number().int().positive(),
  review_due_at: UtcTimestampSchema,
});
export type OperatingRule = z.infer<typeof OperatingRuleSchema>;

/** O13 ConflictCase */
export const ConflictCaseSchema = CommonFieldsSchema.extend({
  business_id: NonEmptyString.nullable(),
  claim_ids: z.array(NonEmptyString).min(2),
  conflict_type: NonEmptyString,
  differences_in_scope: z.array(NonEmptyString),
  resolution: NonEmptyString,
  reason: NonEmptyString,
  reviewer: NonEmptyString,
  status: z.enum(["open", "resolved", "reopened"]),
});
export type ConflictCase = z.infer<typeof ConflictCaseSchema>;

/** O14 KnowledgeBatch */
export const KnowledgeBatchSchema = CommonFieldsSchema.extend({
  business_id: NonEmptyString.nullable(),
  source_ids: z.array(NonEmptyString).min(1),
  claim_ids: z.array(NonEmptyString),
  coverage_manifest: z.record(z.unknown()),
  review_ids: z.array(NonEmptyString),
  evaluation_case_ids: z.array(NonEmptyString),
  result: z.enum(["pending", "accepted_with_limits", "accepted", "rejected"]),
  open_issues: z.array(NonEmptyString),
});
export type KnowledgeBatch = z.infer<typeof KnowledgeBatchSchema>;
