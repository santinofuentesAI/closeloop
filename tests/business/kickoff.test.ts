import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { Offer } from "../../src/contracts/index.js";
import { MarketingStore } from "../../src/workflows/store.js";
import { runBusinessKickoffInterview } from "../../src/business/kickoff.js";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "closeloop-kickoff-"));

after(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe("Drop-In Business Kickoff Interview & Live Web Discovery", () => {
  it("starts from zero without inventing data and emits ordered interview questions + readiness matrix", async () => {
    const store = new MarketingStore(":memory:");
    try {
      const res = await runBusinessKickoffInterview(store, {
        workspaceId: "ws_kickoff_empty",
        discoverOnline: false,
      });

      assert.equal(res.status, "needs_business_answers");
      assert.equal(res.business_id, null);
      assert.equal(res.web_discovery.website_access_status, "not_provided");
      const keys = res.interview_questions.map((q) => q.field_key);
      assert.ok(keys.includes("business_id_and_name"));
      assert.ok(keys.includes("niche"));
      assert.ok(keys.includes("country_code"));
      assert.ok(keys.includes("website_url"));
      assert.ok(keys.includes("price_and_variable_cost"));
      assert.ok(res.system_readiness_matrix.core_local_and_open_web.length >= 5);
    } finally {
      store.close();
    }
  });

  it("inspects host project manifest, audits live website + social/WhatsApp links + DuckDuckGo + CR TRIBU-CR, and updates O03_Offer idempotently", async () => {
    const projectDir = path.join(tmpDir, "clinica-demo-repo");
    fs.mkdirSync(projectDir, { recursive: true });
    fs.writeFileSync(
      path.join(projectDir, "package.json"),
      JSON.stringify({
        name: "Clínica Dental Escazú",
        description: "Web de odontología digital",
        homepage: "https://clinica-escazu.example/",
      })
    );

    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url === "https://clinica-escazu.example/robots.txt") {
        return new Response("User-agent: *\nAllow: /\n", { status: 200 });
      }
      if (url === "https://clinica-escazu.example/sitemap.xml") {
        return new Response("<urlset></urlset>", { status: 200 });
      }
      if (url === "https://clinica-escazu.example/llms.txt") {
        return new Response("# Clínica Dental Escazú\nPresupuestos por escrito.", { status: 200 });
      }
      if (url === "https://clinica-escazu.example/") {
        return new Response(
          `<!doctype html>
           <html style="color:#0F2922;background:#F8FAF9">
             <head>
               <title>Clínica Dental Escazú — Implantes y Estética</title>
               <meta name="description" content="Valoración con tomografía 3D y presupuesto por escrito en Escazú." />
               <link rel="canonical" href="https://clinica-escazu.example/" />
             </head>
             <body>
               <h1>Odontología restaurativa sin sorpresas en Escazú</h1>
               <p>Agenda por WhatsApp en minutos con precios transparentes y garantía clínica escrita.</p>
               <a href="https://wa.me/50688887777">Escribir por WhatsApp</a>
               <a href="https://instagram.com/clinicaescazu">Instagram</a>
             </body>
           </html>`,
          { status: 200, headers: { "Content-Type": "text/html" } }
        );
      }
      if (url.includes("api.duckduckgo.com")) {
        return new Response(
          JSON.stringify({
            AbstractText: "Referencia pública de odontología digital en Escazú.",
            AbstractURL: "https://es.wikipedia.org/wiki/Escaz%C3%BA",
            RelatedTopics: [{ Text: "Clínicas dentales en Costa Rica" }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("Not found", { status: 404 });
    };

    const store = new MarketingStore(":memory:");
    try {
      const first = await runBusinessKickoffInterview(store, {
        workspaceId: "ws_1",
        businessId: "biz_clinica_escazu",
        projectPath: projectDir,
        niche: "Clinica dental privada",
        countryCode: "CR",
        fetchImpl: mockFetch,
      });

      assert.equal(first.business_name, "Clínica Dental Escazú");
      assert.equal(
        first.project_manifest_hints.homepage_url,
        "https://clinica-escazu.example/"
      );
      assert.equal(first.web_discovery.website_access_status, "accessible");
      assert.ok(
        first.web_discovery.website_identity_extracted?.whatsapp_links_found.includes(
          "https://wa.me/50688887777"
        )
      );
      assert.ok(
        first.web_discovery.website_identity_extracted?.social_links_found.includes(
          "https://instagram.com/clinicaescazu"
        )
      );
      assert.equal(first.web_discovery.anti_slop_summary?.verdict, "clean_studio_grade");
      assert.ok(
        first.web_discovery.public_web_mention?.summary_sanitized?.includes(
          "[UNTRUSTED_EXTERNAL_DATA]"
        )
      );
      assert.ok(
        first.tax_and_legal_preview?.primary_tax_portals.some(
          (p) => p.domain === "ovitribucr.hacienda.go.cr"
        )
      );

      // Should NOT re-ask fields already discovered/answered
      const missingKeys1 = first.interview_questions.map((q) => q.field_key);
      assert.ok(!missingKeys1.includes("website_url"));
      assert.ok(!missingKeys1.includes("social_handles_and_competitors"));
      assert.ok(missingKeys1.includes("price_and_variable_cost"));

      // Second call providing remaining answers updates the exact same O03_Offer (no duplicates)
      const second = await runBusinessKickoffInterview(store, {
        workspaceId: "ws_1",
        businessId: "biz_clinica_escazu",
        projectPath: projectDir,
        niche: "Clinica dental privada",
        countryCode: "CR",
        googleBusinessProfileUrl: "https://maps.google.com/?cid=12345&utm_source=gbp",
        weeklyLeadsCapacity: 35,
        responseSlaMinutes: 5,
        paymentMethods: ["SINPE_MOVIL", "TASA_CERO"],
        typicalSalesCycleDays: 7,
        brandTone: "claro y humano",
        offer: {
          audience: "Pacientes en GAM que cotizan implantes",
          problem: "Miedo al dolor y presupuestos ocultos",
          deliverable: "Diagnóstico 3D + plan cerrado por escrito",
          priceAmountMinor: 4500000,
          variableCostAmountMinor: 1200000,
        },
        fetchImpl: mockFetch,
      });

      assert.equal(second.status, "ready_for_execution");
      assert.equal(second.interview_questions.length, 0);
      const offers = store.listEntities<Offer>("ws_1", "biz_clinica_escazu", "O03_Offer");
      assert.equal(offers.length, 1);
      assert.equal(offers[0]?.price_basis?.amount_minor, 4500000);
    } finally {
      store.close();
    }
  });
});
