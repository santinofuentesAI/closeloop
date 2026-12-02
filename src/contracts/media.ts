import { z } from "zod";
import {
  BusinessScopedFieldsSchema,
  NonEmptyString,
  UtcTimestampSchema,
} from "./common.js";

/** O18 CreativeBrief */
export const CreativeBriefSchema = BusinessScopedFieldsSchema.extend({
  experiment_id: NonEmptyString,
  offer_id: NonEmptyString,
  brand_version: z.number().int().positive(),
  audience: NonEmptyString,
  message: NonEmptyString,
  evidence_ids: z.array(NonEmptyString),
  cta: NonEmptyString,
  format: NonEmptyString,
  required_assets: z.array(NonEmptyString),
  prohibited_claims: z.array(NonEmptyString),
});
export type CreativeBrief = z.infer<typeof CreativeBriefSchema>;

/** O19 MediaAsset */
export const MediaAssetSchema = BusinessScopedFieldsSchema.extend({
  scope: z.enum(["business_private", "workspace_shared_licensed"]),
  kind: z.enum(["video", "audio", "image", "svg", "font", "document"]),
  private_uri: NonEmptyString,
  hash: NonEmptyString,
  origin: NonEmptyString,
  rights_basis: NonEmptyString,
  allowed_destinations: z.array(NonEmptyString).min(1),
  expiry: UtcTimestampSchema.nullable(),
  consent_reference: NonEmptyString.nullable(),
  technical_metadata: z.record(z.unknown()),
});
export type MediaAsset = z.infer<typeof MediaAssetSchema>;

/** O20 VideoProject */
export const VideoProjectSchema = BusinessScopedFieldsSchema.extend({
  brief_id: NonEmptyString,
  asset_ids: z.array(NonEmptyString),
  timeline_version: z.number().int().positive(),
  script: NonEmptyString,
  caption_track: NonEmptyString.nullable(),
  audio_plan: z.record(z.unknown()),
  render_settings: z.record(z.unknown()),
  tool_versions: z.record(NonEmptyString),
  cost_entry_ids: z.array(NonEmptyString),
});
export type VideoProject = z.infer<typeof VideoProjectSchema>;

/** O21 CreativeVersion */
export const CreativeVersionSchema = BusinessScopedFieldsSchema.extend({
  project_id: NonEmptyString,
  version: z.number().int().positive(),
  variant_id: NonEmptyString,
  export_asset_id: NonEmptyString,
  changes: NonEmptyString,
  qa_evidence_ids: z.array(NonEmptyString),
  approval_status: z.enum(["pending_review", "approved", "rejected", "superseded"]),
  content_hash: NonEmptyString,
});
export type CreativeVersion = z.infer<typeof CreativeVersionSchema>;
