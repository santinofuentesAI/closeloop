export function guidePage(): string {
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Zokral — Estudio Operativo y Creativo</title>
  <style>
    :root {
      color-scheme: light;
      --paper: #f4f1ea;
      --surface: #fffdf8;
      --ink: #1c1915;
      --muted: #5c564c;
      --border: #cfc7b7;
      --accent: #1f4d3a;
      --accent-ink: #f4f1ea;
      --warn: #8a5a12;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif;
      background: var(--paper);
      color: var(--ink);
      line-height: 1.48;
    }
    header {
      border-bottom: 1px solid var(--border);
      background: var(--surface);
      padding: 1.1rem 1.25rem;
    }
    .header-inner {
      max-width: 64rem;
      margin: 0 auto;
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: baseline;
      gap: 0.75rem 1.5rem;
    }
    .brand { font-size: 1.25rem; font-weight: 700; letter-spacing: -0.02em; }
    .tagline { font-size: 0.92rem; color: var(--muted); }
    nav.tabs {
      max-width: 64rem;
      margin: 0.9rem auto 0;
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    nav.tabs button.tab-btn {
      background: transparent;
      color: var(--ink);
      border: 1px solid var(--border);
      padding: 0.48rem 0.85rem;
      font-size: 0.92rem;
      font-family: inherit;
      cursor: pointer;
    }
    nav.tabs button.tab-btn[aria-selected="true"] {
      background: var(--accent);
      color: var(--accent-ink);
      border-color: var(--accent);
    }
    main { max-width: 64rem; margin: 0 auto; padding: 2rem 1.25rem 4.5rem; }
    .panel-grid {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 1.75rem;
    }
    @media (min-width: 820px) {
      .panel-grid { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: start; }
    }
    h1 { font-size: 2rem; font-weight: 600; letter-spacing: -0.03em; margin: 0 0 0.5rem; }
    h2 { font-size: 1.15rem; margin: 1.6rem 0 0.6rem; }
    p, li { font-size: 1.02rem; }
    .lede { font-size: 1.1rem; margin-top: 0; color: var(--muted); }
    form, section.stack { display: grid; gap: 0.75rem; }
    label { display: grid; gap: 0.28rem; font-size: 0.94rem; }
    input, select, textarea {
      font: inherit;
      font-size: 1rem;
      padding: 0.65rem 0.75rem;
      border: 1px solid var(--border);
      background: var(--surface);
      color: inherit;
      width: 100%;
    }
    input:focus-visible, select:focus-visible, textarea:focus-visible, button:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }
    textarea { min-height: 5rem; resize: vertical; }
    button {
      font: inherit;
      font-size: 1rem;
      padding: 0.8rem 1rem;
      background: var(--accent);
      color: var(--accent-ink);
      border: 1px solid var(--accent);
      cursor: pointer;
    }
    button:hover { opacity: 0.92; }
    button:disabled { opacity: 0.55; cursor: progress; }
    button.secondary { background: transparent; color: var(--accent); border: 1px solid var(--accent); }
    .note { color: var(--muted); font-size: 0.92rem; }
    .card { background: var(--surface); border: 1px solid var(--border); padding: 1rem 1.1rem; }
    .warn { border-color: var(--warn); }
    .mono-box {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 0.84rem;
      background: var(--surface);
      border: 1px solid var(--border);
      padding: 0.85rem;
      overflow-x: auto;
      white-space: pre-wrap;
    }
    .svg-preview {
      background: var(--surface);
      border: 1px solid var(--border);
      padding: 0.75rem;
    }
    .svg-preview svg { width: 100%; height: auto; display: block; }
    table { width: 100%; border-collapse: collapse; font-size: 0.92rem; background: var(--surface); }
    th, td { border: 1px solid var(--border); padding: 0.55rem 0.65rem; text-align: left; }
    th { background: #ebe6da; font-weight: 600; }
    ol { padding-left: 1.2rem; }
    .hidden { display: none; }
  </style>
</head>
<body>
  <header>
    <div class="header-inner">
      <div class="brand">Zokral · Estudio de Negocio y Conversión</div>
      <div class="tagline">Datos reales o explícito «no sé» — cero cifras inventadas</div>
    </div>
    <nav class="tabs" role="tablist" aria-label="Áreas de trabajo Zokral">
      <button type="button" class="tab-btn" role="tab" data-tab="panel-diag" aria-selected="true">1. Diagnóstico y Caja</button>
      <button type="button" class="tab-btn" role="tab" data-tab="panel-landing" aria-selected="false">2. Landing Anti-AI-Slop</button>
      <button type="button" class="tab-btn" role="tab" data-tab="panel-studio" aria-selected="false">3. Estudio Creativo + Video 60fps</button>
      <button type="button" class="tab-btn" role="tab" data-tab="panel-ops" aria-selected="false">4. Reactivación, TikTok Live y Atribución</button>
    </nav>
  </header>

  <main>
    <section id="panel-diag" data-tabpanel>
      <h1>¿Esto se sostiene?</h1>
      <p class="lede">Responde en tus palabras. Si no sabes un número, déjalo vacío. Zokral no lo inventa.</p>
      <div class="panel-grid">
        <div>
          <form id="seed">
            <label>Cómo se llama tu negocio<input name="businessName" required placeholder="Panadería Sol" /></label>
            <label>Qué vendes, en una frase<input name="whatYouSell" required placeholder="Pan dulce por encargo para fiestas" /></label>
            <label>A quién se lo vendes<input name="whoBuys" required placeholder="Familias del barrio que hacen cumpleaños" /></label>
            <label>Qué problema les quitas<input name="problemYouSolve" required placeholder="Llegan a la fiesta sin pastel y sin tiempo" /></label>
            <label>País
              <select name="countryCode">
                <option value="CR">Costa Rica</option>
                <option value="MX">México</option>
                <option value="AR">Argentina</option>
                <option value="PA">Panamá</option>
                <option value="CO">Colombia</option>
                <option value="CL">Chile</option>
                <option value="ES">España</option>
                <option value="US">Estados Unidos</option>
              </select>
            </label>
            <label>Cuánto cobras por una venta, en moneda de tu país<input name="price" inputmode="decimal" placeholder="vacío = no sé" /></label>
            <label>Cuánto te cuesta entregar esa venta<input name="cost" inputmode="decimal" placeholder="vacío = no sé" /></label>
            <label>Cuánto gastas fijo al mes (alquiler, luz, lo que te pagas)<input name="fixed" inputmode="decimal" placeholder="vacío = no sé" /></label>
            <button type="submit">Ver si los números y la gente lo sostienen</button>
          </form>
        </div>
        <div class="stack">
          <section id="result" class="hidden"></section>
          <section id="talk" class="hidden">
            <h2>Acabo de hablar con alguien</h2>
            <p class="note">No escribas si te dijo que te compraría. Escribe qué hizo la última vez y, si lo dijo, cuánto pagó.</p>
            <form id="conversation">
              <label>Quién es, sin teléfono<input name="who" required placeholder="Mamá del barrio que hizo un cumpleaños el mes pasado" /></label>
              <label>Qué hizo la última vez que tuvo este problema<textarea name="already" required></textarea></label>
              <label>Frase de lo que contó sobre el pasado<textarea name="quote" required></textarea></label>
              <label>Cuánto pagó esa vez<input name="paid" inputmode="decimal" placeholder="vacío = no lo dijo" /></label>
              <label><span style="display:flex;gap:0.5rem;align-items:center"><input type="checkbox" name="recent" style="width:auto" /> Le pasó en los últimos 30 días</span></label>
              <button type="submit">Guardar esta conversación</button>
            </form>
          </section>
        </div>
      </div>
    </section>

    <section id="panel-landing" data-tabpanel class="hidden">
      <h1>Constructor Anti-AI-Slop</h1>
      <p class="lede">Genera una landing WCAG AA con <code>DESIGN.md</code>, <code>/llms.txt</code> y formulario directo a <code>POST /lead</code>.</p>
      <div class="panel-grid">
        <form id="landing-form">
          <label>Titular directo de oferta<input name="headline" required placeholder="Tu evento sin carreras de última hora" /></label>
          <label>Tono visual
            <select name="tone">
              <option value="editorial_studio">Editorial Studio</option>
              <option value="swiss_industrial">Swiss Industrial</option>
              <option value="warm_local_craft">Warm Local Craft</option>
            </select>
          </label>
          <label>Precio público real (opcional)<input name="offerPriceText" placeholder="Desde ₡25,000" /></label>
          <label>WhatsApp de atención (opcional)<input name="whatsappPhone" placeholder="+50688000000" /></label>
          <label>Etiqueta utm_content<input name="utmContent" placeholder="editorial_panaderia_01" /></label>
          <button type="submit">Construir y auditar Landing</button>
        </form>
        <div id="landing-out" class="stack"></div>
      </div>
    </section>

    <section id="panel-studio" data-tabpanel class="hidden">
      <h1>Estudio Creativo (14 Arquetipos) + Video 60fps</h1>
      <p class="lede">Previsualiza piezas trazables con <code>utm_content</code> automático y blueprints de motion editorial.</p>
      <div class="panel-grid">
        <div class="stack">
          <form id="ad-form">
            <label>Arquetipo profesional
              <select name="archetype">
                <option value="editorial_prestige">editorial_prestige</option>
                <option value="dark_gourmet">dark_gourmet</option>
                <option value="retail_high_contrast">retail_high_contrast</option>
                <option value="cgi_splash_hero">cgi_splash_hero</option>
                <option value="split_portrait_brand_block">split_portrait_brand_block</option>
                <option value="organic_split_arrow">organic_split_arrow</option>
                <option value="ranking_best_sellers">ranking_best_sellers</option>
                <option value="vintage_midcentury">vintage_midcentury</option>
                <option value="editorial_collage">editorial_collage</option>
                <option value="viral_hook_bold">viral_hook_bold</option>
              </select>
            </label>
            <label>Formato
              <select name="format">
                <option value="4:5">4:5 Instagram Feed</option>
                <option value="1:1">1:1 Square</option>
                <option value="9:16">9:16 Reels / TikTok</option>
              </select>
            </label>
            <label>Titular corto (3-5 palabras)<input name="headline" required placeholder="HECHO HOY EN TIENDA" /></label>
            <label>Subtítulo factual<input name="subheadline" placeholder="Entrega confirmada en el mismo día." /></label>
            <label>Precio (opcional)<input name="priceText" placeholder="$19" /></label>
            <button type="submit">Generar pieza SVG + registrar UTM</button>
          </form>

          <form id="motion-form">
            <h2>Blueprint Video Collage 60fps</h2>
            <label>Hook segundo 1<input name="hookText" value="EL COSTO OCULTO" /></label>
            <label>Texto remate<input name="bodyText" value="MEDIR VENTAS REALES CAMBIA TODO" /></label>
            <button type="submit" class="secondary">Generar manifiesto + guion PyCairo</button>
          </form>
        </div>
        <div id="studio-out" class="stack"></div>
      </div>
    </section>

    <section id="panel-ops" data-tabpanel class="hidden">
      <h1>Reactivación CRM, TikTok Live y Atribución O19 → O26</h1>
      <p class="lede">Recupera leads dormidos, captura comentarios de compra en TikTok Live y compara ingresos reales por pieza.</p>
      <div class="panel-grid">
        <div class="stack">
          <div class="card">
            <h2>1. Minar Reactivación + LTV</h2>
            <button type="button" id="btn-reactivation">Buscar leads dormidos y post-venta</button>
          </div>
          <div class="card">
            <h2>2. Simular Evento TikTok Live</h2>
            <form id="tiktok-form">
              <label>Usuario Live<input name="viewerHandle" value="comprador_live" /></label>
              <label>Comentario<input name="commentText" value="Cuánto cuesta y hacen envío?" /></label>
              <button type="submit">Procesar evento TikTok Live</button>
            </form>
          </div>
          <div class="card">
            <h2>3. Atribución Real O19 → O26</h2>
            <button type="button" id="btn-attribution">Calcular ventas verificadas por creativo</button>
          </div>
        </div>
        <div id="ops-out" class="stack"></div>
      </div>
    </section>
  </main>

  <script>
    const seedForm = document.querySelector("#seed");
    const talk = document.querySelector("#talk");
    const result = document.querySelector("#result");
    const convForm = document.querySelector("#conversation");
    const key = "zokral_business_id";

    document.querySelectorAll("nav.tabs .tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.getAttribute("data-tab");
        document.querySelectorAll("nav.tabs .tab-btn").forEach((b) => {
          b.setAttribute("aria-selected", b === btn ? "true" : "false");
        });
        document.querySelectorAll("section[data-tabpanel]").forEach((p) => {
          p.classList.toggle("hidden", p.id !== target);
        });
      });
    });

    function num(form, name) {
      const raw = String(new FormData(form).get(name) || "").trim();
      if (!raw) return null;
      const n = Number(raw.replace(/\\s/g, "").replace(",", "."));
      return Number.isFinite(n) ? n : null;
    }
    function text(form, name) {
      return String(new FormData(form).get(name) || "").trim();
    }
    function payloadFromSeed() {
      return {
        businessId: localStorage.getItem(key),
        businessName: text(seedForm, "businessName"),
        whatYouSell: text(seedForm, "whatYouSell"),
        whoBuys: text(seedForm, "whoBuys"),
        problemYouSolve: text(seedForm, "problemYouSolve"),
        countryCode: text(seedForm, "countryCode"),
        priceWhole: num(seedForm, "price"),
        costWhole: num(seedForm, "cost"),
        fixedMonthlyWhole: num(seedForm, "fixed"),
      };
    }
    function esc(value) {
      return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
      })[ch]);
    }
    function render(data) {
      result.classList.remove("hidden");
      talk.classList.remove("hidden");
      const people = (data.personas || []).map((p) =>
        "<li><strong>" + esc(p.persona_name) + ".</strong> " + esc(p.what_they_would_say) +
        "<br><span class='note'>Pregúntale a alguien real: " + esc(p.question_for_a_real_person) + "</span></li>"
      ).join("");
      const talks = (data.real_conversations.items || []).map((item) =>
        "<li>" + esc(item.who_they_are) + " — " + esc(item.why_it_counts_or_not) + "</li>"
      ).join("");
      result.innerHTML =
        "<div class='card warn'><p>" + esc(data.simulation_label) + "</p><p>" + esc(data.plain_summary) + "</p>" +
        "<p><strong>Siguiente paso.</strong> " + esc(data.next_step_in_plain_spanish) + "</p>" +
        "<p class='note'>Conversaciones que cuentan: " + data.real_conversations.counted +
        " de " + data.real_conversations.needed + ". Esta pantalla no publica anuncios.</p></div>" +
        "<h2>Cinco perfiles de ensayo</h2><ol>" + people + "</ol>" +
        (talks ? "<h2>Lo que ya anotaste</h2><ul>" + talks + "</ul>" : "");
    }
    async function post(url, body, triggerBtn) {
      if (triggerBtn) triggerBtn.disabled = true;
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body)
        });
        const data = await res.json();
        if (data.business_id) localStorage.setItem(key, data.business_id);
        return data;
      } finally {
        if (triggerBtn) triggerBtn.disabled = false;
      }
    }

    seedForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const data = await post("/api/panel", payloadFromSeed(), seedForm.querySelector("button"));
      render(data.report || data);
    });
    convForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const data = await post("/api/conversacion", {
        ...payloadFromSeed(),
        whoTheyAre: text(convForm, "who"),
        whatTheyAlreadyDo: text(convForm, "already"),
        quoteAboutThePast: text(convForm, "quote"),
        paidWhole: num(convForm, "paid"),
        happenedInLast30Days: Boolean(convForm.querySelector("[name=recent]").checked),
      }, convForm.querySelector("button"));
      render(data.report);
      convForm.reset();
    });

    const landingForm = document.querySelector("#landing-form");
    const landingOut = document.querySelector("#landing-out");
    landingForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const data = await post("/api/landing", {
        ...payloadFromSeed(),
        brandName: text(seedForm, "businessName") || "Mi Negocio",
        headline: text(landingForm, "headline"),
        tone: text(landingForm, "tone"),
        offerPriceText: text(landingForm, "offerPriceText"),
        whatsappPhone: text(landingForm, "whatsappPhone"),
        utmContent: text(landingForm, "utmContent"),
      }, landingForm.querySelector("button"));
      const l = data.landing || {};
      landingOut.innerHTML =
        "<div class='card'><p><strong>Estado:</strong> " + esc(l.status) + " · Anti-Slop Score: " + esc(l.anti_slop_score) + "</p>" +
        "<p class='note'>" + esc(l.reason) + "</p></div>" +
        "<div class='mono-box'>" + esc(l.design_contract_md || "") + "</div>" +
        "<div class='mono-box'>" + esc((l.html || "").slice(0, 1200)) + "</div>";
    });

    const adForm = document.querySelector("#ad-form");
    const motionForm = document.querySelector("#motion-form");
    const studioOut = document.querySelector("#studio-out");
    adForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const data = await post("/api/ad-preview", {
        ...payloadFromSeed(),
        archetype: text(adForm, "archetype"),
        format: text(adForm, "format"),
        headline: text(adForm, "headline"),
        subheadline: text(adForm, "subheadline"),
        priceText: text(adForm, "priceText"),
      }, adForm.querySelector("button"));
      const ad = data.ad || {};
      const attr = data.attribution;
      studioOut.innerHTML =
        "<div class='card'><p><strong>Arquetipo:</strong> " + esc(ad.archetype) + " · WCAG AA: " + esc(ad.contrast_check?.wcag_aa_passed) + "</p>" +
        (attr ? "<p class='note'>Registrado en CRM O19 con utm_content: <code>" + esc(attr.utm_content) + "</code></p>" : "") +
        "</div><div class='svg-preview'>" + (ad.svg_markup || "") + "</div>";
    });
    motionForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const data = await post("/api/motion-blueprint", {
        ...payloadFromSeed(),
        hookText: text(motionForm, "hookText"),
        bodyText: text(motionForm, "bodyText"),
      }, motionForm.querySelector("button"));
      const m = data.motion || {};
      studioOut.innerHTML =
        "<div class='card'><p><strong>Motion 60fps:</strong> " + esc(m.status) + " · Duración: " + esc(m.total_duration_sec) + "s</p>" +
        "<p class='note'>" + esc(m.reason) + "</p></div>" +
        "<div class='mono-box'>" + esc(JSON.stringify(m.files || {}, null, 2)) + "</div>";
    });

    const opsOut = document.querySelector("#ops-out");
    document.querySelector("#btn-reactivation").addEventListener("click", async (e) => {
      const data = await post("/api/reactivation", payloadFromSeed(), e.currentTarget);
      opsOut.innerHTML = "<div class='mono-box'>" + esc(JSON.stringify(data.reactivation || data, null, 2)) + "</div>";
    });
    const ttForm = document.querySelector("#tiktok-form");
    ttForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const data = await post("/api/tiktok-live", {
        ...payloadFromSeed(),
        viewerHandle: text(ttForm, "viewerHandle"),
        commentText: text(ttForm, "commentText"),
      }, ttForm.querySelector("button"));
      opsOut.innerHTML = "<div class='mono-box'>" + esc(JSON.stringify(data.tiktok_event || data, null, 2)) + "</div>";
    });
    document.querySelector("#btn-attribution").addEventListener("click", async (e) => {
      const data = await post("/api/attribution", payloadFromSeed(), e.currentTarget);
      const rep = data.attribution || {};
      const rows = (rep.creatives || []).map((c) =>
        "<tr><td>" + esc(c.title) + "</td><td><code>" + esc(c.utm_content) + "</code></td><td>" +
        esc(c.leads_count) + "</td><td>" + esc(c.verified_sales_count) + "</td><td>" +
        esc(c.lead_to_sale_rate === null ? "null (sin datos)" : c.lead_to_sale_rate) + "</td></tr>"
      ).join("");
      opsOut.innerHTML =
        "<div class='card'><p class='note'>" + esc(rep.note || "") + "</p></div>" +
        "<table><thead><tr><th>Pieza</th><th>utm_content</th><th>Leads</th><th>Ventas O26</th><th>Cierre</th></tr></thead>" +
        "<tbody>" + (rows || "<tr><td colspan='5'>Aún no hay piezas O19 registradas para este negocio.</td></tr>") + "</tbody></table>";
    });
  </script>
</body>
</html>`;
}
