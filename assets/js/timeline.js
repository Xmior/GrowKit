// Growtopia Timeline: pick a year, then a season; that season's events in a dated feed.
// Data: assets/data/timeline.json (tools/build-timeline.py). Address: timeline.html#2017/spring
(async () => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const SOURCES = {
    milestone: { label: "Milestone", icon: "★" },
    release: { label: "Client release", icon: "⬇" },
    itemsdat: { label: "items.dat", icon: "▦" },
    announcement: { label: "Forum", icon: "✎" },
    changelog: { label: "Changelog and Fixes", icon: "🛠" },
    wiki: { label: "Wiki: Update History", icon: "📖" },
    x: { label: "X", icon: "𝕏" },
    discord: { label: "Discord", icon: "◉" },
    youtube: { label: "YouTube", icon: "▶" },
    twitch: { label: "Twitch", icon: "◆" },
    instagram: { label: "Instagram", icon: "◎" },
    facebook: { label: "Facebook", icon: "f" },
    votw: { label: "Video of the Week", icon: "🏆" },
    wotd: { label: "World of the Day", icon: "🌍" },
    dev: { label: "Developers", icon: "⚒" },
    press: { label: "Press & ads", icon: "📰" },
  };
  const SEASONS = [
    { key: "winter", name: "Winter", months: [11, 0, 1], icon: "❄", range: "December – February" },
    { key: "spring", name: "Spring", months: [2, 3, 4], icon: "✿", range: "March – May" },
    { key: "summer", name: "Summer", months: [5, 6, 7], icon: "☀", range: "June – August" },
    { key: "autumn", name: "Autumn", months: [8, 9, 10], icon: "❦", range: "September – November" },
  ];
  const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  let events;
  try { events = (await fetch("assets/data/timeline.json").then((r) => r.json())).events; }
  catch { $("tl_feed").innerHTML = '<p class="status">The timeline hasn\'t been built yet.</p>'; return; }

  // which season and year an event belongs to (December goes to the next year's winter)
  for (const e of events) {
    const y = Number(e.date.slice(0, 4)), m = Number(e.date.slice(5, 7)) - 1;
    e.m = m;
    e.year = m === 11 ? y + 1 : y;
    e.season = SEASONS.find((s) => s.months.includes(m)).key;
    e.timed = e.date.length > 10;
  }
  const years = [...new Set(events.map((e) => e.year))].sort();
  const inSeason = (y, s) => events.filter((e) => e.year === y && e.season === s);
  const hidden = new Set(JSON.parse(localStorage.getItem("timelineHidden") || "[]"));

  // The same event posted on X, Instagram and Facebook becomes one card with every source's photos:
  // posts from different accounts within 36 hours that share at least two longer words.
  const SHARE = ["x", "instagram", "facebook", "discord"];
  const STOP = new Set(["growtopia", "growtopians", "today", "check", "event", "events", "there", "their", "about", "where", "which", "these", "those", "still", "right", "https"]);
  const words = (e) => new Set(((e.title || "") + " " + (e.text || "")).toLowerCase().match(/[a-z0-9']{5,}/g)?.filter((w) => !STOP.has(w)) || []);
  function bundle(list) {
    const out = [];
    for (const e of list) {
      if (!SHARE.includes(e.kind) || e.joined) { if (!e.joined) out.push(e); continue; }
      e.also = [];
      const we = words(e), t = Date.parse(e.date);
      for (const o of list) {
        if (o === e || o.joined || o.also?.length || !SHARE.includes(o.kind) || o.kind === e.kind || e.also.some((a) => a.kind === o.kind)) continue;
        if (Math.abs(Date.parse(o.date) - t) > 36 * 3600e3) continue;
        const wo = words(o);
        if ([...we].filter((w) => wo.has(w)).length >= 2) { o.joined = true; e.also.push(o); }
      }
      out.push(e);
    }
    return out;
  }

  function current() {
    const [y, s] = location.hash.slice(1).split("/");
    const year = years.includes(Number(y)) ? Number(y) : years.at(-1);
    let season = SEASONS.some((x) => x.key === s) ? s : null;
    if (!season) season = [...SEASONS].reverse().find((x) => inSeason(year, x.key).length)?.key || "winter";
    return { year, season };
  }

  function when(e) {
    const d = new Date(e.timed ? e.date : e.date + "T12:00:00Z");
    const day = e.date.length >= 10 ? d.getUTCDate() : "";
    if (!e.timed) return { day, sub: e.date.length >= 10 ? DAY[d.getUTCDay()] : MONTH[e.m].slice(0, 3), title: "" };
    const local = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    return { day: d.getDate(), sub: `${DAY[d.getDay()]} ${local}`, title: `${d.toISOString().slice(0, 16).replace("T", " ")} UTC` };
  }

  function card(e) {
    const s = SOURCES[e.kind] || { label: e.kind, icon: "•" };
    const w = when(e);
    const ext = e.link && /^https?:/.test(e.link);
    const title = e.link ? `<a href="${esc(e.link)}"${ext ? ' target="_blank" rel="noopener"' : ""}>${esc(e.title)}</a>` : esc(e.title);
    const posts = [e, ...(e.also || [])];
    const pic = (p, src) => (src = GK.url(src), `<a href="${esc(src)}" target="_blank" rel="noopener"${e.also?.length ? ` data-src="${SOURCES[p.kind].label}"` : ""}><img src="${esc(src)}" alt="" loading="lazy"></a>`);
    const imgs = posts.flatMap((p) => (p.images || []).map((src) => pic(p, src))).join("");
    const others = [...(e.also || []), ...(e.extra || [])];
    const also = others.length ? `<p class="tl-also">Also posted on ${others.map((o) => `<a class="src-${o.kind}" href="${esc(o.link)}" target="_blank" rel="noopener">${SOURCES[o.kind].icon} ${SOURCES[o.kind].label}</a>`).join(" · ")}</p>` : "";
    const text = e.text && e.text !== e.title ? `<p class="tl-text">${esc(e.text)}</p>` : "";
    return `<li class="tl-item src-${e.kind}">
      <div class="tl-when"${w.title ? ` title="${w.title}"` : ""}><b>${w.day}</b><span>${w.sub}</span></div>
      <div class="tl-dot" aria-hidden="true">${s.icon}</div>
      <article class="tl-card"><p class="tl-src">${esc(e.who || s.label)}${e.type ? ` <span class="tl-type">${esc(e.type)}</span>` : ""}</p><h3>${title}</h3>${e.detail ? `<p class="tl-detail">${esc(e.detail)}</p>` : ""}${text}${imgs ? `<div class="tl-imgs">${imgs}</div>` : ""}${also}</article>
    </li>`;
  }

  function render() {
    const { year, season } = current();
    const S = SEASONS.find((s) => s.key === season);
    // years, with a bar for how busy each was
    const per = new Map(years.map((y) => [y, events.filter((e) => e.year === y).length]));
    const top = Math.max(...per.values());
    $("tl_years").innerHTML = years.map((y) => `<a href="#${y}" class="tl-year${y === year ? " is-on" : ""}"><i style="height:${Math.max(6, Math.round((per.get(y) / top) * 40))}px"></i>${y}</a>`).join("");
    $("tl_seasons").innerHTML = SEASONS.map((s) => {
      const n = inSeason(year, s.key).length;
      return `<a href="#${year}/${s.key}" class="tl-season s-${s.key}${s.key === season ? " is-on" : ""}${n ? "" : " is-empty"}"><span class="tl-sicon">${s.icon}</span><b>${s.name}</b><small>${s.range}</small><em>${n} event${n === 1 ? "" : "s"}</em></a>`;
    }).join("");

    const all = inSeason(year, season);
    const count = (k) => all.filter((e) => e.kind === k).length;
    const kinds = Object.keys(SOURCES).filter((k) => count(k));
    const clients = all.filter((e) => e.kind === "release").map((e) => e.title.replace("Client ", ""));
    $("tl_head").className = `tl-head box s-${season}`;
    $("tl_head").innerHTML = `<p class="tl-kicker">${S.icon} ${S.range}${season === "winter" ? ` (${year - 1}–${year})` : ""}</p><h2>${S.name} ${year}</h2>
      <p>${all.length} event${all.length === 1 ? "" : "s"}${clients.length ? ` · clients ${clients[0]}${clients.length > 1 ? ` to ${clients.at(-1)}` : ""}` : ""}</p>`;
    // Instagram posts are sorted by type (WOTD, OOTW, quizzes…); each type can be switched off on its own
    const types = {};
    for (const e of all) if (e.type) types[e.type] = (types[e.type] || 0) + 1;
    const typeChips = hidden.has("instagram") ? "" : Object.entries(types).sort((a, b) => b[1] - a[1]).map(([t, n]) => `<button type="button" class="tl-chip tl-sub src-instagram" aria-pressed="${!hidden.has("ig:" + t)}" data-k="ig:${esc(t)}">${esc(t)} <small>${n}</small></button>`).join("");
    $("tl_chips").innerHTML = kinds.map((k) => `<button type="button" class="tl-chip src-${k}" aria-pressed="${!hidden.has(k)}" data-k="${k}">${SOURCES[k].icon} ${SOURCES[k].label} <small>${count(k)}</small></button>`).join("") + (typeChips ? `<div class="tl-subchips" role="group" aria-label="Instagram post types">◎ ${typeChips}</div>` : "");

    for (const e of all) { delete e.also; delete e.joined; }
    const shown = bundle(all.filter((e) => !hidden.has(e.kind) && !(e.type && hidden.has("ig:" + e.type))));
    let html = "", lastM = -1;
    for (const e of shown) {
      // each month is its own section, so its heading stays at the top of the screen while its days scroll by
      if (e.m !== lastM) { if (lastM >= 0) html += "</ol></section>"; html += `<section class="tl-msec"><h3 class="tl-month">${MONTH[e.m]} ${e.m === 11 ? year - 1 : year}</h3><ol class="tl-list">`; lastM = e.m; }
      html += card(e);
    }
    if (lastM >= 0) html += "</ol></section>";
    $("tl_feed").innerHTML = html || `<p class="status">${all.length ? "Everything this season is switched off above." : "Nothing recorded for this season yet."}</p>`;

    // previous and next season that have events
    const order = years.flatMap((y) => SEASONS.map((s) => ({ y, s })));
    const i = order.findIndex((o) => o.y === year && o.s.key === season);
    const near = (step) => { for (let j = i + step; j >= 0 && j < order.length; j += step) if (inSeason(order[j].y, order[j].s.key).length) return order[j]; };
    const prev = near(-1), next = near(1);
    $("tl_pager").innerHTML = (prev ? `<a href="#${prev.y}/${prev.s.key}">← ${prev.s.name} ${prev.y}</a>` : "<span></span>") + (next ? `<a href="#${next.y}/${next.s.key}">${next.s.name} ${next.y} →</a>` : "<span></span>");
  }

  $("tl_chips").addEventListener("click", (e) => {
    const b = e.target.closest("[data-k]"); if (!b) return;
    hidden.has(b.dataset.k) ? hidden.delete(b.dataset.k) : hidden.add(b.dataset.k);
    localStorage.setItem("timelineHidden", JSON.stringify([...hidden]));
    render();
  });
  window.addEventListener("hashchange", () => { render(); $("tl_seasons").scrollIntoView({ block: "nearest" }); });
  render();
})();
