// items.dat Editor Guide, the simulators: every <div data-sim="N"> gets controls for version N's field, a picture or text of
// what the game does with the value, the bytes it becomes in the file, and a table of the values with what each one does.
// Data: assets/data/docs/items-sim.json (tools/build-items-sim.js). What a value does comes from the v5.43 client's code;
// the avatar is the client's own recording (walk-avatar.json), as on the staff page.
(() => {
  const boxes = [...document.querySelectorAll("[data-sim]")];
  if (!boxes.length) return;
  const root = document.documentElement.dataset.root;
  const el = (tag, attrs = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) if (v != null) k in e && k !== "list" ? (e[k] = v) : e.setAttribute(k, v);
    e.append(...kids.filter((k) => k != null));
    return e;
  };
  const json = async (f) => { const r = await fetch(root + f); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.json(); };
  const loadImg = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

  // ---- bytes, the way the file stores them ----
  const hex = (list) => [...list].map((b) => (b & 255).toString(16).toUpperCase().padStart(2, "0")).join(" ");
  const i32 = (n) => [n, n >> 8, n >> 16, n >> 24].map((b) => b & 255);
  const i16 = (n) => [n & 255, (n >> 8) & 255];
  const f32 = (n) => [...new Uint8Array(new Float32Array([n]).buffer)];
  const latin = (s) => [...s].map((c) => c.charCodeAt(0) & 255);
  const str = (s) => [...i16(s.length), ...latin(s)];
  const whole = (v, min, max) => Math.max(min, Math.min(max, Math.trunc(Number(v)) || 0));

  // ---- shared data ----
  let D, rows, E = {};
  const nameOf = (id) => rows.get(Number(id))?.[1] || `item ${id}`;
  const itemOf = (id) => {
    const r = rows.get(Number(id));
    return r && { item_id: r[0], name: r[1], texture: r[2], texture_x: r[3], texture_y: r[4], spread_type: r[5], action_type: r[6], clothing_type: r[7], seed_base: r[8], seed_overlay: r[9],
      seed_color: { r: r[10][0], g: r[10][1], b: r[10][2] }, seed_overlay_color: { r: r[11][0], g: r[11][1], b: r[11][2] }, item_kind: r[12], item_category: r[13], audio_volume: r[18], val2: r[19] };
  };
  const sheets = new Map();
  const sheet = (t) => { if (!sheets.has(t)) sheets.set(t, loadImg(root + "assets/game/" + t.replace(/\.rttex$/i, ".png"))); return sheets.get(t); };
  function icon(id) {
    const c = el("canvas", { className: "sim-icon", title: `${nameOf(id)} (ID ${id})` }), item = itemOf(id);
    if (item) ItemIcons.draw(c, item);
    return c;
  }
  function examples([n, ids] = [0, []]) {
    if (!n) return el("span", { className: "muted" }, "No item");
    return el("span", { className: "sim-uses" }, ...ids.slice(0, 3).map(icon), `${n.toLocaleString("en")} item${n === 1 ? "" : "s"}`);
  }
  const named = (id) => el("span", { className: "sim-uses" }, icon(id), nameOf(id));

  // ---- the avatar ----
  const TEX = root + "assets/docs/pve/avatar/", SKIN = 0x96ace1ff;
  const ALIGN = [[0, 0], [0.5, 0.5], [0.5, 1], [1, 0], [0, 1], [0.5, 0], [0, 0.5], [1, 1], [1, 0.5]];
  const HEAD = 1, FACE = 2, BODY = 4, FRONT_ARM = 8, BACK_ARM = 16, LEGS = 32, NECK = 20;
  let rec, tex;
  const tints = new Map();
  function drawPart(ctx, d, ox, oy) {
    const t = typeof d[0] === "object" ? d[0] : tex[d[0]];
    if (!t?.img) return;
    const c = d[8] === rec.skinMark ? SKIN : d[8] >>> 0, r = (c >>> 8) & 255, g = (c >>> 16) & 255, b = (c >>> 24) & 255, a = c & 255;
    if (!a) return;
    const [ax, ay] = ALIGN[d[7]] || [0, 0], w = t.cw * d[5], h = t.ch * d[6];
    let src = t.img, sx = d[1] * t.cw, sy = d[2] * t.ch;
    if (r + g + b !== 765) {
      const key = `${t.img.src},${sx},${sy},${r},${g},${b}`;
      if (tints.size > 600) tints.clear();
      if (!tints.has(key)) {
        const cut = el("canvas", { width: t.cw, height: t.ch }), cg = cut.getContext("2d");
        cg.drawImage(t.img, sx, sy, t.cw, t.ch, 0, 0, t.cw, t.ch);
        cg.globalCompositeOperation = "multiply"; cg.fillStyle = `rgb(${r},${g},${b})`; cg.fillRect(0, 0, t.cw, t.ch);
        cg.globalCompositeOperation = "destination-in"; cg.drawImage(t.img, sx, sy, t.cw, t.ch, 0, 0, t.cw, t.ch);
        tints.set(key, cut);
      }
      src = tints.get(key); sx = sy = 0;
    }
    const x = Math.trunc(d[3] + ox), y = Math.trunc(d[4] + oy), px = x + d[10], py = y + d[11];
    ctx.save();
    if (d[13] === 1) ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha *= a / 255;
    ctx.translate(px, py); ctx.rotate((d[9] * Math.PI) / 180); ctx.translate(-px, -py);
    let dx = x - ax * w, dy = y - ay * h;
    if (d[12] & 1) { ctx.translate(dx + w, 0); ctx.scale(-1, 1); dx = 0; }
    if (d[12] & 2) { ctx.translate(0, dy + h); ctx.scale(1, -1); dy = 0; }
    // "keep": only the head or the body of the one picture that holds both
    const [from, to] = d.keep || [0, t.ch], k = d[6];
    ctx.drawImage(src, sx, sy + from, t.cw, to - from, dx, dy + from * k, w, (to - from) * k);
    ctx.restore();
  }
  const rgbaInt = ([r, g, b], a = 255) => ((b << 24) | (g << 16) | (r << 8) | a) >>> 0;
  // clip, now: the recording's frame. wear: { slot, img, x, y, tint, dx, dy, glow, front } each; hide: eAvatarParts bits
  function drawAvatar(ctx, ox, oy, { clip = "idle_right", now = 0, wear = [], hide = 0, face = 0, arm1 = null, arm2 = null } = {}) {
    const [from, to] = rec.clips[clip], n = from + (Math.floor(now / 33) % (to - from));
    const base = rec.frames[n], gone = new Set(), before = new Map(), last = [];
    const heads = base.findIndex((d) => tex[d[0]].name === "player_head");
    const part = (d, i) => {
      const t = tex[d[0]].name;
      if (/arm|sleeve/.test(t)) return i < heads ? BACK_ARM : FRONT_ARM;
      if (t === "player_head") return HEAD | BODY;
      if (/face|eyes/.test(t)) return FACE;
      return /leg|feet/.test(t) ? LEGS : 0;
    };
    const slotPart = [HEAD, BODY, LEGS, LEGS, FACE, 0, 0, HEAD, 0];
    for (const w of wear) {
      const s = rec.slots[w.slot], f = s?.frames[n];
      if (!f || !w.img) continue;
      if (hide & slotPart[w.slot]) { continue; }
      f[0].forEach((i) => gone.add(i));
      let first = true;
      for (const [at, d] of f[1]) {
        const own = d[0] === -1, put = [];
        if (!own) put.push(d.slice());
        else {
          const t = { img: w.img, cw: w.cw || s.cw, ch: s.ch };
          const at2 = (img, x, y, tint, dx = 0, dy = 0) => { const q = [img, x + d[1], y + d[2] * (s.cyMul || 1), ...d.slice(3)]; q[3] += (w.dx || 0) + dx; q[4] += (w.dy || 0) + dy; q[8] = tint ?? q[8]; return q; };
          if (w.glow) for (let i = 0; i < 4; i++) { const r = (i * Math.PI) / 2, q = at2(t, w.x, w.y, 0x4040407f, Math.cos(r) - Math.sin(r), Math.cos(r) + Math.sin(r)); q[5] *= w.glow; q[6] *= w.glow; q[13] = 1; put.push(q); }
          put.push(at2(t, w.x, w.y, w.tint));
          if (w.second) put.push(at2({ ...t, img: w.second.img || w.img }, w.second.x, w.second.y, w.second.tint));
          if (w.twin) put.push(at2(t, w.x, w.y, w.tint, w.twin));
        }
        if (own && w.frontToo && first) last.push([{ img: w.img, cw: s.cw, ch: s.ch }, w.frontToo[0], w.frontToo[1], ...d.slice(3)]);
        first = false;
        if (w.noItem && own) continue;
        if (!before.has(at)) before.set(at, []);
        before.get(at).push(...put);
      }
    }
    for (let i = 0; i <= base.length; i++) {
      for (const d of before.get(i) || []) {
        // sleeves and body pictures of a worn shirt go with the part they cover
        const p = typeof d[0] === "number" ? part(d, i) : 0;
        if (p && p !== (HEAD | BODY) && hide & p) continue;
        drawPart(ctx, d, ox, oy);
      }
      if (i === base.length || gone.has(i)) continue;
      const d = base[i].slice(), p = part(d, i);
      if (p === (HEAD | BODY)) {
        if ((hide & p) === p) continue;
        if (hide & HEAD) d.keep = [NECK, 32]; else if (hide & BODY) d.keep = [0, NECK];
      } else if (hide & p) continue;
      if (p === FACE && face != null && clip.startsWith("punch") && d[1] === 4) { const big = d[2]; d[1] = face % 8; d[2] = big + Math.floor(face / 8); }
      if (p === BACK_ARM && arm1 != null) d[9] = arm1;
      if (p === FRONT_ARM && arm2 != null) d[9] = arm2;
      drawPart(ctx, d, ox, oy);
    }
    for (const d of last) drawPart(ctx, d, ox, oy);
  }

  // ---- one simulator ----
  const live = [];
  let running = false;
  const seen = new IntersectionObserver((list) => { for (const e of list) for (const l of live) if (l.box === e.target) l.on = e.isIntersecting; start(); });
  function start() { if (!running && live.some((l) => l.on)) { running = true; requestAnimationFrame(frame); } }
  function frame(now) {
    const go = live.filter((l) => l.on && l.box.offsetParent);
    for (const l of go) l.paint(now);
    if (go.length) requestAnimationFrame(frame); else running = false;
  }

  function ui(box, title) {
    const form = el("div", { className: "sim-form" }), out = el("div", { className: "sim-out" }), result = el("div", { className: "sim-result" }), file = el("p", { className: "sim-bytes" });
    result.setAttribute("aria-live", "polite");
    out.append(result, file);
    box.classList.add("sim");
    box.append(el("p", { className: "sim-title" }, title), el("div", { className: "sim-main" }, form, out));
    let update = () => {};
    const paint = () => { for (const l of live) if (l.box === box) l.paint(performance.now()); };
    const changed = async () => { await update(); paint(); };
    const field = (label, control) => { form.append(el("label", {}, el("span", {}, label), control)); control.addEventListener("input", changed); return control; };
    const u = {
      form, out,
      set update(f) { update = f; },
      run: () => changed(),
      select: (label, options, value) => { const s = el("select"); for (const [v, t] of options) s.add(new Option(t, v)); if (value != null) s.value = value; return field(label, s); },
      number: (label, value, min, max, step = 1) => field(label, el("input", { type: "number", value, min, max, step })),
      text: (label, value, attrs = {}) => field(label, el("input", { type: "text", value, spellcheck: false, autocomplete: "off", ...attrs })),
      long: (label, value) => field(label, el("textarea", { value, rows: 4, spellcheck: false })),
      check: (label, checked = false) => { const c = el("input", { type: "checkbox", checked }); form.append(el("label", { className: "sim-check" }, c, el("span", {}, label))); c.addEventListener("input", changed); return c; },
      button: (label, click) => { const b = el("button", { type: "button", onclick: click }, label); form.append(b); return b; },
      add: (...nodes) => form.append(...nodes),
      canvas: (w, h, scale = 1, label = "") => { const c = el("canvas", { width: w, height: h, className: "sim-canvas" }); c.style.width = `${w * scale}px`; c.setAttribute("role", "img"); c.setAttribute("aria-label", label || title); out.prepend(c); const g = c.getContext("2d"); g.imageSmoothingEnabled = false; return [c, g]; },
      say: (...parts) => result.replaceChildren(...parts.map((p) => (typeof p === "string" ? el("p", {}, p) : p))),
      bytes: (label, list) => file.replaceChildren(`${label} `, el("code", {}, typeof list === "string" ? list : hex(list) || "(empty)")),
      paint: (f) => { live.push({ box, paint: f, on: false }); seen.observe(box); },
      // rows: [value, what it does, cell...]; pick(value) puts it in the simulator
      table: (heads, list, pick, { note, open = true } = {}) => {
        const body = el("tbody"), wrap = el("div", { className: "sim-table", tabIndex: 0 }), all = [];
        const LIMIT = 100;
        const show = (words = "") => {
          const hits = list.filter((r) => !words || r.map((c) => (typeof c === "string" || typeof c === "number" ? c : c?.textContent || "")).join(" ").toLowerCase().includes(words));
          body.replaceChildren(...hits.slice(0, LIMIT).map((r) => {
            const tr = el("tr");
            r.forEach((c, i) => {
              const v = typeof c === "function" ? c() : c;
              if (i || !pick) tr.append(el("td", { className: i ? "" : "num" }, v instanceof Node ? v : String(v)));
              else tr.append(el("td", { className: "num" }, el("button", { type: "button", className: "sim-pick", title: "Try this value", onclick: () => { pick(r.pick ?? c); changed(); } }, String(c))));
            });
            return tr;
          }));
          count.textContent = hits.length > LIMIT ? `Showing ${LIMIT} of ${hits.length.toLocaleString("en")}. Search to find the rest.` : `${hits.length.toLocaleString("en")} value${hits.length === 1 ? "" : "s"}`;
          wrap.scrollTop = 0;
        };
        const count = el("span", { className: "muted" });
        const tools = el("p", { className: "sim-tools" });
        if (list.length > 25) tools.append(el("input", { type: "search", placeholder: "Search the values", ariaLabel: "Search the values", oninput: (e) => show(e.target.value.trim().toLowerCase()) }));
        tools.append(count);
        wrap.append(el("table", {}, el("thead", {}, el("tr", {}, ...heads.map((h) => el("th", {}, h)))), body));
        const details = el("details", { open }, el("summary", {}, note || "All values"), tools, wrap);
        box.append(details);
        show();
        return details;
      },
    };
    return u;
  }
  const stage = (g, c) => { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.imageSmoothingEnabled = false; };
  const pulse = (now, ms) => Math.sin((now / ms) * 2 * Math.PI);
  const bitList = (n, names) => names.filter((_, i) => (n >>> i) & 1).join(", ") || "none";

  const tileInfo = (id) => { const r = rows.get(id); return r && { spread: r[5], flag62: r[14] & 1, tx: r[3], ty: r[4] }; };
  // which cell a smart block shows inside a w x h piece of world made only of it
  function cellIn(id, w, h, x, y) {
    const world = { width: w, height: h, tiles: Array.from({ length: w * h }, () => ({ fg: id, bg: 0, flags: 0 })) };
    return WorldTiles.cell(world, x, y, 0, tileInfo(id), WorldTiles.frame(world, x, y, 0, tileInfo), () => false);
  }
  const wide = (id) => D.long.includes(id); // Long Hand Item: 64x32 cells

  // ---- the versions ----
  const SIMS = {};
  const NO_NAME = "The game's name for it; what it does wasn't checked.";

  // 1: the basic fields
  SIMS[1] = async (box) => {
    const u = ui(box, "Simulator: the basic fields");
    const KINDS = [["spread_type", "Tile Storage"], ["item_kind", "Visual Effect"], ["action_type", "Item Type"], ["collision_type", "Collision"], ["hit_sound_type", "Material"], ["clothing_type", "Body Part"], ["flags", "Flags"]];
    const kind = u.select("Field", KINDS);
    const value = u.select("Value", []);
    const TEXT = {
      collision_type: ["Nothing: you pass through it.", "Blocks you from every side.", "A platform: stand on top, jump up through it from below.", "Lets through only players the owner allows.", "Solid only while the block is off.", "Lets you through in one direction only.", "Lets through only players on its list.", "Waterfalls, rain and pipes.", "Adventure doors, barriers and gates.", "Solid only while the block is on.", "Team entrances (faction games).", "Guild entrances: only guild members pass.", "Storm clouds.", "Lets through only the owner's friends."],
      hit_sound_type: ["Punching it sounds like wood.", "Punching it sounds like glass.", "Punching it sounds like rock.", "Punching it sounds like metal."],
      spread_type: ["One cell. No item uses this value.", "One cell, the same everywhere.", "Joins on all sides: 47 cells, 8 columns by 6 rows.", "Joins left and right: 4 cells in a row.", "Hangs on the block next to it: 5 cells in a row.", "Joins on all sides, outer edges only: 16 cells, 8 columns by 2 rows.", "One of 4 cells in a row, chosen by where the block is.", "Joins up and down: 4 cells in a row.", "Joins left and right, for cave platforms.", "Hangs on the block next to it: 4 cells in a row.", "Joins along a diagonal: 4 cells in a row."],
      clothing_type: ["Worn on the head.", "Worn on the body, with sleeves on the arms.", "Worn on the legs.", "Drawn on the feet; vehicles and mounts are here too.", "Worn on the face.", "Held in the hand; hand pets are here too.", "Worn on the back, behind the player.", "Hair.", "Worn around the neck or on the chest."],
      item_kind: { 0: "The picture stays still.", 4: "Swaps between two pictures.", 10: "Waves, and swaps between two pictures.", 19: "A second picture fades in and out on top.", 20: "The next cell is drawn on top, in the seed's overlay color.", 22: "Like Colorize, and animated.", 25: "The picture goes through the rainbow.", 27: "Like Colorize, for clothes that also show skin.", 14: "Drawn in the player's skin color.", 28: "The item isn't drawn.", 29: "The picture spins.", 30: "Also drawn in the other hand.", 31: "Winged shoes: the next cell holds the wing.", 42: "Shows its next cell while switched on.", 45: "A light whose second picture fades in and out." },
      flags: ["Can be turned to face the other way.", "The Wrench opens a window for it.", "Drops no seed.", "Can't be broken the normal way.", "Drops nothing.", NO_NAME, "Has no shadow.", NO_NAME, NO_NAME, "Goes into the inventory when broken.", "Only for moderators.", "Seeds grow it in random colors.", "Others can use it in a locked world.", "Drawn in front of the player.", NO_NAME, "Can't be traded."],
    };
    const FLAG_NAMES = [...FLAGS.editable_type, ...FLAGS.item_category];
    const names = (k) => (k === "flags" ? FLAG_NAMES.map((n, i) => [i, n]) : Object.entries(ENUMS[k]).map(([v, n]) => [Number(v), n]));
    const doing = (k, v) => TEXT[k]?.[v] || (k === "action_type" ? "See the Item types page." : NO_NAME);
    const [c, g] = u.canvas(224, 160, 1.5, "The value on a real item");
    const grid = { width: 7, height: 5, tiles: Array.from({ length: 35 }, () => ({ fg: 0, bg: 0, flags: 0 })) };
    const info = (id) => { const r = rows.get(id); return r && { spread: r[5], flag62: r[14] & 1, tx: r[3], ty: r[4] }; };
    const hangs = (t) => !!(t.fg && rows.get(t.fg)?.[15] === 1);
    const held = el("span", { hidden: true }); // the moving icon only runs while it is in the page
    box.append(held);
    let shown = 0, big = null, bigId = 0, table;
    const ROCK = 10;
    const sample = () => D.uses[kind.value][value.value]?.[1][0];
    function fillGrid() {
      shown = sample() || 0;
      const s = Number(value.value), hang = s === 4 || s === 9;
      const shape = hang ? [".......", "...X...", "..XRX..", "...X...", "......."] : s === 7 ? [".......", "..X..X.", "..X..X.", "..X....", "......."] : [".......", ".XXX.X.", ".XXXXX.", "..X.XX.", "......."];
      shape.join("").split("").forEach((ch, i) => { grid.tiles[i].fg = ch === "X" ? shown : ch === "R" ? ROCK : 0; });
    }
    c.addEventListener("click", (e) => {
      if (kind.value !== "spread_type" || !shown) return;
      const b = c.getBoundingClientRect(), x = Math.floor(((e.clientX - b.left) / b.width) * 7), y = Math.floor(((e.clientY - b.top) / b.height) * 5), t = grid.tiles[y * 7 + x];
      if (t) { t.fg = t.fg ? 0 : shown; paintGrid(); }
    });
    async function paintGrid() {
      const cells = [];
      for (let y = 0; y < 5; y++) for (let x = 0; x < 7; x++) {
        const id = grid.tiles[y * 7 + x].fg; if (!id) continue;
        const img = await sheet(rows.get(id)[2]);
        cells.push([img, ...WorldTiles.cell(grid, x, y, 0, info(id), WorldTiles.frame(grid, x, y, 0, info), hangs), x, y]);
      }
      if (kind.value !== "spread_type") return;
      stage(g, c);
      g.strokeStyle = "rgba(128,128,128,.25)";
      for (let y = 0; y < 5; y++) for (let x = 0; x < 7; x++) g.strokeRect(x * 32 + 0.5, y * 32 + 0.5, 31, 31);
      for (const [img, cx, cy, x, y] of cells) if (img) g.drawImage(img, cx * 32, cy * 32, 32, 32, x * 32, y * 32, 32, 32);
    }
    function fill() {
      value.replaceChildren(...names(kind.value).map(([v, n]) => new Option(kind.value === "flags" ? n : `${v}: ${n}`, v)));
      const first = names(kind.value).find(([v]) => v && D.uses[kind.value][v]);
      value.value = kind.value === "spread_type" ? 2 : kind.value === "item_kind" ? 4 : first ? first[0] : 0;
      const isOpen = table ? table.open : true;
      table?.remove();
      table = u.table(["Value", "Name", "What it does", "Used by"], names(kind.value).map(([v, n]) => {
        const r = [kind.value === "flags" ? `0x${(1 << v).toString(16)}` : v, n, doing(kind.value, v), () => examples(D.uses[kind.value][v])];
        r.pick = v;
        return r;
      }), (v) => { value.value = v; }, { note: `All values of ${kind.selectedOptions[0].text}`, open: isOpen });
    }
    let last = "";
    let filled = "";
    u.update = async () => {
      if (filled !== kind.value) { filled = kind.value; fill(); }
      const k = kind.value, v = Number(value.value), id = sample();
      const same = last === `${k}/${v}`; last = `${k}/${v}`;
      if (!same) {
        big = null;
        if (k === "spread_type") { fillGrid(); paintGrid(); }
        else { stage(g, c); if (id) { const b = el("canvas", { hidden: true }); held.replaceChildren(b); bigId = id; await ItemIcons.draw(b, itemOf(id), { effects: true }); if (bigId === id && last === `${k}/${v}`) big = b; } }
      }
      const label = names(k).find(([n]) => n === v)?.[1];
      u.say(el("p", {}, el("b", {}, `${label}: `), doing(k, v)), id ? (k === "spread_type" ? `Shown with ${nameOf(id)}. Click a square to place or remove a block.` : `Shown with ${nameOf(id)}, a real item that has it.`) : "No item uses it, so there is nothing to show.");
      if (k === "flags") { const n = 1 << v; u.bytes(v < 8 ? "In the first flags byte:" : "In the second flags byte:", [v < 8 ? n : n >> 8]); }
      else u.bytes("In the file:", [v]);
    };
    u.paint(() => { if (kind.value === "spread_type" || !big) return; stage(g, c); g.drawImage(big, 64, 32, 96, 96); });
    box.append(el("p", { className: "sim-foot" }, "More about each value: ", el("a", { href: "../item-types/" }, "Item types"), "."));
    u.run();
  };

  // 3: encrypted names
  SIMS[3] = (box) => {
    const u = ui(box, "Simulator: how a name is saved");
    const name = u.text("Name", "Dirt"), id = u.number("Item ID", 2, 0, 65535);
    const KEY = "PBG892FXX982ABC*";
    const list = el("tbody");
    u.update = () => {
      const n = whole(id.value, 0, 65535), plain = latin(name.value), out = plain.map((b, i) => b ^ KEY.charCodeAt((i + n) % KEY.length));
      const bad = [...name.value].filter((ch) => ch.charCodeAt(0) > 255);
      u.say(el("p", {}, "Versions 1 and 2: ", el("code", {}, hex(plain) || "(empty)")), el("p", {}, "Version 3 and newer: ", el("code", {}, hex(out) || "(empty)")), ...(bad.length ? [`${bad.join(" ")} can't be saved: a letter has only one byte.`] : []));
      u.bytes("In the file, after its length:", [...i16(plain.length), ...out]);
      list.replaceChildren(...[...name.value].slice(0, 24).map((ch, i) => el("tr", {}, el("td", {}, ch), el("td", {}, hex([plain[i]])), el("td", {}, KEY[(i + n) % KEY.length]), el("td", {}, hex([out[i]])))));
    };
    box.append(el("details", { open: true }, el("summary", {}, "Letter by letter"), el("p", {}, "Any letter from 00 to FF works. Each one is XORed with a letter of the key ", el("code", {}, KEY), ". The key starts at the item's ID, so the same name looks different on another item."),
      el("div", { className: "sim-table" }, el("table", {}, el("thead", {}, el("tr", {}, ...["Letter", "Byte", "Key", "Saved as"].map((h) => el("th", {}, h)))), list))));
    u.run();
  };

  // 4: pet names; BattlePetDefList::FullPetName
  SIMS[4] = (box) => {
    const u = ui(box, "Simulator: a battle pet's full name");
    const pets = D.pets.filter((p) => p[1] || p[2]), options = pets.map((p) => [p[0], nameOf(p[0])]);
    const main = u.select("Main pet", options, 4254), one = u.select("Power 1", options, options[0][0]), two = u.select("Power 2", options, options[2][0]);
    const by = (id) => pets.find((p) => p[0] === Number(id)), vowel = (ch) => /[aeiou]/i.test(ch || "");
    u.update = () => {
      const [a, b] = Number(one.value) < Number(two.value) ? [by(one.value), by(two.value)] : [by(two.value), by(one.value)], m = by(main.value);
      let full = a[2].charAt(0).toUpperCase() + a[2].slice(1);
      for (const next of [b[2], m[3]]) { if (vowel(full.at(-1)) && vowel(next[0])) full += "y"; full += next; }
      u.say(el("p", { className: "sim-big" }, full), `${a[1] || nameOf(a[0])} gives its prefix "${a[2]}", ${b[1] || nameOf(b[0])} its prefix "${b[2]}", and ${m[1] || nameOf(m[0])}, the main pet, its suffix "${m[3]}".`, "Of the two power pets, the one with the lower ID comes first. If two vowels would meet, the game puts a y between them.");
      u.bytes(`${nameOf(m[0])} in the file:`, [...str(m[1]), ...str(m[2]), ...str(m[3])]);
    };
    u.table(["ID", "Item", "Pet Name", "Pet Prefix", "Pet Suffix"], pets.map((p) => [p[0], () => named(p[0]), p[1], p[2], p[3]]), (id) => { main.value = id; }, { note: "All pets, as main pet" });
    u.run();
  };

  // 5: pet abilities
  SIMS[5] = (box) => {
    const u = ui(box, "Simulator: a pet's ability");
    const pets = D.pets.filter((p) => p[4]);
    const text = u.text("Pet Ability", pets[0][4]);
    u.update = () => {
      const hit = pets.find((p) => p[4] === text.value);
      u.say(el("p", { className: "sim-big" }, text.value || "(empty)"), hit ? named(hit[0]) : "No item has this ability name.", "The field is only the name shown to players. What the ability does is in the client and on the server, so a new name doesn't make a new ability.");
      u.bytes("In the file:", str(text.value));
    };
    u.table(["Ability", "Pet"], pets.map((p) => [p[4], () => named(p[0])]), (v) => { text.value = v; }, { note: "All abilities in items.dat" });
    u.run();
  };

  // 7: render flags on something worn; GenericAvatarRenderObject
  const RENDER = [
    "Plays Animation Frames in order, 200 ms each when worn.", "Plays Animation Frames forward, then backward.", "Draws its frames over the player from Secondary Texture.", "Draws it 16 pixels (half a block) higher. Used where an item is drawn over the player.",
    "Draws a second layer on top: Layer 2, or Animation Frames 2.", "Plays Animation Frames 2 in order.", "Plays Animation Frames 2 forward, then backward.", "Draws it in the player's skin color.",
    "The drawing code for worn items doesn't read it.", "The drawing code for worn items doesn't read it.", "The first layer goes through the rainbow.", "The second layer goes through the rainbow.",
    "A bright copy pulses around it, once a second.", "The front arm isn't drawn.", "While punching, neither the front arm nor the item in it is drawn the normal way.", "The hand item is also drawn in the other hand.",
    "Its frames play only while the item is active, such as falling slowly. Otherwise it stays on the first frame.", "The player is replaced by the item's own frames for standing, walking and punching.", "Two copies float next to the player.", "A cape that is also drawn in front of the player, from Animation Frames 2.",
    "It is a version of another item: it is drawn like the item in Original Item ID (version 14).",
  ];
  const parseFrames = (t) => [...String(t || "").matchAll(/(\d+),(\d+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  const frameAt = (list, now, ping, ms = 200) => {
    const n = list.length;
    if (!ping) return list[Math.floor(now / ms) % n];
    return list[Math.min(n - 1, Math.floor((pulse(now, n * ms - 1) * 0.5 + 0.5) * n))];
  };
  SIMS[7] = async (box) => {
    const u = ui(box, "Simulator: render flags on a worn item");
    const NAMES = [...FLAGS.val2, ...FLAGS.is_rayman];
    const LIST = [5224, 5276, 5480, 5482, 7670, 10772, 7196, 5278];
    const item = u.select("Item", LIST.map((id) => [id, nameOf(id)]), 5224), move = u.select("Player", [["idle_right", "Standing"], ["walk_right", "Walking"], ["punch_right", "Punching"], ["fall_right", "Falling"]]);
    const frames = u.text("Animation Frames", ""), set = el("div", { className: "sim-flags" });
    const can = [0, 1, 7, 10, 12, 13, 14, 16, 18, 19]; // what the picture shows
    const checks = can.map((bit) => { const c = el("input", { type: "checkbox" }); c.addEventListener("input", () => u.run()); set.append(el("label", { className: "sim-check" }, c, el("span", {}, NAMES[bit]))); return [bit, c]; });
    u.add(set);
    const [c, g] = u.canvas(80, 80, 3, "A player wearing the item");
    let img = null, flags = 0, rest = 0;
    const load = async () => {
      const id = Number(item.value), r = rows.get(id);
      flags = r[19]; rest = flags;
      for (const [bit, k] of checks) { k.checked = !!((flags >>> bit) & 1); rest &= ~(1 << bit); }
      frames.value = r[20] || `${r[3]},${r[4]}|`;
      const s = await sheet(r[2]);
      if (Number(item.value) === id) img = s;
    };
    item.addEventListener("input", load);
    u.update = () => {
      flags = checks.reduce((n, [bit, k]) => (k.checked ? n | (1 << bit) : n), rest);
      const list = parseFrames(frames.value), on = NAMES.map((n, i) => [n, i]).filter(([, i]) => (flags >>> i) & 1);
      u.say(...(on.length ? on.map(([n, i]) => el("p", {}, el("b", {}, `${n}: `), RENDER[i])) : ["No flags: the item's own cell, standing still."]), ...(flags & 3 && list.length < 2 ? ["Add more frames to see it move."] : []));
      u.bytes("Render Flags in the file:", i32(flags));
    };
    u.paint((now) => {
      if (!img) return;
      const r = rows.get(Number(item.value)), list = parseFrames(frames.value), on = (bit) => (flags >>> bit) & 1;
      let cell = [r[3], r[4]];
      if (on(0) && list.length) cell = on(16) && move.value !== "fall_right" ? list[0] : frameAt(list, now, on(1));
      const slot = r[7], w = { slot, img, x: cell[0], y: cell[1], cw: wide(r[0]) ? 64 : 0 };
      if (on(7)) w.tint = SKIN;
      if (on(10)) w.tint = rgbaInt(ItemIcons.rainbow(now));
      if (on(12)) w.glow = 1 + (pulse(now, 1000) * 0.5 + 0.5) * 0.0625;
      if (slot === 6 && on(18)) { w.dx = -(pulse(now, 1800) * 2 + 20); w.dy = -(pulse(now, 1000) * 4 + 26) + 16; w.twin = 35; }
      const second = parseFrames(D.capes[r[0]]);
      if (on(19) && slot === 6 && second.length) w.frontToo = frameAt(second, now, on(6));
      const punching = move.value === "punch_right";
      if (slot === 5 && on(14) && punching) w.noItem = true;
      stage(g, c);
      drawAvatar(g, 28, 42, { clip: move.value, now, wear: [w], hide: (slot === 5 && on(13)) || (on(14) && punching) ? FRONT_ARM : 0 });
    });
    const pickBit = async (bit) => {
      const id = D.uses.render[bit]?.[1].find((i) => LIST.includes(i));
      if (id) { item.value = id; await load(); } else { const k = checks.find(([b]) => b === bit); if (k) k[1].checked = true; }
      u.run();
    };
    u.table(["Bit", "Flag", "What it does", "Used by"], RENDER.map((t, i) => { const r = [`0x${(1 << i).toString(16).toUpperCase()}`, NAMES[i], t, () => examples(D.uses.render[i])]; r.pick = i; return r; }), pickBit, { note: "All render flags" });
    await load();
    u.run();
  };

  // 8: the second layer
  SIMS[8] = async (box) => {
    const u = ui(box, "Simulator: two layers");
    const LIST = Object.keys(D.layers).map(Number).filter((id) => [1, 4].includes(rows.get(id)[7]));
    const item = u.select("Item", LIST.map((id) => [id, nameOf(id)]), 5264), dual = u.check("Dual Layer", true), rain = u.check("Rainbow Tint Layer 2", true), skin = u.check("Use Skin Tint (first layer)", true);
    const x = u.number("Layer 2 X", 0, 0, 63), y = u.number("Layer 2 Y", 2, 0, 63), frames = u.text("Animation Frames 2", "");
    const [c, g] = u.canvas(80, 80, 3, "A player wearing the item, with both layers");
    let img = null;
    const load = async () => {
      const id = Number(item.value), [lx, ly, f] = D.layers[id], s = await sheet(rows.get(id)[2]);
      x.value = lx; y.value = ly; frames.value = f; rain.checked = !!(rows.get(id)[19] & 2048); img = s; u.run();
    };
    item.addEventListener("input", load);
    const list = () => { const f = parseFrames(frames.value); return f.length ? f : [[whole(x.value, 0, 63), whole(y.value, 0, 63)]]; };
    u.update = () => {
      const n = list().length;
      u.say(!dual.checked ? "Dual Layer is off, so only the first layer is drawn." : `The second layer is drawn on top of the first${rain.checked ? ", in the color of the rainbow" : ""}. ${parseFrames(frames.value).length ? `It plays the ${n} frame${n === 1 ? "" : "s"} of Animation Frames 2.` : "It uses the Layer 2 cell."}`);
      u.bytes("Layer 2 in the raw block:", [...i32(whole(x.value, 0, 63)), ...i32(whole(y.value, 0, 63))]);
    };
    u.paint((now) => {
      if (!img) return;
      const r = rows.get(Number(item.value)), cell = frameAt(list(), now, false);
      stage(g, c);
      drawAvatar(g, 28, 42, { now, wear: [{ slot: r[7], img, x: r[3], y: r[4], tint: skin.checked ? SKIN : undefined, second: dual.checked ? { x: cell[0], y: cell[1], tint: rain.checked ? rgbaInt(ItemIcons.rainbow(now)) : 0xffffffff } : null }] });
    });
    u.table(["Field", "Possible values", "What it does"], [
      ["Secondary Texture", "Empty", "Everything comes from the item's own texture."],
      ["Secondary Texture", "game/…​.rttex", "Overlay Object draws its frames from that file."],
      ["Layer 2", "Any cell of the texture", "What Dual Layer draws on top."],
      ["Animation Frames 2", "Empty", "Layer 2 stays on its own cell."],
      ["Animation Frames 2", "X,Y| for each frame", "Layer 2 plays these with Multi Anim 2, and back and forth with Ping Pong Anim 2."],
    ], null, { note: "Possible values" });
    await load();
  };

  // 9: special flags
  const SPECIAL = [
    ["Robot Deadly", "Touching the robot hurts."], ["Robot Shoot Left", "This command makes a robot shoot left."], ["Robot Shoot Right", "This command makes a robot shoot right."], ["Robot Shoot Down", "This command makes a robot shoot down."], ["Robot Shoot Up", "This command makes a robot shoot up."],
    ["Robot Can Shoot", "The robot can shoot."], ["Robot Lava", "On the FlameBots."], ["Robot Pointy", "On the ShockBots."], ["Robot Shoot Deadly", "On robots whose shots hurt."],
    ["Guild Item", "Drawn in the guild's colors."], ["Guild Flag", "Also shows the guild's mascot."], ["Starship Helm", "Marks a starship's helm."], ["Starship Reactor", "Marks a starship's reactor."], ["Starship Viewscreen", "Marks a starship's viewscreen."], ["Super Mod", NO_NAME],
    ["Deadly If On", "Touching it hurts while it is switched on, and does nothing while off."], ["Long Hand Item", "The hand item's cells are 64×32 instead of 32×32."], ["Gemless", "Breaking it gives no gems."], ["Clothes Transmutable", "Its looks can be moved to other clothes."],
    ["Illegal", "Counts as an illegal item everywhere."], ["Illegal Inventory Float", "Counts as illegal in inventories and as a dropped item."], ["Illegal World", "Counts as illegal in worlds."], ["Unused", "Nothing."], ["One In World", NO_NAME], ["Only For World Owner", NO_NAME], ["No Upgrade", NO_NAME], ["Extinguish Fire", NO_NAME], ["Extinguish Fire No Damage", NO_NAME], ["Need Reception Desk", NO_NAME], ["Use Paint", NO_NAME],
  ];
  SIMS[9] = (box) => {
    const u = ui(box, "Simulator: special flags");
    const set = el("div", { className: "sim-flags" });
    const checks = SPECIAL.map(([n], i) => { const c = el("input", { type: "checkbox", checked: i === 15 }); c.addEventListener("input", () => u.run()); set.append(el("label", { className: "sim-check" }, c, el("span", {}, n))); return c; });
    u.add(set);
    u.update = () => {
      const n = checks.reduce((a, c, i) => (c.checked ? a + 2 ** i : a), 0);
      const on = SPECIAL.filter((_, i) => checks[i].checked);
      u.say(...(on.length ? on.map(([name, t]) => el("p", {}, el("b", {}, `${name}: `), t)) : ["No special flags."]));
      u.bytes("Bytes 9 to 12 of the raw block:", i32(n | 0));
    };
    u.table(["Bit", "Flag", "What it does", "Used by"], SPECIAL.map(([n, t], i) => { const r = [`0x${(2 ** i).toString(16).toUpperCase()}`, n, t, () => examples(D.uses.special[i])]; r.pick = i; return r; }), (i) => { checks.forEach((c, k) => { c.checked = k === i; }); }, { note: "All special flags" });
    u.run();
  };

  // 10: tile range (NetAvatar_GravityWell) and pile size
  SIMS[10] = async (box) => {
    const u = ui(box, "Simulator: tile range");
    const range = u.number("Tile Range", 5, 0, 20), pile = u.number("Pile Size", 0, 0, 1000), T = 16, W = 21, H = 13, cx = 10, cy = 6;
    const [c, g] = u.canvas(W * T, H * T, 1, "The blocks a Gravity Well reaches");
    const img = await sheet(rows.get(6772)[2]);
    u.update = () => {
      const n = whole(range.value, 0, 999), r = n || 1;
      stage(g, c);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        g.fillStyle = Math.abs(x - cx) < r && Math.abs(y - cy) < r ? "rgba(90,170,90,.55)" : "rgba(128,128,128,.14)";
        g.fillRect(x * T, y * T, T - 1, T - 1);
      }
      if (img) g.drawImage(img, rows.get(6772)[3] * 32, rows.get(6772)[4] * 32, 32, 32, cx * T, cy * T, T, T);
      const p = whole(pile.value, 0, 1e9);
      u.say(`A Gravity Well with this value pulls players whose middle is less than ${r} block${r === 1 ? "" : "s"} away, sideways and up or down.${n ? "" : " It counts 0 as 1."}`, p ? `Pile Size ${p}: a storage block with ${p} slots.` : "Pile Size 0: not a storage block.");
      u.bytes("The raw block's last 8 bytes:", [...i32(n), ...i32(p)]);
    };
    u.table(["Tile Range", "What it does", "Used by"], [[0, "No range of its own. A Gravity Well counts it as 1.", () => examples(D.uses.range[0])], ...Object.keys(D.uses.range).filter((v) => v !== "0").map((v) => [Number(v), `Reaches ${v} block${v === "1" ? "" : "s"}.`, () => examples(D.uses.range[v])])], (v) => { range.value = v; }, { note: "Tile Range values in items.dat" });
    u.table(["Pile Size", "What it does", "Used by"], Object.keys(D.uses.pile).map((v) => [Number(v), v === "0" ? "Not a storage block." : `Stores ${v} piles of items.`, () => examples(D.uses.pile[v])]), (v) => { pile.value = v; }, { note: "Pile Size values in items.dat" });
    box.append(el("p", { className: "sim-foot" }, "Both are 4-byte numbers, so any whole number can be saved. Only a few of the client's items read Tile Range, by their ID."));
    u.run();
  };

  // 11: CustomizedPunchInfo::ParseFromStr, OnPunchStart_CustomizedPunch, UpdatePunch_CustomizedPunch
  const FACES = ["Normal", "Jumping up", "Falling", "In pain", "Mad", "Dead", "Blank", "Makeup", "Happy"];
  const WORDS = {
    ONPUNCHSTART: "Turns on the steps that run when the punch starts. Without it, every op_ step is skipped.", UPDATEPUNCH: "Turns on the steps that run during the punch. Without it, every up_ step is skipped.",
    "op_audio:": "Plays this sound file.", "op_particle1:": "Shows this effect from the old particle list. Skipped if op_particle2 is set.", "op_particle2:": "Shows this effect from the new particle list, the one Player Hit Effect uses.",
    "op_punch_pattern:": "Where the effect starts. 1: at the shoulder. Anything else: at the hand.", "op_params:": "Two numbers, X,Y: how far to move that starting point.", OP_WITH_PE_GUN_FLARE: "Also shows a muzzle flash.",
    OP_ARM1TARGET: "The back arm points at the punched block.", OP_ARM2TARGET: "The front arm points at the punched block.", EXTEND_FROM_EMITTER: "The effect stretches out from the item.", OP_P2FACING: "The op_particle2 effect turns with the player.", OP_IGNORE_OFFSET: "Doesn't add the player's own offset to the starting point.",
    "fire_rate:": "Repeats the effect during the punch, every this many seconds.", "up_face:": "The player's face during the punch. 0 changes nothing.", "up_arm1:": "Turns the back arm to this angle.", "up_arm2:": "Turns the front arm to this angle.", UP_SPINARM2: "Spins the front arm, 1,500 degrees a second.", RFA_HIDEITEM: "Hides the hand item during the punch.",
  };
  SIMS[11] = async (box) => {
    const u = ui(box, "Simulator: custom punches");
    const known = D.punches.map(([id]) => [id, nameOf(id)]).sort((a, b) => a[1].localeCompare(b[1]));
    const item = u.select("Copy from", known, known[0][0]), text = u.long("Custom Punch Info", "");
    const [c, g] = u.canvas(80, 80, 3, "A player punching with the item");
    let img = null, last = {};
    const read = () => {
      const p = {};
      for (const word of text.value.split(";").map((w) => w.trim()).filter(Boolean)) {
        const i = word.indexOf(":");
        if (i < 0) p[word] = true; else p[word.slice(0, i) + ":"] = word.slice(i + 1).split(":")[0];
      }
      return p;
    };
    const load = async () => { const id = Number(item.value); text.value = D.punches.find((p) => p[0] === id)[1]; img = await sheet(rows.get(id)[2]); u.run(); };
    item.addEventListener("input", load);
    u.update = () => {
      last = read();
      const lines = Object.entries(last).map(([k, v]) => {
        const start = /^(op_|OP_|EXTEND)/.test(k), during = /^(up_|UP_)/.test(k), off = (start && !last.ONPUNCHSTART && "ONPUNCHSTART") || (during && !last.UPDATEPUNCH && "UPDATEPUNCH");
        let more = "";
        if (k === "op_particle1:") more = D.oldParticles[v] ? ` (${D.oldParticles[v]})` : " (unknown number)";
        if (k === "op_particle2:") more = D.particles[v] ? ` (${D.particles[v]})` : " (unknown number)";
        if (k === "up_face:") more = FACES[Number(v)] ? ` (${FACES[Number(v)]})` : "";
        return el("li", {}, el("code", {}, k + (v === true ? "" : v)), `${more} `, off ? `Skipped: ${off} is missing.` : WORDS[k] || "The v5.43 client doesn't read this word, so it does nothing.");
      });
      u.say(lines.length ? el("ol", { className: "sim-steps" }, ...lines) : "Empty: a normal punch, or the one the client has for the item's ID.");
      u.bytes("In the file:", str(text.value));
    };
    u.paint((now) => {
      const r = rows.get(Number(item.value)), t = now % 1500, punching = t < 495, p = punching && last.UPDATEPUNCH ? last : {}, s = punching && last.ONPUNCHSTART ? last : {};
      const num = (k) => (p[k] != null ? Number(p[k]) || 0 : null);
      let arm2 = s.OP_ARM2TARGET ? -90 : num("up_arm2:"), arm1 = s.OP_ARM1TARGET ? -90 : num("up_arm1:");
      if (p.UP_SPINARM2) arm2 = ((t / 1000) * 1500) % 360;
      stage(g, c);
      drawAvatar(g, 28, 42, { clip: punching ? "punch_right" : "idle_right", now: punching ? t : now, face: num("up_face:") || 4, arm1, arm2, wear: img && r[7] !== 5 ? [{ slot: r[7], img, x: r[3], y: r[4] }] : [] });
      // a hand item turns with the front arm
      if (img && r[7] === 5 && !(punching && last.RFA_HIDEITEM)) {
        const cw = wide(r[0]) ? 64 : 32;
        g.save(); g.translate(28 + 5, 42 + 17); g.rotate(((punching ? arm2 ?? 20 : 0) * Math.PI) / 180);
        g.drawImage(img, r[3] * cw, r[4] * 32, cw, 32, -cw / 2, -1, cw, 32); g.restore();
      }
    });
    const rowsOf = Object.entries(WORDS).map(([w, t]) => {
      const values = { "op_audio:": "A path in the client, like audio/slash.wav", "op_particle1:": `0 to ${D.oldParticles.length - 1}`, "op_particle2:": `0 to ${D.particles.length - 1}`, "op_punch_pattern:": "0 or 1", "op_params:": "Two numbers", "fire_rate:": "Seconds", "up_face:": "A face's number", "up_arm1:": "Degrees", "up_arm2:": "Degrees" }[w] || "On if written";
      const start = { "op_audio:": "op_audio:audio/slash.wav", "op_particle1:": "op_particle1:109", "op_particle2:": "op_particle2:193", "op_punch_pattern:": "op_punch_pattern:1", "op_params:": "op_params:0,20", "fire_rate:": "fire_rate:0.1", "up_face:": "up_face:4", "up_arm1:": "up_arm1:-60", "up_arm2:": "up_arm2:330" }[w] || w;
      const r = [w, values, t]; r.pick = start; return r;
    });
    u.table(["Word", "Values", "What it does"], rowsOf, (w) => { text.value = `${text.value.replace(/;?\s*$/, ";")}${w}`.replace(/^;/, ""); }, { note: "All words the client reads (click one to add it)" });
    u.table(["up_face", "Face"], FACES.map((f, i) => { const r = [i, f]; r.pick = `up_face:${i}`; return r; }), (w) => { text.value = /up_face:\d+/.test(text.value) ? text.value.replace(/up_face:\d+/, w) : `${text.value.replace(/;?\s*$/, ";")}${w}`; }, { note: "Faces with a name", open: false });
    box.append(el("p", { className: "sim-foot" }, "The picture shows the face, the arms and the item. Sounds and effects are only named, and an arm that aims points straight ahead."));
    await load();
  };

  // 12: extra slots
  const SLOTS = ["Hat", "Shirt", "Pants", "Shoes", "Face", "Hand", "Back", "Hair", "Chest"];
  SIMS[12] = (box) => {
    const u = ui(box, "Simulator: extra slots");
    const own = u.select("Its own Body Part", SLOTS.map((s, i) => [i, `${i}: ${s}`]), 0), set = el("div", { className: "sim-flags" });
    const checks = SLOTS.map((s, i) => { const c = el("input", { type: "checkbox", checked: i === 4 || i === 7 }); c.addEventListener("input", () => u.run()); set.append(el("label", { className: "sim-check" }, c, el("span", {}, `Also ${s}`))); return c; });
    u.add(set);
    u.update = () => {
      checks.forEach((c, i) => { c.disabled = i === Number(own.value); });
      const extra = SLOTS.map((_, i) => i).filter((i) => checks[i].checked && i !== Number(own.value));
      u.say(el("ul", { className: "sim-slots" }, ...SLOTS.map((s, i) => el("li", { className: i === Number(own.value) ? "own" : extra.includes(i) ? "taken" : "" }, `${s}: `, i === Number(own.value) ? "this item" : extra.includes(i) ? "also taken by it" : "free"))));
      u.bytes("Extra Slots in the file:", [...i32(extra.length), ...Array.from({ length: 9 }, (_, i) => extra[i] ?? 9)]);
    };
    u.table(["Byte", "Slot"], [...SLOTS.map((s, i) => [hex([i]), s]), ["09", "Unused"]].map((r, i) => { r.pick = i; return r; }), (i) => { if (checks[i] && !checks[i].disabled) checks[i].checked = !checks[i].checked; }, { note: "All values of a slot byte" });
    u.run();
  };

  // 13: light; PlayerSightRange: 1 + what is worn, at most 6
  SIMS[13] = async (box) => {
    const u = ui(box, "Simulator: a dark world");
    const range = u.number("Light Range", 5, 0, 100), T = 16, W = 21, H = 13;
    const [c, g] = u.canvas(W * T, H * T, 1, "How far the player sees in a dark world");
    const bg = rows.get(14), dirt = await sheet(rows.get(2)[2]), img = await sheet(bg[2]);
    const total = () => Math.max(0, Math.min(6, 1 + whole(range.value, -1000, 1000)));
    u.update = () => {
      const n = total();
      stage(g, c);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const ground = y > 8, s = ground ? dirt : img, [cx, cy] = ground ? cellIn(2, W, H - 9, x, y - 9) : cellIn(14, 3, 3, 1, 1);
        if (s) g.drawImage(s, cx * 32, cy * 32, 32, 32, x * T, y * T, T, T);
      }
      g.save(); g.scale(0.5, 0.5); drawAvatar(g, 20 * T + 3, 17 * T - 14, {}); g.restore();
      g.fillStyle = "rgba(0,0,0,.93)";
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (Math.hypot(x - 10, y - 8) > n) g.fillRect(x * T, y * T, T, T);
      u.say(`The player sees ${n} block${n === 1 ? "" : "s"} far: 1 without any light, plus ${whole(range.value, -1000, 1000)} from this item.`, ...(1 + whole(range.value, -1000, 1000) > 6 ? ["6 is the most the game allows, so a higher value changes nothing."] : []));
      u.bytes("In the file:", i32(whole(range.value, -1000, 1000)));
    };
    u.table(["Value", "How far you see", "Used by"], [0, 1, 2, 3, 4, 5, 6].map((v) => [v, v >= 5 ? (v === 5 ? "6 blocks, the most possible" : "6 blocks, same as 5; so does any higher number") : `${v + 1} block${v ? "s" : ""}`, () => examples(D.uses.light[v])]), (v) => { range.value = v; });
    box.append(el("p", { className: "sim-foot" }, "Light from several worn items is added together. Older light sources, such as the Hand Torch, have theirs in the client by ID. The picture leaves out walls, which also block the view."));
    u.run();
  };

  // 14: original item
  SIMS[14] = (box) => {
    const u = ui(box, "Simulator: original item");
    const id = u.number("Original Item ID", 11306, 0, 65535), flag = u.check("Variant Version (render flag)", true);
    u.update = () => {
      const n = whole(id.value, 0, 65535), r = rows.get(n), config = D.configs.find((k) => k[1].includes(n));
      const out = !n ? "0: it isn't a version of another item. Nothing changes." : !r ? "No item has this ID, so nothing changes." : !flag.checked ? "The ID is saved, but without the render flag Variant Version the drawing code skips it." : `The game draws it with ${r[1]}'s drawing code, using this item's own texture. If ${r[1]} has no code of its own, nothing changes.`;
      u.say(...(r && n ? [named(n)] : []), out, ...(r && n && config ? [`${r[1]} uses the Config File ${config[0]}.`] : []));
      u.bytes("In the file:", i32(n));
    };
    u.table(["Value", "Item with this value", "Original"], [[0, "All other items", "None"], ...D.variants.map(([a, b]) => [b, () => named(a), () => named(b)])], (v) => { id.value = v; }, { note: "All values in items.dat" });
    box.append(el("p", { className: "sim-foot" }, "Any item ID in the file is possible."));
    u.run();
  };

  // 15: chairs (chair-view.js)
  SIMS[15] = async (box) => {
    const u = ui(box, "Simulator: sitting on a chair");
    const chair = u.select("Chair", D.chairs.map(([id]) => [id, nameOf(id)])), is = u.check("It is a chair", true), left = u.check("Facing left");
    const fields = ChairView.FIELDS.map((l) => u.number(l, 0, -64, 64)), arm = u.text("Chair Arm Sprite", "");
    const [c] = u.canvas(ChairView.SIZE, ChairView.SIZE, 2.5, "A player sitting on the chair");
    const load = async () => { const d = D.chairs.find((k) => k[0] === Number(chair.value)); ChairView.parse(d[1]).values.forEach((v, i) => { fields[i].value = v; }); arm.value = d[2]; is.checked = true; u.run(); };
    chair.addEventListener("input", load);
    u.update = async () => {
      const v = fields.map((f) => whole(f.value, -2147483648, 2147483647)), state = { on: is.checked, values: v }, block = el("canvas"), sprite = arm.value.trim();
      u.bytes("Chair Info in the file:", ChairView.bytes(state));
      await ItemIcons.draw(block, itemOf(chair.value));
      const found = await ChairView.draw(c, block, state, sprite, left.checked);
      u.say(is.checked ? `The player is moved ${Math.abs(v[0])} pixels ${v[0] < 0 ? "backward" : "forward"} and ${Math.abs(v[1])} pixels ${v[1] < 0 ? "up" : "down"}. X turns around with the player.` : "Not a chair: nobody can sit on it, and these numbers do nothing.", !sprite ? "No armrest." : `Cell ${v[2]}, ${v[3]} of ${sprite} is drawn over the player.${found ? "" : " This site doesn't have that texture."}`);
    };
    u.table(["Chair", "Player X, Y", "Armrest cell", "Armrest X, Y", "Chair Arm Sprite"], D.chairs.map(([id, t, a]) => { const v = ChairView.parse(t).values, r = [nameOf(id), `${v[0]}, ${v[1]}`, `${v[2]}, ${v[3]}`, `${v[4]}, ${v[5]}`, a || "None"]; r.pick = id; return r; }), (id) => { chair.value = id; load(); }, { note: "All chairs in items.dat" });
    box.append(el("p", { className: "sim-foot" }, "Any whole number works, also below 0. The first byte is 00 (not a chair) or 01 (chair). Older chairs have their position in the client, by ID. The editor has the same picture under Chair, where you can drag the player."));
    await load();
  };

  // 16 and 18: config files and their hash
  const hash = (bytes) => { let h = 0x55555555; for (const b of bytes) h = ((h >>> 27) + (h << 5) + b) | 0; return h; };
  SIMS[16] = (box) => {
    const u = ui(box, "Simulator: which config file");
    const name = u.text("Config File", "RoyalClamCruiser.xml"), files = D.configs;
    name.value = files.find((f) => f[1].includes(14084))?.[0] || files[0][0];
    u.update = () => {
      const f = files.find((k) => k[0].toLowerCase() === name.value.trim().toLowerCase());
      u.say(...(!name.value.trim() ? ["Empty: the item is drawn from its texture, or by the code the client has for its ID."] : f ? [...f[1].slice(0, 6).map(named), f[3] ? "The client has this file, so the item is drawn the way it says." : "items.dat names this file, but the v5.63 macOS client doesn't come with it."] : ["No item uses this name. It only works if the client has a file with it in GameData/ItemRenderers."]));
      u.bytes("In the file:", str(name.value.trim()));
    };
    u.table(["Config File", "Item", "In the client"], files.map((f) => [f[0], () => el("span", {}, ...f[1].slice(0, 3).map(named)), f[3] ? "Yes" : "No"]), (v) => { name.value = v; }, { note: "All config files in items.dat" });
    u.run();
  };
  SIMS[18] = (box) => {
    const u = ui(box, "Simulator: work out a hash");
    const file = el("input", { type: "file", accept: ".xml" }), number = u.number("Config File Hash", D.configs.find((f) => f[1].includes(14084))?.[2] ?? 0, -2147483648, 2147483647);
    u.form.prepend(el("label", {}, el("span", {}, "Your XML file"), file));
    let from = "";
    file.addEventListener("change", async () => { const f = file.files[0]; if (!f) return; number.value = hash(new Uint8Array(await f.arrayBuffer())); from = f.name; u.run(); });
    number.addEventListener("input", () => { from = ""; });
    u.update = () => {
      const n = whole(number.value, -2147483648, 4294967295) | 0, f = D.configs.find((k) => (k[2] | 0) === n && n);
      u.say(...(from ? [`This is the hash of ${from}. The file stays in your browser.`] : []), !n ? "0: no config file." : f ? `The same hash as ${f[0]} in items.dat.` : "No item in items.dat has this hash.");
      u.bytes("In the file:", i32(n));
    };
    u.table(["Hash", "Config File", "Item"], D.configs.map((f) => [Number(f[2]) | 0, f[0], () => named(f[1][0])]), (v) => { from = ""; number.value = v; }, { note: "All hashes in items.dat", open: false });
    box.append(el("p", { className: "sim-foot" }, "Any 4-byte number can be saved, but only the file's own hash is right for it. Change one letter in the XML and the hash changes."));
    u.run();
  };

  // 17: particle numbers
  const words = (n) => (n ? n.toLowerCase().replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()) : "");
  SIMS[17] = (box) => {
    const u = ui(box, "Simulator: which effect");
    const id = u.number("Player Hit Effect", 1815, 0, D.particles.length - 1);
    u.update = () => {
      const n = whole(id.value, -2147483648, 2147483647), p = D.particles[n];
      u.say(...(n <= 0 ? ["No effect. The game only looks at numbers above 0."] : p ? [el("p", { className: "sim-big" }, words(p)), el("p", {}, "The hit player shows ", el("code", {}, `PE_NEW_${p}`), "."), ...(D.uses.hit[n] ? [examples(D.uses.hit[n])] : [])] : [`The v5.43 client has no effect with this number; its last one is ${D.particles.length - 1}. Newer clients can have more.`]), "Items with a hit effect in the client's code keep that one.");
      u.bytes("In the file:", i32(n));
    };
    u.table(["Value", "Effect", "Name in the client"], D.particles.map((p, i) => (p ? [i, i ? words(p) : "No effect", `PE_NEW_${p}`] : null)).filter(Boolean), (v) => { id.value = v; }, { note: "All effects (v5.43 client)" });
    u.run();
  };

  // 19: random sprites
  SIMS[19] = async (box) => {
    const u = ui(box, "Simulator: placing 40 blocks");
    const item = u.select("Block", D.randoms.map(([id]) => [id, nameOf(id)])), on = u.check("Random Sprite is on", true), step = u.number("Cells further", 16, -1000, 1000), chance = u.number("Chance (%)", 25, 0, 100);
    const [c, g] = u.canvas(320, 128, 1, "Placed blocks, some with the other picture");
    let seeds = Array.from({ length: 40 }, Math.random), img = null;
    const load = async () => { const id = Number(item.value), b = new DataView(Uint8Array.from(D.randoms.find((k) => k[0] === id)[1].split(" "), (h) => parseInt(h, 16)).buffer); step.value = b.getInt32(1, true); chance.value = b.getFloat32(5, true); img = await sheet(rows.get(id)[2]); u.run(); };
    item.addEventListener("input", load);
    u.button("Place them again", () => { seeds = seeds.map(Math.random); u.run(); });
    const info = (id) => { const r = rows.get(id); return r && { spread: r[5], flag62: r[14] & 1, tx: r[3], ty: r[4] }; };
    u.update = () => {
      const id = Number(item.value), n = whole(step.value, -100000, 100000), p = Math.max(0, Math.min(100, Number(chance.value) || 0));
      const w = { width: 10, height: 4, tiles: seeds.map(() => ({ fg: id, bg: 0, flags: 0 })) };
      stage(g, c);
      let other = 0;
      if (img) seeds.forEach((s, i) => {
        const x = i % 10, y = Math.floor(i / 10), cols = Math.floor(img.width / 32);
        let [cx, cy] = WorldTiles.cell(w, x, y, 0, info(id), WorldTiles.frame(w, x, y, 0, info), () => false);
        if (on.checked && s * 100 < p) { other++; const v = cy * cols + cx + n; cx = ((v % cols) + cols) % cols; cy = Math.floor(v / cols); }
        g.drawImage(img, cx * 32, cy * 32, 32, 32, x * 32, y * 32, 32, 32);
      });
      u.say(on.checked ? `${other} of 40 got the other picture, ${n} cells further.` : "Off: every block looks the same.", "In the game the server decides when a block is placed; the block then keeps its picture.");
      u.bytes("Random Sprite in the file:", [on.checked ? 1 : 0, ...i32(n), ...f32(p)]);
    };
    u.table(["Bytes", "Meaning", "Possible values"], [["1", "On or off", "00 off, 01 on"], ["2 to 5", "How many cells further, counted left to right, then down", "Any whole number. 0 changes nothing."], ["6 to 9", "Chance in percent, as a float", "0 never, 100 always"]], null, { note: "Possible values" });
    u.table(["Item", "Cells further", "Chance"], D.randoms.map(([id, t]) => { const b = new DataView(Uint8Array.from(t.split(" "), (h) => parseInt(h, 16)).buffer), r = [nameOf(id), b.getInt32(1, true), `${b.getFloat32(5, true)}%`]; r.pick = id; return r; }), (id) => { item.value = id; load(); }, { note: "All items that use it" });
    await load();
  };

  // 20 and 21: hidden parts and the transform switch
  const PARTS = [["Head", "The head is gone, with the hat and hair."], ["Face", "The face is gone, with the face item."], ["Body", "The body is gone, with the shirt."], ["Front arm", "The front arm is gone."], ["Back arm", "The back arm is gone."], ["Legs", "The legs and feet are gone, with pants and shoes."]];
  SIMS[20] = async (box) => {
    const u = ui(box, "Simulator: hiding the player");
    const value = u.number("Hide Parts", 1, 0, 255), set = el("div", { className: "sim-flags" });
    const checks = PARTS.map(([n], i) => { const c = el("input", { type: "checkbox" }); c.addEventListener("input", () => { value.value = checks.reduce((a, k, b) => (k.checked ? a | (1 << b) : a), 0); u.run(); }); set.append(el("label", { className: "sim-check" }, c, el("span", {}, n))); return c; });
    u.add(set);
    const dressed = u.check("Wear clothes", true);
    const [c, g] = u.canvas(80, 80, 3, "A player with some parts hidden");
    const wear = await Promise.all([34, 36, 42, 44, 48].map(async (id) => { const r = rows.get(id); return r && r[6] === 20 ? { slot: r[7], img: await sheet(r[2]), x: r[3], y: r[4] } : null; }));
    u.update = () => {
      const n = whole(value.value, 0, 255);
      checks.forEach((k, i) => { k.checked = !!(n & (1 << i)); });
      const on = PARTS.filter((_, i) => n & (1 << i));
      u.say(...(on.length ? on.map((p) => p[1]) : ["Everything is drawn."]), ...(n > 63 ? ["64 and 128 aren't used by any part."] : []));
      u.bytes("In the file:", [n]);
    };
    u.paint((now) => { stage(g, c); drawAvatar(g, 28, 42, { now, hide: whole(value.value, 0, 255), wear: dressed.checked ? wear.filter(Boolean) : [] }); });
    u.table(["Value", "Part", "What happens"], [[0, "None", "Everything is drawn."], ...PARTS.map(([n, t], i) => [1 << i, n, t]), [63, "All six", "Nothing of the player is left."]], (v) => { value.value = v; });
    box.append(el("p", { className: "sim-foot" }, "Add the numbers to hide several parts: 1 + 2 = 3 hides the head and the face. No item in the current items.dat uses it. In the client the head and body are cut from their own pictures, so the edge at the neck can differ a little."));
    u.run();
  };
  SIMS[21] = (box) => {
    const u = ui(box, "Simulator: the two bytes");
    const parts = u.number("Hide Parts (low byte)", 0, 0, 255), on = u.check("Transform (high byte)", true), config = u.check("The item has a Config File", true);
    u.update = () => {
      const p = whole(parts.value, 0, 255), n = p + (on.checked ? 256 : 0);
      u.say(el("p", { className: "sim-big" }, `Hide Parts / Transform = ${n}`), p ? `Hides: ${bitList(p, PARTS.map((k) => k[0].toLowerCase()))}.` : "Hides nothing.",
        !on.checked ? "Doesn't transform the player." : config.checked ? "The item can transform the player. Its config file draws both forms. The special punch and the marks it leaves on blocks only work while transformed." : "The switch is on, but only the drawing code for config files looks at it, so without one nothing happens.");
      u.bytes("In the file:", i16(n));
    };
    u.table(["Value", "What happens", "Used by"], [[0, "Nothing is hidden and nothing transforms.", () => examples(D.uses.hide[0])], ["1 to 63", "Hides parts of the player; see version 20.", () => examples()], [256, "Transforms the player.", () => examples(D.uses.hide[256])], ["257 to 319", "Both: transforms, and hides the parts of the value minus 256.", () => examples()]].map((r) => { r.pick = r[0] === 0 ? 0 : r[0] === 256 ? 256 : r[0].startsWith("1 ") ? 1 : 257; return r; }), (v) => { parts.value = v & 255; on.checked = v >= 256; });
    u.run();
  };

  // 22: descriptions
  SIMS[22] = (box) => {
    const u = ui(box, "Simulator: the info window");
    const pick = u.select("Item", D.descriptions.map(([id]) => [id, nameOf(id)])), text = u.long("Description", D.descriptions[0][1]);
    pick.addEventListener("input", () => { text.value = D.descriptions.find((d) => d[0] === Number(pick.value))[1]; u.run(); });
    u.update = () => {
      const p = el("p");
      GameText.render(p, text.value);
      u.say(el("div", { className: "sim-window" }, el("p", {}, icon(pick.value), el("b", {}, `About ${nameOf(pick.value)}`)), p), `${text.value.length} letter${text.value.length === 1 ? "" : "s"}. The length has 2 bytes, so 65,535 is the most the file can hold.`);
      u.bytes("In the file:", text.value.length > 60 ? `${hex(str(text.value).slice(0, 40))} …` : str(text.value));
    };
    u.table(["Text", "What it shows"], [["(empty)", "An empty window."], ["No info.", "What seeds and items without a description have."], ["`4text``", "Red text: color codes work here as in other game texts."]].map((r, i) => { r.pick = ["", "No info.", "`4Careful!`` It bites."][i]; return r; }), (v) => { text.value = v; }, { note: "Possible values" });
    box.append(el("p", { className: "sim-foot" }, "A sketch of the window, not the game's own."));
    u.run();
  };

  // 23: recipes
  SIMS[23] = (box) => {
    const u = ui(box, "Simulator: splice two seeds");
    const listId = "sim_seeds", used = [...new Set(D.recipes.flatMap((r) => [r[1], r[2]]))].sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
    const options = used.map((id) => [id, nameOf(id)]), a = u.select("Ingredient 1", options, 3), b = u.select("Ingredient 2", options, 11);
    const time = (s) => { const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return [[d, "d"], [h, "h"], [m, "m"], [x, "s"]].filter(([n]) => n).map(([n, t]) => n + t).join(" ") || "0s"; };
    u.update = () => {
      const x = Number(a.value), y = Number(b.value), hits = D.recipes.filter((r) => (r[1] === x && r[2] === y) || (r[1] === y && r[2] === x));
      u.say(...(hits.length ? hits.flatMap((r) => [named(r[0]), `Grows in ${time(r[3])}.`]) : ["No item in items.dat has these two ingredients."]));
      u.bytes("On the seed they make:", [...i32(x), ...i32(y)]);
    };
    u.table(["Seed", "Ingredient 1", "Ingredient 2", "Grows in"], D.recipes.map((r) => { const q = [nameOf(r[0]), `${nameOf(r[1])} (${r[1]})`, `${nameOf(r[2])} (${r[2]})`, time(r[3])]; q.pick = r; return q; }), (r) => { a.value = r[1]; b.value = r[2]; }, { note: "All recipes in items.dat" });
    box.append(el("p", { className: "sim-foot" }, "0 in both fields means no recipe. Any other seed's ID is possible."));
    u.run();
  };

  // 24: slipping; NetAvatar::ProcessAcceleration (0.15 on ice) and no braking (C_PLAYER_DRAG 1200) while on ice
  SIMS[24] = async (box) => {
    const u = ui(box, "Simulator: walk, then let go");
    const slip = u.select("Slippery", [[0, "0: No effect"], [1, "1: Makes you slip"], [2, "2: Prevents slipping"]], 1), ground = u.select("Ground", [["dirt", "Dirt"], ["ice", "Ice"]]), other = u.check("Something else worn makes you slip");
    const [c, g] = u.canvas(352, 96, 1, "A player walking and stopping");
    const dirt = await sheet(rows.get(2)[2]), ice = await sheet(rows.get(440)[2]);
    let x = 10, v = 0, t = 0, before = 0;
    const slippery = () => (ground.value === "ice" || slip.value === "1" || other.checked) && slip.value !== "2";
    u.update = () => {
      x = 10; v = 0; t = 0;
      u.say(slippery() ? "The player slips: speeding up is much slower, and nothing brakes when you let go." : "The player walks normally and stops right away.", ...(slip.value === "2" && (ground.value === "ice" || other.checked) ? ["2 wins over ice and over other slippery clothes."] : []));
      u.bytes("In the file:", i32(Number(slip.value)));
    };
    u.paint((now) => {
      const dt = Math.min(0.05, (now - before) / 1000 || 0); before = now; t += dt;
      const push = t > 0.4 && t < 1.2, on = slippery();
      if (push) v = Math.min(250, v + 1200 * (on ? 0.15 : 1) * dt); else if (!on) v = Math.max(0, v - 1200 * dt);
      x += v * dt;
      if (t > 3.2 || x > 330) { x = 10; v = 0; t = 0; }
      stage(g, c);
      for (let i = 0; i < 11; i++) {
        const isIce = ground.value === "ice", [cx, cy] = cellIn(isIce ? 440 : 2, 11, 1, i, 0), s = isIce ? ice : dirt;
        if (s) g.drawImage(s, cx * 32, cy * 32, 32, 32, i * 32, 64, 32, 32);
      }
      drawAvatar(g, Math.round(x), 34, { clip: push && v > 5 ? "walk_right" : "idle_right", now });
      g.fillStyle = push ? "#2f9e44" : "#c92a2a"; g.font = '11px "GK Gothic", "Century Gothic", CenturyGothic, Verdana, sans-serif'; g.fillText(push ? "walking" : "let go", 6, 14);
    });
    u.table(["Value", "What happens", "Used by"], [[0, "Nothing changes.", () => examples(D.uses.slip[0])], [1, "The wearer slips on every block, as if it were ice.", () => examples(D.uses.slip[1])], [2, "The wearer doesn't slip, not even on ice.", () => examples(D.uses.slip[2])]], (n) => { slip.value = n; });
    box.append(el("p", { className: "sim-foot" }, "It is a 4-byte number, but the client only knows these three. The speed in the picture is simplified."));
    u.run();
  };

  // 25: hit effect file
  SIMS[25] = (box) => {
    const u = ui(box, "Simulator: a hit");
    const name = u.text("Player Hit Effect File", "BandageCannonPlayerHitFx"), ms = u.number("Player Hit Effect Time (ms)", 3000, 0, 60000, 100), old = u.number("Player Hit Effect (version 17)", 0, 0, D.particles.length - 1);
    const bar = el("div", { className: "sim-bar" }, el("span"));
    let hit = -1e9;
    const works = () => name.value.trim() && whole(ms.value, 0, 1e9) >= 1;
    u.button("Hit the player", () => { hit = performance.now(); });
    u.out.prepend(bar);
    u.update = () => {
      const n = name.value.trim(), have = D.worldRenderers.includes(n), o = whole(old.value, 0, 1e9);
      u.say(works() ? `The hit player shows ${n}.xml for ${(whole(ms.value, 0, 1e9) / 1000).toLocaleString("en")} seconds.` : o && D.particles[o] ? `File or time is missing, so the game uses version 17: ${words(D.particles[o])}.` : "File or time is missing, and there is no effect from version 17: nothing is shown.",
        ...(works() && !have ? [/\.xml$/i.test(n) ? "Leave out .xml: the game adds it." : "The client has no file with this name, so nothing would show."] : []));
      u.bytes("In the file:", [...str(n), ...i32(whole(ms.value, 0, 1e9))]);
    };
    u.paint((now) => { const left = works() ? Math.max(0, 1 - (now - hit) / whole(ms.value, 1, 1e9)) : 0; bar.firstChild.style.width = `${left * 100}%`; });
    u.table(["File", "Used by"], D.worldRenderers.map((f) => [f, () => examples(D.uses.hitfile[f])]), (v) => { name.value = v; }, { note: "All files in GameData/WorldRenderers (v5.63)" });
    box.append(el("p", { className: "sim-foot" }, "The bar shows how long the effect stays. Most of these files were made for something else, such as a boss's shots, so not all of them look right on a player."));
    u.run();
  };

  // 26: climbing
  SIMS[26] = async (box) => {
    const u = ui(box, "Simulator: a wall to climb");
    const climb = u.select("Can Climb", [[0, "0: No"], [1, "1: Yes"]], 1), wall = u.select("Block", [[3586, "Climbing Wall (type Climb)"], [10, "Rock (type Normal)"]]);
    const [c, g] = u.canvas(160, 160, 1.5, "A player at the wall");
    const imgs = new Map(await Promise.all([3586, 10, 2].map(async (id) => [id, await sheet(rows.get(id)[2])])));
    u.update = () => {
      const type = wall.value === "3586";
      u.say(!type ? "This block isn't of the type Climb, so the value doesn't matter: a solid block is just in the way." : climb.value === "1" ? "The player holds on to the wall and can climb it." : "The player can't hold on, unless another worn item can climb.");
      u.bytes("In the file:", [Number(climb.value)]);
    };
    u.paint((now) => {
      stage(g, c);
      const put = (id, x, y) => { const r = rows.get(id), i = imgs.get(id), [cx, cy] = id === 2 ? cellIn(2, 5, 1, x, 0) : [r[3], r[4]]; if (i) g.drawImage(i, cx * 32, cy * 32, 32, 32, x * 32, y * 32, 32, 32); };
      const type = wall.value === "3586", up = type && climb.value === "1";
      for (let y = 0; y < 4; y++) put(Number(wall.value), type ? 2 : 3, y);
      for (let x = 0; x < 5; x++) put(2, x, 4);
      const k = (now / 3000) % 1, y = up ? 98 - (k < 0.8 ? k / 0.8 : 1) * 90 : 98 - Math.abs(Math.sin(now / 400)) * 22;
      drawAvatar(g, 67, y, { clip: up ? "walk_right" : "rise_right", now });
    });
    u.table(["Value", "What happens", "Used by"], [[0, "The item doesn't help with climbing.", () => examples(D.uses.climb[0])], [1, "The wearer can climb blocks of the type Climb.", () => examples(D.uses.climb[1])]], (v) => { climb.value = v; });
    box.append(el("p", { className: "sim-foot" }, "Older climbing items, such as the ones for the Climbing Wall, have it in the client by ID. The blocks of this type are Climbing Wall and Climbing Rocks. The picture shows the idea, not the game's own climbing pose."));
    u.run();
  };

  // 27: name color
  SIMS[27] = (box) => {
    const u = ui(box, "Simulator: a colored name");
    const code = u.text("Name Color", "6", { maxLength: 8 }), name = u.text("Name", nameOf(14366));
    u.update = () => {
      const k = code.value, known = k.length === 1 && GameText.COLORS[k], p = el("p", { className: "sim-name" });
      GameText.render(p, k ? `\`${k}${name.value}\`\`` : name.value);
      u.say(p, !k ? "Empty: the name keeps its normal color." : known ? el("p", {}, "The game writes it as ", el("code", {}, `\`${k}${name.value}\`\``), ".") : k.length > 1 ? "Only the first character is the color code; the rest becomes part of the name." : "Not a color code, so the color doesn't change.");
      u.bytes("In the file:", str(k));
    };
    u.table(["Code", "Color", "Used by"], Object.entries(GameText.COLORS).map(([k, v]) => [k, () => el("span", { className: "sim-uses" }, Object.assign(el("i", { className: "sim-swatch" }), { style: `background:${v}` }), v), () => examples(D.uses.color[k])]), (v) => { code.value = v; }, { note: "All color codes" });
    box.append(el("p", { className: "sim-foot" }, "The codes are case-sensitive. ", el("a", { href: "../rtfont/" }, "More about color codes"), "."));
    u.run();
  };

  // ---- start: nothing is loaded until a simulator is near ----
  let data;
  const ready = () => data ||= (async () => {
    const [sim, items, body] = await Promise.all([json("assets/data/docs/items-sim.json"), json("assets/data/items.json"), json("assets/data/docs/walk-avatar.json")]);
    D = sim; rows = new Map(items.items.filter(Boolean).map((r) => [r[0], r])); rec = body;
    tex = await Promise.all(rec.tex.map(async (t) => ({ ...t, img: await loadImg(TEX + t.name + ".png") })));
    window.ItemsGuideLookup = itemOf;
    ItemIcons.setLookup(itemOf);
  })();
  const near = new IntersectionObserver((list) => {
    for (const e of list) {
      if (!e.isIntersecting) continue;
      near.unobserve(e.target);
      ready().then(() => { e.target.replaceChildren(); return SIMS[e.target.dataset.sim](e.target); }).catch((err) => { console.error(err); e.target.replaceChildren(el("p", { className: "muted" }, "The simulator couldn't be loaded.")); });
    }
  }, { rootMargin: "700px" });
  for (const b of boxes) { b.append(el("p", { className: "muted" }, "Loading the simulator…")); near.observe(b); }
})();
