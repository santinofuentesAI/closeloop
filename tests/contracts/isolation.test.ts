import { describe, it, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import {
  MarketingStore,
  BusinessIsolationError,
  ImmutableRecordError,
} from "../../src/workflows/store.js";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "mkt-agents-p1-"));
const dbPath = path.join(tmpDir, "test.sqlite");

after(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

const BASE = {
  workspace_id: "ws_1",
  schema_version: "1.0",
  created_at: "2026-12-01T12:00:00Z",
  updated_at: "2026-12-01T12:00:00Z",
  created_by: "user:santino",
};

describe("SQLite Store & Business Isolation (P1 / G01 / KT07 / KT09 / AT01 / AT13)", () => {
  it("isolates private business objects and blocks cross-business references", () => {
    const store = new MarketingStore(dbPath);

    store.saveEntity("ws_1", "biz_a", "O01_Business", {
      ...BASE,
      id: "biz_a",
      business_id: "biz_a",
      name: "Negocio A",
      sector: "clinica",
      country: "CR",
      timezone: "America/Costa_Rica",
      reporting_currency: "CRC",
      commercial_owner: "owner:a",
      capacity: { weekly_leads_max: 20 },
      objectives: ["citas"],
      sales_cycle: { typical_days: 5 },
      missing_fields: [],
    });

    store.saveEntity("ws_1", "biz_b", "O01_Business", {
      ...BASE,
      id: "biz_b",
      business_id: "biz_b",
      name: "Negocio B",
      sector: "restaurante",
      country: "CR",
      timezone: "America/Costa_Rica",
      reporting_currency: "CRC",
      commercial_owner: "owner:b",
      capacity: { weekly_leads_max: 50 },
      objectives: ["reservas"],
      sales_cycle: { typical_days: 1 },
      missing_fields: [],
    });

    store.saveEntity("ws_1", "biz_a", "O03_Offer", {
      ...BASE,
      id: "offer_a",
      business_id: "biz_a",
      audience: "pacientes_gam",
      problem: "dolor",
      deliverable: "consulta",
      price_basis: { amount_minor: 2500000, currency: "CRC", scale: 2 },
      variable_cost_basis: null,
      eligibility: ["mayor_18"],
      proof_ids: [],
      availability: "available",
      approval_status: "approved",
    });

    // Business B cannot read Business A's private offer
    const crossRead = store.getEntity("ws_1", "biz_b", "O03_Offer", "offer_a");
    assert.equal(crossRead, null);

    // Business B cannot reference Business A's offer_a inside an Experiment (AT01)
    assert.throws(
      () =>
        store.saveEntity("ws_1", "biz_b", "O15_Experiment", {
          ...BASE,
          id: "exp_b",
          business_id: "biz_b",
          hypothesis: "Test cross leak",
          claim_ids: [],
          offer_id: "offer_a",
          audience: "gam",
          variants: [{ id: "v1" }],
          assignment_method: "split",
          primary_metric_id: "kpi_1",
          diagnostic_metric_ids: [],
          budget: { amount_minor: 1000000, currency: "CRC", scale: 2 },
          window: { start_at: "2026-12-01T00:00:00Z", end_at: "2026-12-10T00:00:00Z" },
          maturity_rule: "7d",
          stop_rules: ["stop_if_no_leads"],
          status: "draft",
        }),
      BusinessIsolationError
    );

    store.close();
  });

  it("persists and recovers WorkflowRun + KnowledgeBatch across reopen and preserves revisions (KT09 / AT13)", () => {
    const store1 = new MarketingStore(dbPath);

    store1.saveEntity("ws_1", null, "O07_KnowledgeSource", {
      ...BASE,
      id: "src_public_1",
      business_id: null,
      scope: "public_reference",
      kind: "web_article",
      title: "Meta Andromeda",
      author: "Meta",
      original_uri: "https://engineering.fb.com",
      received_at: "2026-12-01T12:00:00Z",
      published_at: null,
      content_hash: "sha256:andromeda",
      language: "en",
      access_status: "accessible",
      usage_scope: "workspace_reference",
      raw_asset_id: null,
    });

    store1.saveEntity("ws_1", null, "O08_SourceFragment", {
      ...BASE,
      id: "frag_1",
      business_id: null,
      source_id: "src_public_1",
      locator: "sec:1",
      original_text_or_asset: "Retrieval stage...",
      extraction_method: "manual_excerpt",
      modality: "text",
      coverage: "partial",
      limitations: ["summary_only"],
    });

    store1.saveEntity("ws_1", null, "O09_MarketingClaim", {
      ...BASE,
      id: "mc_1",
      business_id: null,
      source_fragment_ids: ["frag_1"],
      statement: "Original wording",
      claim_type: "technical_fact",
      conditions: [],
      target_population: "meta",
      platform: "meta",
      period: "2026",
      claimed_outcome: "retrieval_scale",
      review_status: "unreviewed",
    });

    // Revise claim preserving original in revision_history (KT09)
    store1.reviseEntity(
      "ws_1",
      null,
      "O09_MarketingClaim",
      "mc_1",
      {
        ...BASE,
        id: "mc_1",
        business_id: null,
        source_fragment_ids: ["frag_1"],
        statement: "Corrected faithful wording",
        claim_type: "technical_fact",
        conditions: ["consolidated"],
        target_population: "meta",
        platform: "meta",
        period: "2026",
        claimed_outcome: "retrieval_scale",
        review_status: "reviewed",
      },
      "user_fidelity_correction",
      "user:santino"
    );

    store1.saveEntity("ws_1", "biz_a", "O28_WorkflowRun", {
      ...BASE,
      id: "run_1",
      business_id: "biz_a",
      workflow_key: "p0_review",
      input_ids: ["src_public_1"],
      policy_id: null,
      state: "running",
      checkpoint: "step_k05",
      attempts: 1,
      cost_reserved: { amount_minor: 0, currency: "USD", scale: 2 },
      cost_observed: { amount_minor: 0, currency: "USD", scale: 2 },
      output_ids: [],
      incident_ids: [],
    });

    // Immutable LeadEvent cannot be overwritten
    store1.saveEntity("ws_1", "biz_a", "O25_LeadEvent", {
      ...BASE,
      id: "evt_1",
      business_id: "biz_a",
      lead_id: "lead_1",
      event_type: "intake",
      occurred_at: "2026-12-01T12:00:00Z",
      actor: "webhook:meta",
      evidence_reference: "leadgen_1",
      previous_state: null,
      new_state: "received",
      idempotency_key: "idem_1",
    });

    assert.throws(
      () =>
        store1.saveEntity("ws_1", "biz_a", "O25_LeadEvent", {
          ...BASE,
          id: "evt_1",
          business_id: "biz_a",
          lead_id: "lead_1",
          event_type: "intake",
          occurred_at: "2026-12-01T12:00:00Z",
          actor: "webhook:meta",
          evidence_reference: "leadgen_1",
          previous_state: null,
          new_state: "won",
          idempotency_key: "idem_1",
        }),
      ImmutableRecordError
    );

    store1.close();

    // Reopen fresh connection from disk
    const store2 = new MarketingStore(dbPath);
    const recoveredRun = store2.getEntity("ws_1", "biz_a", "O28_WorkflowRun", "run_1");
    assert.ok(recoveredRun);
    assert.equal((recoveredRun as { checkpoint: string }).checkpoint, "step_k05");

    // Business A can see workspace/public reference claim, and revision history has 2 versions
    const claim = store2.getEntity("ws_1", "biz_a", "O09_MarketingClaim", "mc_1");
    assert.equal((claim as { statement: string }).statement, "Corrected faithful wording");

    const history = store2.getRevisionHistory("ws_1", "O09_MarketingClaim", "mc_1");
    assert.equal(history.length, 2);
    assert.equal((history[0]?.payload as { statement: string }).statement, "Original wording");
    assert.equal((history[1]?.payload as { statement: string }).statement, "Corrected faithful wording");

    store2.close();
  });
});
