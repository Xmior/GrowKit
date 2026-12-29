// Growtopia Timeline: pick a year, then a season; that season's events in a dated feed.
// Data: assets/data/timeline.json (tools/build-timeline.py). Address: timeline.html#2017/spring
// Search: timeline.html#q=comet&from=2016-05&to=2017-03 (any of the three; months of either end count)
(async () => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const SOURCES = {
    milestone: { label: "Milestone", icon: "★" },
    release: { label: "Client release", icon: "⬇" },
    calendar: { label: "Calendar of Activities", icon: "📅" },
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
  // Holiday events with their own emoji (assets/img/events/), shown wherever a title names the event
  const HOLIDAYS = [
    { icon: "anniversary", name: "Anniversary Week", re: /\banniversary\b/i },
    { icon: "lunar-new-year", name: "Lunar New Year", re: /\b(lunar|chinese) new year\b/i },
    { icon: "valentines", name: "Valentine's Week", re: /\bvalentine/i },
    { icon: "easter", name: "Easter Week", re: /\beaster\b/i },
    { icon: "cinco-de-mayo", name: "Cinco de Mayo", re: /\bcinco\b/i },
    { icon: "pineapple-party", name: "Super Pineapple Party", re: /\bpineapple party\b/i },
    { icon: "beach-party", name: "Beach Party", re: /\bbeach ?party(?!game)/i },
    { icon: "harvest-festival", name: "Harvest Festival", re: /\bharvest ?fest/i },
    { icon: "player-appreciation-week", name: "Player Appreciation Week", re: /\bplayer appreciation\b|\bPAW\b|\bP\.A\.W\b/i },
  ];
  const holidaysOf = (e) => ["wotd", "votw"].includes(e.kind) ? [] : HOLIDAYS.filter((h) => h.re.test(e.title || ""));
  const holidayIcon = (h) => `<img class="tl-holiday" src="assets/img/events/${h.icon}.png" alt="" title="${esc(h.name)}">`;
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
  const words = (e) => e.words ||= new Set(((e.title || "") + " " + (e.text || "")).toLowerCase().match(/[a-z0-9']{5,}/g)?.filter((w) => !STOP.has(w)) || []);
  function bundle(list) {
    const out = [];
    for (const e of list) { delete e.also; delete e.joined; }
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

  // "This day was Surgery Day": the monthly events, worded for past, present and future
  const TODAY = new Date().toLocaleDateString("en-CA");
  const dayName = (iso) => `${Number(iso.slice(8, 10))} ${MONTH[Number(iso.slice(5, 7)) - 1]}`;
  function calendarTitle(e) {
    const end = e.until || e.date;
    if (e.title === "Locke") return ["This day ", e.date < TODAY ? " came to visit" : e.date > TODAY ? " will come to visit" : " is visiting"];
    if (!e.until) return [e.date < TODAY ? "This day was " : e.date > TODAY ? "This day will be " : "Today is ", ""];
    return ["", ` ${end < TODAY ? "ran" : e.date > TODAY ? "will run" : "runs"} from this day to ${dayName(end)}`];
  }

  // Search words: every one has to appear somewhere in the event; "quoted words" are matched together
  const plain = (s) => String(s ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[‘’]/g, "'").toLowerCase();
  const terms = (q) => [...plain(q).replace(/[“”]/g, '"').matchAll(/"([^"]+)"?|([^\s"]+)/g)].map((m) => (m[1] || m[2]).trim()).filter(Boolean);
  const hay = (e) => e.hay ||= plain([e.title, e.text, e.detail, e.who, e.type, SOURCES[e.kind]?.label].join("\n"));
  let marks = null; // the words to highlight, while searching
  const mark = (s) => marks ? String(s ?? "").split(marks).map((p, i) => i % 2 ? `<mark>${esc(p)}</mark>` : esc(p)).join("") : esc(s);

  function card(e) {
    const s = SOURCES[e.kind] || { label: e.kind, icon: "•" };
    const w = when(e);
    const ext = e.link && /^https?:/.test(e.link);
    const title = e.link ? `<a href="${esc(e.link)}"${ext ? ' target="_blank" rel="noopener"' : ""}>${mark(e.title)}</a>` : mark(e.title);
    const [pre, post] = e.kind === "calendar" ? calendarTitle(e) : ["", ""];
    const posts = [e, ...(e.also || [])];
    const pic = (p, src) => (src = GK.url(src), `<a href="${esc(src)}" target="_blank" rel="noopener"${e.also?.length ? ` data-src="${SOURCES[p.kind].label}"` : ""}><img src="${esc(src)}" alt="" loading="lazy"></a>`);
    const imgs = posts.flatMap((p) => (p.images || []).map((src) => pic(p, src))).join("");
    const others = [...(e.also || []), ...(e.extra || [])];
    const also = others.length ? `<p class="tl-also">${e.kind === "calendar" ? "Calendar posted on" : "Also posted on"} ${others.map((o) => `<a class="src-${o.kind}" href="${esc(o.link)}" target="_blank" rel="noopener">${SOURCES[o.kind].icon} ${SOURCES[o.kind].label}</a>`).join(" · ")}</p>` : "";
    const text = e.text && e.text !== e.title ? `<p class="tl-text">${mark(e.text)}</p>` : "";
    return `<li class="tl-item src-${e.kind}">
      <div class="tl-when"${w.title ? ` title="${w.title}"` : ""}><b>${w.day}</b><span>${w.sub}</span></div>
      <div class="tl-dot" aria-hidden="true">${s.icon}</div>
      <article class="tl-card"><p class="tl-src">${esc(e.who || s.label)}${e.type ? ` <span class="tl-type">${esc(e.type)}</span>` : ""}</p><h3>${holidaysOf(e).map(holidayIcon).join("")}${pre}${title}${post}</h3>${e.detail ? `<p class="tl-detail">${mark(e.detail)}</p>` : ""}${text}${imgs ? `<div class="tl-imgs">${imgs}</div>` : ""}${also}</article>
    </li>`;
  }

  // The events as months of cards
  function feed(list) {
    let html = "", last = "";
    for (const e of list) {
      // each month is its own section, so its heading stays at the top of the screen while its days scroll by
      const month = e.date.slice(0, 7);
      if (month !== last) { if (last) html += "</ol></section>"; html += `<section class="tl-msec"><h3 class="tl-month">${MONTH[e.m]} ${month.slice(0, 4)}</h3><ol class="tl-list">`; last = month; }
      html += card(e);
    }
    return html + (last ? "</ol></section>" : "");
  }

  function chips(all) {
    const count = (k) => all.filter((e) => e.kind === k).length;
    const kinds = Object.keys(SOURCES).filter((k) => count(k));
    // Instagram posts are sorted by type (WOTD, OOTW, quizzes…); each type can be switched off on its own
    const types = {};
    for (const e of all) if (e.type) types[e.type] = (types[e.type] || 0) + 1;
    const typeChips = hidden.has("instagram") ? "" : Object.entries(types).sort((a, b) => b[1] - a[1]).map(([t, n]) => `<button type="button" class="tl-chip tl-sub src-instagram" aria-pressed="${!hidden.has("ig:" + t)}" data-k="ig:${esc(t)}">${esc(t)} <small>${n}</small></button>`).join("");
    $("tl_chips").innerHTML = kinds.map((k) => `<button type="button" class="tl-chip src-${k}" aria-pressed="${!hidden.has(k)}" data-k="${k}">${SOURCES[k].icon} ${SOURCES[k].label} <small>${count(k)}</small></button>`).join("") + (typeChips ? `<div class="tl-subchips" role="group" aria-label="Instagram post types">◎ ${typeChips}</div>` : "");
  }
  const visible = (e) => !hidden.has(e.kind) && !(e.type && hidden.has("ig:" + e.type));

  // ---- Search ----
  const PAGE = 150;
  let shownCount = PAGE;
  function searching() {
    const h = location.hash.slice(1);
    if (!/^(q|from|to|order)=/.test(h)) return null;
    const p = new URLSearchParams(h), ym = (v) => /^\d{4}-\d\d$/.test(v || "") ? v : "";
    return { q: p.get("q") || "", from: ym(p.get("from")), to: ym(p.get("to")), order: p.get("order") === "old" ? "old" : "new" };
  }
  const monthLabel = (ym) => `${MONTH[Number(ym.slice(5)) - 1]} ${ym.slice(0, 4)}`;

  function renderSearch(s) {
    const need = terms(s.q);
    let [from, to] = [s.from, s.to];
    if (from && to && from > to) [from, to] = [to, from];
    const all = events.filter((e) => (!from || e.date.slice(0, 7) >= from) && (!to || (e.until || e.date).slice(0, 7) <= to || e.date.slice(0, 7) <= to) && need.every((t) => hay(e).includes(t)));
    const list = all.filter(visible);
    if (s.order === "new") list.reverse();
    // whole days only, so the same post on two networks still meets on one card
    let end = Math.min(shownCount, list.length);
    while (end < list.length && list[end].date.slice(0, 10) === list[end - 1].date.slice(0, 10)) end++;
    marks = need.length ? new RegExp(`(${need.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/'/g, "['’‘]")).join("|")})`, "i") : null;
    const range = from && to ? (from === to ? `in ${monthLabel(from)}` : `from ${monthLabel(from)} to ${monthLabel(to)}`) : from ? `since ${monthLabel(from)}` : to ? `up to ${monthLabel(to)}` : "";
    $("tl_head").className = "tl-head box is-search";
    $("tl_head").innerHTML = `<p class="tl-kicker">Search</p><h2>${s.q.trim() ? `“${esc(s.q.trim())}”` : "All events"}</h2><p>${all.length.toLocaleString("en-US")} event${all.length === 1 ? "" : "s"} ${range}${all.length !== list.length ? ` · ${list.length.toLocaleString("en-US")} shown, the rest are switched off below` : ""}</p>`;
    chips(all);
    $("tl_feed").innerHTML = feed(bundle(list.slice(0, end))) || `<p class="status">${all.length ? "Everything found is switched off above." : "Nothing found. Try fewer words or a wider range."}</p>`;
    marks = null;
    $("tl_pager").innerHTML = end < list.length ? `<button type="button" id="tl_more">Show more (${(list.length - end).toLocaleString("en-US")} left)</button>` : "";
  }

  // the form writes the address, the address draws the page
  const form = { q: $("tl_q"), fm: $("tl_fm"), fy: $("tl_fy"), tm: $("tl_tm"), ty: $("tl_ty"), order: $("tl_order") };
  const calYears = [...new Set(events.map((e) => e.date.slice(0, 4)))].sort();
  for (const [m, y, any] of [[form.fm, form.fy, "Start"], [form.tm, form.ty, "End"]]) {
    m.innerHTML = MONTH.map((n, i) => `<option value="${String(i + 1).padStart(2, "0")}">${n}</option>`).join("");
    y.innerHTML = `<option value="">${any}</option>` + calYears.map((n) => `<option>${n}</option>`).join("");
  }
  form.tm.value = "12";
  let season0 = ""; // the season to go back to when the search is cleared
  function fillForm(s) {
    if (document.activeElement !== form.q) form.q.value = s?.q || "";
    [form.fy.value, form.fm.value] = s?.from ? s.from.split("-") : ["", s ? form.fm.value : "01"];
    [form.ty.value, form.tm.value] = s?.to ? s.to.split("-") : ["", s ? form.tm.value : "12"];
    form.order.value = s?.order || "new";
    form.fm.disabled = !form.fy.value; form.tm.disabled = !form.ty.value; // a month needs its year
    $("tl_clear").hidden = !s;
  }
  function submit() {
    const p = new URLSearchParams();
    if (form.q.value.trim()) p.set("q", form.q.value.trim());
    if (form.fy.value) p.set("from", `${form.fy.value}-${form.fm.value}`);
    if (form.ty.value) p.set("to", `${form.ty.value}-${form.tm.value}`);
    const on = p.size > 0;
    if (on && form.order.value === "old") p.set("order", "old");
    if (on && !searching()) season0 = location.hash;
    history[on === !!searching() ? "replaceState" : "pushState"](null, "", on ? `#${p}` : season0 || location.pathname);
    shownCount = PAGE;
    render();
  }
  let typing;
  form.q.addEventListener("input", () => { clearTimeout(typing); typing = setTimeout(submit, 250); });
  $("tl_search").addEventListener("change", (e) => { if (e.target !== form.q) submit(); });
  $("tl_search").addEventListener("submit", (e) => { e.preventDefault(); clearTimeout(typing); submit(); });
  $("tl_clear").addEventListener("click", () => { form.q.value = form.fy.value = form.ty.value = ""; submit(); form.q.focus(); });
  $("tl_pager").addEventListener("click", (e) => { if (e.target.id === "tl_more") { shownCount += PAGE; render(); } });

  function render() {
    const search = searching();
    fillForm(search);
    $("tl_years").hidden = $("tl_seasons").hidden = !!search;
    if (search) return renderSearch(search);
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
    const clients = all.filter((e) => e.kind === "release" && e.title.startsWith("Client ")).map((e) => e.title.replace("Client ", ""));
    // the season's holidays: official or wiki news has to name one, so a stray mention elsewhere doesn't count
    const named = new Set(all.filter((e) => ["wiki", "announcement", "changelog", "facebook", "x"].includes(e.kind)).flatMap(holidaysOf));
    const festive = HOLIDAYS.filter((h) => named.has(h));
    $("tl_head").className = `tl-head box s-${season}`;
    $("tl_head").innerHTML = `<p class="tl-kicker">${S.icon} ${S.range}${season === "winter" ? ` (${year - 1}–${year})` : ""}</p><h2>${S.name} ${year}</h2>
      <p>${all.length} event${all.length === 1 ? "" : "s"}${clients.length ? ` · clients ${clients[0]}${clients.length > 1 ? ` to ${clients.at(-1)}` : ""}` : ""}</p>
      ${festive.length ? `<p class="tl-festive">${festive.map((h) => `<span>${holidayIcon(h)}${esc(h.name)}</span>`).join("")}</p>` : ""}`;
    chips(all);
    $("tl_feed").innerHTML = feed(bundle(all.filter(visible))) || `<p class="status">${all.length ? "Everything this season is switched off above." : "Nothing recorded for this season yet."}</p>`;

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
  window.addEventListener("hashchange", () => { shownCount = PAGE; render(); if (!searching()) $("tl_seasons").scrollIntoView({ block: "nearest" }); });
  render();
})();
