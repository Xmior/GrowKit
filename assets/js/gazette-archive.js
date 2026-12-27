// Gazette Archive: every Gazette in assets/data/gazette/ (built by tools/build-gazette.py), drawn with the
// Rules & Gazette Editor's preview (dialog-editor.js). Banners and pictures are fetched from the CDN cache the Gazette
// was shown with, or the newest cache uploaded by its date.
(async () => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const base = `${GK.root}assets/data/gazette/`;
  let list;
  try {
    list = await fetch(base + "index.json").then((r) => r.json());
  } catch {
    $("gazette_info").textContent = "The Gazette list hasn't been built yet.";
    return;
  }
  $("gazette_info").textContent = `${list.length} Gazettes, drawn the way the game shows them. Pick one on the left.`;
  const nice = (d) => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

  // Years, newest first
  const years = new Map();
  for (const g of list) {
    const y = g.date.slice(0, 4);
    if (!years.has(y)) years.set(y, []);
    years.get(y).push(g);
  }
  $("gazette_nav").innerHTML = [...years].map(([y, gs]) => `<details open><summary>${y} (${gs.length})</summary><ul>${
    gs.map((g) => `<li><a href="#${g.date}" data-date="${g.date}">${esc(nice(g.date).replace(/ \d{4}$/, ""))}${g.title ? `<small class="cdn-muted"> · ${esc(g.title.replace(/^[^:]*:\s*/, ""))}</small>` : ""}</a></li>`).join("")
  }</ul></details>`).join("");

  // Pictures: the CDN cache the Gazette came with, else the newest one uploaded on or before its date
  let cdn = null;
  const cdnReady = CDN.load().then(() => { cdn = CDN; }, () => {});
  let cacheFor = null;
  window.DialogImage = async (path) => {
    await cdnReady;
    if (!cdn || !cacheFor) throw new Error("no cache");
    const canvas = CDN.toCanvas(await CDN.fetchBytes(cacheFor, "cache", path.replace(/^\/+/, "")));
    if (!canvas) throw new Error("not a texture");
    return canvas;
  };

  const show = async () => {
    const date = location.hash.slice(1) || list[0]?.date;
    const g = list.find((x) => x.date === date) || list[0];
    if (!g) return;
    for (const a of $("gazette_nav").querySelectorAll("a")) a.toggleAttribute("aria-current", a.dataset.date === g.date);
    await cdnReady;
    cacheFor = g.cache || (cdn && [...CDN.caches].reverse().find((c) => c.uploaded && c.uploaded.slice(0, 10) <= g.date)?.id) || null;
    const text = new TextDecoder("latin1").decode(await fetch(base + g.file).then((r) => r.arrayBuffer()));
    const facts = [
      `<li><b>Source:</b> ${esc(g.source || "unknown")}</li>`,
      g.credit ? `<li><b>Found by:</b> ${esc(g.credit)}</li>` : "",
      g.year ? `<li><b>Year:</b> ${esc(g.year)}</li>` : "",
      g.ocr ? `<li><b>Typed from screenshots:</b> the text was read from pictures and checked by hand, so small differences are possible.</li>` : "",
      g.cache ? `<li><b>CDN cache:</b> <a href="cdn#${esc(g.cache)}">${esc(g.cache)}</a></li>`
        : cacheFor ? `<li><b>Pictures from:</b> cache <a href="cdn#${esc(cacheFor)}">${esc(cacheFor)}</a>, the newest one by that date</li>` : "",
    ].join("");
    const card = $("gazette_card");
    card.innerHTML = `<header class="version-head"><h2>${esc(nice(g.date))}</h2></header>
      ${g.title ? `<p>${esc(g.title)}</p>` : ""}<ul class="version-facts">${facts}</ul>
      <div class="actions"><button type="button" class="btn-save" id="gz_download">Download news.txt</button>
      <button type="button" class="btn-sm" id="gz_source">Show source</button></div>
      <div class="game-dialog gazette-view"><canvas id="gz_canvas" width="1280" height="960"></canvas></div>
      <pre class="gazette-source" id="gz_text" hidden></pre>`;
    $("gz_text").textContent = text;
    $("gz_source").addEventListener("click", () => {
      const pre = $("gz_text");
      pre.hidden = !pre.hidden;
      $("gz_source").textContent = pre.hidden ? "Show source" : "Hide source";
    });
    $("gz_download").addEventListener("click", () => GK.download(new Uint8Array([...text].map((c) => c.charCodeAt(0) & 255)), `news-${g.date}.txt`));
    await DialogPreview.draw(text, $("gz_canvas"));
  };
  addEventListener("hashchange", show);
  show();
})();
