import { z } from "zod";
import {
  BusinessScopedFieldsSchema,
  CommonFieldsSchema,
  MoneyValueSchema,
  NonEmptyString,
  UtcTimestampSchema,
} from "./common.js";

export const WorkflowStateSchema = z.enum([
  "queued",
  "validating",
  "ready",
  "running",
  "verifying",
  "completed",
  "waiting_input",
  "waiting_authorization",
  "retry_scheduled",
  "uncertain",
  "failed",
  "cancelled",
]);

/** O28 WorkflowRun — completed requires at least one output_id (Section 15.1) */
export const WorkflowRunSchema = BusinessScopedFieldsSchema.extend({
  workflow_key: NonEmptyString,
  input_ids: z.array(NonEmptyString).min(1),
  policy_id: NonEmptyString.nullable(),
  state: WorkflowStateSchema,
  checkpoint: NonEmptyString,
  attempts: z.number().int().min(0),
  cost_reserved: MoneyValueSchema,
  cost_observed: MoneyValueSchema,
  output_ids: z.array(NonEmptyString),
  incident_ids: z.array(NonEmptyString),
}).superRefine((val, ctx) => {
  if (val.state === "completed" && val.output_ids.length === 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["output_ids"],
      message: "WorkflowRun cannot enter 'completed' without verified output_ids (Section 15.1)",
    });
  }
});
export type WorkflowRun = z.infer<typeof WorkflowRunSchema>;

/** O29 ActionReceipt */
export const ActionReceiptSchema = BusinessScopedFieldsSchema.extend({
  run_id: NonEmptyString,
  operation: NonEmptyString,
  target_ids: z.array(NonEmptyString).min(1),
  intent_key: NonEmptyString,
  before_evidence: z.record(z.unknown()),
  request_reference: NonEmptyString,
  after_evidence: z.record(z.unknown()).nullable(),
  result: z.enum(["verified", "uncertain", "failed", "rejected_precheck"]),
  verified_at: UtcTimestampSchema.nullable(),
});
export type ActionReceipt = z.infer<typeof ActionReceiptSchema>;

/** O30 Incident */
export const IncidentSchema = BusinessScopedFieldsSchema.extend({
  run_id: NonEmptyString.nullable(),
  severity: z.enum(["critical", "high", "medium", "low"]),
  category: z.enum([
    "auth_required",
    "token_invalid",
    "permission_missing",
    "rate_limited",
    "content_unavailable",
    "blocked",
    "partial",
    "stale",
    "ui_changed",
    "ambiguous_write",
    "provider_unavailable",
    "budget_unavailable",
    "policy_denied",
    "invalid_input",
    "business_isolation_violation",
  ]),
  evidence_ids: z.array(NonEmptyString),
  affected_capabilities: z.array(NonEmptyString).min(1),
  containment: NonEmptyString,
  owner: NonEmptyString,
  resolution: NonEmptyString.nullable(),
  status: z.enum(["open", "mitigated", "resolved"]),
});
export type Incident = z.infer<typeof IncidentSchema>;

/** O31 DecisionReport */
export const DecisionReportSchema = BusinessScopedFieldsSchema.extend({
  experiment_ids: z.array(NonEmptyString),
  period: z.object({
    start_at: UtcTimestampSchema,
    end_at: UtcTimestampSchema,
  }),
  evidence_ids: z.array(NonEmptyString),
  calculations: z.record(z.unknown()),
  limitations: z.array(NonEmptyString).min(1),
  decision: z.enum(["continue", "modify", "expand", "stop", "inconclusive"]),
  rationale: NonEmptyString,
  owner: NonEmptyString,
});
export type DecisionReport = z.infer<typeof DecisionReportSchema>;

/** O32 EvaluationCase */
export const EvaluationCaseSchema = CommonFieldsSchema.extend({
  business_id: NonEmptyString.nullable(),
  case_id: NonEmptyString,
  input_fixture: z.record(z.unknown()),
  expected_properties: z.array(NonEmptyString).min(1),
  forbidden_outputs: z.array(NonEmptyString),
  actual_output_reference: NonEmptyString.nullable(),
  verdict: z.enum(["pending", "passed", "failed"]),
  reviewer: NonEmptyString.nullable(),
  executed_at: UtcTimestampSchema.nullable(),
});
export type EvaluationCase = z.infer<typeof EvaluationCaseSchema>;
