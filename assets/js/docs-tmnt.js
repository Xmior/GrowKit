// TMNT page: fills each item row with its icon and its name in the current items.dat.
(async () => {
  const rows = document.querySelectorAll("tr[data-id]");
  if (!rows.length) return;
  const response = await fetch(document.documentElement.dataset.root + "assets/data/items.json");
  if (!response.ok) return;
  const byId = new Map();
  for (const row of (await response.json()).items) {
    const [item_id, name, texture, texture_x, texture_y, spread_type, action_type, clothing_type, seed_base, seed_overlay, c1, c2, item_kind, item_category] = row;
    byId.set(item_id, { item_id, name, texture, texture_x, texture_y, spread_type, action_type, clothing_type, seed_base, seed_overlay, item_kind, item_category,
      seed_color: { r: c1[0], g: c1[1], b: c1[2] }, seed_overlay_color: { r: c2[0], g: c2[1], b: c2[2] } });
  }
  ItemIcons.setLookup((id) => byId.get(id));
  for (const tr of rows) {
    const item = byId.get(Number(tr.dataset.id));
    const cell = tr.querySelector("[data-name]");
    if (!item) { cell.textContent = "not in items.dat"; continue; }
    const unreleased = /^null_item/.test(item.name);
    const span = document.createElement("span");
    span.className = "type-example";
    if (!unreleased) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 32;
      span.append(canvas);
      ItemIcons.draw(canvas, item);
    }
    span.append(unreleased ? `${item.name} (never released)` : item.name);
    cell.append(span);
  }
})();

// Morph player: the client's TurtleAnimation frame lists (v4.03) drawn from nk_trut.rttex (64x64 cells).
(() => {
  const canvas = document.getElementById("tmnt_morph");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const img = new Image();
  img.src = document.documentElement.dataset.root + "assets/docs/tmnt/nk_trut.png";
  const CELL = 64, SCALE = 4;
  // TurtleAnimation<row>: idle loops over columns 0-7 of the first row, walk 8-13 then 11, jump 14 / 15,
  // punch 0, 1, 0, 2 of the second row
  const IDLE = [0, 1, 2, 3, 4, 5, 0, 6, 2, 3, 4, 5, 0, 1, 2, 7, 4, 5, 0, 1, 2, 3, 4, 5, 0, 6, 2, 7, 4, 5, 0, 1, 2, 3, 4, 5];
  const ANIMS = {
    idle: (r) => IDLE.map((c) => [c, r]),
    walk: (r) => [8, 9, 10, 11, 12, 13, 11].map((c) => [c, r]),
    punch: (r) => [0, 1, 0, 2].map((c) => [c, r + 1]),
    "jump up": (r) => [[14, r]],
    "jump down": (r) => [[15, r]],
  };
  const HEROES = { raph: 0, mikey: 2, leo: 4, donnie: 6, splinter: 8 };
  // FixedFrameRate is 100 ms; TMNTSplinter::GetFrameRate: 200 standing, 50 walking or punching
  const frameMs = (hero, anim) => (hero !== "splinter" ? 100 : anim === "idle" ? 200 : anim === "walk" || anim === "punch" ? 50 : 100);
  const select = document.getElementById("tmnt_morph_hero");
  const flip = document.getElementById("tmnt_morph_flip");
  const tabs = document.getElementById("tmnt_morph_anim");
  let anim = "idle", start = performance.now();
  for (const a of Object.keys(ANIMS)) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "btn-sm"; b.textContent = a[0].toUpperCase() + a.slice(1); b.dataset.anim = a;
    b.addEventListener("click", () => { anim = a; start = performance.now(); paint(); });
    tabs.append(b);
  }
  const paint = () => tabs.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.anim === anim)));
  paint();
  select.addEventListener("change", () => { start = performance.now(); });
  canvas.width = CELL * SCALE * 1.5; canvas.height = CELL * SCALE;
  function tick(now) {
    if (img.complete && img.naturalWidth) {
      const hero = select.value;
      const frames = ANIMS[anim](HEROES[hero]);
      const [c, r] = frames[Math.floor((now - start) / frameMs(hero, anim)) % frames.length];
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = false;
      const x = (canvas.width - CELL * SCALE) / 2;
      if (flip.checked) { ctx.translate(canvas.width, 0); ctx.scale(-1, 1); }
      ctx.drawImage(img, c * CELL, r * CELL, CELL, CELL, x, 0, CELL * SCALE, CELL * SCALE);
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})();
