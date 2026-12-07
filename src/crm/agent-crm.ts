import crypto from "node:crypto";
import {
  Business,
  Lead,
  LeadEvent,
  MoneyValue,
  Sale,
  nowUtc,
} from "../contracts/index.js";
import { MarketingStore } from "../workflows/store.js";

export interface IntakeLeadInput {
  workspaceId: string;
  businessId: string;
  actor: string;
  providerLeadId: string | null;
  contactReference: string;
  sourceIds: string[];
  campaignIds: string[];
  consentBasis: string;
  selfReportedAttribution?: string | null;
  idempotencyKey: string;
}

export interface TransitionLeadInput {
  workspaceId: string;
  businessId: string;
  leadId: string;
  newStatus: Lead["qualification_status"];
  actor: string;
  evidenceReference: string;
  idempotencyKey: string;
  qualificationNotes?: Record<string, unknown>;
}

export interface RecordSaleInput {
  workspaceId: string;
  businessId: string;
  actor: string;
  leadIds: string[];
  externalSaleKey: string;
  newCustomerStatus: Sale["new_customer_status"];
  confirmationBasis: Sale["confirmation_basis"];
  netRevenue: MoneyValue;
  variableCost: MoneyValue | null;
  refunds: MoneyValue;
  attributionRecords: Array<Record<string, unknown>>;
}

/**
 * Optional external CRM connector interface (e.g. HubSpot via @hubspot/mcp-server or API).
 * Native SQLite CRM remains the system of record; external sync is additive and optional.
 */
export interface CrmSyncAdapter {
  readonly providerName: string;
  syncLead(businessId: string, lead: Lead): Promise<{ remoteId: string }>;
  syncSale(businessId: string, sale: Sale): Promise<{ remoteId: string }>;
}

export interface AgentCrmSummary {
  business_id: string;
  total_leads: number;
  by_status: Record<string, number>;
  verified_sales_count: number;
  unanswered_leads_count: number;
  source_breakdown: Record<string, number>;
  missing_business_fields: string[];
  data_honesty_note: string;
  recommended_next_actions: string[];
}

/**
 * Native SQLite CRM designed for safe AI agent operations:
 * strict business_id isolation, idempotent intake (AT08), immutable LeadEvents,
 * verified-only Sales (AT18), and explicit unknown reporting (G04).
 */
export class AgentCrm {
  constructor(private readonly store: MarketingStore) {}

  intakeLead(input: IntakeLeadInput): { lead: Lead; deduplicated: boolean } {
    const existingLeads = this.store.listEntities<Lead>(
      input.workspaceId,
      input.businessId,
      "O24_Lead"
    );
    const normalizedContact = input.contactReference.trim().toLowerCase();

    const existingEvents = this.store.listEntities<LeadEvent>(
      input.workspaceId,
      input.businessId,
      "O25_LeadEvent"
    );
    const matchingEvent = existingEvents.find(
      (e) => e.event_type === "lead_received" && e.idempotency_key === input.idempotencyKey
    );
    if (matchingEvent) {
      const eventLead = existingLeads.find((l) => l.id === matchingEvent.lead_id);
      if (eventLead) {
        return { lead: eventLead, deduplicated: true };
      }
    }

    const existing = existingLeads.find(
      (l) =>
        (input.providerLeadId !== null && l.provider_lead_id === input.providerLeadId) ||
        l.contact_reference.trim().toLowerCase() === normalizedContact
    );

    if (existing) {
      return { lead: existing, deduplicated: true };
    }

    const ts = nowUtc();
    const leadId = `lead_${crypto.randomUUID().slice(0, 12)}`;
    const lead = this.store.saveEntity<Lead>(
      input.workspaceId,
      input.businessId,
      "O24_Lead",
      {
        id: leadId,
        workspace_id: input.workspaceId,
        schema_version: "1.0",
        created_at: ts,
        updated_at: ts,
        created_by: input.actor,
        business_id: input.businessId,
        provider_lead_id: input.providerLeadId,
        contact_reference: input.contactReference,
        received_at: ts,
        source_ids: input.sourceIds,
        campaign_ids: input.campaignIds,
        consent_basis: input.consentBasis,
        dedup_status: "unique",
        qualification_status: "received",
        owner: input.actor,
        self_reported_attribution: input.selfReportedAttribution ?? null,
      }
    );

    this.store.saveEntity<LeadEvent>(
      input.workspaceId,
      input.businessId,
      "O25_LeadEvent",
      {
        id: `evt_${crypto.randomUUID().slice(0, 12)}`,
        workspace_id: input.workspaceId,
        schema_version: "1.0",
        created_at: ts,
        updated_at: ts,
        created_by: input.actor,
        business_id: input.businessId,
        lead_id: lead.id,
        event_type: "lead_received",
        occurred_at: ts,
        actor: input.actor,
        evidence_reference: input.providerLeadId ?? input.contactReference,
        previous_state: null,
        new_state: "received",
        idempotency_key: input.idempotencyKey,
      }
    );

    return { lead, deduplicated: false };
  }

  transitionLeadStatus(input: TransitionLeadInput): Lead {
    const existingEvents = this.store.listEntities<LeadEvent>(
      input.workspaceId,
      input.businessId,
      "O25_LeadEvent"
    );
    const alreadyApplied = existingEvents.find(
      (e) => e.lead_id === input.leadId && e.idempotency_key === input.idempotencyKey
    );
    const current = this.store.getEntity<Lead>(
      input.workspaceId,
      input.businessId,
      "O24_Lead",
      input.leadId
    );
    if (!current) {
      throw new Error(`Lead ${input.leadId} no encontrado en negocio ${input.businessId}`);
    }
    if (alreadyApplied) {
      return current;
    }

    const ts = nowUtc();
    const updated: Lead = {
      ...current,
      updated_at: ts,
      qualification_status: input.newStatus,
      qualification_notes: input.qualificationNotes ?? current.qualification_notes,
    };

    const saved = this.store.reviseEntity<Lead>(
      input.workspaceId,
      input.businessId,
      "O24_Lead",
      input.leadId,
      updated,
      `status_transition:${current.qualification_status}->${input.newStatus}`,
      input.actor
    );

    this.store.saveEntity<LeadEvent>(
      input.workspaceId,
      input.businessId,
      "O25_LeadEvent",
      {
        id: `evt_${crypto.randomUUID().slice(0, 12)}`,
        workspace_id: input.workspaceId,
        schema_version: "1.0",
        created_at: ts,
        updated_at: ts,
        created_by: input.actor,
        business_id: input.businessId,
        lead_id: input.leadId,
        event_type: "status_changed",
        occurred_at: ts,
        actor: input.actor,
        evidence_reference: input.evidenceReference,
        previous_state: current.qualification_status,
        new_state: input.newStatus,
        idempotency_key: input.idempotencyKey,
      }
    );

    return saved;
  }

  recordVerifiedSale(input: RecordSaleInput): Sale {
    const normalizedKey = input.externalSaleKey.trim();
    const existingSales = this.store.listEntities<Sale>(
      input.workspaceId,
      input.businessId,
      "O26_Sale"
    );
    const existing = existingSales.find(
      (s) => s.external_sale_key.trim() === normalizedKey
    );
    if (existing) {
      return existing;
    }

    const ts = nowUtc();
    const saleId = `sale_${crypto.randomUUID().slice(0, 12)}`;
    return this.store.saveEntity<Sale>(
      input.workspaceId,
      input.businessId,
      "O26_Sale",
      {
        id: saleId,
        workspace_id: input.workspaceId,
        schema_version: "1.0",
        created_at: ts,
        updated_at: ts,
        created_by: input.actor,
        business_id: input.businessId,
        lead_ids: input.leadIds,
        external_sale_key: normalizedKey,
        new_customer_status: input.newCustomerStatus,
        confirmed_at: ts,
        confirmation_basis: input.confirmationBasis,
        net_revenue: input.netRevenue,
        variable_cost: input.variableCost,
        refunds: input.refunds,
        attribution_records: input.attributionRecords,
      }
    );
  }

  /**
   * Agent-friendly summary: exposes counts, pipeline health, and explicit gaps without leaking raw PII.
   */
  getAgentSummary(workspaceId: string, businessId: string): AgentCrmSummary {
    const leads = this.store.listEntities<Lead>(workspaceId, businessId, "O24_Lead");
    const sales = this.store.listEntities<Sale>(workspaceId, businessId, "O26_Sale");
    const biz = this.store.getEntity<Business>(workspaceId, businessId, "O01_Business", businessId);

    const byStatus: Record<string, number> = {};
    const sourceBreakdown: Record<string, number> = {};
    let unansweredCount = 0;
    for (const lead of leads) {
      byStatus[lead.qualification_status] = (byStatus[lead.qualification_status] ?? 0) + 1;
      if (lead.qualification_status === "received") unansweredCount += 1;
      for (const src of lead.source_ids) {
        sourceBreakdown[src] = (sourceBreakdown[src] ?? 0) + 1;
      }
    }

    const missingFields = biz?.missing_fields ?? ["business_not_onboarded"];
    const nextActions: string[] = [];
    if (missingFields.includes("business_not_onboarded")) {
      nextActions.push("Ejecutar business_onboard para registrar oferta, moneda y capacidad comercial.");
    } else if (missingFields.length > 0) {
      nextActions.push(`Completar campos faltantes críticos: ${missingFields.slice(0, 3).join(", ")}.`);
    }
    if (unansweredCount > 0) {
      nextActions.push(`Responder de inmediato a ${unansweredCount} lead(s) en estado 'received' (meta Speed-to-Lead <= 5 min) o ejecutar sales_diagnose_closing.`);
    }
    if (leads.length > 0 && sales.length === 0) {
      nextActions.push("Registrar cobros reales verificables con crm_record_sale (con factura/SINPE/POS, nunca por 'me interesa').");
    }
    if (sales.length > 0) {
      nextActions.push("Ejecutar metrics_evaluate_economics o funnel_audit_and_board para revisar CPQL, CAC y contribución neta.");
    }

    return {
      business_id: businessId,
      total_leads: leads.length,
      by_status: byStatus,
      verified_sales_count: sales.length,
      unanswered_leads_count: unansweredCount,
      source_breakdown: sourceBreakdown,
      missing_business_fields: missingFields,
      data_honesty_note:
        missingFields.length > 0
          ? "Existen campos faltantes o desconocidos; no inferir margen, CAC ni ROI hasta completarlos."
          : "Contexto base completo; toda métrica comercial requiere cohorte madura y costos conciliados.",
      recommended_next_actions: nextActions,
    };
  }
}
