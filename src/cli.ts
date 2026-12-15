#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { CONTRACT_REGISTRY } from "./contracts/index.js";
import {
  CollageMotionProjectInput,
  CollageMotionScreenInput,
  buildAndRenderCollageMotion,
} from "./media/motion-engine.js";
import { MarketingStore } from "./workflows/store.js";
import {
  ZOKRAL_MCP_TOOL_COUNT,
  createMcpHandler,
  startStdioMcpServer,
} from "./connectors/mcp/local-server.js";
import { startGuideServer } from "./guide/server.js";
import { runBusinessKickoffInterview } from "./business/kickoff.js";
import {
  COUNTRY_MARKET_SOURCES,
  SupportedCountryCode,
} from "./market/country-intelligence.js";
import { researchBrandVisualAssociations } from "./branding/visual-research.js";
import { searchPublicJobBoards } from "./talent/recruiting.js";
import { fetchCountryMarketNews } from "./market/country-intelligence.js";
import { runZokralOpsWatch } from "./metrics/margin-and-ops-guard.js";
import { createHttpMcpServer } from "./connectors/mcp/http-gateway.js";

function parseFlags(argv: string[]): {
  command: string;
  flags: Record<string, string | boolean>;
} {
  const command = argv[0] ?? "help";
  const flags: Record<string, string | boolean> = {};
  for (let i = 1; i < argv.length; i += 1) {
    const token = argv[i] ?? "";
    if (!token.startsWith("--")) continue;
    const eqIdx = token.indexOf("=");
    if (eqIdx > 2) {
      flags[token.slice(2, eqIdx)] = token.slice(eqIdx + 1);
      continue;
    }
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith("--")) {
      flags[key] = next;
      i += 1;
    } else {
      flags[key] = true;
    }
  }
  return { command, flags };
}

function strFlag(flags: Record<string, string | boolean>, key: string): string | null {
  const v = flags[key];
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

function numFlag(flags: Record<string, string | boolean>, key: string): number | null {
  const raw = strFlag(flags, key);
  if (!raw) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

async function runDoctor(flags: Record<string, string | boolean>): Promise<number> {
  const live = Boolean(flags.live);
  const store = new MarketingStore(":memory:");
  try {
    const handler = createMcpHandler(store, { workspaceId: "ws_doctor" });
    const listRes = await handler({ jsonrpc: "2.0", id: 1, method: "tools/list" });
    const tools = (
      listRes?.result as {
        tools: Array<{ name: string; annotations?: Record<string, unknown> }>;
      }
    ).tools;

    const missingAnnotations = tools.filter((t) => !t.annotations).map((t) => t.name);
    const checks: Array<{ check: string; status: string; detail: string }> = [
      {
        check: "contracts_o01_to_o32",
        status: Object.keys(CONTRACT_REGISTRY).length === 32 ? "pass" : "fail",
        detail: `${Object.keys(CONTRACT_REGISTRY).length} contratos activos`,
      },
      {
        check: "mcp_tools_and_annotations",
        status: tools.length === ZOKRAL_MCP_TOOL_COUNT && missingAnnotations.length === 0 ? "pass" : "fail",
        detail: `${tools.length} herramientas MCP registradas (${missingAnnotations.length} sin anotaciones)`,
      },
      {
        check: "sqlite_store_and_g01",
        status: "pass",
        detail: "SQLite en memoria inicializado y esquema listo",
      },
    ];

    if (live) {
      const [brandRes, talentRes, newsRes] = await Promise.all([
        researchBrandVisualAssociations(store, {
          workspaceId: "ws_doctor",
          businessId: null,
          actor: "cli:doctor",
          brandName: "CloseLoop Doctor",
          niche: "tech_saas",
          conceptKeywords: ["switch", "bauhaus"],
          maxImagesPerQuery: 2,
        }),
        searchPublicJobBoards(store, {
          workspaceId: "ws_doctor",
          businessId: null,
          actor: "cli:doctor",
          query: "marketing",
          sources: ["remotive"],
          limitPerSource: 2,
        }),
        fetchCountryMarketNews(store, {
          workspaceId: "ws_doctor",
          businessId: null,
          actor: "cli:doctor",
          country: "CR",
          topicQuery: "pymes",
          limit: 2,
        }),
      ]);

      checks.push(
        {
          check: "live_branding_openverse_wikimedia_datamuse",
          status: brandRes.status,
          detail: `${brandRes.visual_references.photographic_moodboard.length} fotos + ${brandRes.visual_references.vector_and_symbol_references.length} SVGs/ilustraciones`,
        },
        {
          check: "live_talent_remotive",
          status: talentRes.status,
          detail: `${talentRes.items.length} vacantes públicas`,
        },
        {
          check: "live_country_rss_news",
          status: newsRes.status,
          detail: `${newsRes.items_count} noticias RSS CR`,
        }
      );
    }

    const report = {
      zokral_version: "0.2.0",
      mode: live ? "doctor_full_live" : "doctor_local",
      checks,
      external_tokens: {
        APIFY_TOKEN: Boolean(process.env.APIFY_TOKEN?.trim()) ? "configured" : "auth_required",
        META_SYSTEM_USER_TOKEN: Boolean(process.env.META_SYSTEM_USER_TOKEN?.trim())
          ? "configured"
          : "auth_required",
        ELEVENLABS_API_KEY: Boolean(process.env.ELEVENLABS_API_KEY?.trim())
          ? "configured"
          : "auth_required",
        HUBSPOT_ACCESS_TOKEN: Boolean(process.env.HUBSPOT_ACCESS_TOKEN?.trim())
          ? "configured"
          : "auth_required",
      },
    };
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    return checks.some((c) => c.status === "fail") ? 1 : 0;
  } finally {
    store.close();
  }
}

async function runKickoffCli(flags: Record<string, string | boolean>): Promise<number> {
  const dbPath = strFlag(flags, "db") ?? process.env.SQLITE_DB_PATH ?? "./private/zokral.sqlite";
  const workspaceId = strFlag(flags, "workspace") ?? process.env.WORKSPACE_ID ?? "ws_default";
  const rawCountry = strFlag(flags, "country")?.toUpperCase() ?? null;
  const countryCode =
    rawCountry && rawCountry in COUNTRY_MARKET_SOURCES
      ? (rawCountry as SupportedCountryCode)
      : null;

  const store = new MarketingStore(dbPath);
  try {
    const res = await runBusinessKickoffInterview(store, {
      workspaceId,
      businessId: strFlag(flags, "business-id"),
      projectPath: strFlag(flags, "project") ?? process.cwd(),
      businessName: strFlag(flags, "name"),
      niche: strFlag(flags, "niche"),
      countryCode,
      websiteUrl: strFlag(flags, "url"),
      googleBusinessProfileUrl: strFlag(flags, "gbp"),
      offer: {
        audience: strFlag(flags, "audience"),
        problem: strFlag(flags, "problem"),
        deliverable: strFlag(flags, "deliverable"),
        priceAmountMinor: numFlag(flags, "price"),
        variableCostAmountMinor: numFlag(flags, "cost"),
      },
      discoverOnline: !Boolean(flags.offline),
      persistProfile: !Boolean(flags["no-persist"]),
    });
    process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
    return 0;
  } finally {
    store.close();
  }
}

async function runWatchCli(flags: Record<string, string | boolean>): Promise<number> {
  const dbPath = strFlag(flags, "db") ?? process.env.SQLITE_DB_PATH ?? "./private/zokral.sqlite";
  const workspaceId = strFlag(flags, "workspace") ?? process.env.WORKSPACE_ID ?? "ws_default";
  const businessId = strFlag(flags, "business-id");
  if (!businessId) {
    process.stderr.write("Uso: zokral watch --business-id <id> [--seo] [--news]\n");
    return 1;
  }
  const store = new MarketingStore(dbPath);
  try {
    const res = await runZokralOpsWatch(store, {
      workspaceId,
      businessId,
      checkWebsiteSeoGeo: Boolean(flags.seo),
      checkCountryNews: Boolean(flags.news),
    });
    process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
    return 0;
  } finally {
    store.close();
  }
}

async function main(): Promise<void> {
  const { command, flags } = parseFlags(process.argv.slice(2));
  if (command === "mcp") {
    startStdioMcpServer({
      dbPath: strFlag(flags, "db") ?? undefined,
      workspaceId: strFlag(flags, "workspace") ?? undefined,
    });
    return;
  }
  if (command === "doctor") {
    process.exitCode = await runDoctor(flags);
    return;
  }
  if (command === "kickoff") {
    process.exitCode = await runKickoffCli(flags);
    return;
  }
  if (command === "watch") {
    process.exitCode = await runWatchCli(flags);
    return;
  }
  if (command === "guia") {
    const port = numFlag(flags, "port") ?? 4317;
    const server = startGuideServer({
      port,
      dbPath: strFlag(flags, "db") ?? undefined,
      workspaceId: strFlag(flags, "workspace") ?? undefined,
    });
    process.stdout.write(`Guía local en http://127.0.0.1:${port}\n`);
    server.on("error", (err) => {
      process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
      process.exitCode = 1;
    });
    return;
  }

  if (command === "motion") {
    const specPath = strFlag(flags, "spec");
    if (!specPath) {
      process.stderr.write(
        "Falta --spec <ruta_escenas.json> (contiene title, preset/paletteOverride y screens[]).\n"
      );
      process.exitCode = 1;
      return;
    }
    const raw = JSON.parse(fs.readFileSync(path.resolve(specPath), "utf8")) as Partial<
      CollageMotionProjectInput & { screens?: CollageMotionScreenInput[] }
    >;
    const qaOnly = Boolean(flags["qa-only"]);
    const outDir = strFlag(flags, "out") ?? raw.outputDir ?? "./private/motion-out";
    const res = buildAndRenderCollageMotion(
      {
        title: raw.title ?? "Zokral Motion",
        preset: raw.preset,
        paletteOverride: raw.paletteOverride,
        claveFont: raw.claveFont,
        chicoFont: raw.chicoFont,
        chicoSizePx: raw.chicoSizePx,
        claveMaxSizePx: raw.claveMaxSizePx,
        fps: raw.fps,
        voiceAudioPath: raw.voiceAudioPath,
        outputDir: outDir,
        runQaNow: true,
        renderVideo: !qaOnly && Boolean(raw.renderVideo ?? true),
      },
      raw.screens ?? []
    );
    process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
    if (res.status !== "ready") process.exitCode = 1;
    return;
  }

  if (command === "serve-http") {
    const port = numFlag(flags, "port") ?? 4318;
    const host = strFlag(flags, "host") ?? "127.0.0.1";
    const dbPath = strFlag(flags, "db") ?? process.env.SQLITE_DB_PATH ?? "./private/zokral.sqlite";
    const workspaceId = strFlag(flags, "workspace") ?? process.env.WORKSPACE_ID ?? "ws_default";
    const authToken = (strFlag(flags, "token") ?? process.env.ZOKRAL_HTTP_AUTH_TOKEN ?? "").trim();
    if (!authToken) {
      process.stderr.write(
        "Falta ZOKRAL_HTTP_AUTH_TOKEN (o --token <secret>) para iniciar el gateway HTTP multi-tenant (G07).\n"
      );
      process.exitCode = 1;
      return;
    }
    const store = new MarketingStore(dbPath);
    const server = createHttpMcpServer({
      store,
      tenantTokens: { [authToken]: workspaceId },
      port,
      host,
    });
    server.listen(port, host, () => {
      process.stdout.write(`Zokral Streamable HTTP MCP escuchando en http://${host}:${port}/mcp\n`);
    });
    server.on("error", (err) => {
      process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
      store.close();
      process.exitCode = 1;
    });
    return;
  }

  process.stdout.write(
    [
      "Zokral CLI — Sistema Operativo Agéntico para Negocios (Marketing, Cotizaciones, WhatsApp, Finanzas, Legal y CRM)",
      "",
      "Comandos:",
      `  zokral mcp [--db ./private/zokral.sqlite] [--workspace ws_default]`,
      `      Inicia el servidor MCP local (${ZOKRAL_MCP_TOOL_COUNT} herramientas) sobre stdio JSON-RPC.`,
      "",
      `  zokral serve-http [--port 4318] [--host 127.0.0.1] [--workspace ws_default]`,
      `      Inicia el gateway Streamable HTTP MCP multi-tenant (POST /mcp + Bearer token + rate limit).`,
      "",
      "  zokral kickoff [--project .] [--business-id biz_1] [--name \"...\"] [--url https://...] [--country CR] [--niche \"...\"]",
      "      Inspecciona el proyecto, busca e inspecciona al negocio en la web, revisa impuestos del país",
      "      y devuelve exactamente las preguntas pendientes de entrevista sin inventar datos (G02/G04).",
      "",
      "  zokral watch --business-id biz_1 [--seo] [--news]",
      "      Revisa SLA de leads, cotizaciones sin cobrar, salud de margen y alertas SEO/país.",
      "",
      "  zokral guia [--port 4317]",
      "      Abre una página en esta computadora, en español llano, para saber si el negocio se sostiene.",
      "",
      "  zokral motion --spec ./escenas.json [--out ./private/motion-out] [--qa-only]",
      "      Compone videos 9:16 @ 60fps estilo Collage Editorial / Smooth con 4 capas parallax, QA visual y audio.",
      "",
      "  zokral doctor [--live]",
      "      Verifica contratos O01..O32, SQLite, herramientas MCP y (con --live) conectividad web real.",
      "",
    ].join("\n")
  );
}

main().catch((err) => {
  process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
  process.exitCode = 1;
});
