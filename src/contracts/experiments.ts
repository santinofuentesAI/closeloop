import { z } from "zod";
import {
  BusinessScopedFieldsSchema,
  MoneyValueSchema,
  NonEmptyString,
  UtcTimestampSchema,
} from "./common.js";

/** O15 Experiment */
export const ExperimentSchema = BusinessScopedFieldsSchema.extend({
  hypothesis: NonEmptyString,
  claim_ids: z.array(NonEmptyString),
  offer_id: NonEmptyString,
  audience: NonEmptyString,
  variants: z.array(z.record(z.unknown())).min(1),
  assignment_method: NonEmptyString,
  primary_metric_id: NonEmptyString,
  diagnostic_metric_ids: z.array(NonEmptyString),
  budget: MoneyValueSchema,
  window: z.object({
    start_at: UtcTimestampSchema,
    end_at: UtcTimestampSchema,
  }),
  maturity_rule: NonEmptyString,
  stop_rules: z.array(NonEmptyString).min(1),
  status: z.enum(["draft", "approved", "running", "paused", "completed", "stopped", "inconclusive"]),
});
export type Experiment = z.infer<typeof ExperimentSchema>;

/** O16 MetricDefinition */
export const MetricDefinitionSchema = BusinessScopedFieldsSchema.extend({
  name: NonEmptyString,
  formula: NonEmptyString,
  numerator: NonEmptyString,
  denominator: NonEmptyString,
  population: NonEmptyString,
  source: NonEmptyString,
  unit: NonEmptyString,
  attribution_basis: NonEmptyString,
  window: NonEmptyString,
  owner: NonEmptyString,
  decision_rule: NonEmptyString,
  version: z.number().int().positive(),
});
export type MetricDefinition = z.infer<typeof MetricDefinitionSchema>;

/** O17 MetricObservation */
export const MetricObservationSchema = BusinessScopedFieldsSchema.extend({
  metric_id: NonEmptyString,
  experiment_id: NonEmptyString,
  period: z.object({
    start_at: UtcTimestampSchema,
    end_at: UtcTimestampSchema,
  }),
  cohort: NonEmptyString,
  value: z.number().finite().nullable(),
  components: z.record(z.unknown()),
  currency: z.string().regex(/^[A-Z]{3}$/).nullable(),
  attribution_window: NonEmptyString,
  retrieved_at: UtcTimestampSchema,
  quality_status: z.enum(["provisional", "mature", "partial", "stale", "not_computable"]),
});
export type MetricObservation = z.infer<typeof MetricObservationSchema>;
