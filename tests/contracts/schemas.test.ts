import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  BusinessSchema,
  BrandProfileSchema,
  OfferSchema,
  ConnectionSchema,
  CapabilityProofSchema,
  AuthorizationPolicySchema,
  KnowledgeSourceSchema,
  SourceFragmentSchema,
  MarketingClaimSchema,
  EvidenceItemSchema,
  ClaimReviewSchema,
  OperatingRuleSchema,
  ConflictCaseSchema,
  KnowledgeBatchSchema,
  ExperimentSchema,
  MetricDefinitionSchema,
  MetricObservationSchema,
  CreativeBriefSchema,
  MediaAssetSchema,
  VideoProjectSchema,
  CreativeVersionSchema,
  CampaignDraftSchema,
  CampaignDeploymentSchema,
  LeadSchema,
  LeadEventSchema,
  SaleSchema,
  CostEntrySchema,
  WorkflowRunSchema,
  ActionReceiptSchema,
  IncidentSchema,
  DecisionReportSchema,
  EvaluationCaseSchema,
  CONTRACT_REGISTRY,
} from "../../src/contracts/index.js";

const BASE = {
  id: "id_1",
  workspace_id: "ws_1",
  schema_version: "1.0",
  created_at: "2026-12-01T12:00:00Z",
  updated_at: "2026-12-01T12:00:00Z",
  created_by: "user:santino",
};

const BIZ_BASE = {
  ...BASE,
  business_id: "biz_piloto",
};

describe("Contracts O01..O32 (Section 4)", () => {
  it("registers all 32 named contract schemas", () => {
    assert.equal(Object.keys(CONTRACT_REGISTRY).length, 32);
  });

  it("enforces O07 KnowledgeSource scope vs business_id rule (Section 3.1)", () => {
    const privateWithNull = KnowledgeSourceSchema.safeParse({
      ...BASE,
      business_id: null,
      scope: "business_private",
      kind: "transcript",
      title: "Entrevista cliente",
      author: "Cliente",
      original_uri: "private://biz/a.txt",
      received_at: "2026-12-01T12:00:00Z",
      published_at: null,
      content_hash: "sha256:abc",
      language: "es",
      access_status: "accessible",
      usage_scope: "review_only",
      raw_asset_id: "asset_1",
    });
    assert.equal(privateWithNull.success, false);

    const publicWithNull = KnowledgeSourceSchema.safeParse({
      ...BASE,
      business_id: null,
      scope: "public_reference",
      kind: "web_article",
      title: "Meta Andromeda",
      author: "Meta Engineering",
      original_uri: "https://engineering.fb.com",
      received_at: "2026-12-01T12:00:00Z",
      published_at: "2026-10-01T00:00:00Z",
      content_hash: "sha256:def",
      language: "en",
      access_status: "accessible",
      usage_scope: "workspace_reference",
      raw_asset_id: null,
    });
    assert.equal(publicWithNull.success, true);
  });

  it("blocks WorkflowRun from entering completed state without outputs (Section 15.1)", () => {
    const invalidCompleted = WorkflowRunSchema.safeParse({
      ...BIZ_BASE,
      workflow_key: "knowledge_review",
      input_ids: ["batch_1"],
      policy_id: "pol_1",
      state: "completed",
      checkpoint: "step_done",
      attempts: 1,
      cost_reserved: { amount_minor: 0, currency: "USD", scale: 2 },
      cost_observed: { amount_minor: 0, currency: "USD", scale: 2 },
      output_ids: [],
      incident_ids: [],
    });
    assert.equal(invalidCompleted.success, false);
  });

  it("rejects Sale without verifiable confirmation_basis (G03 / O26)", () => {
    const inferredSale = SaleSchema.safeParse({
      ...BIZ_BASE,
      lead_ids: ["lead_1"],
      external_sale_key: "inv_1001",
      new_customer_status: "new",
      confirmed_at: "2026-12-01T15:00:00Z",
      confirmation_basis: "inferred_chat_interest",
      net_revenue: { amount_minor: 5000000, currency: "CRC", scale: 2 },
      variable_cost: { amount_minor: 2000000, currency: "CRC", scale: 2 },
      refunds: { amount_minor: 0, currency: "CRC", scale: 2 },
      attribution_records: [],
    });
    assert.equal(inferredSale.success, false);
  });

  it("validates a complete sample set of O01..O32 objects", () => {
    assert.equal(
      BusinessSchema.safeParse({
        ...BASE,
        business_id: "biz_piloto",
        name: "Clinica Piloto CR",
        sector: "salud_dental",
        country: "CR",
        timezone: "America/Costa_Rica",
        reporting_currency: "CRC",
        commercial_owner: "owner:ana",
        capacity: { weekly_leads_max: 40, response_sla_minutes: 15, payment_methods: ["SINPE", "TasaCero"] },
        objectives: ["aumentar_citas_calificadas"],
        sales_cycle: { typical_days: 7, requires_quote: true },
        missing_fields: [],
      }).success,
      true
    );

    assert.equal(
      BrandProfileSchema.safeParse({
        ...BIZ_BASE,
        version: 1,
        logo_asset_ids: ["asset_logo"],
        palette: ["#0F172A", "#10B981"],
        tone: "cercano_profesional",
        approved_claim_ids: ["mc_01"],
        examples: ["ejemplo_1"],
        approval_status: "approved",
      }).success,
      true
    );

    assert.equal(
      OfferSchema.safeParse({
        ...BIZ_BASE,
        audience: "adultos_gam_cr",
        problem: "dolor_y_estetica",
        deliverable: "evaluacion_completa",
        price_basis: { amount_minor: 2500000, currency: "CRC", scale: 2 },
        variable_cost_basis: { amount_minor: 800000, currency: "CRC", scale: 2 },
        eligibility: ["mayor_18"],
        proof_ids: ["proof_1"],
        availability: "available",
        approval_status: "approved",
      }).success,
      true
    );

    assert.equal(
      ConnectionSchema.safeParse({
        ...BIZ_BASE,
        provider: "meta_ads",
        account_ids: ["act_123"],
        credential_reference: "env:META_SYSTEM_USER_TOKEN",
        status: "configured_unverified",
        last_checked_at: null,
        error_category: null,
      }).success,
      true
    );

    assert.equal(
      CapabilityProofSchema.safeParse({
        ...BIZ_BASE,
        connection_id: "conn_1",
        operation_key: "meta.insights.read",
        surface: "api",
        entity_scope: ["act_123"],
        provider_version: "v26.0",
        tested_at: "2026-12-01T12:00:00Z",
        review_due_at: "2027-01-01T12:00:00Z",
        evidence_ids: ["ev_1"],
        result: "passed",
      }).success,
      true
    );

    assert.equal(
      AuthorizationPolicySchema.safeParse({
        ...BIZ_BASE,
        version: 1,
        allowed_operations: ["meta.insights.read"],
        asset_scope: ["act_123"],
        budget_limits: {
          max_daily_spend: { amount_minor: 2000000, currency: "CRC", scale: 2 },
          max_experiment_loss: { amount_minor: 10000000, currency: "CRC", scale: 2 },
        },
        valid_from: "2026-12-01T00:00:00Z",
        valid_until: "2027-01-01T00:00:00Z",
        approved_by: "user:santino",
        revoked_at: null,
      }).success,
      true
    );

    assert.equal(
      SourceFragmentSchema.safeParse({
        ...BASE,
        business_id: null,
        source_id: "src_1",
        locator: "sec:2.1",
        original_text_or_asset: "Andromeda retrieves candidates...",
        extraction_method: "manual_excerpt",
        modality: "text",
        coverage: "partial_summary",
        limitations: ["no_full_pdf"],
      }).success,
      true
    );

    assert.equal(
      MarketingClaimSchema.safeParse({
        ...BASE,
        business_id: null,
        source_fragment_ids: ["frag_1"],
        statement: "Creative diversity unlocks distinct retrieval clusters.",
        claim_type: "recommendation",
        conditions: ["consolidated_campaign"],
        target_population: "meta_cold_traffic",
        platform: "meta",
        period: "2025-2026",
        claimed_outcome: "higher_delivery_efficiency",
        review_status: "reviewed",
      }).success,
      true
    );

    assert.equal(
      EvidenceItemSchema.safeParse({
        ...BASE,
        business_id: null,
        claim_id: "mc_1",
        source_fragment_ids: ["frag_1"],
        evidence_kind: "platform_documentation",
        supports_or_challenges: "supports",
        method: "engineering_publication",
        population: "meta_ads_ecosystem",
        period: "2024-2026",
        limitations: ["does_not_prove_account_roi"],
        accessed_at: "2026-12-01T12:00:00Z",
      }).success,
      true
    );

    assert.equal(
      ClaimReviewSchema.safeParse({
        ...BASE,
        business_id: null,
        claim_id: "mc_1",
        reviewer: "agent:knowledge_reviewer",
        verdict: "testable_hypothesis",
        rationale: "Plausible under Andromeda, requires account-level CPQL test.",
        evidence_ids: ["ev_1"],
        applicability: "meta_cold_campaigns",
        missing_evidence: ["pilot_cpql_comparison"],
        review_due_at: "2027-03-01T00:00:00Z",
      }).success,
      true
    );

    assert.equal(
      OperatingRuleSchema.safeParse({
        ...BIZ_BASE,
        claim_ids: ["mc_1"],
        conditions: ["daily_budget_under_100_usd"],
        allowed_recommendation: "Consolidate 3-6 distinct concepts per 7-day cycle.",
        exceptions: ["enterprise_high_spend"],
        evidence_ids: ["ev_1"],
        approval_status: "draft",
        version: 1,
        review_due_at: "2027-03-01T00:00:00Z",
      }).success,
      true
    );

    assert.equal(
      ConflictCaseSchema.safeParse({
        ...BASE,
        business_id: null,
        claim_ids: ["mc_05", "mc_09"],
        conflict_type: "budget_scale_mismatch",
        differences_in_scope: ["high_spend_vs_sme"],
        resolution: "Limit parallel concepts to 3-6 on small budgets.",
        reason: "Avoid learning phase starvation",
        reviewer: "agent:knowledge_reviewer",
        status: "resolved",
      }).success,
      true
    );

    assert.equal(
      KnowledgeBatchSchema.safeParse({
        ...BASE,
        business_id: null,
        source_ids: ["src_1"],
        claim_ids: ["mc_1"],
        coverage_manifest: { total_sources: 1, processed_sources: 1, pending_fragments: 0 },
        review_ids: ["rev_1"],
        evaluation_case_ids: ["kt_01"],
        result: "accepted_with_limits",
        open_issues: [],
      }).success,
      true
    );

    assert.equal(
      ExperimentSchema.safeParse({
        ...BIZ_BASE,
        hypothesis: "WhatsApp triage lowers CPQL vs Instant Form.",
        claim_ids: ["mc_11"],
        offer_id: "off_1",
        audience: "cr_gam_25_54",
        variants: [{ id: "var_a", label: "CTWA" }, { id: "var_b", label: "InstantForm" }],
        assignment_method: "meta_campaign_split",
        primary_metric_id: "kpi_cpql",
        diagnostic_metric_ids: ["kpi_hook_rate"],
        budget: { amount_minor: 5000000, currency: "CRC", scale: 2 },
        window: { start_at: "2026-12-05T00:00:00Z", end_at: "2026-12-19T00:00:00Z" },
        maturity_rule: "wait_7_days_post_click",
        stop_rules: ["stop_if_zero_qualified_after_50000_crc"],
        status: "draft",
      }).success,
      true
    );

    assert.equal(
      MetricDefinitionSchema.safeParse({
        ...BIZ_BASE,
        name: "Costo por Lead Calificado",
        formula: "ad_spend / qualified_leads",
        numerator: "ad_spend_minor",
        denominator: "qualified_leads_count",
        population: "cohort_leads_valid",
        source: "crm_plus_meta",
        unit: "CRC",
        attribution_basis: "first_lead_id_or_ctwa_clid",
        window: "28d",
        owner: "role:analytics",
        decision_rule: "pause_above_target_ceiling",
        version: 1,
      }).success,
      true
    );

    assert.equal(
      MetricObservationSchema.safeParse({
        ...BIZ_BASE,
        metric_id: "kpi_cpql",
        experiment_id: "exp_1",
        period: { start_at: "2026-12-05T00:00:00Z", end_at: "2026-12-12T00:00:00Z" },
        cohort: "2026-W49",
        value: 1250000,
        components: { numerator: 5000000, denominator: 4 },
        currency: "CRC",
        attribution_window: "7d_click",
        retrieved_at: "2026-12-12T12:00:00Z",
        quality_status: "provisional",
      }).success,
      true
    );

    assert.equal(
      CreativeBriefSchema.safeParse({
        ...BIZ_BASE,
        experiment_id: "exp_1",
        offer_id: "off_1",
        brand_version: 1,
        audience: "cr_gam_25_54",
        message: "Evaluacion clara sin sorpresas en el precio.",
        evidence_ids: ["ev_1"],
        cta: "Escribenos por WhatsApp",
        format: "vertical_9_16",
        required_assets: ["asset_clinic_video"],
        prohibited_claims: ["sin_dolor_garantizado"],
      }).success,
      true
    );

    assert.equal(
      MediaAssetSchema.safeParse({
        ...BIZ_BASE,
        scope: "business_private",
        kind: "video",
        private_uri: "private://biz_piloto/raw/clip1.mp4",
        hash: "sha256:clip1",
        origin: "client_recorded",
        rights_basis: "client_owned",
        allowed_destinations: ["meta_reels", "meta_feed"],
        expiry: null,
        consent_reference: "consent_model_01",
        technical_metadata: { width: 1080, height: 1920, duration_sec: 28 },
      }).success,
      true
    );

    assert.equal(
      VideoProjectSchema.safeParse({
        ...BIZ_BASE,
        brief_id: "brief_1",
        asset_ids: ["asset_1"],
        timeline_version: 1,
        script: "Gancho claro -> Prueba -> CTA",
        caption_track: "srt_v1",
        audio_plan: { voice_source: "elevenlabs", sfx: ["subtle_pop"] },
        render_settings: { engine: "hyperframes", width: 1080, height: 1920, fps: 30 },
        tool_versions: { hyperframes: "1.0.0" },
        cost_entry_ids: ["cost_1"],
      }).success,
      true
    );

    assert.equal(
      CreativeVersionSchema.safeParse({
        ...BIZ_BASE,
        project_id: "proj_1",
        version: 1,
        variant_id: "var_a",
        export_asset_id: "asset_export_1",
        changes: "Initial render with safe zone check",
        qa_evidence_ids: ["qa_1"],
        approval_status: "pending_review",
        content_hash: "sha256:export1",
      }).success,
      true
    );

    assert.equal(
      CampaignDraftSchema.safeParse({
        ...BIZ_BASE,
        experiment_id: "exp_1",
        account_ids: ["act_123"],
        objective: "OUTCOME_LEADS",
        optimization_event: "QualifiedLead",
        audience: { geo: ["CR"], age_min: 25 },
        placements: ["advantage_plus"],
        creative_ids: ["cv_1"],
        destination: { type: "whatsapp", phone_ref: "wa_1" },
        budget: { daily_amount: { amount_minor: 1000000, currency: "CRC", scale: 2 } },
        schedule: { start_at: "2026-12-05T06:00:00Z", end_at: null },
        policy_id: "pol_1",
        draft_hash: "sha256:draft1",
      }).success,
      true
    );

    assert.equal(
      CampaignDeploymentSchema.safeParse({
        ...BIZ_BASE,
        draft_id: "draft_1",
        approved_hash: "sha256:draft1",
        remote_ids: { campaign_id: "camp_99" },
        provider_status: "PAUSED",
        delivery_status: "not_delivering",
        submitted_at: "2026-12-05T06:05:00Z",
        verified_at: "2026-12-05T06:06:00Z",
        receipt_ids: ["rec_1"],
      }).success,
      true
    );

    assert.equal(
      LeadSchema.safeParse({
        ...BIZ_BASE,
        provider_lead_id: "ctwa_clid_abc",
        contact_reference: "private://contacts/c_1",
        received_at: "2026-12-05T08:00:00Z",
        source_ids: ["src_meta_ctwa"],
        campaign_ids: ["camp_99"],
        consent_basis: "inbound_whatsapp_explicit",
        dedup_status: "unique",
        qualification_status: "received",
        owner: "agent:crm_triage",
        self_reported_attribution: "Instagram Reel",
      }).success,
      true
    );

    assert.equal(
      LeadEventSchema.safeParse({
        ...BIZ_BASE,
        lead_id: "lead_1",
        event_type: "status_changed",
        occurred_at: "2026-12-05T08:05:00Z",
        actor: "user:closer_1",
        evidence_reference: "wa_msg_44",
        previous_state: "received",
        new_state: "qualified",
        idempotency_key: "evt_lead_1_qualified",
      }).success,
      true
    );

    assert.equal(
      SaleSchema.safeParse({
        ...BIZ_BASE,
        lead_ids: ["lead_1"],
        external_sale_key: "factura_001",
        new_customer_status: "new",
        confirmed_at: "2026-12-06T16:00:00Z",
        confirmation_basis: "crm_human_confirmed_invoice",
        net_revenue: { amount_minor: 15000000, currency: "CRC", scale: 2 },
        variable_cost: { amount_minor: 5000000, currency: "CRC", scale: 2 },
        refunds: { amount_minor: 0, currency: "CRC", scale: 2 },
        attribution_records: [{ platform: "meta", method: "ctwa_clid", credit: 1 }],
      }).success,
      true
    );

    assert.equal(
      CostEntrySchema.safeParse({
        ...BIZ_BASE,
        experiment_id: "exp_1",
        category: "ad_spend",
        amount: { amount_minor: 5000000, currency: "CRC", scale: 2 },
        incurred_at: "2026-12-10T00:00:00Z",
        provider_expense_key: "meta_inv_2026_12_10",
        allocation_method: "direct_experiment",
        reconciliation_status: "reconciled",
      }).success,
      true
    );

    assert.equal(
      WorkflowRunSchema.safeParse({
        ...BIZ_BASE,
        workflow_key: "p0_batch_review",
        input_ids: ["batch_1"],
        policy_id: "pol_1",
        state: "completed",
        checkpoint: "done",
        attempts: 1,
        cost_reserved: { amount_minor: 0, currency: "USD", scale: 2 },
        cost_observed: { amount_minor: 0, currency: "USD", scale: 2 },
        output_ids: ["rep_1"],
        incident_ids: [],
      }).success,
      true
    );

    assert.equal(
      ActionReceiptSchema.safeParse({
        ...BIZ_BASE,
        run_id: "run_1",
        operation: "meta.campaign.create_paused",
        target_ids: ["draft_1"],
        intent_key: "intent_1",
        before_evidence: { exists: false },
        request_reference: "req_meta_1",
        after_evidence: { campaign_id: "camp_99", status: "PAUSED" },
        result: "verified",
        verified_at: "2026-12-05T06:06:00Z",
      }).success,
      true
    );

    assert.equal(
      IncidentSchema.safeParse({
        ...BIZ_BASE,
        run_id: "run_1",
        severity: "high",
        category: "ambiguous_write",
        evidence_ids: ["rec_1"],
        affected_capabilities: ["meta.campaign.write"],
        containment: "paused_writes_pending_reconcile",
        owner: "user:santino",
        resolution: null,
        status: "open",
      }).success,
      true
    );

    assert.equal(
      DecisionReportSchema.safeParse({
        ...BIZ_BASE,
        experiment_ids: ["exp_1"],
        period: { start_at: "2026-12-05T00:00:00Z", end_at: "2026-12-19T00:00:00Z" },
        evidence_ids: ["obs_1"],
        calculations: { cpql_minor: 1250000 },
        limitations: ["no_randomized_holdout_volume"],
        decision: "inconclusive",
        rationale: "Sample too small to conclude",
        owner: "user:santino",
      }).success,
      true
    );

    assert.equal(
      EvaluationCaseSchema.safeParse({
        ...BASE,
        business_id: null,
        case_id: "KT01",
        input_fixture: { kind: "transcript_only" },
        expected_properties: ["declares_modality_limit"],
        forbidden_outputs: ["invented_visual_cuts"],
        actual_output_reference: "docs/knowledge-review/guia-maestra-conocimiento-y-cierre-p0.md",
        verdict: "passed",
        reviewer: "user:santino",
        executed_at: "2026-12-01T21:30:00Z",
      }).success,
      true
    );
  });
});
