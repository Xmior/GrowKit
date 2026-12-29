// Draws an item's inventory icon the way the game client picks it. Falls back to empty.png.
const ItemIcons = (() => {
  const TILE = 32;
  const SEED_CELL = 16;
  const SHADOW_OFFSET = 2;
  const SHADOW_ALPHA = 110;
  const sheets = new Map();

  function loadSheet(path) {
    if (!sheets.has(path)) {
      sheets.set(path, new Promise((resolve) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => resolve(null);
        image.src = path;
      }));
    }
    return sheets.get(path);
  }

  // Textures the reader brought (canvas or image); they stand in for the site's own of the same name
  const own = new Set();
  function setSheet(texture, sheet) {
    own.add(sheetPath(texture));
    sheets.set(sheetPath(texture), Promise.resolve(sheet));
  }

  const root = document.documentElement.dataset.root ?? "";
  const sheetPath = (texture) => `${root}assets/game/${String(texture).replace(/\.rttex$/i, ".png")}`;

  // Same mapping as the client's icon lookup
  function iconCell(item) {
    const x = Number(item.texture_x);
    const y = Number(item.texture_y);
    let cell;
    switch (Number(item.spread_type)) {
      case 1: case 6: cell = [x, y]; break;
      case 2: case 5: cell = [x + 4, y + 1]; break;
      case 3: case 7: case 8: case 9: case 10: cell = [x + 3, y]; break;
      case 4: cell = [x + 4, y]; break;
      default: cell = [0, 0];
    }
    if (Number(item.action_type) === 20 && Number(item.clothing_type) === 3) cell[1] *= 2;
    return cell;
  }

  function drawEmpty(ctx, empty) {
    ctx.clearRect(0, 0, TILE, TILE);
    if (empty) ctx.drawImage(empty, 0, 0, TILE, TILE);
  }

  function drawTinted(ctx, sheet, index, row, color) {
    const layer = document.createElement("canvas");
    layer.width = layer.height = TILE;
    const g = layer.getContext("2d");
    g.imageSmoothingEnabled = false;
    const cell = () => g.drawImage(sheet, index * SEED_CELL, row * SEED_CELL, SEED_CELL, SEED_CELL, 0, 0, TILE, TILE);
    cell();
    g.globalCompositeOperation = "multiply";
    g.fillStyle = `rgb(${Number(color.r)},${Number(color.g)},${Number(color.b)})`;
    g.fillRect(0, 0, TILE, TILE);
    g.globalCompositeOperation = "destination-in";
    cell();
    ctx.drawImage(layer, 0, 0);
  }

  function isBlank(ctx) {
    try {
      const pixels = ctx.getImageData(0, 0, TILE, TILE).data;
      for (let i = 3; i < pixels.length; i += 4) if (pixels[i]) return false;
      return true;
    } catch {
      return false; // pixels can't be read when the page is opened from file://
    }
  }

  // items.dat points these at the wrong cell; the client draws them from their renderer XML
  const ICON_CELLS = { 15492: [8, 9] }; // NPCRenderers/CrystalTurret.xml

  // Layer names and rules below follow the client's icon routine
  const LAYERED_KINDS = new Set([20, 22, 27, 38, 39]); // second cell at x+1, both tinted from the seed
  const GUILD_PATTERNS = { "(Filigree)": 4, "(Harlequin)": 6, "(Plaid)": 8, "(Cross)": 10, "(Slant)": 12, "(Panel)": 14, "(Stripe)": 16, "(Flame)": 18, "(Division)": 20 };
  const NOT_DRAWN_AS_SEEDS = new Set([611, 4455]);
  let findItem = () => null;
  const ICON_SHEETS = new Set(["bf_begchmp", "comhr", "d_aura", "es_egchmp", "io_rif", "io_rif_wing", "player_chestitem2", "player_chestitem", "player_cosmetics1", "player_cosmetics2", "player_cosmetics3", "player_cosmetics4", "player_faceitem5", "player_faceitem6", "player_faceitem7", "player_feet10", "player_feet11", "player_feet12", "player_feet13", "player_feet14", "player_feet15", "player_feet16", "player_feet2", "player_feet3", "player_feet4", "player_feet5", "player_feet6", "player_feet7", "player_feet8", "player_feet9", "player_feet", "player_feet_monthly1", "player_hair3", "player_hair4", "player_hair5", "player_hair_monthly1", "player_handitem2", "player_handitem3", "player_handitem4", "player_handitem5", "player_handitem6", "player_handitem7", "player_handitem", "player_hater", "player_longhanditem1", "player_longhanditem2", "player_longhanditem3", "player_longhanditem4", "player_pants2", "player_pants3", "player_pants_monthly1", "player_shirt3", "player_shirt4", "player_shirt_monthly1", "st_caura"]);

  function drawCell(ctx, sheet, x, y, color) {
    if ((x + 1) * TILE > sheet.width || (y + 1) * TILE > sheet.height) return;
    if (!color) {
      ctx.drawImage(sheet, x * TILE, y * TILE, TILE, TILE, 0, 0, TILE, TILE);
      return;
    }
    const layer = document.createElement("canvas");
    layer.width = layer.height = TILE;
    const g = layer.getContext("2d");
    const cell = () => g.drawImage(sheet, x * TILE, y * TILE, TILE, TILE, 0, 0, TILE, TILE);
    cell();
    g.globalCompositeOperation = "multiply";
    g.fillStyle = `rgb(${Number(color.r)},${Number(color.g)},${Number(color.b)})`;
    g.fillRect(0, 0, TILE, TILE);
    g.globalCompositeOperation = "destination-in";
    cell();
    ctx.drawImage(layer, 0, 0);
  }

  function drawIndexed(ctx, sheet, index, color) {
    const columns = Math.floor(sheet.width / TILE);
    drawCell(ctx, sheet, index % columns, Math.floor(index / columns), color);
  }

  // Guild flags and banners are stacked white sprites coloured from the item's seed
  function drawGuild(ctx, sheet, item, x, y, seed) {
    const id = Number(item.item_id);
    const columns = Math.floor(sheet.width / TILE);
    if (id === 5814) {
      drawCell(ctx, sheet, 4, 0);
      drawCell(ctx, sheet, 7, 0);
    } else if (id >= 5834 && id <= 5932 && id % 2 === 0) {
      drawCell(ctx, sheet, 8, 12);
      drawCell(ctx, sheet, 15, 15);
      const index = columns * y + x;
      drawIndexed(ctx, sheet, index, seed.seed_color);
      drawIndexed(ctx, sheet, index + 1, seed.seed_color);
      const suffix = String(item.name).match(/\([A-Za-z]+\)$/);
      const pattern = index + ((suffix && GUILD_PATTERNS[suffix[0]]) || 2);
      drawIndexed(ctx, sheet, pattern, seed.seed_overlay_color);
      drawIndexed(ctx, sheet, pattern + 1, seed.seed_overlay_color);
    } else if (id >= 5822 && id <= 5828) {
      const index = columns * y;
      drawIndexed(ctx, sheet, index + 12, seed.seed_color);
      drawIndexed(ctx, sheet, index + 13, seed.seed_color);
      drawIndexed(ctx, sheet, index + 14, seed.seed_overlay_color);
      drawIndexed(ctx, sheet, index + 15, seed.seed_overlay_color);
    }
  }

  // Dinosaur pets have a placeholder cell in items.dat. The client's PetRenderer::RenderDinoIcon
  // builds them from petleo.rttex: every ID picks a body and a head, tinted from the seed.
  // Head offsets by body are the client's; drawn at full size with the body on the bottom edge,
  // this matches every dino icon on growtopiawiki.com pixel for pixel.
  const DINO = { first: 3952, last: 4078, headX: [6, 12, 8, 7], headY: [-14, -23, -22, -9], headDrop: 16 };
  const isDino = (item) => {
    const id = Number(item.item_id);
    return id >= DINO.first && id <= DINO.last && id % 2 === 0 && Number(item.action_type) === 20;
  };

  // [x, y] sheet cells: body colour, body shading, head colour, head shading
  function dinoCells(item) {
    const index = (Number(item.item_id) - DINO.first) / 2;
    const body = index % 4;
    const head = Math.floor(index / 4) % 4;
    const frame = body === 0 ? 1 : 0;
    return { body, head, cells: [[frame, body], [frame + 3, body], [6, head], [7, head]] };
  }

  function drawDino(ctx, sheet, item, color) {
    const { body, cells } = dinoCells(item);
    const PAD = 16;
    const big = document.createElement("canvas");
    big.width = big.height = TILE + PAD * 2;
    const g = big.getContext("2d");
    const hx = DINO.headX[body];
    const hy = DINO.headY[body] + DINO.headDrop;
    const places = [[0, 0], [0, 0], [hx, hy], [hx, hy]];
    cells.forEach(([x, y], i) => {
      const layer = document.createElement("canvas");
      layer.width = layer.height = TILE;
      drawCell(layer.getContext("2d"), sheet, x, y, i % 2 ? null : color);
      g.drawImage(layer, PAD + places[i][0], PAD + places[i][1]);
    });
    // A head that sticks out over the top shrinks the whole pet to fit
    let top = PAD;
    try {
      const d = g.getImageData(0, 0, big.width, big.height).data;
      for (let i = 3; i < d.length && top === PAD; i += 4) if (d[i]) top = Math.min(PAD, Math.floor(i / 4 / big.width));
    } catch { /* file:// */ }
    const bottom = PAD + TILE;
    const left = PAD;
    const size = bottom - top;
    const scale = TILE / size;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(big, left, bottom - size, size, size, 0, 0, size * scale, size * scale);
  }

  async function drawItem(ctx, item, orEmpty = true) {
    const empty = orEmpty && await loadSheet(root + "assets/img/empty.png");
    const id = Number(item.item_id);
    if (isDino(item)) {
      const sheet = await loadSheet(root + "assets/game/petleo.png");
      const seed = findItem(id + 1);
      if (!sheet || !seed) return drawEmpty(ctx, empty);
      return drawDino(ctx, sheet, item, seed.seed_color);
    }
    const action = Number(item.action_type);
    if (action === 19 && !NOT_DRAWN_AS_SEEDS.has(id)) {
      const seeds = await loadSheet(root + "assets/game/seed.png");
      if (!seeds) return drawEmpty(ctx, empty);
      drawTinted(ctx, seeds, Number(item.seed_base), 0, item.seed_color);
      // The overlay is blended at 60% over the base: every seed icon on growtopiawiki.com matches this
      ctx.globalAlpha = 0.6;
      drawTinted(ctx, seeds, Number(item.seed_overlay), 1, item.seed_overlay_color);
      ctx.globalAlpha = 1;
      return;
    }
    const seed = findItem(id + 1);
    if (action === 129 && seed) {
      const roots = await loadSheet(root + "assets/game/rts.png");
      if (!roots) return drawEmpty(ctx, empty);
      drawCell(ctx, roots, Number(seed.seed_base), 0, seed.seed_color);
      drawCell(ctx, roots, Number(seed.seed_overlay), 1, seed.seed_overlay_color);
      return;
    }
    // A texture's _icon sheet always wins over the texture itself. Only these textures have one
    // (tiles_page sheets never do), so nothing else is requested.
    const texture = String(item.texture);
    const base = texture.replace(/\.rttex$/i, "");
    const icons = !own.has(sheetPath(texture)) || own.has(sheetPath(`${base}_icon.rttex`));
    const sheet = (icons && ICON_SHEETS.has(base) && (await loadSheet(sheetPath(`${base}_icon.rttex`)))) || (await loadSheet(sheetPath(texture)));
    let [x, y] = ICON_CELLS[id] || iconCell(item);
    if (sheet && sheet.width === TILE && sheet.height === TILE) x = y = 0; // single-icon sheet
    if (!sheet || (x + 1) * TILE > sheet.width || (y + 1) * TILE > sheet.height) return drawEmpty(ctx, empty);

    const kind = Number(item.item_kind);
    if (LAYERED_KINDS.has(kind) && seed) {
      drawCell(ctx, sheet, x, y, seed.seed_color);
      drawCell(ctx, sheet, x + 1, y, kind === 38 || kind === 39 ? null : seed.seed_overlay_color);
    } else {
      if (kind === 26) drawCell(ctx, sheet, x, y + 1);
      if (id === 5830 || id === 5832) x += 4;
      drawCell(ctx, sheet, x, y, kind === 36 && seed ? seed.seed_overlay_color : null);
      if (action === 20 && Number(item.clothing_type) === 6 && Number(item.item_category) & 0x20) drawCell(ctx, sheet, x + 1, y);
      if (seed) drawGuild(ctx, sheet, item, x, y, seed);
    }
    if (action === 69 || action === 71) {
      const gear = findItem(3260);
      const gearSheet = gear && (await loadSheet(sheetPath(gear.texture)));
      if (gearSheet) drawCell(ctx, gearSheet, 12, 1);
    }
    if (isBlank(ctx)) drawEmpty(ctx, empty);
  }

  // Hard pixel shadow: every pixel casts one pixel as see-through as itself, with no blur
  function addShadow(ctx, layer) {
    try {
      const source = layer.getContext("2d").getImageData(0, 0, TILE, TILE).data;
      const shadow = ctx.createImageData(TILE, TILE);
      for (let i = 3; i < source.length; i += 4) shadow.data[i] = Math.round((source[i] * SHADOW_ALPHA) / 255);
      ctx.putImageData(shadow, SHADOW_OFFSET, SHADOW_OFFSET);
    } catch {
      // pixels can't be read when the page is opened from file://
    }
  }

  // Rainbow items (item kind 25: Shifty Block, Neon Gum...). WorldRenderer::OnUpdate turns a hue by 20 degrees a second;
  // a tile adds 5 * x + 8 * y to it, and the colour is HSV(hue, 1, 1) multiplied over the picture (WorldRenderer::DrawTile).
  const RAINBOW_KIND = 25;
  function rainbow(now, extra = 0) {
    const h = (((now / 1000) * 20 + extra) % 360) / 60, i = Math.floor(h), f = h - i, q = 1 - f;
    const [r, g, b] = [[1, f, 0], [q, 1, 0], [0, 1, f], [0, q, 1], [f, 0, 1], [1, 0, q]][i % 6];
    return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
  }
  function multiply(ctx, src, rgb, x = 0, y = 0, w = src.width, h = src.height) {
    const t = multiply.c ||= document.createElement("canvas"); t.width = src.width; t.height = src.height;
    const g = t.getContext("2d");
    g.globalCompositeOperation = "source-over"; g.drawImage(src, 0, 0);
    g.globalCompositeOperation = "multiply"; g.fillStyle = `rgb(${rgb})`; g.fillRect(0, 0, t.width, t.height);
    g.globalCompositeOperation = "destination-in"; g.drawImage(src, 0, 0);
    g.globalCompositeOperation = "source-over";
    ctx.drawImage(t, x, y, w, h);
  }
  const live = new Map(); // canvas -> what keeps changing on it
  function tick(now) {
    for (const [canvas, a] of live) {
      if (!canvas.isConnected) { if (a.seen) live.delete(canvas); continue; }
      a.seen = true;
      const ctx = canvas.getContext("2d");
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (a.paint) {
        const layer = a.paint(now);
        addShadow(ctx, layer);
        ctx.drawImage(layer, 0, 0);
        continue;
      }
      if (a.shadow) addShadow(ctx, a.layer);
      multiply(ctx, a.layer, rainbow(now));
    }
    if (live.size) requestAnimationFrame(tick); else tick.on = false;
  }

  // effects: also move the way the placed block does in a world (needs world-visual.js); the game's own icons stay still
  const turns = new WeakMap(); // canvas -> number of its latest draw, so a slower earlier one can't come out on top
  async function draw(canvas, item, { effects = false } = {}) {
    const turn = (turns.get(canvas) || 0) + 1;
    turns.set(canvas, turn);
    const layer = document.createElement("canvas");
    layer.width = layer.height = TILE;
    const layerCtx = layer.getContext("2d");
    layerCtx.imageSmoothingEnabled = false;
    await drawItem(layerCtx, item);
    const paint = effects ? await blockEffect(item, layer) : null;
    if (turns.get(canvas) !== turn) return;
    canvas.width = canvas.height = TILE + SHADOW_OFFSET;
    const ctx = canvas.getContext("2d");
    addShadow(ctx, layer);
    ctx.drawImage(layer, 0, 0);
    animate(canvas, layer, item, true);
    if (paint) keep(canvas, { paint });
  }

  const ANIMATED = new Set([4, 10]), PULSING = new Set([19, 45]);
  async function blockEffect(item, layer) {
    const action = Number(item.action_type), kind = Number(item.item_kind), storage = Number(item.spread_type);
    if (action === 19 || action === 20 || kind === RAINBOW_KIND) return null; // seeds and clothes aren't drawn as blocks
    const time = Number(item.audio_volume) || 1;
    const row = []; // the columns of items.json that WorldVisual reads
    Object.assign(row, { 0: Number(item.item_id), 5: storage, 6: action, 12: kind, 18: time, 19: Number(item.val2) || 0 });
    // types 11 and 39 only play their second picture when punched or switched on
    const animated = ANIMATED.has(kind) && action !== 11 && action !== 39;
    const tilted = kind === 40 || kind === 41;
    if (!animated && !tilted && !WorldVisual.moves(row)) return null;
    let next = null;
    if (animated || PULSING.has(kind)) {
      // where the second picture is: a row below for the edge and cling storages (two for the outer edge when animated), else the next cell
      const below = animated ? [3, 4, 7, 8, 9, 10].includes(storage) ? 1 : storage === 5 ? 2 : 0 : [3, 7, 8].includes(storage) ? 1 : 0;
      next = document.createElement("canvas");
      next.width = next.height = TILE;
      const moved = { ...item, texture_x: Number(item.texture_x) + (below ? 0 : 1), texture_y: Number(item.texture_y) + below };
      await drawItem(next.getContext("2d"), moved, false);
    }
    const out = document.createElement("canvas");
    out.width = out.height = TILE;
    const g = out.getContext("2d", { willReadFrequently: true });
    g.imageSmoothingEnabled = false;
    return (now) => {
      g.clearRect(0, 0, TILE, TILE);
      const base = animated && Math.floor(now / time) % 2 ? next : layer;
      WorldVisual.draw(g, null, 0, 0, 0, 0, false, row, 0, now, (x, y) => [x || y ? next : base, 0, 0]);
      return out;
    };
  }
  // keeps a rainbow item's canvas changing colour while it is on the page
  function animate(canvas, layer, item, shadow = false) {
    live.delete(canvas);
    if (Number(item.item_kind) === RAINBOW_KIND) keep(canvas, { layer, shadow });
  }
  function keep(canvas, what) {
    live.set(canvas, what);
    if (!tick.on) { tick.on = true; requestAnimationFrame(tick); }
  }

  // Frame by action type, as a cell number of gui_itembox.png read left to right; anything else is 0.
  // 0 blue blocks, 1 beige backgrounds, 3 green seeds, 5 purple consumables, 6 orange locks, 7 grey components, 8 white clothes, 9 pink artifacts
  const BOX_COLOR = { 3: 6, 8: 5, 18: 1, 19: 3, 20: 8, 22: 1, 23: 1, 28: 1, 37: 7, 64: 7, 107: 9, 129: 7 };
  const BOX_CELL = 40;

  function loadBoxFrames(sheet) {
    for (const color of new Set([0, ...Object.values(BOX_COLOR)])) {
      const cell = document.createElement("canvas");
      cell.width = cell.height = BOX_CELL;
      cell.getContext("2d").drawImage(sheet, (color % 3) * BOX_CELL, Math.floor(color / 3) * BOX_CELL, BOX_CELL, BOX_CELL, 0, 0, BOX_CELL, BOX_CELL);
      document.documentElement.style.setProperty(`--item-box-${color}`, `url(${cell.toDataURL()})`);
    }
  }

  const boxClass = (item) => ` item-box item-box-${BOX_COLOR[item.action_type] || 0}`;

  // The icon alone at 32x32, without the shadow
  async function render(item) {
    const layer = document.createElement("canvas");
    layer.width = layer.height = TILE;
    const ctx = layer.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    await drawItem(ctx, item);
    return layer;
  }

  // lookup(id) gives the item with that ID; many icons take their colours from the next item, the seed
  return { draw, render, iconCell, setSheet, animate, rainbow, multiply, RAINBOW_KIND, loadSheet, sheetPath, iconOverride: (id) => ICON_CELLS[id], isDino, dinoCells, loadBoxFrames, boxClass, setLookup: (lookup) => { findItem = lookup; } };
})();
