import crypto from "node:crypto";
import { ActionReceipt, Business, WorkflowRun, nowUtc } from "../contracts/index.js";
import { MarketingStore } from "./store.js";

/**
 * Records that a tool ran. The receipt stays `uncertain` until a remote system
 * confirms the effect (G07). A missing business is skipped so a bad id cannot
 * erase the tool's own answer.
 */
export function recordToolLedger(
  store: MarketingStore,
  workspaceId: string,
  toolName: string,
  args: Record<string, unknown>,
  isError: boolean
): void {
  const businessId = typeof args.business_id === "string" ? args.business_id.trim() : "";
  if (!businessId) return;

  const business = store.getEntity<Business>(workspaceId, businessId, "O01_Business", businessId);
  if (!business) return;

  const ts = nowUtc();
  const runId = `run_${crypto.randomUUID().slice(0, 12)}`;
  const receiptId = `rcpt_${crypto.randomUUID().slice(0, 12)}`;
  const currency = business.reporting_currency;
  const zero = { amount_minor: 0, currency, scale: 2 };

  const run: WorkflowRun = {
    id: runId,
    workspace_id: workspaceId,
    schema_version: "1.0",
    created_at: ts,
    updated_at: ts,
    created_by: "mcp:ledger",
    business_id: businessId,
    workflow_key: `tool:${toolName}`,
    input_ids: [businessId],
    policy_id: null,
    state: isError ? "failed" : "verifying",
    checkpoint: toolName,
    attempts: 1,
    cost_reserved: zero,
    cost_observed: zero,
    output_ids: [],
    incident_ids: [],
  };
  store.saveEntity(workspaceId, businessId, "O28_WorkflowRun", run);

  const receipt: ActionReceipt = {
    id: receiptId,
    workspace_id: workspaceId,
    schema_version: "1.0",
    created_at: ts,
    updated_at: ts,
    created_by: "mcp:ledger",
    business_id: businessId,
    run_id: runId,
    operation: toolName,
    target_ids: [businessId],
    intent_key: runId,
    before_evidence: {
      tool: toolName,
      note: "La herramienta terminó en local. Eso no prueba un efecto en Meta, un banco ni un cliente.",
    },
    request_reference: `mcp:${toolName}:${runId}`,
    after_evidence: null,
    result: isError ? "failed" : "uncertain",
    verified_at: null,
  };
  store.saveEntity(workspaceId, businessId, "O29_ActionReceipt", receipt);
}
