import { Lead, Sale } from "../../contracts/index.js";
import { CrmSyncAdapter } from "../../crm/agent-crm.js";

export interface HubSpotConfig {
  businessId: string;
  accessToken?: string;
  fetchImpl?: typeof fetch;
}

/**
 * Optional HubSpot CRM v3 connector (R25).
 * Native SQLite CRM remains source of truth; HubSpot is strictly secondary and business-isolated.
 */
export class HubSpotOptionalAdapter implements CrmSyncAdapter {
  readonly providerName = "hubspot";
  private readonly accessToken: string;
  private readonly businessId: string;
  private readonly fetchFn: typeof fetch;

  constructor(config: HubSpotConfig) {
    this.businessId = config.businessId;
    this.accessToken = (config.accessToken ?? process.env.HUBSPOT_ACCESS_TOKEN ?? "").trim();
    this.fetchFn = config.fetchImpl ?? fetch;
  }

  private assertAuthorized(businessId: string): void {
    if (businessId !== this.businessId) {
      throw new Error(
        `Violación de aislamiento de negocio en HubSpot: esperado ${this.businessId}, recibido ${businessId}`
      );
    }
    if (!this.accessToken) {
      throw new Error("HUBSPOT_ACCESS_TOKEN no configurado (auth_required).");
    }
  }

  async syncLead(businessId: string, lead: Lead): Promise<{ remoteId: string }> {
    this.assertAuthorized(businessId);
    if (lead.business_id !== businessId) {
      throw new Error("El lead no pertenece al business_id autorizado.");
    }

    const res = await this.fetchFn("https://api.hubapi.com/crm/v3/objects/contacts", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${this.accessToken}`,
      },
      body: JSON.stringify({
        properties: {
          external_lead_id: lead.id,
          provider_lead_id: lead.provider_lead_id ?? "",
          qualification_status: lead.qualification_status,
          self_reported_attribution: lead.self_reported_attribution ?? "",
        },
      }),
    });

    if (!res.ok) {
      throw new Error(`HubSpot syncLead devolvió HTTP ${res.status}`);
    }

    const json = (await res.json()) as { id?: string };
    if (!json.id) {
      throw new Error("HubSpot syncLead no devolvió id remoto.");
    }
    return { remoteId: json.id };
  }

  async syncSale(businessId: string, sale: Sale): Promise<{ remoteId: string }> {
    this.assertAuthorized(businessId);
    if (sale.business_id !== businessId) {
      throw new Error("La venta no pertenece al business_id autorizado.");
    }
    if (sale.confirmation_basis === "synthetic_test_sale") {
      throw new Error("Prohibido sincronizar ventas sintéticas de prueba a HubSpot producción.");
    }

    const res = await this.fetchFn("https://api.hubapi.com/crm/v3/objects/deals", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${this.accessToken}`,
      },
      body: JSON.stringify({
        properties: {
          dealname: `Sale ${sale.external_sale_key}`,
          amount: String(sale.net_revenue.amount_minor / 10 ** sale.net_revenue.scale),
          currency: sale.net_revenue.currency,
          confirmation_basis: sale.confirmation_basis,
        },
      }),
    });

    if (!res.ok) {
      throw new Error(`HubSpot syncSale devolvió HTTP ${res.status}`);
    }

    const json = (await res.json()) as { id?: string };
    if (!json.id) {
      throw new Error("HubSpot syncSale no devolvió id remoto.");
    }
    return { remoteId: json.id };
  }
}
