// Item types page: how many items of each type the current items.dat has, with the first few as examples.
(async () => {
  const rows = document.querySelectorAll("tr[data-type]");
  if (!rows.length) return;
  const response = await fetch(document.documentElement.dataset.root + "assets/data/items.json");
  if (!response.ok) return;
  const byType = new Map();
  const byId = new Map();
  for (const row of (await response.json()).items) {
    const [item_id, name, texture, texture_x, texture_y, spread_type, action_type, clothing_type, seed_base, seed_overlay, c1, c2, item_kind, item_category] = row;
    const item = { item_id, name, texture, texture_x, texture_y, spread_type, action_type, clothing_type, seed_base, seed_overlay, item_kind, item_category,
      seed_color: { r: c1[0], g: c1[1], b: c1[2] }, seed_overlay_color: { r: c2[0], g: c2[1], b: c2[2] } };
    byId.set(item_id, item);
    if (!byType.has(action_type)) byType.set(action_type, []);
    byType.get(action_type).push(item);
  }
  ItemIcons.setLookup((id) => byId.get(id));
  for (const tr of rows) {
    const items = byType.get(Number(tr.dataset.type)) || [];
    tr.querySelector("[data-count]").textContent = items.length.toLocaleString("en");
    const cell = tr.querySelector("[data-examples]");
    // Prefer real items over placeholders such as "Blank" or unnamed test entries
    const shown = items.filter((i) => i.name && !/^(blank|null|unused)/i.test(i.name)).slice(0, 4);
    for (const item of shown) {
      const span = document.createElement("span");
      span.className = "type-example";
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 32;
      span.append(canvas, item.name);
      span.title = `#${item.item_id}`;
      cell.append(span);
      ItemIcons.draw(canvas, item);
    }
    if (!items.length) cell.textContent = "None in the current items.dat";
  }

  // Other tables (collision, clothing slot): example items for each value of one items.json field
  const all = [...byId.values()];
  const raw = new Map((await (await fetch(document.documentElement.dataset.root + "assets/data/items.json")).json()).items.map((r) => [r[0], r]));
  const isReal = (i) => i.name && !/^(blank|null|unused)/i.test(i.name) && i.action_type !== 19 && !/seed$/i.test(i.name);
  const exampleIcons = (cell, items) => {
    for (const item of items) {
      const span = document.createElement("span");
      span.className = "type-example";
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 32;
      span.append(canvas, item.name);
      span.title = `#${item.item_id}`;
      cell.append(span);
      ItemIcons.draw(canvas, item);
    }
  };
  for (const tr of document.querySelectorAll("tr[data-field]")) {
    const field = Number(tr.dataset.field), value = Number(tr.dataset.value), action = tr.dataset.action;
    const cell = tr.querySelector("[data-examples]");
    if (field === 5) continue; // image storage: drawn below
    const items = all.filter((i) => raw.get(i.item_id)[field] === value && isReal(i) && (action == null || i.action_type === Number(action)));
    if (!items.length) { cell.innerHTML = '<span class="muted">None in the current items.dat</span>'; continue; }
    exampleIcons(cell, items.slice(0, 3));
  }

  // Image storage: a small piece of world built from one item, drawn with the client's frame rules (world-tiles.js)
  if (!window.WorldTiles) return;
  const ROCK = 10;
  const SHAPES = {
    1: ["X"],
    2: [".XXX.", "XXXXX", "XX.XX"], 5: [".XXX.", "XXXXX", "XX.XX"],
    3: ["XXXX.X"], 8: ["XXXX.X"], 10: ["XXXX.X"], 6: ["XXXXX"],
    7: ["X.", "X.", "XX"],
    4: [".X.", "XRX", ".X."], 9: [".X.", "XRX", ".X."],
  };
  const sheets = new Map();
  const sheet = (t) => {
    if (!sheets.has(t)) sheets.set(t, new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = document.documentElement.dataset.root + "assets/game/" + t.replace(/\.rttex$/, ".png"); }));
    return sheets.get(t);
  };
  const info = (id) => { const r = raw.get(id); return r && { spread: r[5], flag62: r[14] & 1, tx: r[3], ty: r[4] }; };
  const hangsOn = (t) => !!(t.fg && raw.get(t.fg) && raw.get(t.fg)[15] === 1);
  for (const tr of document.querySelectorAll('tr[data-field="5"]')) {
    const spread = Number(tr.dataset.value), cell = tr.querySelector("[data-examples]");
    const shape = SHAPES[spread];
    const item = all.find((i) => raw.get(i.item_id)[5] === spread && isReal(i));
    if (!shape || !item) { cell.innerHTML = '<span class="muted">None in the current items.dat</span>'; continue; }
    const h = shape.length, w = shape[0].length;
    const world = { width: w, height: h, tiles: shape.join("").split("").map((c) => ({ fg: c === "X" ? item.item_id : c === "R" ? ROCK : 0, bg: 0, flags: 0 })) };
    const canvas = document.createElement("canvas");
    canvas.width = w * 32; canvas.height = h * 32;
    canvas.className = "storage-demo";
    const g = canvas.getContext("2d"); g.imageSmoothingEnabled = false;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const t = world.tiles[y * w + x]; if (!t.fg) continue;
      const it = info(t.fg), img = await sheet(raw.get(t.fg)[2]); if (!img) continue;
      const [cx, cy] = WorldTiles.cell(world, x, y, 0, it, WorldTiles.frame(world, x, y, 0, info), hangsOn);
      g.drawImage(img, cx * 32, cy * 32, 32, 32, x * 32, y * 32, 32, 32);
    }
    const fig = document.createElement("span");
    fig.className = "type-example";
    fig.append(canvas, item.name);
    cell.append(fig);
  }
})();
