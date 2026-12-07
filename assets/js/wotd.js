// World of the Day: every winner (assets/data/wotd.json, built by tools/build-wotd.py from the Growtopia Wiki's lists,
// the Web Archive's copies of the website and the official posts).
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const norm = (s) => String(s).toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "");
  const fmt = (d) => new Date(d + "T00:00:00Z").toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
  const SRC = { instagram: "Instagram", facebook: "Facebook", x: "X", discord: "Discord" };
  const PAGE = 60;
  let data, shown = PAGE;
  const wins = new Map();

  const when = (w) => w.date
    ? w.how === "estimate" ? `<p class="votw-won is-range" title="Worked out from its place in the list: about one world a day between the known days around it">World of the Day around ${fmt(w.date)} (estimated)</p>`
    : `<p class="votw-won${w.how === "step" ? " is-weekly" : ""}"${w.how === "step" ? ' title="Worked out from the daily picks: the worlds before and after it have known days exactly one day apart per world"' : w.how === "archive" ? ' title="From the Web Archive\'s copy of growtopiagame.com"' : ""}>World of the Day on ${fmt(w.date)}${w.dateTo ? ` – ${fmt(w.dateTo)}` : ""}${w.how === "step" ? " (daily step)" : ""}</p>`
    : w.after && w.before ? `<p class="votw-won is-range">Between ${fmt(w.after)} and ${fmt(w.before)}</p>`
    : w.after ? `<p class="votw-won is-range">After ${fmt(w.after)} (${w.year})</p>`
    : w.before ? `<p class="votw-won is-range">Before ${fmt(w.before)} (${w.year})</p>` : `<p class="votw-won is-range">${w.year}</p>`;

  function card(w) {
    const links = (w.posts || []).map((p) => `<a href="${esc(p.url)}" target="_blank" rel="noopener">${SRC[p.src] || p.src}</a>`);
    if (w.builders) links.push(`<a href="${esc(w.builders)}" target="_blank" rel="noopener">Growtopia Builders</a>`);
    if (w.archive) links.push(`<a href="${esc(w.archive)}" target="_blank" rel="noopener">Web Archive</a>`);
    const n = wins.get(w.by.toLowerCase());
    // the current render, when it last changed, and older pictures of the world (it may have been rebuilt since)
    const pic = GK.url(w.noRender ? w.then?.[0] || w.posts?.find((p) => p.images?.length)?.images[0] : w.img);
    const older = [
      ...(w.then || []).map(GK.url, GK).map((src) => `<a href="${esc(src)}" target="_blank" rel="noopener" title="Posted on Growtopia Builders on ${fmt(w.thenDay)}"><img src="${esc(src)}" alt="" loading="lazy"></a>`),
      ...(w.archived || []).map((a) => `<a class="wotd-arch" href="${esc(a.url)}" target="_blank" rel="noopener" title="The render as the Web Archive saved it">${a.t.slice(0, 4)}</a>`),
    ];
    return `<div class="box votw-card">
      <a class="votw-thumb" href="${esc(pic || w.img)}" target="_blank" rel="noopener">${pic ? `<img src="${esc(pic)}" alt="" loading="lazy" onerror="this.remove()">` : ""}${w.n ? `<span class="votw-n">#${w.n}</span>` : ""}</a>
      <p class="wotd-rendered">${w.noRender ? "No render in the game now" + (w.then ? " · picture from Growtopia Builders" : "") : w.rendered ? `Render updated ${fmt(w.rendered)}` : ""}</p>
      ${older.length ? `<div class="wotd-older"><small>Earlier:</small> ${older.join("")}</div>` : ""}
      <h3>${esc(w.world)}</h3>
      ${w.by ? `<p>by <button type="button" class="votw-by" data-by="${esc(w.by)}">${esc(w.by)}</button>${n > 1 ? ` <small>· ${n} wins</small>` : ""}</p>` : ""}
      ${when(w)}${w.note ? `<p class="votw-date">${esc(w.note)}</p>` : ""}${links.length ? `<p class="votw-date">Posts: ${links.join(" · ")}</p>` : ""}
    </div>`;
  }

  function list() {
    const q = norm($("wotd_find").value.trim()), y = $("wotd_year").value, sort = $("wotd_sort").value;
    let rows = data.worlds.filter((w) => (!q || norm(`${w.world} ${w.by} #${w.n || ""}`).includes(q)) && (!y || String(w.year) === y));
    if (sort === "posts") rows = rows.filter((w) => w.posts);
    rows = sort === "old" ? rows : sort === "creator" ? [...rows].sort((a, b) => a.by.localeCompare(b.by, undefined, { sensitivity: "base" })) : [...rows].reverse();
    $("wotd_list").innerHTML = rows.slice(0, shown).map(card).join("");
    $("wotd_more").hidden = rows.length <= shown;
    $("wotd_status").textContent = q || y ? `${rows.length} of ${data.worlds.length} worlds` : "";
  }

  fetch("assets/data/wotd.json").then((r) => r.json()).then((d) => {
    data = d;
    for (const w of d.worlds) if (w.by) wins.set(w.by.toLowerCase(), (wins.get(w.by.toLowerCase()) || 0) + 1);
    const years = [...new Set(d.worlds.map((w) => w.year))].sort((a, b) => b - a);
    $("wotd_year").insertAdjacentHTML("beforeend", years.map((y) => `<option>${y}</option>`).join(""));
    $("wotd_stats").innerHTML = `<div><b>${d.worlds.length}</b><span>winning worlds</span></div><div><b>${wins.size}</b><span>creators</span></div><div><b>${d.worlds.filter((w) => w.date).length}</b><span>with their day</span></div><div><b>${d.worlds.filter((w) => w.posts).length}</b><span>with official posts</span></div><div><b>${d.worlds.filter((w) => w.then || w.archived).length}</b><span>with older pictures</span></div>`;
    const names = new Map(d.worlds.map((w) => [w.by.toLowerCase(), w.by]));
    $("wotd_top").innerHTML = [...wins].sort((a, b) => b[1] - a[1]).slice(0, 15)
      .map(([k, n]) => `<li><button type="button" class="votw-by" data-by="${esc(names.get(k))}">${esc(names.get(k))}</button> <small>${n} wins</small></li>`).join("");
    list();
  }).catch(() => { $("wotd_status").textContent = "The list could not be loaded."; });

  for (const id of ["wotd_find", "wotd_year", "wotd_sort"]) $(id).addEventListener(id === "wotd_find" ? "input" : "change", () => { shown = PAGE; list(); });
  $("wotd_more").addEventListener("click", () => { shown += PAGE; list(); });
  document.addEventListener("click", (e) => {  // a creator's name shows all their worlds
    const b = e.target.closest(".votw-by");
    if (!b) return;
    $("wotd_find").value = b.dataset.by; $("wotd_year").value = "";
    shown = PAGE; list();
    $("wotd_find").scrollIntoView({ behavior: "smooth", block: "center" });
  });
})();
