import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { authorizeOperation } from "../../src/policies/check.js";
import {
  AuthorizationPolicy,
  CapabilityProof,
  Connection,
} from "../../src/contracts/index.js";

const NOW = "2026-12-01T22:00:00Z";

function makeConnection(overrides: Partial<Connection> = {}): Connection {
  return {
    id: "conn_meta_1",
    workspace_id: "ws_1",
    schema_version: "1.0",
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
    created_by: "user:santino",
    business_id: "biz_1",
    provider: "meta_ads",
    account_ids: ["act_111"],
    credential_reference: "env:META_SYSTEM_USER_TOKEN",
    status: "verified_read",
    last_checked_at: "2026-12-01T20:00:00Z",
    error_category: null,
    ...overrides,
  };
}

function makeProof(overrides: Partial<CapabilityProof> = {}): CapabilityProof {
  return {
    id: "proof_1",
    workspace_id: "ws_1",
    schema_version: "1.0",
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
    created_by: "user:santino",
    business_id: "biz_1",
    connection_id: "conn_meta_1",
    operation_key: "meta.insights.read",
    surface: "api",
    entity_scope: ["act_111"],
    provider_version: "v26.0",
    tested_at: "2026-12-01T20:00:00Z",
    review_due_at: "2027-01-01T00:00:00Z",
    evidence_ids: ["ev_1"],
    result: "passed",
    ...overrides,
  };
}

function makePolicy(overrides: Partial<AuthorizationPolicy> = {}): AuthorizationPolicy {
  return {
    id: "pol_1",
    workspace_id: "ws_1",
    schema_version: "1.0",
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
    created_by: "user:santino",
    business_id: "biz_1",
    version: 1,
    allowed_operations: ["meta.insights.read"],
    asset_scope: ["act_111"],
    budget_limits: {
      max_daily_spend: { amount_minor: 2000000, currency: "CRC", scale: 2 },
    },
    valid_from: "2026-12-01T00:00:00Z",
    valid_until: "2027-01-01T00:00:00Z",
    approved_by: "user:santino",
    revoked_at: null,
    ...overrides,
  };
}

describe("Authorization Policy & Capability Gate (AT01, AT02, AT05, AT06, G06, G09)", () => {
  it("allows an operation when business, connection, proof, policy, and asset all match", () => {
    const decision = authorizeOperation({
      businessId: "biz_1",
      operationKey: "meta.insights.read",
      targetAssetId: "act_111",
      connection: makeConnection(),
      proof: makeProof(),
      policy: makePolicy(),
      nowIso: NOW,
    });
    assert.equal(decision.allowed, true);
  });

  it("AT01: rejects when target asset belongs to another business or is outside asset_scope", () => {
    const wrongBiz = authorizeOperation({
      businessId: "biz_2",
      operationKey: "meta.insights.read",
      targetAssetId: "act_111",
      connection: makeConnection(),
      proof: makeProof(),
      policy: makePolicy(),
      nowIso: NOW,
    });
    assert.equal(wrongBiz.allowed, false);
    assert.equal(wrongBiz.errorCategory, "policy_denied");

    const wrongAsset = authorizeOperation({
      businessId: "biz_1",
      operationKey: "meta.insights.read",
      targetAssetId: "act_999",
      connection: makeConnection(),
      proof: makeProof(),
      policy: makePolicy(),
      nowIso: NOW,
    });
    assert.equal(wrongAsset.allowed, false);
    assert.equal(wrongAsset.errorCategory, "permission_missing");
  });

  it("AT02: rejects write operation when proof only covers read operation", () => {
    const writeAttempt = authorizeOperation({
      businessId: "biz_1",
      operationKey: "meta.campaign.create_paused",
      targetAssetId: "act_111",
      connection: makeConnection(),
      proof: makeProof({ operation_key: "meta.insights.read" }),
      policy: makePolicy({ allowed_operations: ["meta.insights.read", "meta.campaign.create_paused"] }),
      nowIso: NOW,
    });
    assert.equal(writeAttempt.allowed, false);
    assert.equal(writeAttempt.errorCategory, "permission_missing");
  });

  it("AT06: rejects expired or revoked policy", () => {
    const revoked = authorizeOperation({
      businessId: "biz_1",
      operationKey: "meta.insights.read",
      targetAssetId: "act_111",
      connection: makeConnection(),
      proof: makeProof(),
      policy: makePolicy({ revoked_at: "2026-12-01T21:00:00Z" }),
      nowIso: NOW,
    });
    assert.equal(revoked.allowed, false);
    assert.equal(revoked.errorCategory, "policy_denied");

    const expired = authorizeOperation({
      businessId: "biz_1",
      operationKey: "meta.insights.read",
      targetAssetId: "act_111",
      connection: makeConnection(),
      proof: makeProof(),
      policy: makePolicy({ valid_until: "2026-12-01T10:00:00Z" }),
      nowIso: NOW,
    });
    assert.equal(expired.allowed, false);
    assert.equal(expired.errorCategory, "policy_denied");
  });

  it("AT05 & G09: rejects mismatched draft hash and over-budget spend", () => {
    const hashMismatch = authorizeOperation({
      businessId: "biz_1",
      operationKey: "meta.campaign.create_paused",
      targetAssetId: "act_111",
      connection: makeConnection({ status: "verified_write" }),
      proof: makeProof({ operation_key: "meta.campaign.create_paused" }),
      policy: makePolicy({ allowed_operations: ["meta.campaign.create_paused"] }),
      expectedDraftHash: "sha256:approved",
      actualDraftHash: "sha256:modified",
      nowIso: NOW,
    });
    assert.equal(hashMismatch.allowed, false);
    assert.equal(hashMismatch.errorCategory, "policy_denied");

    const overBudget = authorizeOperation({
      businessId: "biz_1",
      operationKey: "meta.campaign.create_paused",
      targetAssetId: "act_111",
      connection: makeConnection({ status: "verified_write" }),
      proof: makeProof({ operation_key: "meta.campaign.create_paused" }),
      policy: makePolicy({ allowed_operations: ["meta.campaign.create_paused"] }),
      plannedSpend: { amount_minor: 5000000, currency: "CRC", scale: 2 },
      nowIso: NOW,
    });
    assert.equal(overBudget.allowed, false);
    assert.equal(overBudget.errorCategory, "budget_unavailable");
  });
});
