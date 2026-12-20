// Sprite changes of one cache: every texture that is new or changed since the cache before, cut into the
// pieces the game uses, and each piece shown before and after.
//   item sheets (from items.dat)    32 px cells, one card per item box (assets/data/cdn/item-cells.json)
//   store_buttons*.rttex            256 x 160 store buttons, 5 columns by 8 rows
//   anything else                   the changed areas found in the pixels, or the whole texture
// A piece that was empty before is "new"; one that held pixels is "changed".
const CDNSprites = (() => {
  const { el } = CDN;
  const CELL = 32;
  const STORE = { w: 256, h: 160 };
  const MAX_CARDS = 400;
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
    const items = itemCells[name.toLowerCase()] || itemCells[name.toLowerCase().replace(/_icon\.rttex$/, ".rttex")];
    if (items) {
      const out = [], taken = new Set();
      for (const [cx, cy, cw, ch, id, itemName, frames = []] of items) {
        const key = `${cx},${cy}`;
        if (taken.has(key)) continue; // several items share a cell: the first names it, the rest are listed with it
        taken.add(key);
        const sharing = items.filter((i) => i[0] === cx && i[1] === cy).map((i) => `${i[5]} (${i[4]})`);
        // The item's other frames (animation, renderer XML) are drawn beside its first cell
        const boxes = [[cx, cy], ...frames].map(([fx, fy]) => ({ x: fx * CELL, y: fy * CELL, w: cw * CELL, h: ch * CELL }));
        for (const [fx, fy] of frames) taken.add(`${fx},${fy}`);
        out.push({ ...boxes[0], boxes, label: sharing.join(", ") + (frames.length ? ` · ${boxes.length} frames` : ""), item: id, kind: "item" });
      }
      // Cells no item points at are still part of the sheet
      const covered = new Uint8Array(Math.ceil(t.w / CELL) * Math.ceil(t.h / CELL));
      const cols = Math.ceil(t.w / CELL);
      for (const p of out) for (const b of p.boxes) for (let y = b.y / CELL; y < (b.y + b.h) / CELL; y++) for (let x = b.x / CELL; x < (b.x + b.w) / CELL; x++) covered[y * cols + x] = 1;
      for (let y = 0; y * CELL < t.h; y++) for (let x = 0; x < cols; x++) {
        if (!covered[y * cols + x]) out.push({ x: x * CELL, y: y * CELL, w: CELL, h: CELL, label: `Cell ${x}, ${y} (no item in the site's items.dat uses it yet)`, kind: "cell" });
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
      for (const p of parts) {
        if (!anyFilled(after, p)) continue;
        const wasThere = sized && anyFilled(before, p);
        if (!sized || !wasThere) { out.push({ kind: "new", node: card(name, p, null, after, "new") }); continue; }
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
    const grid = el("div", { class: "sprite-grid" });
    box.replaceChildren(head, status, start, tabs, grid);
    start.addEventListener("click", async () => {
      start.remove();
      const itemCells = await loadCells();
      const found = { new: [], changed: [] };
      let show = "new", done = 0, failed = 0;
      const redraw = () => {
        tabs.hidden = false;
        tabs.replaceChildren(...["new", "changed"].map((k) => el("button", { type: "button", class: "btn-sm", "aria-pressed": String(show === k),
          text: `${k === "new" ? "New sprites" : "Changed sprites"} (${found[k].length})`, onclick: () => { show = k; redraw(); } })));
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
            const [before, after] = await Promise.all([f.before ? texture(prev.id, folder, f.name) : null, texture(c.id, folder, f.name)]);
            if (after) for (const r of analyse(f.name, before, after, itemCells)) found[r.kind].push(r.node);
          } catch { failed++; }
          done++;
          status.textContent = `${done} of ${files.length} textures checked${failed ? `, ${failed} could not be read` : ""}.`;
          redraw();
        }
      };
      await Promise.all([worker(), worker(), worker(), worker()]);
      if (!found.new.length && found.changed.length) show = "changed";
      redraw();
    });
  }

  return { render, analyse, texture, loadCells };
})();
