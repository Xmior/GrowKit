// Video of the Week: the game's own list of Growie Award winners (assets/data/votw.json, built by tools/build-votw.py).
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const norm = (s) => String(s).toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "");
  const PAGE = 60;
  let data, shown = PAGE, wins = new Map();

  // the day it won: from the official weekly Growie post (X, Instagram, Facebook), from the weekly step between two
  // known wins, else the range the list's order allows
  const won = (v) => v.won && v.wonWeekly
    ? `<p class="votw-won is-weekly" title="Worked out from the weekly picks: the winners before and after it have known dates exactly one week apart per winner">Video of the Week on ${fmt(v.won)} (weekly step)</p>`
    : v.won
    ? `<p class="votw-won"${v.wonSource || v.wonWiki ? ` title="${v.wonWiki ? "From the Growtopia Wiki's Video Of The Week Winners list" : ""}${v.wonWiki && v.wonSource ? "; " : ""}${v.wonSource ? `official post: ${esc(v.wonSource)}` : ""}"` : ""}>Video of the Week on ${fmt(v.won)}</p>`
    : v.wonAfter && v.wonBefore ? `<p class="votw-won is-range">Won between ${fmt(v.wonAfter)} and ${fmt(v.wonBefore)}</p>`
    : v.wonAfter ? `<p class="votw-won is-range">Won after ${fmt(v.wonAfter)}</p>` : "";
  const fmt = (d) => new Date(d + "T00:00:00Z").toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
  const GONE = { removed: "Removed from YouTube", private: "Made private", unavailable: "No longer on YouTube" };

  function card(v) {
    // a removed video opens its Web Archive copy, if there is one
    const thumb = GK.url(v.thumb) || (v.id && !v.gone ? `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg` : "");
    const link = v.gone ? v.archive || "" : v.id ? `https://www.youtube.com/watch?v=${v.id}` : "";
    const notes = [];
    if (v.gone) notes.push(`<p class="votw-gone" title="${esc(v.why || "")}">${GONE[v.gone] || GONE.unavailable}${v.archive ? " · opens the Web Archive copy" : " · no Web Archive copy found"}</p>`);
    if (!v.id) notes.push(`<p class="votw-broken" title="${esc(v.url)}">The game's link is broken</p>`);
    if (v.repaired) notes.push(`<p class="votw-fixed" title="${esc(v.repaired)}">Link repaired: ${esc(v.repaired)}</p>`);
    const body = `<div class="votw-thumb">${thumb ? `<img src="${thumb}" alt="" loading="lazy" onerror="this.remove()">` : ""}<span class="votw-n">#${v.n}</span></div>
      <h3>${esc(v.title) || "<i>(no title)</i>"}</h3>
      <p>by <button type="button" class="votw-by" data-by="${esc(v.by)}">${esc(v.by)}</button>${wins.get(v.by.toLowerCase()) > 1 ? ` <small>· ${wins.get(v.by.toLowerCase())} wins</small>` : ""}</p>
      ${won(v)}${v.date ? `<p class="votw-date">Uploaded ${fmt(v.date)}</p>` : ""}${notes.join("")}`;
    return link ? `<a class="box votw-card${v.gone ? " is-gone" : ""}" href="${link}" target="_blank" rel="noopener">${body}</a>` : `<div class="box votw-card${v.gone ? " is-gone" : ""}">${body}</div>`;
  }

  function list() {
    const q = norm($("votw_find").value.trim());
    const sort = $("votw_sort").value;
    let rows = data.videos.filter((v) => !q || norm(`${v.title} ${v.by} #${v.n}`).includes(q));
    if (sort === "gone") rows = rows.filter((v) => v.gone || !v.id);
    if (sort === "old") rows = [...rows].reverse();
    if (sort === "creator") rows = [...rows].sort((a, b) => a.by.localeCompare(b.by, undefined, { sensitivity: "base" }) || b.n - a.n);
    $("votw_list").innerHTML = rows.slice(0, shown).map(card).join("");
    $("votw_more").hidden = rows.length <= shown;
    $("votw_status").textContent = q ? `${rows.length} of ${data.videos.length} videos match` : "";
  }

  fetch("assets/data/votw.json").then((r) => r.json()).then((d) => {
    data = d;
    for (const v of d.videos) wins.set(v.by.toLowerCase(), (wins.get(v.by.toLowerCase()) || 0) + 1);
    const day = new Date(d.captured + "T00:00:00Z").toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
    $("votw_date").textContent = day;
    $("votw_total").textContent = d.total;
    $("votw_stats").innerHTML = `<div><b>${d.total}</b><span>winning videos</span></div><div><b>${wins.size}</b><span>creators</span></div><div><b>${d.videos.filter((v) => v.gone || !v.id).length}</b><span>removed or broken</span></div><div><b>${d.videos.filter((v) => v.archive).length}</b><span>saved on the Web Archive</span></div>`;
    const names = new Map(d.videos.map((v) => [v.by.toLowerCase(), v.by]));
    $("votw_top").innerHTML = [...wins].sort((a, b) => b[1] - a[1]).slice(0, 15)
      .map(([k, n]) => `<li><button type="button" class="votw-by" data-by="${esc(names.get(k))}">${esc(names.get(k))}</button> <small>${n} wins</small></li>`).join("");
    list();
  }).catch(() => { $("votw_status").textContent = "The list could not be loaded."; });

  $("votw_find").addEventListener("input", () => { shown = PAGE; list(); });
  $("votw_sort").addEventListener("change", () => { shown = PAGE; list(); });
  $("votw_more").addEventListener("click", () => { shown += PAGE; list(); });
  document.addEventListener("click", (e) => {  // a creator's name shows all their videos
    const b = e.target.closest(".votw-by");
    if (!b) return;
    e.preventDefault();
    $("votw_find").value = b.dataset.by;
    shown = PAGE; list();
    $("votw_find").scrollIntoView({ behavior: "smooth", block: "center" });
  });
})();
