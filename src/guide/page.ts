export function guidePage(): string {
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>CloseLoop — ¿esto se sostiene?</title>
  <style>
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif;
      background: #f4f1ea;
      color: #1c1915;
      line-height: 1.45;
    }
    main { max-width: 38rem; margin: 0 auto; padding: 2.5rem 1.25rem 4rem; }
    h1 { font-size: 2rem; font-weight: 600; letter-spacing: -0.03em; margin: 0 0 0.5rem; }
    h2 { font-size: 1.15rem; margin: 2rem 0 0.6rem; }
    p, li { font-size: 1.05rem; }
    .lede { font-size: 1.15rem; margin-top: 0; }
    form, section { display: grid; gap: 0.75rem; }
    label { display: grid; gap: 0.3rem; font-size: 0.95rem; }
    input, select, textarea {
      font: inherit;
      font-size: 1.05rem;
      padding: 0.7rem 0.75rem;
      border: 1px solid #c9c2b4;
      background: #fffdf8;
      color: inherit;
      width: 100%;
    }
    textarea { min-height: 5.5rem; resize: vertical; }
    button {
      font: inherit;
      font-size: 1.05rem;
      padding: 0.85rem 1rem;
      background: #1f4d3a;
      color: #f4f1ea;
      border: 0;
      cursor: pointer;
    }
    button.secondary { background: transparent; color: #1f4d3a; border: 1px solid #1f4d3a; }
    .note { color: #5c564c; font-size: 0.95rem; }
    .card { background: #fffdf8; border: 1px solid #ddd6c8; padding: 1rem 1.1rem; }
    .warn { border-color: #8a5a12; }
    ol { padding-left: 1.2rem; }
    .hidden { display: none; }
  </style>
</head>
<body>
  <main>
    <h1>¿Esto se sostiene?</h1>
    <p class="lede">Responde en tus palabras. Si no sabes un número, déjalo vacío. CloseLoop no lo inventa.</p>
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
  </main>
  <script>
    const seedForm = document.querySelector("#seed");
    const talk = document.querySelector("#talk");
    const result = document.querySelector("#result");
    const convForm = document.querySelector("#conversation");
    const key = "closeloop_business_id";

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
    async function post(url, body) {
      const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json();
      if (data.business_id) localStorage.setItem(key, data.business_id);
      return data;
    }
    seedForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const data = await post("/api/panel", payloadFromSeed());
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
      });
      render(data.report);
      convForm.reset();
    });
  </script>
</body>
</html>`;
}
