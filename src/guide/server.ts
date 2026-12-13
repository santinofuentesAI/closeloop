import http from "node:http";
import { MarketingStore } from "../workflows/store.js";
import {
  RealityPanelReport,
  recordRealConversation,
  runProductRealityPanel,
} from "../validation/reality-panel.js";
import { guidePage } from "./page.js";

const MAX_BODY = 32_000;

export function businessIdFromName(name: string): string {
  const slug = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 40);
  return `biz_${slug || "mi_negocio"}`;
}

function wholeToMinor(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return null;
  return Math.round(parsed * 100);
}

interface SeedBody {
  businessId?: unknown;
  businessName?: unknown;
  whatYouSell?: unknown;
  whoBuys?: unknown;
  problemYouSolve?: unknown;
  countryCode?: unknown;
  priceWhole?: unknown;
  costWhole?: unknown;
  fixedMonthlyWhole?: unknown;
  whoTheyAre?: unknown;
  whatTheyAlreadyDo?: unknown;
  quoteAboutThePast?: unknown;
  paidWhole?: unknown;
  happenedInLast30Days?: unknown;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function handleGuideRequest(
  store: MarketingStore,
  method: string,
  path: string,
  rawBody: string,
  workspaceId = "ws_guia"
): { status: number; body: unknown } {
  if (method === "GET" && (path === "/" || path === "/index.html")) {
    return { status: 200, body: guidePage() };
  }

  let parsed: SeedBody = {};
  if (rawBody) {
    try {
      parsed = JSON.parse(rawBody) as SeedBody;
    } catch {
      return { status: 400, body: { plain_summary: "No entendí el formulario. Vuelve a enviarlo." } };
    }
  }

  const businessName = asString(parsed.businessName);
  const businessId =
    typeof parsed.businessId === "string" && parsed.businessId.trim()
      ? parsed.businessId.trim()
      : businessIdFromName(businessName);

  const seed = {
    workspaceId,
    businessId,
    actor: "dueno:guia",
    businessName,
    whatYouSell: asString(parsed.whatYouSell),
    whoBuys: asString(parsed.whoBuys),
    problemYouSolve: asString(parsed.problemYouSolve),
    countryCode: asString(parsed.countryCode || "CR"),
    priceMinor: wholeToMinor(parsed.priceWhole),
    costMinor: wholeToMinor(parsed.costWhole),
    fixedMonthlyMinor: wholeToMinor(parsed.fixedMonthlyWhole),
  };

  if (method === "POST" && path === "/api/panel") {
    const report = runProductRealityPanel(store, seed);
    return { status: report.status === "ok" ? 200 : 400, body: { business_id: businessId, report } };
  }

  if (method === "POST" && path === "/api/conversacion") {
    const saved = recordRealConversation(store, {
      workspaceId,
      businessId,
      actor: "dueno:guia",
      whoTheyAre: asString(parsed.whoTheyAre),
      whatTheyAlreadyDo: asString(parsed.whatTheyAlreadyDo),
      quoteAboutThePast: asString(parsed.quoteAboutThePast),
      whatTheyPaidLastTimeMinor: wholeToMinor(parsed.paidWhole),
      happenedInLast30Days: parsed.happenedInLast30Days === true,
    });
    const report: RealityPanelReport = runProductRealityPanel(store, seed);
    return {
      status: 200,
      body: {
        business_id: businessId,
        saved: {
          counts: saved.stored.counts,
          why: saved.stored.why,
        },
        report,
      },
    };
  }

  return { status: 404, body: { plain_summary: "Esa página no existe." } };
}

export function startGuideServer(options: {
  port?: number;
  dbPath?: string;
  workspaceId?: string;
} = {}): http.Server {
  const port = options.port ?? 4317;
  const store = new MarketingStore(options.dbPath ?? "./private/closeloop.sqlite");
  const workspaceId = options.workspaceId ?? "ws_guia";
  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        res.writeHead(413, { "content-type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ plain_summary: "El mensaje es demasiado largo." }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      const path = (req.url ?? "/").split("?")[0] ?? "/";
      const outcome = handleGuideRequest(store, req.method ?? "GET", path, Buffer.concat(chunks).toString("utf8"), workspaceId);
      const isHtml = typeof outcome.body === "string";
      res.writeHead(outcome.status, {
        "content-type": isHtml ? "text/html; charset=utf-8" : "application/json; charset=utf-8",
        "cache-control": "no-store",
      });
      res.end(isHtml ? outcome.body : JSON.stringify(outcome.body));
    });
  });
  server.listen(port, "127.0.0.1");
  return server;
}
