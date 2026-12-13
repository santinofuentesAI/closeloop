import {
  AuthorizationPolicy,
  CapabilityProof,
  Connection,
} from "../contracts/index.js";
import { MarketingStore } from "../workflows/store.js";
import { AuthorizationDecision, authorizeOperation } from "./check.js";

/** Tools that spend money or publish. None of the live read/CRM tools are in this set. */
export const SPEND_OR_PUBLISH_TOOLS = new Set([
  "meta_publish_paused",
  "ads_write",
  "campaign_publish",
]);

export function gateSpendTool(
  store: MarketingStore,
  workspaceId: string,
  toolName: string,
  businessId: string | null
): AuthorizationDecision {
  if (!SPEND_OR_PUBLISH_TOOLS.has(toolName)) {
    return {
      allowed: true,
      errorCategory: null,
      reason: "Esta herramienta no gasta ni publica.",
    };
  }

  if (!businessId) {
    return {
      allowed: false,
      errorCategory: "policy_denied",
      reason: "Publicar o gastar exige un negocio identificado y una política vigente.",
    };
  }

  const policies = store.listEntities<AuthorizationPolicy>(
    workspaceId,
    businessId,
    "O06_AuthorizationPolicy"
  );
  const connections = store.listEntities<Connection>(workspaceId, businessId, "O04_Connection");
  const proofs = store.listEntities<CapabilityProof>(workspaceId, businessId, "O05_CapabilityProof");
  const policy = policies[policies.length - 1];
  const connection = connections[connections.length - 1];
  const proof =
    proofs.find((item) => item.operation_key === toolName && item.result === "passed") ?? null;

  if (!policy || !connection) {
    return {
      allowed: false,
      errorCategory: "policy_denied",
      reason: "No hay política ni conexión vigente. CloseLoop no gasta ni publica sin eso.",
    };
  }

  const assetId = policy.asset_scope[0] ?? "";
  return authorizeOperation({
    businessId,
    operationKey: toolName,
    targetAssetId: assetId,
    connection,
    proof,
    policy,
  });
}
