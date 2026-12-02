import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { MarketingStore } from "../../src/workflows/store.js";
import { createMcpHandler } from "../../src/connectors/mcp/local-server.js";

describe("Local Agent-Friendly MCP Server (stdio JSON-RPC handler)", () => {
  it("handles initialize, tools/list, onboarding, CRM intake, summary, and honest auth_required on social research", async () => {
    const store = new MarketingStore(":memory:");
    const handle = createMcpHandler(store, { workspaceId: "ws_1" });

    const initRes = await handle({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2024-11-05", clientInfo: { name: "test", version: "1.0" } },
    });
    assert.equal(initRes?.id, 1);
    assert.ok((initRes?.result as { serverInfo?: { name: string } }).serverInfo?.name);

    const listRes = await handle({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/list",
    });
    const tools = (listRes?.result as { tools: Array<{ name: string }> }).tools;
    assert.ok(tools.some((t) => t.name === "crm_get_summary"));
    assert.ok(tools.some((t) => t.name === "social_research_public"));

    // Onboard business via MCP tool
    const onboardRes = await handle({
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: {
        name: "business_onboard",
        arguments: {
          business_id: "biz_mcp_1",
          name: "Tienda CR",
          sector: "retail",
          country: "CR",
          timezone: "America/Costa_Rica",
          reporting_currency: "CRC",
          commercial_owner: "owner:1",
          payment_methods: ["SINPE_MOVIL"],
          objectives: ["ventas_whatsapp"],
          brand_tone: "cercano",
          offer_audience: "GAM",
          offer_problem: "precio_transparencia",
          offer_deliverable: "producto_envio",
        },
      },
    });
    assert.equal((onboardRes?.result as { isError?: boolean }).isError ?? false, false);

    // Intake lead via MCP
    const intakeRes = await handle({
      jsonrpc: "2.0",
      id: 4,
      method: "tools/call",
      params: {
        name: "crm_intake_lead",
        arguments: {
          business_id: "biz_mcp_1",
          provider_lead_id: "ctwa_123",
          contact_reference: "private://c/123",
          source_ids: ["meta_ctwa"],
          consent_basis: "inbound_whatsapp",
          self_reported_attribution: "TikTok",
          idempotency_key: "k_1",
        },
      },
    });
    assert.equal((intakeRes?.result as { isError?: boolean }).isError ?? false, false);

    // Summary via MCP reflects missing fields honestly
    const summaryRes = await handle({
      jsonrpc: "2.0",
      id: 5,
      method: "tools/call",
      params: {
        name: "crm_get_summary",
        arguments: { business_id: "biz_mcp_1" },
      },
    });
    const summaryText = (summaryRes?.result as { content: Array<{ text: string }> }).content[0]?.text ?? "";
    const parsedSummary = JSON.parse(summaryText) as { total_leads: number; missing_business_fields: string[] };
    assert.equal(parsedSummary.total_leads, 1);
    assert.ok(parsedSummary.missing_business_fields.includes("offer.price_basis"));

    // Missing APIFY_TOKEN -> explicit auth_required, no hallucinated profile data
    const prevToken = process.env.APIFY_TOKEN;
    delete process.env.APIFY_TOKEN;
    const socialRes = await handle({
      jsonrpc: "2.0",
      id: 6,
      method: "tools/call",
      params: {
        name: "social_research_public",
        arguments: {
          business_id: "biz_mcp_1",
          platform: "instagram",
          target: "perfil_real",
        },
      },
    });
    if (prevToken !== undefined) process.env.APIFY_TOKEN = prevToken;

    const socialText = (socialRes?.result as { content: Array<{ text: string }> }).content[0]?.text ?? "";
    const parsedSocial = JSON.parse(socialText) as { status: string };
    assert.equal(parsedSocial.status, "auth_required");

    store.close();
  });
});
