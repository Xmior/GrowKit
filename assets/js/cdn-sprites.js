// Sprite changes of one cache: every texture that is new or changed since the cache before, cut into the
// pieces the game uses, and each piece shown before and after.
//   item sheets (from items.dat)    32 px cells, one card per item box (assets/data/cdn/item-cells.json)
//   store_buttons*.rttex            256 x 160 store buttons, 5 columns by 8 rows
//   anything else                   the changed areas found in the pixels, or the whole texture
// A piece that was empty before is "new"; one that held pixels is "changed". New item cells that no item in the
// site's items.dat uses are listed on their own, and gathered into probable items with their icon, renderer XML
// and sounds (the idea comes from GTDumper, github.com/inspectsoftware/GTDumper).
const CDNSprites = (() => {
  const { el } = CDN;
  const CELL = 32;
  const STORE = { w: 256, h: 160 };
  const MAX_CARDS = 400;
  // Sheets cut into 32 px item cells even when no item is on them yet (a brand new tiles_page19)
  const ITEM_SHEET = /^game\/(tiles_page|player_)\w*\.rttex$/i;
  // A cell of these sheets is two squares: shoes are two rows high, long hand items two columns wide.
  // Their _icon sheets keep the shoes' layout, but have one square per long hand item.
  const unitOf = (name) => (/\/player_feet/i.test(name) ? { w: 1, h: 2 } : /\/player_longhanditem\d*\.rttex$/i.test(name) ? { w: 2, h: 1 } : { w: 1, h: 1 });
  const iconBase = (name) => name.toLowerCase().replace(/_icon\.rttex$/, ".rttex");
  let cells = null;

  const loadCells = () => (cells ||= fetch(`${GK.root}assets/data/cdn/item-cells.json`).then((r) => r.json()).catch(() => ({})));

  // Decoded texture cropped to its real size: { w, h, px } with straight RGBA.
  async function texture(id, folder, name) {
    const bytes = await CDN.fetchBytes(id, folder, name);
    const m = RT.magic(bytes);
    if (m !== "RTPACK" && m !== "RTTXTR") return null;
    const t = RT.decodeTexture(RT.unpack(bytes));
    const w = t.originalWidth || t.width, h = t.originalHeight || t.height;
    const px = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) px.set(t.rgba.subarray(y * t.width * 4, (y * t.width + w) * 4), y * w * 4);
    return { w, h, px };
  }

  // Visible pixels that differ: two fully clear pixels are equal whatever colour they hold.
  function changedAt(a, b, i) {
    if (a[i + 3] === 0 && b[i + 3] === 0) return false;
    return a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2] || a[i + 3] !== b[i + 3];
  }
  const filled = (t, x, y, w, h) => {
    for (let yy = y; yy < Math.min(y + h, t.h); yy++) for (let xx = x; xx < Math.min(x + w, t.w); xx++) if (t.px[(yy * t.w + xx) * 4 + 3]) return true;
    return false;
  };
  function diffIn(a, b, x, y, w, h) {
    let n = 0;
    for (let yy = y; yy < Math.min(y + h, b.h); yy++) for (let xx = x; xx < Math.min(x + w, b.w); xx++) if (changedAt(a.px, b.px, (yy * b.w + xx) * 4)) n++;
    return n;
  }

  // The pieces of a texture: [{x, y, w, h, label}] in pixels.
  function pieces(name, t, itemCells) {
    const base = name.split("/").pop().toLowerCase();
    if (/^store_buttons\d*\.rttex$/.test(base)) {
      const out = [];
      for (let r = 0; r * STORE.h < t.h; r++) for (let c = 0; c * STORE.w < t.w; c++) {
        out.push({ x: c * STORE.w, y: r * STORE.h, w: STORE.w, h: STORE.h, label: `Store button, column ${c + 1}, row ${r + 1}`, kind: "store" });
      }
      return out;
    }
    // An _icon sheet holds the inventory icons of its base texture, in the same cells
    let items = itemCells[name.toLowerCase()] || itemCells[name.toLowerCase().replace(/_icon\.rttex$/, ".rttex")];
    if (items && /player_longhanditem\d*_icon/i.test(name)) items = items.map(([x, y, w, h, id, n, fr = []]) => [x / 2, y, 1, h, id, n, fr.map(([a, b]) => [a / 2, b])]);
    if (items || ITEM_SHEET.test(name)) {
      const out = [], taken = new Set(), unit = unitOf(name);
      for (const [cx, cy, cw, ch, id, itemName, frames = []] of items || []) {
        const key = `${cx},${cy}`;
        if (taken.has(key)) continue; // several items share a cell: the first names it, the rest are listed with it
        taken.add(key);
        const sharing = items.filter((i) => i[0] === cx && i[1] === cy).map((i) => `${i[5]} (${i[4]})`);
        // The item's other frames (animation, renderer XML) are drawn beside its first cell
        const boxes = [[cx, cy], ...frames].map(([fx, fy]) => ({ x: fx * CELL, y: fy * CELL, w: cw * CELL, h: ch * CELL }));
        for (const [fx, fy] of frames) taken.add(`${fx},${fy}`);
        out.push({ ...boxes[0], boxes, label: sharing.join(", ") + (frames.length ? ` · ${boxes.length} frames` : ""), item: id, itemName, kind: "item" });
      }
      // Cells no item points at are still part of the sheet
      const covered = new Uint8Array(Math.ceil(t.w / CELL) * Math.ceil(t.h / CELL));
      const cols = Math.ceil(t.w / CELL);
      for (const p of out) for (const b of p.boxes) for (let y = Math.floor(b.y / CELL); y < (b.y + b.h) / CELL; y++) for (let x = Math.floor(b.x / CELL); x < (b.x + b.w) / CELL && x < cols; x++) covered[y * cols + x] = 1;
      for (let y = 0; y * CELL < t.h; y += unit.h) for (let x = 0; x < cols; x += unit.w) {
        let hit = false; // any square of a two-square cell that is in use takes the whole cell
        for (let dy = 0; dy < unit.h; dy++) for (let dx = 0; dx < unit.w; dx++) hit ||= covered[(y + dy) * cols + x + dx];
        if (!hit) out.push({ x: x * CELL, y: y * CELL, w: unit.w * CELL, h: unit.h * CELL, label: `Cell ${x / unit.w}, ${y}`, kind: "cell" });
      }
      return out;
    }
    return null;
  }

  // Changed areas when nothing says how the texture is laid out: changed 8 px blocks, grouped when they touch.
  function regions(a, b) {
    const B = 8, gw = Math.ceil(b.w / B), gh = Math.ceil(b.h / B);
    const hit = new Uint8Array(gw * gh);
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
      const on = a ? changedAt(a.px, b.px, (y * b.w + x) * 4) : b.px[(y * b.w + x) * 4 + 3] > 0;
      if (on) hit[((y / B) | 0) * gw + ((x / B) | 0)] = 1;
    }
    const seen = new Uint8Array(gw * gh), out = [];
    for (let s = 0; s < hit.length; s++) {
      if (!hit[s] || seen[s]) continue;
      let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
      const stack = [s];
      seen[s] = 1;
      while (stack.length) {
        const k = stack.pop(), gx = k % gw, gy = (k / gw) | 0;
        x0 = Math.min(x0, gx); y0 = Math.min(y0, gy); x1 = Math.max(x1, gx); y1 = Math.max(y1, gy);
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nx = gx + dx, ny = gy + dy, n = ny * gw + nx;
          if (nx >= 0 && ny >= 0 && nx < gw && ny < gh && hit[n] && !seen[n]) { seen[n] = 1; stack.push(n); }
        }
      }
      out.push({ x: x0 * B, y: y0 * B, w: Math.min(b.w, (x1 + 1) * B) - x0 * B, h: Math.min(b.h, (y1 + 1) * B) - y0 * B, kind: "area" });
    }
    // Many scattered areas, or one that covers most of it: the whole texture reads better
    const area = out.reduce((s, r) => s + r.w * r.h, 0);
    if (out.length > 24 || area > b.w * b.h * 0.5) return [{ x: 0, y: 0, w: b.w, h: b.h, kind: "whole" }];
    return out;
  }

  // A piece is one box, or an item's frames: several boxes of one size, drawn side by side.
  const boxesOf = (p) => p.boxes || [p];
  const anyFilled = (t, p) => boxesOf(p).some((b) => filled(t, b.x, b.y, b.w, b.h));
  const anyDiff = (a, b, p) => boxesOf(p).some((x) => diffIn(a, b, x.x, x.y, x.w, x.h));

  function crop(t, p, red) {
    const boxes = boxesOf(p), W = p.w * boxes.length;
    const canvas = el("canvas", { width: W, height: p.h, class: "sprite-crop" });
    if (!t) return canvas;
    const img = new ImageData(W, p.h);
    for (let k = 0; k < boxes.length; k++) for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
      const sx = boxes[k].x + x, sy = boxes[k].y + y;
      if (sx >= t.w || sy >= t.h) continue;
      const s = (sy * t.w + sx) * 4, d = (y * W + k * p.w + x) * 4;
      if (red && changedAt(red.px, t.px, s)) { img.data[d] = 255; img.data[d + 1] = 40; img.data[d + 2] = 40; img.data[d + 3] = 255; continue; }
      img.data.set(t.px.subarray(s, s + 4), d);
      if (red) img.data[d + 3] = t.px[s + 3] * 0.3;
    }
    canvas.getContext("2d").putImageData(img, 0, 0);
    // Small sprites are drawn bigger, large ones fit the card
    const scale = Math.max(1, Math.min(4, Math.floor(128 / Math.max(p.w, p.h))));
    canvas.style.width = `${Math.min(W * scale, Math.max(320, p.w * scale))}px`;
    return canvas;
  }

  function card(file, p, before, after, kind) {
    const where = `${p.x}, ${p.y} · ${p.w}×${p.h}`;
    const title = p.label || (p.kind === "whole" ? "Whole texture" : "Changed area");
    const views = kind === "new"
      ? [el("figure", {}, el("div", { class: "checker sprite-box" }, crop(after, p)), el("figcaption", { text: "New" }))]
      : [el("figure", {}, el("div", { class: "checker sprite-box" }, crop(before, p)), el("figcaption", { text: "Before" })),
        el("figure", {}, el("div", { class: "checker sprite-box" }, crop(after, p)), el("figcaption", { text: "After" })),
        el("figure", {}, el("div", { class: "checker sprite-box" }, crop(after, p, before)), el("figcaption", { text: "What changed" }))];
    return el("div", { class: `sprite-card is-${kind}` },
      el("p", { class: "sprite-title", text: title }),
      el("p", { class: "cdn-muted sprite-where", text: `${file} · ${where}` }),
      el("div", { class: "sprite-views" }, views));
  }

  // One texture's cards: [{kind, node}]
  function analyse(name, before, after, itemCells) {
    const out = [];
    const sized = before && before.w === after.w && before.h === after.h;
    const parts = pieces(name, after, itemCells);
    if (parts) {
      // A sheet that only grew keeps its old cells: compare those, the added area is new
      const isNew = (p) => anyFilled(after, p) && !(before && anyFilled(before, p));
      const fresh = new Map(parts.filter((p) => p.kind === "item" && isNew(p)).flatMap((p) => boxesOf(p).map((b) => [`${b.x + b.w - CELL},${b.y}`, p.itemName])));
      for (const p of parts) {
        if (!anyFilled(after, p)) continue;
        const wasThere = sized && anyFilled(before, p);
        if (sized ? !wasThere : isNew(p)) {
          let unused = p.kind === "cell";
          // Tiles keep their other frames in the cells to the right: one that arrived beside a new item's cell is its own
          const beside = unused && /\/tiles_page/i.test(name) && fresh.get(`${p.x - CELL},${p.y}`);
          if (beside) { unused = false; fresh.set(`${p.x},${p.y}`, beside); p.label += ` · beside ${beside}, probably another frame of it`; }
          if (unused) p.label += " · no item uses it yet";
          out.push({ kind: "new", unused, name, p, after, node: card(name, p, null, after, "new") });
          continue;
        }
        if (!sized) continue;
        if (anyDiff(before, after, p)) out.push({ kind: "changed", node: card(name, p, before, after, "changed") });
      }
      return out;
    }
    for (const p of regions(sized ? before : null, after)) {
      const kind = sized && filled(before, p.x, p.y, p.w, p.h) ? "changed" : "new";
      out.push({ kind, node: card(name, p, before, after, kind) });
    }
    return out;
  }

  // Words of a file name that can tie a sound to a renderer: "ImmortalRazorWings.xml" -> immortal, razor
  const COMMON = new Set(["item", "wings", "block", "renderer", "immortal", "with", "loop", "sound"]);
  const words = (n) => new Set((n.split("/").pop().replace(/\.\w+$/, "").replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase().match(/[a-z]{4,}/g) || []).filter((w) => !COMMON.has(w)));
  // Renderer XML: <Sprite name fileName frame="x,y"/> and <SpriteAnimation sprite><Frame>x,y</Frame>
  function rendererCells(xml) {
    const sprites = {}, out = new Set();
    const add = (file, xy) => { if (file && /^\s*\d+\s*,\s*\d+/.test(xy)) out.add(`${(file.includes("/") ? file : `game/${file}`).toLowerCase()}|${xy.replace(/\s/g, "")}`); };
    const doc = new DOMParser().parseFromString(xml, "text/xml");
    for (const e of doc.querySelectorAll("Sprite[fileName]")) { sprites[e.getAttribute("name")] = e.getAttribute("fileName"); add(e.getAttribute("fileName"), e.getAttribute("frame") || ""); }
    for (const e of doc.querySelectorAll("SpriteAnimation")) for (const f of e.querySelectorAll("Frame")) add(sprites[e.getAttribute("sprite")], f.textContent);
    return out;
  }

  // Unused new cells gathered into the items they most likely belong to: the cells one new renderer XML names,
  // else a cell and its inventory icon. Every reason is listed; nothing here is confirmed by the game.
  async function probableItems(c, folder, unused, itemCells) {
    const added = CDN.files(folder, c.i).filter((f) => f.change === "new");
    const sounds = added.filter((f) => CDN.kind(f.name) === "audio");
    const used = itemCells["#renderers"] || {};
    const byCell = new Map();
    for (const u of unused) {
      const key = `${iconBase(u.name)}|${u.p.x / CELL / unitOf(u.name).w},${u.p.y / CELL}`;
      if (!byCell.has(key)) byCell.set(key, []);
      byCell.get(key).push(u);
    }
    const groups = [];
    for (const f of added.filter((x) => /Renderers\/[^/]+\.xml$/i.test(x.name))) {
      const file = f.name.split("/").pop();
      if (used[file.toLowerCase()]) continue;
      let cells = new Set();
      try { cells = rendererCells(new TextDecoder().decode(await CDN.fetchBytes(c.id, folder, f.name))); } catch { /* listed without its cells */ }
      const parts = [];
      for (const k of cells) if (byCell.has(k)) { parts.push(...byCell.get(k)); byCell.delete(k); }
      const w = words(file);
      groups.push({ name: file.replace(/\.xml$/i, "").replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/_/g, " "), renderer: f.name, parts,
        sounds: sounds.filter((x) => [...words(x.name)].some((y) => w.has(y))).map((x) => x.name.split("/").pop()) });
    }
    for (const parts of byCell.values()) {
      const main = parts.find((u) => !/_icon\.rttex$/i.test(u.name)) || parts[0];
      // Effects, and art without an inventory icon on a sheet that has an icon sheet, are frames of something else
      if (!ITEM_SHEET.test(main.name)) continue;
      const iconSheet = iconBase(main.name).replace(/\.rttex$/, "_icon.rttex");
      if (CDN.version(folder, iconSheet, c.i) && !parts.some((u) => u.name.toLowerCase() === iconSheet)) continue;
      groups.push({ name: `${slot(main.name)}, cell ${main.p.x / CELL / unitOf(main.name).w}, ${main.p.y / CELL}`, parts, sounds: [] });
    }
    const score = (g) => (g.renderer ? 4 : 0) + (g.sounds.length ? 2 : 0) + (g.parts.some((u) => /_icon\.rttex$/i.test(u.name)) ? 1 : 0);
    return groups.sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name, "en", { numeric: true }));
  }
  const SLOTS = [["player_feet", "Shoes"], ["player_hat", "Hat"], ["player_hair", "Hair"], ["player_longhanditem", "Long hand item"], ["player_handitem", "Hand item"],
    ["player_faceitem", "Face item"], ["player_chestitem", "Chest item"], ["player_shirt", "Shirt"], ["player_pants", "Pants"], ["player_back", "Back item"],
    ["player_wing", "Wings"], ["player_cosmetics", "Wearable"], ["tiles_page", "Block or consumable"]];
  const slot = (name) => (SLOTS.find(([p]) => name.toLowerCase().includes(p)) || [0, "Sprite"])[1];

  function groupCard(g) {
    const icon = g.parts.some((u) => /_icon\.rttex$/i.test(u.name));
    return el("div", { class: "sprite-card is-unused" },
      el("p", { class: "sprite-title", text: g.name }),
      el("p", { class: "cdn-muted sprite-where", text: [...new Set(g.parts.map((u) => u.name))].join(" · ") || g.renderer }),
      el("div", { class: "version-status" }, g.parts.length ? CDN.chip(`${g.parts.length} sprite${g.parts.length > 1 ? "s" : ""}`, "new") : CDN.chip("no new sprite"),
        icon ? CDN.chip("inventory icon", "new") : null, g.renderer ? CDN.chip("renderer XML", "new", g.renderer) : null,
        g.sounds.length ? CDN.chip(`sound: ${g.sounds.join(", ")}`, "new", "A new sound whose name shares a word with the renderer") : null),
      el("div", { class: "sprite-views" }, g.parts.slice(0, 24).map((u) => el("div", { class: "checker sprite-box", title: `${u.name}: ${u.p.x}, ${u.p.y}` }, crop(u.after, u.p)))));
  }

  const TABS = { probable: "Probable items", unused: "Not used by any item", new: "New sprites", changed: "Changed sprites" };

  // The panel for cache c in folder; the work starts when the button is pressed.
  function render(box, c, folder) {
    const prev = CDN.caches[c.i - 1];
    if (!prev) { box.hidden = true; return; }
    box.hidden = false;
    const files = CDN.files(folder, c.i).filter((f) => f.change && CDN.kind(f.name) === "rttex");
    const head = el("header", { class: "version-head" }, el("h2", { text: "Sprite changes" }));
    if (!files.length) { box.replaceChildren(head, el("p", { class: "cdn-muted", text: "No textures are new or changed in this cache." })); return; }
    const status = el("p", { class: "cdn-muted", text: `${files.length} textures are new or changed since cache ${prev.id}. Their pieces are compared with the previous cache: items by their items.dat cells, store buttons by their 256×160 slots, other textures by the areas that changed.` });
    const start = el("button", { type: "button", class: "btn-save", text: "Show sprite changes" });
    const tabs = el("div", { class: "version-tabs", role: "group", "aria-label": "Show", hidden: true });
    const note = el("p", { class: "cdn-muted" });
    const grid = el("div", { class: "sprite-grid" });
    box.replaceChildren(head, status, start, tabs, note, grid);
    start.addEventListener("click", async () => {
      start.remove();
      const itemCells = await loadCells();
      const found = { probable: [], unused: [], new: [], changed: [] };
      const unused = [];
      let show = "new", done = 0, failed = 0, finished = false;
      const redraw = () => {
        tabs.hidden = false;
        tabs.replaceChildren(...Object.keys(TABS).filter((k) => finished || k !== "probable").map((k) => el("button", { type: "button", class: "btn-sm", "aria-pressed": String(show === k),
          text: `${TABS[k]} (${found[k].length})`, onclick: () => { show = k; redraw(); } })));
        note.textContent = show === "probable" ? "A guess: unused sprites put together with their icon, a new renderer XML no item uses, and sounds with a matching name. Effects and extra animation frames stay in the unused list. Not every one becomes an item."
          : show === "unused" ? "New cells no item points at in the site's latest items.dat. Some are extra animation frames of released items. In an older cache that means still unused today." : "";
        const list = found[show];
        const more = list.length > MAX_CARDS ? [el("p", { class: "cdn-muted", text: `and ${list.length - MAX_CARDS} more` })] : [];
        const empty = !list.length && done === files.length
          ? [el("p", { class: "cdn-muted", text: found.new.length || found.changed.length ? "Nothing in this list."
            : "No visible pixel changed: these textures were re-saved, or only fully transparent pixels changed." })] : [];
        grid.replaceChildren(...list.slice(0, MAX_CARDS), ...more, ...empty);
      };
      const order = [...files].sort((a, b) => a.name.localeCompare(b.name));
      let k = 0;
      const worker = async () => {
        while (k < order.length) {
          const f = order[k++];
          try {
            const [before, after] = await Promise.all([f.before ? texture(prev.id, folder, f.name)
              // A _beta copy that just appeared is compared with its own base texture: most hold the same art
              : CDN.isBeta(f.name) && CDN.version(folder, CDN.baseOf(f.name), c.i) ? texture(c.id, folder, CDN.baseOf(f.name)) : null, texture(c.id, folder, f.name)]);
            if (after) for (const r of analyse(f.name, before, after, itemCells)) {
              if (r.unused) { unused.push(r); found.unused.push(r.node); } else found[r.kind].push(r.node);
            }
          } catch { failed++; }
          done++;
          status.textContent = `${done} of ${files.length} textures checked${failed ? `, ${failed} could not be read` : ""}.`;
          redraw();
        }
      };
      await Promise.all([worker(), worker(), worker(), worker()]);
      found.probable = (await probableItems(c, folder, unused, itemCells)).map(groupCard);
      finished = true;
      if (show === "new") show = found.probable.length ? "probable" : found.new.length || !found.changed.length ? "new" : "changed";
      redraw();
    });
  }

  return { render, analyse, texture, loadCells };
})();
