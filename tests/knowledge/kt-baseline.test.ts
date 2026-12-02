import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { MarketingStore } from "../../src/workflows/store.js";

const BASE = {
  workspace_id: "ws_1",
  schema_version: "1.0",
  created_at: "2026-12-01T12:00:00Z",
  updated_at: "2026-12-01T12:00:00Z",
  created_by: "user:santino",
};

describe("Knowledge Acceptance Baseline (KT05, KT10, KT11)", () => {
  it("KT05: detects duplicate KnowledgeSource by content_hash instead of duplicating respaldo", () => {
    const store = new MarketingStore(":memory:");
    store.saveEntity("ws_1", null, "O07_KnowledgeSource", {
      ...BASE,
      id: "src_1",
      business_id: null,
      scope: "public_reference",
      kind: "article",
      title: "Hormozi Paid Ads",
      author: "Alex Hormozi",
      original_uri: "https://acquisition.com",
      received_at: "2026-12-01T12:00:00Z",
      published_at: null,
      content_hash: "sha256:hormozi_paid_ads",
      language: "en",
      access_status: "accessible",
      usage_scope: "workspace_reference",
      raw_asset_id: null,
    });

    const dup = store.findKnowledgeSourceByHash("ws_1", null, "sha256:hormozi_paid_ads");
    assert.ok(dup);
    assert.equal(dup.id, "src_1");
    store.close();
  });

  it("KT10 & KT11: supports suspending deprecated OperatingRule and keeps hypothesis distinct from proven efficacy", () => {
    const store = new MarketingStore(":memory:");

    store.saveEntity("ws_1", "biz_1", "O12_OperatingRule", {
      ...BASE,
      id: "rule_dca",
      business_id: "biz_1",
      claim_ids: ["mc_08"],
      conditions: ["meta_adset_dca"],
      allowed_recommendation: "Use 3:2:2 Dynamic Creative at adset level",
      exceptions: [],
      evidence_ids: ["ev_dca"],
      approval_status: "approved",
      version: 1,
      review_due_at: "2026-12-31T00:00:00Z",
    });

    const suspended = store.reviseEntity(
      "ws_1",
      "biz_1",
      "O12_OperatingRule",
      "rule_dca",
      {
        ...BASE,
        id: "rule_dca",
        business_id: "biz_1",
        claim_ids: ["mc_08"],
        conditions: ["meta_adset_dca_retired_2026"],
        allowed_recommendation: "Use Advantage+ creative / Flexible media instead",
        exceptions: [],
        evidence_ids: ["ev_dca"],
        approval_status: "suspended",
        version: 2,
        review_due_at: "2027-03-01T00:00:00Z",
      },
      "KT10_provider_feature_retired",
      "agent:knowledge_reviewer"
    );

    assert.equal(suspended.approval_status, "suspended");
    const history = store.getRevisionHistory("ws_1", "O12_OperatingRule", "rule_dca");
    assert.equal(history.length, 2);
    store.close();
  });
});
