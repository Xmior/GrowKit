// Staff History page: one card per staff member, a Growtopian wearing their own items, from
// assets/data/docs/staff.json (tools/build-staff.py). A card opens to the details and sources.
// The avatar is drawn like the world viewer's mannequins (world-walk.js): the client's recorded idle frame
// (assets/data/docs/walk-avatar.json, tools/build-walk-avatar.py) with each worn item's draws from its own texture.
(async () => {
  const root = document.documentElement.dataset.root;
  const [staffRes, itemsRes, bodyRes] = await Promise.all([
    fetch(root + "assets/data/docs/staff.json"), fetch(root + "assets/data/items.json"), fetch(root + "assets/data/docs/walk-avatar.json")]);
  if (!staffRes.ok) return;
  const data = await staffRes.json();
  const rows = new Map(), byId = new Map();
  if (itemsRes.ok) {
    for (const row of (await itemsRes.json()).items) {
      rows.set(row[0], row);
      const [item_id, name, texture, texture_x, texture_y, spread_type, action_type, clothing_type, seed_base, seed_overlay, c1, c2, item_kind, item_category] = row;
      byId.set(item_id, { item_id, name, texture, texture_x, texture_y, spread_type, action_type, clothing_type, seed_base, seed_overlay, item_kind, item_category,
        seed_color: { r: c1[0], g: c1[1], b: c1[2] }, seed_overlay_color: { r: c2[0], g: c2[1], b: c2[2] } });
    }
    ItemIcons.setLookup((id) => byId.get(id));
  }

  // ---- the avatar (copied from world-walk.js: drawPart, frameDraws, the mannequin's placement) ----
  const TEX = root + "assets/docs/pve/avatar/";
  const TILE = 32, BOX_H = 30;
  const SKIN = 0x96ace1ff;
  const rgba = (c) => [(c >>> 8) & 255, (c >>> 16) & 255, (c >>> 24) & 255, c & 255];
  const ALIGN = [[0, 0], [0.5, 0.5], [0.5, 1], [1, 0], [0, 1], [0.5, 0], [0, 0.5], [1, 1], [1, 0.5]];
  const loadImg = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
  let rec = null, tex = [];
  if (bodyRes.ok) {
    rec = await bodyRes.json();
    rec.slots ||= {};
    tex = await Promise.all(rec.tex.map(async (t) => ({ ...t, img: await loadImg(TEX + t.name + ".png") })));
  }
  const sheets = new Map();
  const sheet = (texture) => {
    if (!sheets.has(texture)) sheets.set(texture, loadImg(root + "assets/game/" + texture.replace(/\.rttex$/i, ".png")));
    return sheets.get(texture);
  };
  const tintCache = new Map();
  function drawPart(ctx, d, ox, oy, skin = SKIN) {
    const t = typeof d[0] === "object" ? d[0] : tex[d[0]]; if (!t || !t.img) return;
    const [r, g, b, a] = rgba(d[8] === rec.skinMark ? skin : d[8] >>> 0);
    if (!a) return;
    const w = t.cw * d[5], h = t.ch * d[6];
    const [ax, ay] = ALIGN[d[7]] || [0, 0];
    const x = Math.trunc(d[3] + ox), y = Math.trunc(d[4] + oy);
    let src = t.img, sx = d[1] * t.cw, sy = d[2] * t.ch;
    if (r !== 255 || g !== 255 || b !== 255) {
      let byImg = tintCache.get(t.img); if (!byImg) tintCache.set(t.img, (byImg = new Map()));
      const key = `${sx},${sy},${t.cw},${t.ch},${r},${g},${b}`;
      let c = byImg.get(key);
      if (!c) {
        c = document.createElement("canvas"); c.width = t.cw; c.height = t.ch; const cg = c.getContext("2d");
        cg.drawImage(t.img, sx, sy, t.cw, t.ch, 0, 0, t.cw, t.ch);
        cg.globalCompositeOperation = "multiply"; cg.fillStyle = `rgb(${r},${g},${b})`; cg.fillRect(0, 0, t.cw, t.ch);
        cg.globalCompositeOperation = "destination-in"; cg.drawImage(t.img, sx, sy, t.cw, t.ch, 0, 0, t.cw, t.ch);
        byImg.set(key, c);
      }
      src = c; sx = 0; sy = 0;
    }
    ctx.save();
    ctx.globalCompositeOperation = d[13] === 1 ? "lighter" : "source-over";
    ctx.globalAlpha = a / 255;
    const px = x + d[10], py = y + d[11];
    ctx.translate(px, py); ctx.rotate((d[9] * Math.PI) / 180); ctx.translate(-px, -py);
    let dx = x - ax * w, dy = y - ay * h;
    if (d[12] & 1) { ctx.translate(dx + w, 0); ctx.scale(-1, 1); dx = 0; }
    if (d[12] & 2) { ctx.translate(0, dy + h); ctx.scale(1, -1); dy = 0; }
    ctx.drawImage(src, sx, sy, t.cw, t.ch, dx, dy, w, h);
    ctx.restore();
  }
  async function frameDraws(n, wear) {
    const base = rec.frames[n], hide = new Set(), before = new Map();
    for (const slot of [6, 1, 2, 3, 8, 4, 7, 0, 5]) {
      const id = wear[slot], sl = rec.slots[slot], r = id && rows.get(id); if (!sl || !r) continue;
      const f = sl.frames[n]; if (!f) continue;
      f[0].forEach((i) => hide.add(i));
      const img = await sheet(r[2]);
      for (const [at, d] of f[1]) {
        let draw = d;
        if (d[0] === -1) { if (!img) continue; draw = [{ img, cw: sl.cw, ch: sl.ch }, d[1] + r[3], d[2] + r[4] * (sl.cyMul || 1), ...d.slice(3)]; }
        if (!before.has(at)) before.set(at, []);
        before.get(at).push(draw);
      }
    }
    const out = [];
    for (let i = 0; i <= base.length; i++) {
      if (before.has(i)) out.push(...before.get(i));
      if (i < base.length && !hide.has(i)) out.push(base[i]);
    }
    return out;
  }
  // The staff member's items that are clothes, one per slot (clothing_type 0 hat ... 8 chest)
  const outfit = (s) => {
    const wear = {};
    for (const it of [...s.items, ...(s.outfit ? s.outfit.wear : [])]) {
      const r = rows.get(it.id);
      if (r && r[6] === 20 && !(r[7] in wear)) wear[r[7]] = r[0];
    }
    return wear;
  };
  async function drawAvatar(canvas, s) {
    if (!rec) return;
    // drawn at 1:1 on a 128 px stage, then the 80 px around the avatar shown at 2x
    const stage = document.createElement("canvas"); stage.width = stage.height = 128;
    const sg = stage.getContext("2d"); sg.imageSmoothingEnabled = false;
    const n = rec.clips.idle_right[0];
    const ox = 1.5 * TILE + Math.round((TILE - 25) / 2), oy = 2.5 * TILE + TILE - BOX_H - TILE;
    for (const d of await frameDraws(n, outfit(s))) drawPart(sg, d, ox, oy);
    const ctx = canvas.getContext("2d"); ctx.imageSmoothingEnabled = false;
    ctx.drawImage(stage, 24, 22, 80, 80, 0, 0, canvas.width, canvas.height);
  }

  // ---- the page: everyone in the order they joined. People announced together are one batch. ----
  const ROLE = { original: "Developer", community: "Community Team", dev: "Developer", mods: "Moderator", guardians: "Guardian",
    "ex-team": "Ubisoft team", "ex-mods": "Moderator", "ex-guardians": "Guardian" };
  const TEAM = { community: "ubisoft", dev: "ubisoft", "ex-team": "ubisoft", original: "original",
    mods: "community", guardians: "community", "ex-mods": "community", "ex-guardians": "community" };
  const TEAM_NAME = { ubisoft: "Ubisoft team", community: "Community", original: "Developers" };
  const staff = data.staff;
  const byName = new Map(staff.map((s) => [s.name, s]));
  const $ = (id) => document.getElementById(id);
  $("staff_n_current").textContent = staff.filter((s) => s.current).length;
  $("staff_n_former").textContent = staff.filter((s) => !s.current).length;
  $("staff_n_batches").textContent = (data.batches || []).length;

  const el = (tag, attrs = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v);
    e.append(...kids.filter((k) => k != null && k !== ""));
    return e;
  };
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const fmt = (d) => d ? `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}` : "?";
  const fmtShort = (d) => d ? `${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}` : "?";
  // a date we only know roughly is shown as a month with "~"
  const when = (d, approx) => approx ? `~${fmtShort(d)}` : fmt(d);
  const whenShort = (d, approx) => (approx ? "~" : "") + fmtShort(d);
  const link = (l) => l && (l.src === "forum" && l.key ? `${root}forums/#${l.key}` : l.url);
  const SRC_NAME = { forum: "forum", discord: "Discord", instagram: "Instagram", x: "X" };

  function span(s) {
    if (!s.start) return "";
    const end = s.end ? new Date(s.end) : new Date();
    const months = Math.max(0, Math.round((end - new Date(s.start)) / 2629746000));
    if (months < 1) return "under a month";
    if (months < 12) return `${months} month${months > 1 ? "s" : ""}`;
    const y = Math.floor(months / 12), m = months % 12;
    return `${y} year${y > 1 ? "s" : ""}${m ? ` ${m} mo` : ""}`;
  }

  // rank colour: what the name looks like in game (@ purple for mods, green guardians, orange devs, blue Ubisoft)
  const rankOf = (s) => {
    const r = (s.role || ROLE[s.group] || "").toLowerCase();
    if (s.group === "original") return "dev";
    if (r.includes("guardian")) return "guardian";
    if (r.includes("mod") && !r.includes("community mod")) return "mod";
    if (TEAM[s.group] === "ubisoft") return "ubi";
    return "mod";
  };
  const aliases = (s) => (s.aliases || []).filter((a) => a.toLowerCase() !== s.name.toLowerCase());
  const days = (s) => s.start ? ((s.end ? new Date(s.end) : new Date()) - new Date(s.start)) / 864e5 : 0;

  function details(s) {
    const box = el("div", { class: "sd-body" });
    const facts = el("dl", { class: "sd-facts" });
    const add = (k, ...v) => facts.append(el("dt", {}, k), el("dd", {}, ...v));
    const sl = link(s.startLink), el2 = link(s.endLink);
    add("Joined", when(s.start, s.startApprox), sl ? el("a", { href: sl, class: "sd-src" }, `announcement on the ${SRC_NAME[s.startLink.src] || "forum"}`) : "");
    if (!s.current && s.end) add("Left", when(s.end, s.endApprox),
      el2 ? el("a", { href: el2, class: "sd-src" }, `farewell on the ${SRC_NAME[s.endLink.src]}`) : s.endSrc === "ubisoft" ? el("span", { class: "sd-src" }, "sold the game to Ubisoft") : "",
      s.leftWhy ? el("span", { class: "sd-src" }, s.leftWhy) : "");
    add(s.current ? "On staff for" : "Stayed", s.current ? `${span(s)} so far` : span(s) || "?");
    if (aliases(s).length) add("Also known as", aliases(s).join(", "));
    box.append(facts);
    if (s.steps && s.steps.length > 1) {
      const ol = el("ol", { class: "sd-steps" });
      for (const st of s.steps) ol.append(el("li", {}, el("b", {}, st.role || "Joined"), " ", el("span", {}, fmt(st.date))));
      box.append(el("h4", {}, "Ranks"), ol);
    }
    const worn = [...s.items, ...(s.outfit ? s.outfit.wear : [])].filter((v, i, a) => a.findIndex((w) => (w.id ?? w.name) === (v.id ?? v.name)) === i);
    if (worn.length) {
      const list = el("div", { class: "sd-items" });
      for (const it of worn) {
        const item = byId.get(it.id);
        const chip = el("span", { class: "sd-item", title: item ? `Item ${it.id}` : "not in items.dat" });
        if (item) { const c = el("canvas", { width: 32, height: 32 }); chip.append(c); ItemIcons.draw(c, item); }
        chip.append(el("span", {}, item ? item.name : it.name));
        list.append(chip);
      }
      box.append(el("h4", {}, "Their items"), list);
    }
    if (s.links && s.links.length) {
      box.append(el("h4", {}, "Often mentioned with"), el("p", { class: "sd-links" },
        ...s.links.slice(0, 6).map((l) => byName.has(l.name) ? el("button", { type: "button", class: "sd-chip rank-" + rankOf(byName.get(l.name)), "data-open": l.name }, l.name) : el("span", { class: "sd-chip" }, l.name))));
    }
    return box;
  }

  // ---- one card per person; clicking opens the big card ----
  function card(s) {
    const rk = rankOf(s);
    const b = el("button", { type: "button", class: `sc rank-${rk}${s.current ? " is-now" : ""}`, id: "staff-" + s.name.toLowerCase(),
      "data-names": [s.name, ...(s.aliases || [])].join(" ").toLowerCase(), "data-team": TEAM[s.group], "data-now": s.current ? "1" : "0" });
    const canvas = el("canvas", { width: 160, height: 160, class: "sc-avatar", "aria-hidden": "true" });
    const range = `${whenShort(s.start, s.startApprox)} – ${s.current ? "now" : whenShort(s.end, s.endApprox)}`;
    b.append(el("span", { class: "sc-stage" }, canvas),
      el("span", { class: "sc-name" }, (s.current || s.group === "original" ? "@" : "") + s.name),
      el("span", { class: "sc-role" }, s.role || ROLE[s.group]),
      el("span", { class: "sc-when" }, range),
      el("span", { class: "sc-span" }, s.current ? `${span(s)} so far` : span(s)));
    b.addEventListener("click", () => openCard(s));
    drawAvatar(canvas, s);
    return b;
  }

  // big card in a dialog
  const dlg = el("dialog", { class: "sd" });
  document.body.append(dlg);
  dlg.addEventListener("click", (e) => {
    if (e.target === dlg || e.target.closest(".sd-close")) dlg.close();
    const o = e.target.closest("[data-open]"); if (o && byName.has(o.dataset.open)) openCard(byName.get(o.dataset.open));
  });
  dlg.addEventListener("close", () => { if (location.hash.startsWith("#staff-")) history.replaceState(null, "", location.pathname); });
  function openCard(s) {
    const rk = rankOf(s);
    const canvas = el("canvas", { width: 200, height: 200, class: "sd-avatar", "aria-hidden": "true" });
    dlg.className = "sd rank-" + rk;
    dlg.replaceChildren(el("div", { class: "sd-card" },
      el("button", { type: "button", class: "sd-close", "aria-label": "Close" }, "×"),
      el("div", { class: "sd-head" }, el("div", { class: "sd-stage" }, canvas),
        el("div", {}, el("h3", { class: "sd-name" }, (s.current || s.group === "original" ? "@" : "") + s.name),
          el("p", { class: "sd-role" }, s.role || ROLE[s.group], s.current ? el("span", { class: "sd-now" }, "on staff") : ""),
          el("p", { class: "sd-range" }, `${when(s.start, s.startApprox)} – ${s.current ? "now" : when(s.end, s.endApprox)}`))),
      details(s)));
    drawAvatar(canvas, s);
    history.replaceState(null, "", "#staff-" + s.name.toLowerCase());
    if (!dlg.open) dlg.showModal();
  }

  // Blocks in join order: an announced batch, or the people with no announcement in that year
  const blocks = [];
  for (const b of data.batches || []) blocks.push({ date: b.date, batch: b, people: b.members.map((n) => byName.get(n)).filter(Boolean) });
  const loose = new Map();
  for (const s of staff) {
    if (s.batch || !s.start) continue;
    const key = `${s.start.slice(0, 4)}-${TEAM[s.group]}`;
    if (!loose.has(key)) loose.set(key, { date: `${s.start.slice(0, 4)}-12-31`, year: s.start.slice(0, 4), team: TEAM[s.group], people: [] });
    loose.get(key).people.push(s);
  }
  blocks.push(...loose.values());
  blocks.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);

  // how long each person in a batch lasted, as bars on one scale
  function survival(people) {
    const max = Math.max(...people.map(days), 365);
    const wrap = el("div", { class: "sb" });
    for (const p of [...people].sort((a, b) => days(b) - days(a))) {
      const bar = el("button", { type: "button", class: `sb-row rank-${rankOf(p)}${p.current ? " is-now" : ""}`, title: `${p.name}: ${span(p) || "?"}`, "data-open": p.name },
        el("span", { class: "sb-name" }, p.name),
        el("span", { class: "sb-track" }, el("span", { class: "sb-fill", style: `--w:${(days(p) / max * 100).toFixed(1)}%` })),
        el("span", { class: "sb-len" }, p.current ? `${span(p)}+` : span(p) || "?"));
      wrap.append(bar);
    }
    return wrap;
  }

  const box = $("staff_timeline");
  box.replaceChildren();
  let year = null;
  for (const bl of blocks) {
    if (!bl.people.length) continue;
    const y = bl.date.slice(0, 4);
    if (y !== year) { year = y; box.append(el("h2", { id: "y" + y, class: "staff-year" }, y)); }
    const people = bl.people.sort((a, b) => (a.start < b.start ? -1 : 1));
    const still = people.filter((p) => p.current).length;
    const team = bl.batch ? bl.batch.team : bl.team;
    const title = bl.batch ? (/^https?:/.test(bl.batch.title) ? `Announced on the ${SRC_NAME[bl.batch.src]}` : bl.batch.title)
      : team === "original" ? "Made the game" : `Also joined in ${bl.year}`;
    const href = bl.batch && link(bl.batch);
    const head = el("header", { class: "bh" },
      el("span", { class: "bh-tag is-" + team }, TEAM_NAME[team]),
      el("span", { class: "bh-date" }, bl.batch ? fmt(bl.batch.date) : bl.year),
      href ? el("a", { class: "bh-title", href }, title) : el("span", { class: "bh-title" }, title),
      el("span", { class: "bh-sum" }, `${people.length} ${people.length > 1 ? "people" : "person"}${still ? ` · ${still} still on staff` : ""}${!bl.batch && team !== "original" ? " · no announcement found, dates are rough" : ""}`));
    const sec = el("section", { class: "batch is-" + team }, head, el("div", { class: "sc-grid" }, ...people.map(card)));
    if (people.length > 1) sec.append(el("details", { class: "sb-box" }, el("summary", {}, "Who lasted longest"), survival(people)));
    box.append(sec);
  }
  box.addEventListener("click", (e) => { const o = e.target.closest(".sb-row[data-open]"); if (o) openCard(byName.get(o.dataset.open)); });

  // filters
  let filter = "all";
  const apply = () => {
    const q = $("staff_find").value.trim().toLowerCase();
    for (const c of document.querySelectorAll(".sc")) c.hidden = (!!q && !c.dataset.names.includes(q)) ||
      (filter === "now" && c.dataset.now !== "1") || (filter === "former" && c.dataset.now === "1") ||
      ((filter === "community" || filter === "ubisoft") && c.dataset.team !== filter);
    for (const sec of document.querySelectorAll(".batch")) sec.hidden = !sec.querySelector(".sc:not([hidden])");
    for (const h of document.querySelectorAll(".staff-year")) {
      let n = h.nextElementSibling, any = false;
      while (n && !n.classList.contains("staff-year")) { if (!n.hidden) any = true; n = n.nextElementSibling; }
      h.hidden = !any;
    }
  };
  $("staff_find").addEventListener("input", apply);
  const chips = $("staff_filters");
  if (chips) chips.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    filter = b.dataset.f; for (const x of chips.children) x.setAttribute("aria-pressed", String(x === b)); apply();
  });
  if (location.hash.startsWith("#staff-")) { const s = staff.find((x) => "staff-" + x.name.toLowerCase() === location.hash.slice(1)); if (s) openCard(s); }
})();
