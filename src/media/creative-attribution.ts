import { createHash, randomUUID } from "node:crypto";
import { nowUtc } from "../contracts/common.js";
import type { Lead, Sale } from "../contracts/crm.js";
import type { MediaAsset } from "../contracts/media.js";
import type { MarketingStore } from "../workflows/store.js";

export interface RegisterCreativeAssetInput {
  workspace_id: string;
  business_id: string;
  asset_id?: string;
  title: string;
  kind: "video" | "audio" | "image" | "svg" | "font" | "document";
  private_uri: string;
  archetype: string;
  channel: string;
  utm_content?: string;
  campaign_id?: string;
  landing_url?: string;
  origin?: string;
  rights_basis?: string;
  allowed_destinations?: string[];
  actor?: string;
  file_sha256?: string;
}

export interface RegisteredCreativeAttribution {
  asset: MediaAsset;
  utm_content: string;
  tracked_landing_url: string | null;
}

export interface AttributeCreativeRevenueInput {
  workspace_id: string;
  business_id: string;
  include_synthetic_sales?: boolean;
}

export interface CreativeRevenueBreakdown {
  asset_id: string;
  title: string;
  kind: MediaAsset["kind"];
  archetype: string;
  channel: string;
  utm_content: string;
  leads_count: number;
  qualified_leads_count: number;
  verified_sales_count: number;
  verified_net_revenue_by_currency: Record<string, { amount_minor: number; scale: number }>;
  lead_to_sale_rate: number | null;
  missing_reason: string | null;
}

export interface CreativeRevenueReport {
  workspace_id: string;
  business_id: string;
  generated_at: string;
  creatives: CreativeRevenueBreakdown[];
  unattributed_leads_count: number;
  unattributed_verified_sales_count: number;
  total_verified_sales_count: number;
  note: string;
}

const QUALIFIED_STATES = new Set(["qualified", "quoted", "won"]);

function buildUtmContentSlug(title: string, archetype: string, assetId: string): string {
  const cleanTitle = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 28);
  const cleanArch = archetype
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 18);
  const suffix = assetId.slice(-6).toLowerCase();
  return [cleanArch || "creative", cleanTitle || "asset", suffix].filter(Boolean).join("_");
}

function appendUtmToUrl(rawUrl: string, utmContent: string, channel: string, campaignId?: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    parsed.searchParams.set("utm_source", channel.toLowerCase());
    parsed.searchParams.set("utm_content", utmContent);
    if (campaignId) {
      parsed.searchParams.set("utm_campaign", campaignId);
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function registerCreativeAssetForAttribution(
  store: MarketingStore,
  input: RegisterCreativeAssetInput
): RegisteredCreativeAttribution {
  const now = nowUtc();
  const assetId = input.asset_id?.trim() || `asset_${randomUUID().slice(0, 12)}`;
  const utmContent =
    input.utm_content?.trim() || buildUtmContentSlug(input.title, input.archetype, assetId);

  const hash =
    input.file_sha256?.trim() ||
    createHash("sha256")
      .update(`${input.workspace_id}:${input.business_id}:${input.private_uri}:${utmContent}`)
      .digest("hex");

  const asset: MediaAsset = {
    id: assetId,
    workspace_id: input.workspace_id,
    business_id: input.business_id,
    schema_version: "1.0.0",
    created_at: now,
    updated_at: now,
    created_by: input.actor?.trim() || "zokral-creative-attribution",
    scope: "business_private",
    kind: input.kind,
    private_uri: input.private_uri.trim(),
    hash,
    origin: input.origin?.trim() || "zokral_studio_production",
    rights_basis: input.rights_basis?.trim() || "first_party_owned_or_licensed",
    allowed_destinations:
      input.allowed_destinations && input.allowed_destinations.length > 0
        ? input.allowed_destinations
        : [input.channel],
    expiry: null,
    consent_reference: null,
    technical_metadata: {
      title: input.title.trim(),
      archetype: input.archetype.trim(),
      channel: input.channel.trim(),
      utm_content: utmContent,
      ...(input.campaign_id ? { campaign_id: input.campaign_id.trim() } : {}),
    },
  };

  const saved = store.saveEntity(
    input.workspace_id,
    input.business_id,
    "O19_MediaAsset",
    asset as unknown as Record<string, unknown>
  ) as unknown as MediaAsset;

  const trackedUrl = input.landing_url
    ? appendUtmToUrl(input.landing_url, utmContent, input.channel, input.campaign_id)
    : null;

  return {
    asset: saved,
    utm_content: utmContent,
    tracked_landing_url: trackedUrl,
  };
}

function extractLeadAttributionTokens(lead: Lead): Set<string> {
  const tokens = new Set<string>();
  for (const s of lead.source_ids) tokens.add(s.toLowerCase());
  for (const c of lead.campaign_ids) tokens.add(c.toLowerCase());
  if (lead.self_reported_attribution) {
    tokens.add(lead.self_reported_attribution.toLowerCase());
  }
  const notes = lead.qualification_notes ?? {};
  for (const key of ["utm_content", "creative_asset_id", "utm_campaign", "creative_utm"]) {
    const val = notes[key];
    if (typeof val === "string" && val.trim().length > 0) {
      tokens.add(val.trim().toLowerCase());
    }
  }
  return tokens;
}

function extractSaleAttributionTokens(sale: Sale): Set<string> {
  const tokens = new Set<string>();
  for (const rec of sale.attribution_records ?? []) {
    for (const key of ["utm_content", "creative_asset_id", "asset_id", "source_id"]) {
      const val = rec[key];
      if (typeof val === "string" && val.trim().length > 0) {
        tokens.add(val.trim().toLowerCase());
      }
    }
  }
  return tokens;
}

export function attributeCreativeRevenue(
  store: MarketingStore,
  input: AttributeCreativeRevenueInput
): CreativeRevenueReport {
  const assets = store.listEntities<MediaAsset>(
    input.workspace_id,
    input.business_id,
    "O19_MediaAsset"
  );
  const leads = store.listEntities<Lead>(input.workspace_id, input.business_id, "O24_Lead");
  const allSales = store.listEntities<Sale>(input.workspace_id, input.business_id, "O26_Sale");

  const validSales = input.include_synthetic_sales
    ? allSales
    : allSales.filter((s) => s.confirmation_basis !== "synthetic_test_sale");

  const leadTokensById = new Map<string, Set<string>>();
  for (const lead of leads) {
    leadTokensById.set(lead.id, extractLeadAttributionTokens(lead));
  }

  const attributedLeadIds = new Set<string>();
  const attributedSaleIds = new Set<string>();
  const creatives: CreativeRevenueBreakdown[] = [];

  for (const asset of assets) {
    const meta = asset.technical_metadata ?? {};
    const utmContent =
      typeof meta.utm_content === "string" && meta.utm_content.trim().length > 0
        ? meta.utm_content.trim()
        : asset.id;
    const utmLower = utmContent.toLowerCase();
    const assetIdLower = asset.id.toLowerCase();

    const matchedLeads = leads.filter((lead) => {
      const tokens = leadTokensById.get(lead.id);
      if (!tokens) return false;
      return tokens.has(utmLower) || tokens.has(assetIdLower);
    });
    const matchedLeadIdSet = new Set(matchedLeads.map((l) => l.id));
    for (const id of matchedLeadIdSet) attributedLeadIds.add(id);

    const matchedSales = validSales.filter((sale) => {
      if (sale.lead_ids.some((lid) => matchedLeadIdSet.has(lid))) {
        return true;
      }
      const saleTokens = extractSaleAttributionTokens(sale);
      return saleTokens.has(utmLower) || saleTokens.has(assetIdLower);
    });
    for (const s of matchedSales) attributedSaleIds.add(s.id);

    const revenueByCurrency: Record<string, { amount_minor: number; scale: number }> = {};
    for (const sale of matchedSales) {
      const curr = sale.net_revenue.currency;
      const existing = revenueByCurrency[curr];
      if (!existing) {
        revenueByCurrency[curr] = {
          amount_minor: sale.net_revenue.amount_minor,
          scale: sale.net_revenue.scale,
        };
      } else if (existing.scale === sale.net_revenue.scale) {
        existing.amount_minor += sale.net_revenue.amount_minor;
      }
    }

    const leadsCount = matchedLeads.length;
    const qualifiedCount = matchedLeads.filter((l) =>
      QUALIFIED_STATES.has(l.qualification_status)
    ).length;
    const salesCount = matchedSales.length;

    creatives.push({
      asset_id: asset.id,
      title: typeof meta.title === "string" ? meta.title : asset.id,
      kind: asset.kind,
      archetype: typeof meta.archetype === "string" ? meta.archetype : "unspecified",
      channel: typeof meta.channel === "string" ? meta.channel : asset.allowed_destinations[0] ?? "unspecified",
      utm_content: utmContent,
      leads_count: leadsCount,
      qualified_leads_count: qualifiedCount,
      verified_sales_count: salesCount,
      verified_net_revenue_by_currency: revenueByCurrency,
      lead_to_sale_rate: leadsCount > 0 ? Number((salesCount / leadsCount).toFixed(4)) : null,
      missing_reason:
        leadsCount === 0
          ? "no_attributed_leads_yet"
          : salesCount === 0
            ? "no_verified_sales_recorded_for_cohort"
            : null,
    });
  }

  creatives.sort((a, b) => {
    const revA = Object.values(a.verified_net_revenue_by_currency).reduce(
      (sum, entry) => sum + entry.amount_minor,
      0
    );
    const revB = Object.values(b.verified_net_revenue_by_currency).reduce(
      (sum, entry) => sum + entry.amount_minor,
      0
    );
    if (revB !== revA) return revB - revA;
    if (b.verified_sales_count !== a.verified_sales_count) {
      return b.verified_sales_count - a.verified_sales_count;
    }
    return b.leads_count - a.leads_count;
  });

  return {
    workspace_id: input.workspace_id,
    business_id: input.business_id,
    generated_at: nowUtc(),
    creatives,
    unattributed_leads_count: leads.filter((l) => !attributedLeadIds.has(l.id)).length,
    unattributed_verified_sales_count: validSales.filter((s) => !attributedSaleIds.has(s.id)).length,
    total_verified_sales_count: validSales.length,
    note: "G11/G15: Solo se contabilizan ventas O26 verificadas (excluyendo synthetic_test_sale salvo solicitud explícita). Si leads=0, la tasa de conversión es null.",
  };
}
