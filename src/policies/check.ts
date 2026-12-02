import {
  AuthorizationPolicy,
  CapabilityProof,
  Connection,
  MoneyValue,
  nowUtc,
} from "../contracts/index.js";

export type PolicyErrorCategory =
  | "policy_denied"
  | "permission_missing"
  | "auth_required"
  | "budget_unavailable";

export interface AuthorizeOperationInput {
  businessId: string;
  operationKey: string;
  targetAssetId: string;
  connection: Connection;
  proof: CapabilityProof | null;
  policy: AuthorizationPolicy;
  expectedDraftHash?: string;
  actualDraftHash?: string;
  plannedSpend?: MoneyValue;
  nowIso?: string;
}

export interface AuthorizationDecision {
  allowed: boolean;
  errorCategory: PolicyErrorCategory | null;
  reason: string;
}

/**
 * Enforces business isolation (G01), capability proof validity (G06, AT02),
 * active policy window/revocation (AT06), approved draft hash (AT05), and budget limits (G09).
 */
export function authorizeOperation(
  input: AuthorizeOperationInput
): AuthorizationDecision {
  const nowMs = Date.parse(input.nowIso ?? nowUtc());

  if (
    input.connection.business_id !== input.businessId ||
    input.policy.business_id !== input.businessId ||
    (input.proof && input.proof.business_id !== input.businessId)
  ) {
    return {
      allowed: false,
      errorCategory: "policy_denied",
      reason: "Aislamiento violado: conexión, prueba o política pertenece a otro negocio (G01/AT01).",
    };
  }

  if (input.policy.revoked_at !== null) {
    return {
      allowed: false,
      errorCategory: "policy_denied",
      reason: `Política revocada en ${input.policy.revoked_at} (AT06).`,
    };
  }

  const validFromMs = Date.parse(input.policy.valid_from);
  const validUntilMs = Date.parse(input.policy.valid_until);
  if (nowMs < validFromMs || nowMs > validUntilMs) {
    return {
      allowed: false,
      errorCategory: "policy_denied",
      reason: "Política fuera de ventana de vigencia (AT06).",
    };
  }

  if (!input.policy.allowed_operations.includes(input.operationKey)) {
    return {
      allowed: false,
      errorCategory: "policy_denied",
      reason: `Operación ${input.operationKey} no autorizada en política vigente (G09).`,
    };
  }

  if (
    !input.policy.asset_scope.includes(input.targetAssetId) ||
    !input.connection.account_ids.includes(input.targetAssetId)
  ) {
    return {
      allowed: false,
      errorCategory: "permission_missing",
      reason: `Activo ${input.targetAssetId} fuera del alcance autorizado de la conexión/política.`,
    };
  }

  if (
    input.connection.status === "auth_required" ||
    input.connection.status === "revoked" ||
    input.connection.status === "error"
  ) {
    return {
      allowed: false,
      errorCategory: "auth_required",
      reason: `Conexión en estado ${input.connection.status}; requiere reconexión verificada.`,
    };
  }

  if (!input.proof || input.proof.connection_id !== input.connection.id) {
    return {
      allowed: false,
      errorCategory: "permission_missing",
      reason: "No existe CapabilityProof (O05) para esta conexión.",
    };
  }

  if (
    input.proof.operation_key !== input.operationKey ||
    input.proof.result !== "passed" ||
    !input.proof.entity_scope.includes(input.targetAssetId)
  ) {
    return {
      allowed: false,
      errorCategory: "permission_missing",
      reason: `CapabilityProof no acredita ${input.operationKey} en ${input.targetAssetId} (AT02).`,
    };
  }

  if (nowMs > Date.parse(input.proof.review_due_at)) {
    return {
      allowed: false,
      errorCategory: "permission_missing",
      reason: "CapabilityProof vencido; requiere nueva verificación antes de operar.",
    };
  }

  if (
    input.expectedDraftHash !== undefined &&
    input.actualDraftHash !== input.expectedDraftHash
  ) {
    return {
      allowed: false,
      errorCategory: "policy_denied",
      reason: "El hash del borrador difiere del paquete aprobado (AT05).",
    };
  }

  if (input.plannedSpend !== undefined) {
    const limit = input.policy.budget_limits.max_daily_spend;
    if (!limit) {
      return {
        allowed: false,
        errorCategory: "budget_unavailable",
        reason: "No hay límite de gasto diario configurado en la política.",
      };
    }
    if (
      limit.currency !== input.plannedSpend.currency ||
      limit.scale !== input.plannedSpend.scale
    ) {
      return {
        allowed: false,
        errorCategory: "budget_unavailable",
        reason: `Moneda o escala incompatible entre gasto previsto (${input.plannedSpend.currency}) y límite (${limit.currency}).`,
      };
    }
    if (input.plannedSpend.amount_minor > limit.amount_minor) {
      return {
        allowed: false,
        errorCategory: "budget_unavailable",
        reason: `Gasto previsto (${input.plannedSpend.amount_minor}) excede max_daily_spend (${limit.amount_minor}).`,
      };
    }
  }

  return {
    allowed: true,
    errorCategory: null,
    reason: "Operación autorizada dentro de política y capacidad comprobada.",
  };
}
