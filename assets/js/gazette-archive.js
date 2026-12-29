// Gazette Archive: every Gazette in assets/data/gazette/ (built by tools/build-gazette.py), drawn with the
// Rules & Gazette Editor's preview (dialog-editor.js) as a window of its own. Banners and pictures come from the CDN cache
// the Gazette was shown with; without one, from the Files Archive's copy closest to its date.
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

  // Pictures: the cache the Gazette came with, else the copy in the Files Archive seen closest to its date
  const cdnReady = CDN.load();
  let shown = null;
  window.DialogImage = async (path) => {
    const g = shown;
    await cdnReady;
    const name = path.replace(/^\/+/, "");
    const own = CDN.caches.find((c) => c.id === g.cache);
    let bytes;
    if (own && CDN.version("cache", name, own.i)) bytes = await CDN.fetchBytes(own.id, "cache", name);
    else {
      await CDN.loadApps();
      const near = CDN.nearest(name, Date.parse(`${g.date}T12:00:00Z`));
      if (!near) throw new Error("not in the Files Archive");
      bytes = await near.bytes();
      if (g === shown) note(name, near);
    }
    const canvas = CDN.toCanvas(bytes);
    if (!canvas) throw new Error("not a texture");
    return canvas;
  };
  // Says which pictures are from another day
  const note = (name, near) => {
    const line = $("gz_pictures");
    const when = near.days ? `${Math.abs(near.days)} day${Math.abs(near.days) === 1 ? "" : "s"} ${near.days < 0 ? "earlier" : "later"}` : "same day";
    line.textContent += `${line.textContent ? ", " : "Pictures: "}${name.split("/").pop()} from ${near.label} (${when})`;
  };

  const show = async () => {
    const date = location.hash.slice(1) || list[0]?.date;
    const g = list.find((x) => x.date === date) || list[0];
    if (!g) return;
    for (const a of $("gazette_nav").querySelectorAll("a")) a.toggleAttribute("aria-current", a.dataset.date === g.date);
    shown = g;
    const text = new TextDecoder("latin1").decode(await fetch(base + g.file).then((r) => r.arrayBuffer()));
    if (g !== shown) return; // another one was picked meanwhile
    const facts = [
      `<b>${esc(nice(g.date))}</b>`,
      esc(g.short || g.source || "Unknown source"),
      g.credit ? `found by ${esc(g.credit)}` : "",
      g.ocr ? `<span title="The text was read from pictures and checked by hand, so small differences are possible.">typed from screenshots</span>` : "",
      g.cache ? `cache <a href="cdn#${esc(g.cache)}">${esc(g.cache)}</a>` : "",
      `<button type="button" id="gz_download">news.txt</button>`,
      `<button type="button" id="gz_source">Show source</button>`,
    ].filter(Boolean).join(" · ");
    const card = $("gazette_card");
    card.innerHTML = `<p class="gazette-facts"${g.year ? ` title="Year: ${esc(g.year)}"` : ""}>${facts}</p>
      <canvas id="gz_canvas" width="1152" height="900" aria-label="The Gazette as the game draws it"></canvas>
      <p class="gazette-facts" id="gz_pictures"></p>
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
  cdnReady.catch(() => {}); // the text shows without pictures
  addEventListener("hashchange", show);
  show();
})();
