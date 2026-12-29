// World viewer: opens a world in the game server's format (.map, from tools/sniff-world.js; old .gtworld too) or a
// Growtopia Music Simulator song (.GMSF) and draws it the way the client does. The Library searches the small index
// tools/convert-worlds.js writes (local-worlds/index.json) and fetches a world only when it is picked.
// Nothing is uploaded: files are read and drawn on this page only.
(() => {
  const TILE = 32;
  const $ = (id) => document.getElementById(id);
  const canvas = $("wv_canvas"), ctx = canvas.getContext("2d");
  const status = (s) => { $("wv_status").textContent = s; };
  let items = null;           // rows of items.json, index = id
  let world = null, image = null, cam = { x: 0, y: 0, z: 1 }, picked = null, hover = null;
  const overlays = [];
  // player names from tools/sniff-world.js (names.json): users[userID] = name, worldOwners[WORLD] = name
  let names = { users: {}, worldOwners: {} };
  try { names = JSON.parse(localStorage.getItem("growkit-world-names")) || names; } catch {}
  const opened = [];

  // items.json row -> fields
  const F = { name: 1, texture: 2, tx: 3, ty: 4, spread: 5, action: 6, color1: 10, color2: 11, editable: 14, collision: 15, treeBase: 16, treeLeaves: 17 };
  const item = (id) => items && items[id];
  const info = (id) => { const r = item(id); return r && { spread: r[F.spread], flag62: r[F.editable] & 1, tx: r[F.tx], ty: r[F.ty], action: r[F.action] }; };
  const name = (id) => (item(id) ? item(id)[F.name] : `#${id}`);

  // items.json row -> the item object ItemIcons expects
  const asItem = (id) => { const r = items && items[id]; return r && { item_id: r[0], name: r[1], texture: r[2], texture_x: r[3], texture_y: r[4], spread_type: r[5], action_type: r[6], clothing_type: r[7], seed_base: r[8], seed_overlay: r[9],
    seed_color: { r: r[10][0], g: r[10][1], b: r[10][2] }, seed_overlay_color: { r: r[11][0], g: r[11][1], b: r[11][2] }, item_kind: r[12], item_category: r[13] }; };

  async function loadItems() {
    if (items) return;
    status("Loading the item list...");
    const j = await (await fetch("assets/data/items.json")).json();
    items = [];
    for (const r of j.items) items[r[0]] = r;
    ItemIcons.setLookup(asItem);
  }

  // ---- drawing -------------------------------------------------------------------------------------------------
  const sheet = (texture) => ItemIcons.loadSheet(ItemIcons.sheetPath(texture));
  const scratch = document.createElement("canvas"); scratch.width = scratch.height = TILE;
  const sg = scratch.getContext("2d");

  function tinted(img, cx, cy, rgb) {
    sg.globalCompositeOperation = "source-over"; sg.clearRect(0, 0, TILE, TILE);
    sg.drawImage(img, cx * TILE, cy * TILE, TILE, TILE, 0, 0, TILE, TILE);
    sg.globalCompositeOperation = "multiply"; sg.fillStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`; sg.fillRect(0, 0, TILE, TILE);
    sg.globalCompositeOperation = "destination-in"; sg.drawImage(img, cx * TILE, cy * TILE, TILE, TILE, 0, 0, TILE, TILE);
    sg.globalCompositeOperation = "source-over";
    return scratch;
  }

  // a cell of a sheet, tinted (multiplied) by rgb when given: [source, sx, sy]
  const cellOf = (img, rgb) => (cx, cy) => (rgb ? [tinted(img, cx, cy, rgb), 0, 0] : [img, cx * TILE, cy * TILE]);

  function put(g, src, sx, sy, x, y, flip) {
    if (!src) return;
    g.save();
    if (flip) { g.translate(x * TILE + TILE, y * TILE); g.scale(-1, 1); } else g.translate(x * TILE, y * TILE);
    if (sx == null) g.drawImage(src, 0, 0); else g.drawImage(src, sx * TILE, sy * TILE, TILE, TILE, 0, 0, TILE, TILE);
    g.restore();
  }

  // Tile flags (checked against what the captured worlds carry: 0x40 on the switch-like blocks, 0x400 in water worlds,
  // 0x800 glued blocks, 0x1000 burning blocks, 0x2000/0x4000/0x8000 the three paint bits)
  const ON = 0x40, WET = 0x400, GLUED = 0x800, BURNING = 0x1000;
  // paint bits red 0x2000, green 0x4000, blue 0x8000 -> the colour the paint buckets give
  const PAINT = [null, [255, 60, 60], [60, 255, 60], [255, 255, 60], [60, 60, 255], [255, 60, 255], [60, 255, 255], [60, 60, 60]];
  // A block switched with the wrench (0x40) draws the cell right of its own: open chest, lit torch, open Password Door,
  // Forcefield off, Dimension Block, DigiVend... (only single-cell blocks; 0x40 is only ever set on blocks that toggle)
  const overlaySheets = {};
  // GetPickupBoxFrameFromItemInfo and DontDrawFrame from the 2.994 client, copied as they are
  const pickupFrame = (a) => (a === 3 ? 6 : a === 8 ? 5 : a === 19 ? 3 : a === 20 ? 8 : [18, 22, 23, 28].includes(a) ? 1 : 0);
  const NO_FRAME = new Set([112, 611, 1626, 2034, 2036, 4455, 4490, 5996, 12250]);
  const loadOverlay = (name) => (overlaySheets[name] ||= new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = `assets/game/${name}.png`; }));
  // water and fire join like dirt (spread type 2): the frame comes from the same 8-neighbour table the client uses
  function blobCell(w, x, y, has) {
    const tb = WorldTiles.TABLES["2/0"]; let m = 0;
    tb.q.forEach(([, dx, dy], i) => { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w.width || ny >= w.height || has(w.tiles[ny * w.width + nx])) m |= 1 << i; });
    const fr = tb.f[m];
    return [fr & 7, fr >> 3];
  }

  // WorldTileMap::IsThisSteampunk: a glued block, or a solid one that takes steam (Tile::AcceptsSteam) but the Steam Launcher
  const STEAM_IDS = new Set([0xcd6, 0xdaa, 0xe08, 0xe8c, 0xebc, 0xeba]);
  function steamy(w, x, y) {
    if (x < 0 || y < 0 || x >= w.width || y >= w.height) return false;
    const t = w.tiles[y * w.width + x], id = t.fg; if (!id) return false;
    if ((id & 1) === 0 && t.flags & 0x800) return true;
    const r = item(id); if (!r) return false;
    return ([69, 70, 71].includes(r[F.action]) || STEAM_IDS.has(id)) && r[F.collision] === 1 && id !== 0xdaa;
  }
  const hangsOn = (t) => { const r = item(t.fg); return !!(r && t.fg && r[F.collision] === 1); };

  // the settings under the world: water and fire left out (drawing and walking), dropped items left out, and only the sheet music drawn
  const hide = { water: false, fire: false, drops: false, music: false };
  try { Object.assign(hide, JSON.parse(localStorage.getItem("growkit-world-hide"))); } catch {}
  const isSheet = (t) => (item(t.bg) && item(t.bg)[F.action] === 99) || WorldMusic.isMusic(t, () => -1); // 99: Audio Rack, also a muted one
  function sheetOnly(w) {
    const tiles = w.tiles.map((t) => (isSheet(t) ? { ...t, fg: 0, flags: t.flags & ~(WET | BURNING) } : { fg: 0, bg: 0, parent: 0, flags: 0 }));
    return { ...w, tiles, objects: [] };
  }

  async function render(w) {
    if (hide.music) w = sheetOnly(w);
    const used = new Set(["tree_trunks.rttex", "tree_greens.rttex", "tiles_page5.rttex", "tiles_page9.rttex"]); // + Steam Tubes, Winterfest floor
    for (const t of w.tiles) for (const id of [t.bg, t.fg]) if (id && item(id)) used.add(item(id)[F.texture]);
    for (const o of w.objects || []) if (item(o.item)) used.add(item(o.item)[F.texture]);
    const sheets = {};
    await Promise.all([...used].map(async (s) => { sheets[s] = await sheet(s); }));
    const out = document.createElement("canvas");
    out.width = w.width * TILE; out.height = w.height * TILE;
    const g = out.getContext("2d"); g.imageSmoothingEnabled = false;
    out.world = w; out.live = []; out.front = []; const vend = [], dance = out.dance = [], teamIcons = out.teamIcons = []; out.danceImg = sheets["tiles_page9.rttex"];
    for (const layer of [1, 0]) {
      for (let y = 0; y < w.height; y++) for (let x = 0; x < w.width; x++) {
        const t = w.tiles[y * w.width + x];
        const id = layer ? t.bg : t.fg;
        if (!id) continue;
        const r = item(id); if (!r) continue;
        // only flippable items (ITEM_INFO_FLAG_FLIPPABLE), climbables and the rope piton show the flag (DrawTile)
        const flip = !!(t.flags & WorldTiles.FLIPPED) && (!!(r[F.editable] & 1) || r[F.action] === 145 || id === 4700 || r[F.action] === 19);
        if (r[F.action] === 19) { // a planted seed: the tree, trunk in the seed colour, leaves in the overlay colour
          // WorldRenderer::DrawTree: a seedling (TILE_FLAG_IS_SEEDLING) is drawn at growth + 0.2 of its size, from the
          // bottom centre; a grown tree carries its fruit (the item before the seed) at 0.6, centred on fixed spots
          const e = t.extra && t.extra.kind === "seed" ? t.extra : null;
          const grow = Math.min(1, e ? e.age / (r[24] || 0.0001) : 0);
          const sc = t.flags & 16 ? grow + 0.2 : 1;
          for (const [sheet, cell, rgb] of [["tree_trunks.rttex", r[F.treeBase], r[F.color1]], ["tree_greens.rttex", r[F.treeLeaves], r[F.color2]]]) {
            const src = tinted(sheets[sheet], cell, 0, rgb);
            g.save(); g.translate(x * TILE + 16, y * TILE + 32); if (flip) g.scale(-1, 1); g.scale(sc, sc);
            g.drawImage(src, 0, 0, TILE, TILE, -16, -32, TILE, TILE); g.restore();
          }
          if (grow >= 1 && e && e.fruit) {
            const fr = await ItemIcons.render(asItem(id - 1)), fruitRow = item(id - 1);
            const disc = fruitRow && WorldVisual.colour(fruitRow, item);
            const SPOTS = [[10, 3], [22, 3], [4, 14], [15, 14], [28, 14]], S = TILE * 0.6 * 0.5; // DrawObject: 32 x scale x 0.5, centred
            for (let i = 0; i < Math.min(e.fruit, 5); i++) {
              if (!fr) break;
              const [ox, oy] = SPOTS[i], px = x * TILE + ox - S / 2, py = y * TILE + oy - S / 2;
              if (disc) ItemIcons.multiply(g, fr, disc, px, py, S, S); else g.drawImage(fr, px, py, S, S);
            }
          }
          continue;
        }
        if (layer === 0 && r[F.action] === 40) { // ITEM_TYPE_ACHIEVEMENT: only the achievement's icon (DrawTile)
          const id = t.extra && t.extra.kind === "achievement" ? t.extra.achievement : 127;
          const sh = await loadOverlay(id >= 128 ? "amorkasd" : "amorkolg"), k = id % 128;
          if (sh) put(g, sh, k % 16, Math.floor(k / 16), x, y, flip);
          continue;
        }
        const img = sheets[r[F.texture]]; if (!img) continue;
        // Winterfest dancefloors (WorldRenderer::DrawTile, either layer: the FG item decides): the Winterfest floor's
        // cell + 6 (unlit); a colour (its cell + 1..5) lights up only while the floor's effect timer runs (stepped on)
        if (DANCE.has(t.fg) && sheets[item(5398)[F.texture]]) {
          const fl = item(5398); put(g, sheets[fl[F.texture]], fl[F.tx] + 6, fl[F.ty], x, y, flip);
          if (layer === 0) dance.push({ x, y, colour: DANCE.get(t.fg) });
          continue;
        }
        const it = info(id);
        const fr = WorldTiles.frame(w, x, y, layer, info);
        let [cx, cy] = WorldTiles.cell(w, x, y, layer, it, fr, hangsOn);
        // the cell the client shows now (WorldRenderer::PickVisualOnTheFly): switched on, animated, a lock's frame...
        const FX = Math.max(1, Math.floor(img.width / TILE));
        const vis = WorldVisual.pick(w, x, y, layer, r, cy * FX + cx, FX, 0);
        cx = vis.v % FX; cy = Math.floor(vis.v / FX);
        // guild banners (flags2 0x400, ids 5822-5828): four layers from cell visual + column * 3, coloured by the guild
        // emblem's seeds (FG seed: base and overlay; BG seed: the second and fourth layer), else by its own seed
        if (layer === 0 && id >= 5822 && id <= 5828 && (r[22] & 0x400) && t.extra) {
          const em = t.extra.guild ? t.extra.guild[1] : 0;
          let bgID = em >>> 16; const fgID = (em << 16) >> 16; const seedOf = (n) => item((n || id) + 1) || r;
          if (!bgID) bgID = fgID;
          const fs = em ? seedOf(fgID) : seedOf(0), bs = em ? seedOf(bgID) : seedOf(0);
          const vis0 = cy * FX + cx, bf = vis0 + (vis0 % FX) * 3;
          [fs[F.color1], bs[F.color1], fs[F.color2], bs[F.color2]].forEach((c, k) => { const v = bf + k; put(g, tinted(img, v % FX, Math.floor(v / FX), c), null, null, x, y, false); });
          continue;
        }
        // ITEM_TYPE_TEAM (game pack blocks): drawn in the team's colour (BattleGetTeamColor; egg items and team 5+ keep
        // their own), with the team's icon (game_icons, 16 x 16) on the Staging Platform, Game Goal, Game Block and Grave
        if (layer === 0 && r[F.action] === 52 && t.extra && t.extra.kind === "team") {
          const team = t.extra.team, egg = [5992, 5994, 5996, 5998, 6000].includes(id) || team >= 5;
          const TEAM = [[252, 0, 0], [7, 127, 255], [252, 195, 0], [191, 0, 252]];
          const c = egg ? null : TEAM[team] || [128, 128, 128];
          put(g, c ? tinted(img, cx, cy, c) : img, c ? null : cx, c ? null : cy, x, y, flip);
          if ([1616, 1658, 1618, 1656].includes(id)) teamIcons.push({ x, y, team, pulse: id === 1616 || id === 1658 });
          continue;
        }
        // TILE_VISUAL_EFFECT_BACKFORE (display block, ...): the main pass draws the next row (the back), the
        // foreground pass the tile's own cell over what it holds (WorldRenderer::DrawTile)
        if (layer === 0 && r[12] === 26) { out.front.push({ img, x, y, cx, cy, flip, r, t }); cy += 1; }
        const paint = PAINT[(t.flags >> 13) & 7];
        const tint = (paint && (layer === 0 || !t.fg) ? paint : null) || WorldVisual.colour(r, item);
        // rainbow blocks (item kind 25) and animated tiles change all the time: drawn live in drawLive
        const rainbow = r[12] === ItemIcons.RAINBOW_KIND && (layer === 0 || !t.fg);
        // (a background behind a block stays still: drawing it live would cover the block)
        if ((vis.anim || rainbow || WorldVisual.moves(r)) && (layer === 0 || !t.fg)) {
          out.live.push({ img, x, y, layer, r, flip, base: vis.anim ? WorldTiles.cell(w, x, y, layer, it, fr, hangsOn) : null, cx, cy, FX, tint, rainbow });
          continue;
        }
        WorldVisual.draw(g, img, cx, cy, x, y, flip, r, y * w.width + x, 0, cellOf(img, tint));
        // steampunk blocks and the Steam Organ: the pipes joining them to their steam neighbours, from the Steam Tubes'
        // sheet (WorldRenderer::DrawTile, ChooseVisual_SmartEdge(VISUAL_STEAMPUNK), cell (v % 8 + 8, v / 8))
        if (layer === 0 && (r[F.action] === 69 || r[F.action] === 71) && sheets[item(3260)[F.texture]]) {
          const tb = WorldTiles.TABLES["2/0"]; let m = 0;
          tb.q.forEach(([, dx, dy], i) => { if (steamy(w, x + dx, y + dy)) m |= 1 << i; });
          const v = tb.f[m], ps = sheets[item(3260)[F.texture]];
          put(g, ps, (v % 8 + 8) % Math.floor(ps.width / TILE), Math.floor(v / 8), x, y, false);
        }
        // Mannequin stands (DrawTile, ITEM_TYPE_MANNEQUIN): the stand's back is the next cell, drawn over the tile;
        // the dummy itself is drawn by world-walk.js
        if (layer === 0 && [1420, 6214, 13000, 10072, 10073, 10074, 10075, 10076, 10077, 10078].includes(id)) put(g, img, cx + 1, cy, x, y, flip);
        // Vending Machine (DrawTile): what it sells as a still object, the "for sale" panel (FG_ALT_MODE) and the
        // empty sign when it holds nothing or has no price
        if (layer === 0 && id === 2978) {
          const e = t.extra && t.extra.kind === "vending" ? t.extra : null;
          const v = cy * FX + cx - (t.flags & ON ? 0 : 1);
          if (e && e.item) vend.push({ item: e.item, x: x * TILE + 16 - 2 - 8, y: y * TILE + 16 - 3 - 8 }); // DrawObject centred on centre - (2, 3), no frame
          if (t.flags & 0x200) put(g, img, (v + 3) % FX, Math.floor((v + 3) / FX), x, y, flip);
          if (e && (!e.item || !e.price)) put(g, img, (v + 2) % FX, Math.floor((v + 2) / FX), x, y, flip);
        }
      }
    }
    // water over the blocks, then fire on top (WorldRenderer::DrawWater runs after the tiles)
    const [water, fire] = await Promise.all([loadOverlay("water"), loadOverlay("fire")]);
    // (WorldRenderer: water at alpha 170; fire only where not wet, moving every frame, so it is drawn in drawLive)
    out.fire = []; out.fireImg = fire;
    // cybots (ITEM_TYPE_ROBOT with a command list): moved in drawLive
    out.robots = []; out.npc = await loadOverlay("npc1");
    for (let i = 0; i < w.tiles.length; i++) {
      const t = w.tiles[i], r = item(t.fg), e = t.extra;
      if (r && r[F.action] === 113 && e && e.kind === "cybot" && e.commands.length) out.robots.push(robotOf(t, i % w.width, Math.floor(i / w.width)));
    }
    // water goes on its own layer, drawn over the avatars (players are drawn before the water)
    const top = out.top = document.createElement("canvas"); top.width = out.width; top.height = out.height;
    const gt = top.getContext("2d"); gt.globalAlpha = 170 / 255; let wet = false;
    for (let y = 0; y < w.height; y++) for (let x = 0; x < w.width; x++) {
      const f = w.tiles[y * w.width + x].flags;
      if (f & WET) { if (water) { wet = true; const [cx, cy] = blobCell(w, x, y, (t) => t.flags & WET); put(gt, water, cx, cy, x, y, false); } }
      else if (f & BURNING && fire) { const [cx, cy] = blobCell(w, x, y, (t) => t.flags & BURNING); out.fire.push({ x, y, cx, cy, i: y * w.width + x }); }
    }
    if (!wet) out.top = null;
    // what display blocks, vending machines and shelves hold
    for (let y = 0; y < w.height; y++) for (let x = 0; x < w.width; x++) {
      const e = w.tiles[y * w.width + x].extra; if (!e) continue;
      const icon = async (id, ix, iy, size) => {
        if (!id || !item(id)) return; const c = await ItemIcons.render(asItem(id)); if (!c) return;
        // RenderGUIItem draws a seed from seed.rttex at 16 x scale, 8 x scale in from the corner (half the icon size)
        if (item(id)[F.action] === 19) { ix += size / 4; iy += size / 4; size /= 2; }
        g.drawImage(c, x * TILE + ix, y * TILE + iy, size, size);
      };
      // Painting Easel (DrawTile): the canvas' paint in the painted item's seed colours (cell + 1 row: base, + 2 rows:
      // overlay), then the item at scale 1 (16 px), its shadow (black, alpha 0x40) 2 px lower right
      if (e.kind === "easel" && e.item && item(e.item)) {
        const t = w.tiles[y * w.width + x], er = item(t.fg), img = er && sheets[er[F.texture]];
        const seed = item(2 * Math.floor(e.item / 2) + 1);
        if (img && seed) { put(g, tinted(img, er[F.tx], er[F.ty] + 1, seed[F.color1]), null, null, x, y, false); put(g, tinted(img, er[F.tx], er[F.ty] + 2, seed[F.color2]), null, null, x, y, false); }
        const c = await ItemIcons.render(asItem(e.item));
        if (c) {
          sg.globalCompositeOperation = "source-over"; sg.clearRect(0, 0, TILE, TILE); sg.drawImage(c, 0, 0, TILE, TILE);
          sg.globalCompositeOperation = "source-in"; sg.fillStyle = "#000"; sg.fillRect(0, 0, TILE, TILE); sg.globalCompositeOperation = "source-over";
          g.save(); g.globalAlpha = 0x40 / 255; g.drawImage(scratch, 0, 0, TILE, TILE, x * TILE + 18 - 8, y * TILE + 15 - 8, 16, 16); g.restore();
          g.drawImage(c, x * TILE + 16 - 8, y * TILE + 13 - 8, 16, 16);
        }
        continue;
      }
      // Country Flag (DrawTile, ITEM_TYPE_FLAG): interface/flags/<name>.rttex at (12, 3), or (4, 3) mirrored when flipped
      if (e.kind === "flag" && e.country) {
        const im = await new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = `assets/game/flags/${e.country.replace(/[^\w-]/g, "")}.png`; });
        if (im) {
          const flip = w.tiles[y * w.width + x].flags & WorldTiles.FLIPPED;
          g.save(); g.imageSmoothingEnabled = false;
          if (flip) { g.translate(x * TILE + 4 + im.width, y * TILE + 3); g.scale(-1, 1); g.drawImage(im, 0, 0); }
          else g.drawImage(im, x * TILE + 12, y * TILE + 3);
          g.restore();
        }
        continue;
      }
      // display block: RenderGUIItem at scale 1 over the tile
      if (e.kind === "display") await icon(e.item, 0, 0, TILE);
      else if (e.kind === "shelf") { // ITEM_TYPE_DISPLAY_SHELF: 4 items at scale 0.35, each over a shadow (colour 0x64) 1px lower right
        const at = [[5, 4], [17, 4], [5, 19], [17, 19]], S = TILE * 0.35;
        for (let i = 0; i < 4; i++) {
          const id = e.items[i]; if (!id || !item(id)) continue;
          const c = await ItemIcons.render(asItem(id)); if (!c) continue;
          sg.clearRect(0, 0, TILE, TILE); sg.drawImage(c, 0, 0, TILE, TILE);
          sg.globalCompositeOperation = "source-in"; sg.fillStyle = "#000"; sg.fillRect(0, 0, TILE, TILE); sg.globalCompositeOperation = "source-over";
          g.globalAlpha = 0x64 / 255; g.drawImage(scratch, x * TILE + at[i][0] + 1, y * TILE + at[i][1] + 1, S, S); g.globalAlpha = 1;
          g.drawImage(c, x * TILE + at[i][0], y * TILE + at[i][1], S, S);
        }
      }
    }
    // the foreground pass of BACKFORE tiles; a display block holding an item takes its item-box colour
    // (GetItemBoxColorFromItemInfo / MakeRGBAFromItemBoxColor)
    const BOX = { blue: [124, 187, 212], beige: [212, 201, 124], green: [150, 212, 124], purple: [187, 124, 212], orange: [252, 144, 70], white: null, grey: [161, 161, 161] };
    const boxColour = (id) => {
      const k = item(id) ? item(id)[F.action] : -1;
      if (k < 0) return BOX.grey;
      if ([18, 22, 23, 28].includes(k)) return BOX.beige;
      if (k === 19) return BOX.green; if (k === 8) return BOX.purple; if (k === 3) return BOX.orange;
      if (k === 20 || k === 107) return BOX.white;
      if ([37, 64, 129].includes(k)) return BOX.grey;
      return BOX.blue;
    };
    for (const f of out.front) {
      const e = f.t.extra, tint = f.t.fg === 2946 && e && e.kind === "display" && e.item ? boxColour(e.item) : null;
      WorldVisual.draw(g, f.img, f.cx, f.cy, f.x, f.y, f.flip, f.r, f.y * w.width + f.x, 0, cellOf(f.img, tint));
    }
    // dropped items, drawn at half size like in the game, with the pickup box over them (WorldRenderer::DrawObject:
    // the frame cell comes from GetPickupBoxFrameFromItemInfo, a few items have none, see DontDrawFrame)
    const box = await loadOverlay("pickup_box");
    out.drops = [];
    const GEMS = [1, 5, 10, 50, 100]; // g_gemInfo: a gem drop shows the cell 22 + i of its value, row 1 (GemsToIconFrame)
    for (const o of [...(w.objects || []), ...vend.map((v) => ({ ...v, count: 1, still: true }))]) {
      const r = item(o.item); if (!r) continue;
      // items inside a closed chest, pinata or lab are not drawn
      const under = w.tiles[Math.floor((o.y + 8) / TILE) * w.width + Math.floor((o.x + 8) / TILE)], ur = under && item(under.fg);
      if (ur && ur[F.collision] === 4 && !(under.flags & ON) && [32, 35, 39].includes(ur[F.action])) continue;
      let c;
      if (r[F.action] === 4) {
        const sh = sheets[r[F.texture]], gi = GEMS.indexOf(o.count);
        if (sh) { c = document.createElement("canvas"); c.width = c.height = TILE; c.getContext("2d").drawImage(sh, (gi < 0 ? 22 : 22 + gi) * TILE, TILE, TILE, TILE, 0, 0, TILE, TILE); }
      } else c = await ItemIcons.render(asItem(o.item));
      const disc = WorldVisual.colour(r, item);
      if (c && disc) { const t = document.createElement("canvas"); t.width = t.height = TILE; ItemIcons.multiply(t.getContext("2d"), c, disc); c = t; }
      out.drops.push({ still: o.still, c, rainbow: r[12] === ItemIcons.RAINBOW_KIND, x: o.x, y: o.y, item: o.item, count: r[F.action] === 4 ? 0 : o.count,
        // seeds and root cuttings are drawn without a pickup box (WorldRenderer::DrawObject only boxes the other items)
        frame: box && !o.still && !NO_FRAME.has(o.item) && r[F.action] !== 19 && r[F.action] !== 129 ? pickupFrame(r[F.action]) : -1, box });
    }
    return out;
  }

  // The world's weather (the u16 "current" in the weather part of the world file) as the picture behind it.
  // Weather numbers are the client's WeatherTypes; the pictures are the site's weather backgrounds.
  const WEATHER_FILES = { 1: "beach", 2: "night", 3: "arid", 4: "sunny", 5: "rainy", 6: "harvest", 7: "mars", 8: "spooky", 11: "snowy",
    14: "undersea", 17: "comet", 20: "snowy_night", 21: "spring", 30: "pagoda", 31: "apocalypse", 32: "jungle", 33: "balloonwarz", 35: "autumn",
    36: "valentines", 37: "st_paddys_day", 38: "iceberg", 39: "volcano", 40: "flying_castles", 42: "digital_rain", 43: "monochrome",
    44: "frozen_cliffs", 45: "surgworld", 46: "bountiful", 49: "ascended", 50: "descended", 51: "celebrity_hills", 53: "legendary_city",
    54: "blood_dragon", 55: "prince_of_persia", 60: "nebula", 61: "protostar_landing", 62: "dark_mountains", 63: "assasin" };
  // Scenes the Weather Viewer's player (weather.js) can play, by weather number (gtexe WeatherTypes.yaml):
  // the XML ones exactly, the rest from its approximate layouts
  const WEATHER_XML = { 74: "EnchantedLock", 75: "RoyalEnchantedLock", 76: "NeptunesAtlantis", 77: "PinuskisPetalPurrfectHaven",
    78: "CandyLandBlast", 79: "DraconicDragonsKeep", 80: "EmeraldCity", 81: "RealmOfTheAncestors", 83: "SouthPoleWinterFest", 84: "LatiumAndAlbion",
    85: "ConcertLights", 86: "FruitKingdomBlast", 87: "BedawangNala", 88: "ParadiseCity", 89: "NewYearsCelebration" };
  const WEATHER_LEGACY = ["Default", "Sunset", "Night", "Desert", "Sunny", "Rainy City", "Harvest", "Mars", "Spooky", "Maw", null, "Snowy",
    "Growch", "Growch Happy", "Undersea", "Warp", "Comet", "Comet", "Party", null, "Snowy Night", "Spring", "Wolf", null, null, null, null,
    null, null, null, "Pagoda", "Apocalypse", "Jungle", "Balloon Warz", null, "Autumn", "Heart", "St Patricks", "Ice Age", "Volcano",
    "Floating Islands", "Mascot", "Digital Rain", "Monochrome", "Treasure", null, "Bountiful", null, null, "Ascended", "Destroyed", null,
    null, "Legendary City", "Blood Dragon", "Prince Of Persia", null, null, "Radical City", "Plaza", "Nebula", "Protostar", "Dark Mountains",
    "Assassins Creed", "Mount Growmore", "Crack In Reality", "Lunar New Year Nian", "Rayman Lock", "Steampunk", "Realm Of Spirits",
    "Black Hole", null, "Holiday Haven", null, null, null, null, null, null, null, null, null, "Black Digital Rain"];
  function weatherScene(w) {
    if (typeof Weather === "undefined" || !Weather.paint) return null;
    const id = w.weather ? w.weather.current : 0;
    return WEATHER_XML[id] || (WEATHER_LEGACY[id] ? "legacy:" + WEATHER_LEGACY[id] : null);
  }
  document.addEventListener("weather:ready", () => { draw(); startAnim(); });
  const weatherImgs = {};
  function weatherImage(w) {
    const id = w.weather ? w.weather.current : 0;
    const file = WEATHER_FILES[id] || (id === 0 || id === 4 ? "sunny" : null);
    if (!file) return null;
    if (!(file in weatherImgs)) {
      weatherImgs[file] = null;
      const known = (window.GK_WEATHERS || []).find((x) => x.file.startsWith(file + "."));
      const i = new Image(); i.onload = () => { weatherImgs[file] = i; draw(); };
      i.src = `assets/weather/${known ? known.file : file + ".jpg"}`;
    }
    return weatherImgs[file];
  }

  // dropped items bob up and down (WorldRenderer::DrawObjects, 4.03): each object has its own period
  // 1000 + (id*10 % 600) ms and phase id*10; the item moves down by 3 * (sin + 1) / 2 pixels
  function drawDrops(now) {
    for (const d of image.drops || []) {
      if (hide.drops && !d.still) continue; // still: what a vending machine sells
      const P = 1000 + ((d.item * 10) % 600), t = Math.floor(now) + d.item * 10; // seeded by the item ID
      const s = (Math.sin((2 * Math.PI * (t % P)) / P) + 1) / 2, dy = d.still ? 0 : 3 * s; // a vending machine's item does not bob
      if (d.c && d.rainbow) ItemIcons.multiply(ctx, d.c, ItemIcons.rainbow(now), d.x, d.y + dy, TILE / 2, TILE / 2);
      else if (d.c) ctx.drawImage(d.c, d.x, d.y + dy, TILE / 2, TILE / 2);
      if (d.frame >= 0) ctx.drawImage(d.box, d.frame * 20, 0, 20, 20, d.x - 2, d.y - 2 + dy, 20, 20);
      // how many, right-aligned at the item's centre + 7 px, small font at 0.3 scale, with a dark copy 1 px lower right
      if (d.count > 1) {
        ctx.save(); ctx.font = '700 7px "GK Gothic", "Century Gothic", CenturyGothic, Verdana, sans-serif'; ctx.textAlign = "right"; ctx.textBaseline = "top";
        const tx = d.x + 8 + 7, ty = d.y + 8 + dy;
        ctx.fillStyle = "rgb(0 0 0 / .59)"; ctx.fillText(String(d.count), tx + 1, ty + 1);
        ctx.fillStyle = "#fff"; ctx.fillText(String(d.count), tx, ty);
        ctx.restore();
      }
    }
  }
  // ITEM_ID_WINTERFEST_*_DANCEFLOOR: Winterfest picks a colour (Random(5)), the others are yellow, pink, blue, green, red
  const DANCE = new Map([[5398, -1], [5470, 0], [5472, 1], [5474, 2], [5476, 3], [5478, 4]]);
  const lit = new Map(); let gameIcons = null;
  function step(x, y) {
    if (!world) return; const t = world.tiles[y * world.width + x]; if (!t || !DANCE.has(t.fg)) return;
    const k = y * world.width + x, now = performance.now(), l = lit.get(k);
    if (!l || l.until < now) { lit.set(k, { until: now + (item(t.fg)[18] || 1500), c: Math.floor(Math.random() * 5) }); startAnim(); }
  }
  // a tile's effect timer (trampolines, bouncy blocks, drums...): its sound (at most every 150 ms, NetAvatar::
  // CanPlayAudioAgain) and its effect cell for the item's effect time
  let audioAt = 0;
  function trigger(x, y) {
    if (!world) return; const t = world.tiles[y * world.width + x], r = t && item(t.fg); if (!r) return;
    const now = performance.now();
    if (now > audioAt) { audioAt = now + 150; playAt(r[25], x * TILE, y * TILE); }
    WorldVisual.effects.set(y * world.width + x, now + (r[18] || 400));
    startAnim();
  }
  function drawLive(now) {
    for (const b of image.live || []) {
      let { cx, cy } = b;
      if (b.base) { const v = WorldVisual.pick(image.world, b.x, b.y, b.layer, b.r, b.base[1] * b.FX + b.base[0], b.FX, now).v; cx = v % b.FX; cy = Math.floor(v / b.FX); }
      const tint = b.rainbow ? ItemIcons.rainbow(now, 5 * b.x + 8 * b.y) : b.tint;
      WorldVisual.draw(ctx, b.img, cx, cy, b.x, b.y, b.flip, b.r, b.y * world.width + b.x, now, cellOf(b.img, tint));
    }
    for (const b of image.robots || []) drawRobot(b, now);
    // team icons: the Staging Platform and Game Goal's pulse in size (1000 / 800 ms) at a flickering alpha
    if (image.teamIcons && image.teamIcons.length) {
      if (!gameIcons) { gameIcons = new Image(); gameIcons.src = "assets/game/game_icons.png"; }
      if (gameIcons.complete && gameIcons.naturalWidth) for (const ic of image.teamIcons) {
        const sx = ic.pulse ? Math.sin(((now % 1000) / 1000) * Math.PI * 2) * 0.1 + 1 : 1, sy = ic.pulse ? Math.sin(((now % 800) / 800) * Math.PI * 2) * 0.1 + 1 : 1;
        ctx.save(); ctx.globalAlpha = ic.pulse ? (64 + Math.random() * 128) / 255 : 1;
        ctx.drawImage(gameIcons, ic.team * 16, 0, 16, 16, ic.x * TILE + 16 - 8 * sx, ic.y * TILE + 16 - 8 * sy, 16 * sx, 16 * sy);
        ctx.restore();
      }
    }
    // a dancefloor someone stands on: its colour for the floor's effect time (Winterfest: a random one each time)
    for (const d of image.dance || []) {
      const k = d.y * world.width + d.x, l = lit.get(k); if (!l) continue; if (l.until < now) { lit.delete(k); continue; }
      const fl = item(5398), img = image.danceImg;
      if (img) put(ctx, img, fl[F.tx] + 1 + (d.colour < 0 ? l.c : d.colour), fl[F.ty], d.x, d.y, false);
    }
    // fire: additive, alpha 180, scale 1.1 around the wobbling centre (WorldRenderer, TILE_FLAG_ON_FIRE)
    const fi = image.fireImg;
    if (fi && !hide.fire && image.fire.length) {
      const sp = (ms) => (ms > 0 ? Math.sin(((Math.floor(now) % ms) / ms) * Math.PI * 2) : 0), S = TILE * 1.1;
      ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 180 / 255;
      for (const f of image.fire) {
        const px = f.x * TILE + sp(700) * 2 + sp((f.i % 37) * 23 + 400) + 16;
        const py = f.y * TILE + sp(810) * 3 - 5 + sp(1355 - (f.i % 41) * 25) + 16;
        ctx.drawImage(fi, f.cx * TILE, f.cy * TILE, TILE, TILE, px - S / 2, py - S / 2, S, S);
      }
      ctx.restore();
    }
  }
  // ---- sounds: WorldRenderer keeps the closest switched-on music block (boombox types, a lit oven) to the player and
  // plays its m_extraString on a loop, at (1 - distance / 250) of the music volume; a block that triggers (one with
  // an extra frame) plays its sound once from its place. The listener is the avatar while walking, else the view's centre.
  let soundOn = true, music = null, musicFile = "";
  const soundPath = (f) => "assets/audio/game/" + f.replace(/^audio\//, "").replace(/\.mp3$/i, ".ogg");
  function listener() {
    if (WorldView.listener) return WorldView.listener;
    return { x: cam.x + canvas.clientWidth / cam.z / 2, y: cam.y + canvas.clientHeight / cam.z / 2 };
  }
  function playAt(file, wx, wy) {
    if (!soundOn || !file) return;
    const l = listener(), d = Math.hypot(l.x - wx, l.y - wy), v = 1 - Math.min(1, d / 500);
    if (v <= 0) return;
    const a = new Audio(soundPath(file)); a.volume = v; a.play().catch(() => {});
  }
  function updateMusic() {
    let best = null, bestD = 200000000;
    if (soundOn && world) {
      const l = listener();
      for (let i = 0; i < world.tiles.length; i++) {
        const t = world.tiles[i];
        for (const id of [t.fg, t.bg]) {
          const r = item(id); if (!r || !r[25]) continue;
          const k = r[F.action];
          const playing = ((k === 12 || k === 23 || k === 122) && t.flags & (id === t.fg ? ON : 0x100) && !(t.flags & 0x200))
            || (k === 55 && t.extra && t.extra.temperature > 0);
          if (!playing) continue;
          const d = Math.hypot(l.x - (i % world.width) * TILE, l.y - Math.floor(i / world.width) * TILE);
          if (d < bestD) { bestD = d; best = r[25]; }
        }
      }
    }
    if (best !== musicFile) {
      if (music) { music.pause(); music = null; }
      musicFile = best || "";
      if (best) { music = new Audio(soundPath(best)); music.loop = true; music.play().catch(() => { musicFile = ""; }); }
    }
    if (music) music.volume = 1 - Math.min(1, Math.max(0, bestD / 250));
  }
  setInterval(updateMusic, 250);
  $("wv_sound").onclick = () => { soundOn = !soundOn; $("wv_sound").setAttribute("aria-pressed", String(soundOn)); updateMusic(); };

  // ---- cybots: Robot::Reset / RefreshCurrentCommand / Update / UpdateCommand / Render (Client/RobotSystem.cpp) -----
  // The program loops on the server clock from the tile's m_timer; with no server the page clock stands in for it.
  // Projectiles (EndCommand) are not drawn.
  const CD = 23, FLAGS2 = 22;
  const cd = (id, k) => { const r = item(id); return r && r[CD] ? r[CD][k] : 0; };
  const duration = (id) => (item(id) ? item(id)[18] : 400) || 400;
  function commandType(id) { const f = item(id) ? item(id)[FLAGS2] : 0; return f & 2 ? "left" : f & 4 ? "right" : f & 0x10 ? "up" : f & 8 ? "down" : ""; }
  function robotOf(t, x, y) {
    const cmds = t.extra.commands.map((c) => c.item);
    let ox = 0, oy = 0;
    for (const id of cmds) { ox += cd(id, 3); oy += cd(id, 4); }
    // a program that does not end where it started is played back mirrored to return
    if (ox || oy) for (let i = cmds.length - 1; i >= 0; i--) { const m = cd(t.extra.commands[i].item, 0); if (m && item(m) && item(m)[F.action] === 114) cmds.push(m); }
    return { x, y, fg: t.fg, cmds, loop: cmds.reduce((a, id) => a + duration(id), 0), timer: t.extra.a >>> 0, other: t.extra.b };
  }
  function drawRobot(b, now) {
    const img = image.npc; if (!img || !b.loop) return;
    const into = (((Math.floor(now) - b.timer) % b.loop) + b.loop) % b.loop; // (currentTime - m_timer) % loopLength
    let px = b.x * TILE + 16, py = b.y * TILE + 16, left = false, k = 0, start = 0;
    // facing: the last sideways move of the previous loop carries over
    for (const id of b.cmds) { if (cd(id, 3) < 0) left = true; else if (cd(id, 3) > 0) left = false; }
    for (; k < b.cmds.length; k++) {
      const id = b.cmds[k], d = duration(id);
      const dx = cd(id, 3) * 32, dy = cd(id, 4) * 32;
      if (start + d > into) { // moving toward the target at 32 / m_effectTimeMS px per ms (SetFloatWithTarget)
        const m = ((into - start) * 32) / d;
        px += Math.sign(dx) * Math.min(Math.abs(dx), m); py += Math.sign(dy) * Math.min(Math.abs(dy), m);
        if (dx) left = dx < 0;
        break;
      }
      px += dx; py += dy; start += d; if (dx) left = dx < 0;
    }
    const id = b.cmds[k], type = commandType(id), index = into - start;
    const s = cd(b.fg, 1), walk = cd(b.fg, 2) || 1, attack = cd(b.fg, 3) || 1;
    let f, flip = left;
    if (type === "left") { f = s + walk + Math.floor(index / 400) % attack; flip = true; }
    else if (type === "right") { f = s + walk + Math.floor(index / 400) % attack; flip = false; }
    else if (type === "up") f = s + walk + attack + Math.floor(index / 400) % attack;
    else if (type === "down") f = s + walk + attack * 2 + Math.floor(index / 400) % attack;
    else f = s + Math.floor(index / 200) % walk;
    const FXn = Math.floor(img.width / 32);
    ctx.save(); ctx.globalAlpha = b.other ? 1 : 0.5;
    ctx.translate(px, py); if (flip) ctx.scale(-1, 1);
    ctx.drawImage(img, (f % FXn) * 32, Math.floor(f / FXn) * 32, 32, 32, -16, -16, 32, 32);
    ctx.restore();
  }
  let animOn = false;
  function animate() {
    if (!image || !((image.drops || []).length || (image.live || []).length || (image.fire || []).length || (image.robots || []).length || (image.teamIcons || []).length || lit.size || showLocks || (world && weatherScene(world))) || document.hidden) { animOn = false; return; }
    draw(); requestAnimationFrame(animate);
  }
  function startAnim() { if (!animOn) { animOn = true; requestAnimationFrame(animate); } }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) startAnim(); });

  function draw() {
    const dpr = window.devicePixelRatio || 1;
    const W = canvas.clientWidth, H = canvas.clientHeight;
    if (canvas.width !== W * dpr || canvas.height !== H * dpr) { canvas.width = W * dpr; canvas.height = H * dpr; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sky = ctx.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, "#60c3f2"); sky.addColorStop(1, "#bfe9fb");
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    const scene = world && weatherScene(world);
    const bg = world && !(scene && Weather.paint(ctx, scene, W, H, cam.x)) && weatherImage(world);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (bg) { const k = Math.max(W / bg.width, H / bg.height); ctx.drawImage(bg, (W - bg.width * k) / 2, H - bg.height * k, bg.width * k, bg.height * k); }
    if (!image) return;
    ctx.imageSmoothingEnabled = cam.z < 1;
    ctx.setTransform(dpr * cam.z, 0, 0, dpr * cam.z, -cam.x * cam.z * dpr, -cam.y * cam.z * dpr);
    ctx.drawImage(image, 0, 0);
    drawLive(performance.now());
    drawDrops(performance.now());
    if (picked) { ctx.strokeStyle = "#ff0"; ctx.lineWidth = 2 / cam.z; ctx.strokeRect(picked.x * TILE, picked.y * TILE, TILE, TILE); }
    for (const f of overlays) f(ctx, TILE, cam);
    if (image.top && !hide.water) ctx.drawImage(image.top, 0, 0);
    // outside the world's edges: darkened, so the border shows
    { const big = 1e6, Wp = world.width * TILE, Hp = world.height * TILE;
      ctx.fillStyle = "rgba(0, 0, 0, 0.55)"; ctx.beginPath(); ctx.rect(-big, -big, 2 * big, 2 * big); ctx.rect(0, 0, Wp, Hp); ctx.fill("evenodd"); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    labels(W, H);
  }

  // ---- text on the world: door names above doors, a sign's text when you point at it (or walk up to it) ------------
  const toScreen = (wx, wy) => [(wx - cam.x) * cam.z, (wy - cam.y) * cam.z];
  // Growmoji: EmoticonUtils::ConvertTextToEmoticon turns "(music)" and the like into a character the game font draws.
  // The client's own list (U+0100..U+011F, glyphs of font_century_gothic_bigx2.rtfont); the later ones the server adds
  // are further glyphs of the same font (below).
  const MOJI_FONT = { wl: 0x101, yes: 0x102, no: 0x103, love: 0x104, oops: 0x105, shy: 0x106, wink: 0x107, tongue: 0x108, agree: 0x109,
    sleep: 0x10a, punch: 0x10b, music: 0x10c, build: 0x10d, megaphone: 0x10e, sigh: 0x10f, mad: 0x110, wow: 0x111, dance: 0x112,
    "see-no-evil": 0x113, bheart: 0x114, heart: 0x115, grow: 0x116, gems: 0x117, kiss: 0x118, gtoken: 0x119, lol: 0x11a, smile: 0x100,
    cool: 0x11c, cry: 0x11d, vend: 0x11e, bunny: 0x11b, cactus: 0x11f };
  // the later Growmoji the server adds (OnEmoticonDataChanged) are glyphs U+0120..U+0145 of the same font; their order
  // follows the Growmoji items' release (item id) order, matched by eye to the glyphs. 0x133, 0x139, 0x13a, 0x13b: names unknown
  Object.assign(MOJI_FONT, { troll: 0x120, terror: 0x121, evil: 0x122, peace: 0x123, pine: 0x124, football: 0x125, fireworks: 0x126,
    alien: 0x127, party: 0x128, pizza: 0x129, clap: 0x12a, song: 0x12b, ghost: 0x12c, nuke: 0x12d, halo: 0x12e, turkey: 0x12f, gift: 0x130,
    cake: 0x131, heartarrow: 0x132, shamrock: 0x134, grin: 0x135, ill: 0x136, eyes: 0x137, weary: 0x138, moyai: 0x13c, plead: 0x13d,
    fire: 0x13e, flirty: 0x13f, lightbulb: 0x140, moneymouth: 0x141, nerd: 0x142, skull: 0x143, trophy: 0x144, wilted: 0x145, freezing: 0x146 });
  const MOJI_RE = new RegExp("\\((" + Object.keys(MOJI_FONT).map((k) => k.replace(/-/g, "\\-")).join("|") + ")\\)", "g");
  const mojiImg = {}; let mojiFont = null;
  function moji(name) {
    if (name in mojiImg) return mojiImg[name];
    mojiImg[name] = null;
    if (MOJI_FONT[name]) {
      (mojiFont ||= (typeof GameFont !== "undefined" ? GameFont.load("assets/interface/font_century_gothic_bigx2.rtfont") : Promise.reject()))
        .then((f) => { mojiImg[name] = f.glyph(MOJI_FONT[name]); draw(); }).catch(() => {});
    }
    return null;
  }
  const MOJI_CHAR = Object.fromEntries(Object.entries(MOJI_FONT).map(([k, v]) => [v, k]));
  function runs(text) { // Growtopia colour codes and Growmoji -> [[colour, text]] and [null, emoji name]
    const out = []; let color = "#fff", run = "";
    // a Growmoji already turned into its character (U+0100..U+0145) shows the same way as its "(name)"
    const src = String(text).replaceAll("<CR>", "\n").replace(/[\u0100-\u0145]/g, (c) => (MOJI_CHAR[c.charCodeAt(0)] ? `(${MOJI_CHAR[c.charCodeAt(0)]})` : c));
    const flush = () => { if (!run) return; let at = 0; for (const m of run.matchAll(MOJI_RE)) { if (m.index > at) out.push([color, run.slice(at, m.index)]); out.push([null, m[1]]); at = m.index + m[0].length; } if (at < run.length) out.push([color, run.slice(at)]); run = ""; };
    for (let i = 0; i < src.length; i++) {
      if (src[i] === "`" && i + 1 < src.length) { flush(); const c = src[++i]; color = c === "`" ? "#fff" : GameText.COLORS[c] || color; }
      else run += src[i];
    }
    flush();
    return out;
  }
  const partWidth = ([c, t], size) => (c === null ? size * 1.15 : ctx.measureText(t).width);
  function textLine(parts, x, y, size) { // centred, outlined like the game's text
    ctx.font = `700 ${size}px "GK Gothic", "Century Gothic", CenturyGothic, Verdana, sans-serif`;
    const width = parts.reduce((a, p) => a + partWidth(p, size), 0);
    let cx = x - width / 2;
    ctx.lineWidth = Math.max(2, size / 5); ctx.lineJoin = "round"; ctx.strokeStyle = "#000";
    for (const p of parts) {
      const [c, t] = p;
      if (c === null) { const im = moji(t); if (im) { const k = size / Math.max(im.width, im.height); ctx.drawImage(im, cx + size * 0.075, y - size * 0.9, im.width * k, im.height * k); } }
      else { ctx.strokeText(t, cx, y); ctx.fillStyle = c; ctx.fillText(t, cx, y); }
      cx += partWidth(p, size);
    }
  }
  // TextObject::SetRectColor values are MAKE_RGBA (r << 8, g << 16, b << 24, alpha low)
  const rectRGB = (v) => `rgb(${(v >>> 8) & 255} ${(v >>> 16) & 255} ${v >>> 24})`;
  function bubble(text, wx, wy, inside = 0x9f7d27ff, border = 0xfbe3a5ff) {
    const size = 14, maxW = 260, lines = [];
    ctx.font = `700 ${size}px "GK Gothic", "Century Gothic", CenturyGothic, Verdana, sans-serif`;
    for (const para of String(text).replaceAll("<CR>", "\n").split("\n")) {
      let line = "";
      for (const word of para.split(" ")) {
        const test = line ? line + " " + word : word;
        if (ctx.measureText(test.replace(/`./g, "").replace(MOJI_RE, "MM")).width > maxW && line) { lines.push(line); line = word; } else line = test;
      }
      lines.push(line);
    }
    const w = Math.min(maxW, Math.max(...lines.map((l) => ctx.measureText(l.replace(/`./g, "").replace(MOJI_RE, "MM")).width))) + 20, h = lines.length * (size + 4) + 14;
    let [sx, sy] = toScreen(wx, wy);
    sx = Math.max(w / 2 + 4, Math.min(canvas.clientWidth - w / 2 - 4, sx)); sy = Math.max(h + 4, sy);
    // TextObject::OnRender: DrawFilledBitmapRect with m_color 0x9f7d27ff (middle) and m_colorBG 0xfbe3a5ff (border),
    // MAKE_RGBA order (alpha in the low byte): rgb(39,125,159) inside, rgb(165,227,251) border; text white
    ctx.fillStyle = rectRGB(inside); ctx.strokeStyle = rectRGB(border); ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(sx - w / 2, sy - h - 8, w, h, 6); ctx.fill(); ctx.stroke();
    lines.forEach((l, i) => textLine(runs(l), sx, sy - h - 8 + 20 + i * (size + 4), size));
  }
  function labels() {
    if (!world) return;
    ctx.textBaseline = "alphabetic";
    // a door's name only shows while the pointer or the avatar is on the door (like the game's)
    const at = hide.music ? [] : [WorldView.near, hover].filter(Boolean);
    for (const d of doorLabels) {
      if (!at.some((h) => h.x === d.x && h.y === d.y)) continue;
      const [sx, sy] = toScreen(d.x * TILE + TILE / 2, d.y * TILE);
      if (sx < -200 || sy < -20 || sx > canvas.clientWidth + 200 || sy > canvas.clientHeight + 40) continue;
      textLine(runs(d.text), sx, sy - 3, Math.round(Math.min(15, 11 * cam.z)));
    }
    // a tree: its name and how long until it can be harvested (the age the world was saved with)
    for (const h of at) {
      const t = world.tiles[h.y * world.width + h.x]; if (!t || !t.extra || t.extra.kind !== "seed") continue;
      const r = item(t.fg); if (!r) continue;
      const left = Math.max(0, (r[24] || 0) - (t.extra.age || 0));
      const fmt = (s) => { const d = Math.floor(s / 86400), hh = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60; return d ? `${d}d ${hh}h` : hh ? `${hh}h ${m}m` : m ? `${m}m ${s % 60}s` : `${s}s`; };
      const name = r[F.name].replace(/ Seed$/, "") + " Tree";
      const [sx, sy] = toScreen(h.x * TILE + TILE / 2, h.y * TILE);
      textLine(runs(`\`w${name}\`\` - ` + (left ? `\`o${fmt(left)} left\`\`` : `\`2Ready to harvest!\`\`` + (t.extra.fruit ? ` (${t.extra.fruit})` : ""))), sx, sy - 3, Math.round(Math.min(15, 11 * cam.z)));
    }
    for (const sign of at) {
      const t = world.tiles[sign.y * world.width + sign.x];
      if (!t || !t.extra) continue;
      const e = t.extra, bx = sign.x * TILE + TILE / 2, by = sign.y * TILE;
      if (e.kind === "sign" && e.text) bubble(e.text, bx, by);
      // NetAvatar::OnTouchedTile texts
      else if (e.kind === "portrait" && e.label) bubble(e.label, bx, by, 0x22364aff, 0x598fc4ff);
      else if (t.fg === 3528 && e.label) bubble(e.label, bx, by, 0x1e1e1eff, 0xc8c8c8ff);
      else if (e.kind === "heart-monitor" && e.name) bubble(e.name + "\nStatus: " + (t.flags & 0x40 ? "Online" : "`4Offline``"), bx, by, 0x1d6b21ff, 0x23b12aff);
    }
    if (WorldView.talk) bubble(WorldView.talk.text, WorldView.talk.x, WorldView.talk.y);
    const nt = WorldView.notice;
    if (nt && nt.until > performance.now()) bubble(nt.text, nt.x, nt.y); else WorldView.notice = null;
  }
  let doorLabels = [];
  function findLabels(w) {
    doorLabels = [];
    w.tiles.forEach((t, i) => { if (t.extra && t.extra.kind === "door" && t.extra.label) doorLabels.push({ x: i % w.width, y: Math.floor(i / w.width), text: t.extra.label }); });
  }

  function fit() {
    if (!world) return;
    const W = canvas.clientWidth, H = canvas.clientHeight;
    cam.z = Math.min(W / (world.width * TILE), H / (world.height * TILE));
    cam.x = (world.width * TILE - W / cam.z) / 2; cam.y = (world.height * TILE - H / cam.z) / 2;
    draw();
  }
  function zoomAt(f, px, py) {
    const nz = Math.min(4, Math.max(0.05, cam.z * f));
    cam.x += px / cam.z - px / nz; cam.y += py / cam.z - py / nz; cam.z = nz; draw();
  }

  // ---- tile info -----------------------------------------------------------------------------------------------
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  // the world-wide lock (not a Small, Big, Huge or Builder's Lock)
  const mainLockOwner = () => { const l = world && world.tiles.find((t) => t.extra && t.extra.kind === "lock" && ![202, 204, 206, 4994].includes(t.fg)); return l ? l.extra.owner : 0; };
  function who(id) {
    if (!id) return "nobody";
    const n = names.users[id] || (id === mainLockOwner() && names.worldOwners[world.name]);
    return n ? `${n} (#${id})` : `player #${id}`;
  }
  function describeExtra(e) {
    if (!e) return "";
    const rows = Object.entries(e).filter(([k]) => k !== "kind" && k !== "at" && !(e.kind === "lock" && k === "rest")).map(([k, v]) => {
      let val = v;
      if (e.kind === "lock" && k === "owner") val = who(v);
      else if (e.kind === "lock" && k === "access") val = v.filter((x) => x > 0).map(who).join(", ") || "nobody";
      else if (e.kind === "sign" && k === "end") return "";
      else
      if ((k === "item" || k === "clothes" || k === "items") && items) val = Array.isArray(v) ? v.filter(Boolean).map(name).join(", ") || "none" : name(v);
      else if (Array.isArray(v)) val = JSON.stringify(v);
      return `<tr><th>${esc(k)}</th><td>${esc(val)}</td></tr>`;
    });
    return `<h3>${esc(e.kind)}</h3><table class="wv-kv">${rows.join("")}</table>`;
  }
  async function iconHTML(id) {
    if (!id) return "";
    const c = await ItemIcons.render(asItem(id));
    return c ? `<img class="wv-icon" alt="" src="${c.toDataURL()}">` : "";
  }
  // dropped items whose centre is inside the tile
  async function dropsHTML(x, y) {
    const here = (world.objects || []).filter(o => Math.floor((o.x + 8) / TILE) === x && Math.floor((o.y + 8) / TILE) === y);
    if (!here.length) return "";
    const rows = [];
    for (const o of here) rows.push(`<li>${await iconHTML(o.item)} ${esc(name(o.item))} <small>#${o.item}</small> × ${o.count}</li>`);
    return `<p><b>Dropped items (${here.length}):</b></p><ul class="wv-drops">${rows.join("")}</ul>`;
  }
  async function pick(x, y) {
    if (!world || x < 0 || y < 0 || x >= world.width || y >= world.height) return;
    picked = { x, y }; draw();
    const t = world.tiles[y * world.width + x];
    const flags = t.flags ? `0x${t.flags.toString(16)}${t.flags & WorldTiles.FLIPPED ? " (flipped)" : ""}` : "none";
    $("wv_tile").innerHTML = `<h2>Tile ${x}, ${y}</h2>
      <p>${await iconHTML(t.fg)} <b>Foreground:</b> ${t.fg ? `${esc(name(t.fg))} <small>#${t.fg}</small>` : "empty"}</p>
      <p>${await iconHTML(t.bg)} <b>Background:</b> ${t.bg ? `${esc(name(t.bg))} <small>#${t.bg}</small>` : "empty"}</p>
      <p><b>Flags:</b> ${flags}${t.lockIndex ? ` · <b>locked by</b> the lock at tile ${t.lockIndex % world.width}, ${Math.floor(t.lockIndex / world.width)}` : ""}</p>
      ${describeExtra(t.extra)}${await dropsHTML(x, y)}`;
  }

  // ---- summary -------------------------------------------------------------------------------------------------
  function summary(w) {
    const count = new Map();
    for (const t of w.tiles) for (const id of [t.fg, t.bg]) if (id) count.set(id, (count.get(id) || 0) + 1);
    const top = [...count].sort((a, b) => b[1] - a[1]).slice(0, 40);
    const music = w.tiles.filter((t) => item(t.bg) && item(t.bg)[F.action] === 28).length;
    const lock = w.tiles.find((t) => t.extra && t.extra.kind === "lock" && t.extra.bpm);
    $("wv_summary").innerHTML = `<h2>${esc(w.name)}</h2>
      <p>${w.width} × ${w.height} tiles · world format ${w.version} · ${(w.objects || []).length} dropped items · ${music} music notes${lock ? ` · ${lock.extra.bpm} BPM` : ""}</p>
      ${w.complete ? "" : `<p class="wv-warn">Part of this world could not be read: ${esc(w.problems[0] || "")}</p>`}
      <details><summary>Blocks in this world (${count.size} kinds)</summary><ul class="wv-count">${top.map(([id, n]) => `<li><span>${esc(name(id))}</span> <b>${n}</b></li>`).join("")}</ul></details>`;
  }

  // ---- opening files -------------------------------------------------------------------------------------------
  let shown = null;
  async function show(entry) {
    world = entry.world; picked = null;
    for (const b of document.querySelectorAll(".wv-worlds button")) b.classList.toggle("is-on", b.dataset.key === entry.key);
    status(`Drawing ${world.name}...`);
    shown = entry;
    image = entry.image ||= await render(world);
    startAnim();
    findLabels(world);
    summary(world); $("wv_tile").innerHTML = "<p>Click a tile to see what is on it.</p>";
    sheetNote(); fit();
    document.dispatchEvent(new CustomEvent("worldview:open", { detail: { world, items } }));
  }

  async function open(files) {
    await loadItems();
    let last = null;
    for (const f of files) {
      if (/\.json$/i.test(f.name)) {
        try {
          const j = JSON.parse(await f.text());
          names = { users: { ...names.users, ...(j.users || {}) }, worldOwners: { ...names.worldOwners, ...(j.worldOwners || {}) } };
          localStorage.setItem("growkit-world-names", JSON.stringify(names));
          status(`Player names loaded: ${Object.keys(names.users).length} players, ${Object.keys(names.worldOwners).length} world owners.`);
          if (world) { summary(world); if (picked) pick(picked.x, picked.y); }
        } catch { status(`${f.name}: not a names file`); }
        continue;
      }
      const entry = add(f.name, new Uint8Array(await f.arrayBuffer()));
      if (entry) last = entry;
    }
    if (last) show(last);
  }

  // bytes of a world (.map / .gtworld) or a song (.GMSF) -> an entry in the opened list
  function add(file, bytes) {
    let w;
    const isSong = bytes.length > 4 && String.fromCharCode(...bytes.subarray(0, 4)) === "GMSF";
    try {
      w = isSong ? SongRead.toWorld(SongRead.parse(bytes), file.replace(/\.gmsf$/i, "").split("/").pop()) : WorldRead.parse(bytes, items);
    } catch (e) { status(`${file}: not a world or song file (${e.message})`); return null; }
    if (!w.width) { status(`${file}: not a world file`); return null; }
    const key = `${w.name}|${file}`;
    const had = opened.find((o) => o.key === key);
    if (had) return had;
    const entry = { key, world: w, file };
    opened.push(entry);
    const b = document.createElement("button");
    b.type = "button"; b.dataset.key = key; b.textContent = w.name;
    b.title = file;
    b.onclick = () => show(entry);
    $("wv_worlds").append(b);
    return entry;
  }

  // ---- library: search our worlds and songs by name, fetch one when picked --------------------------------------
  const lib = { index: null, tab: "worlds", shown: [] };
  async function loadIndex() {
    try {
      const r = await fetch("local-worlds/index.json", { cache: "no-cache" });
      if (!r.ok) throw new Error(r.status);
      lib.index = await r.json();
      $("wv_n_worlds").textContent = `(${lib.index.worlds.length})`;
      $("wv_n_songs").textContent = `(${lib.index.songs.length})`;
      list();
    } catch {
      $("wv_lib_note").textContent = "No library here: run node tools/convert-worlds.js and open this page from the local server. You can still open files.";
      $("wv_q").disabled = true;
    }
  }
  const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");
  function list() {
    if (!lib.index) return;
    const q = norm($("wv_q").value);
    const rows = lib.index[lib.tab];
    // one row per world name (its newest save); when the search is exactly a world's name, every save of it
    let hits = rows.filter((r) => !q || norm(r.name).includes(q));
    if (lib.tab === "worlds" && !hits.every((r) => norm(r.name) === q)) {
      const newest = new Map();
      for (const r of hits) {
        const had = newest.get(r.name), saves = (had ? had.saves : 0) + 1;
        newest.set(r.name, !had || r.saved > had.saved ? { ...r, saves } : { ...had, saves });
      }
      hits = [...newest.values()];
    }
    // names that start with the search first, then A to Z (newest save first within a name)
    const starts = (r) => (q && norm(r.name).startsWith(q) ? 0 : 1);
    hits.sort((a, b) => starts(a) - starts(b) || a.name.localeCompare(b.name) || String(b.saved).localeCompare(String(a.saved)));
    const MAX = 60;
    lib.shown = hits.slice(0, MAX);
    const ul = $("wv_results"); ul.textContent = "";
    for (const r of lib.shown) {
      const li = document.createElement("li"), b = document.createElement("button");
      b.type = "button"; b.dataset.file = r.file;
      const kb = Math.round(r.size / 1024);
      const sub = lib.tab === "worlds"
        ? `${r.width}×${r.height} · ${kb} KB${r.saved ? ` · ${r.saved}` : ""}${r.saves > 1 ? ` · ${r.saves} saves` : ""}`
        : `${r.notes} notes · ${r.bpm} BPM`;
      b.innerHTML = `<span>${esc(r.name)}</span>${lib.tab === "worlds" && !r.complete ? `<span class="wv-badge" title="Part of this world is not read yet">partly</span>` : lib.tab === "songs" && !r.notes ? `<span class="wv-badge">empty</span>` : "<span></span>"}<small>${esc(sub)}</small>`;
      b.onclick = () => fetchOpen(r, b);
      li.append(b); ul.append(li);
    }
    $("wv_lib_note").textContent = !hits.length ? "Nothing by that name." : hits.length > MAX ? `${hits.length} found, showing ${MAX}. Type more to narrow it down.` : `${hits.length} found. A world is only downloaded when you pick it.`;
  }
  async function fetchOpen(r, button) {
    await loadItems();
    status(`Loading ${r.name}...`);
    for (const x of $("wv_results").querySelectorAll("button")) x.classList.toggle("is-on", x === button);
    try {
      const res = await fetch(`local-worlds/${r.file.split("/").map(encodeURIComponent).join("/")}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const entry = add(r.file.split("/").pop(), new Uint8Array(await res.arrayBuffer()));
      if (entry) show(entry);
      versions(r);
    } catch (e) { status(`${r.name}: could not load (${e.message})`); }
  }
  // a world saved more than once: pick which save to look at
  const verBox = document.createElement("label");
  verBox.className = "wv-versions"; verBox.hidden = true;
  verBox.innerHTML = `Save <select></select>`;
  document.querySelector(".wv-zoom").after(verBox);
  function versions(r) {
    const all = lib.tab === "worlds" || lib.index ? (lib.index.worlds || []).filter((x) => x.name === r.name) : [];
    verBox.hidden = all.length < 2;
    if (all.length < 2) return;
    all.sort((a, b) => String(b.saved).localeCompare(String(a.saved)));
    const sel = verBox.querySelector("select");
    sel.innerHTML = all.map((x, i) => `<option value="${esc(x.file)}"${x.file === r.file ? " selected" : ""}>${esc(x.saved || x.file)}${i === 0 ? " (newest)" : ""}</option>`).join("");
    sel.onchange = () => { const x = all.find((y) => y.file === sel.value); if (x) fetchOpen(x, null); };
  }
  for (const tab of ["worlds", "songs"]) $(`wv_tab_${tab}`).onclick = () => {
    lib.tab = tab;
    for (const t of ["worlds", "songs"]) $(`wv_tab_${t}`).setAttribute("aria-selected", String(t === tab));
    list();
  };
  let typing = 0;
  $("wv_q").addEventListener("input", () => { clearTimeout(typing); typing = setTimeout(list, 120); });
  $("wv_q").addEventListener("keydown", (e) => { if (e.key === "Enter" && lib.shown[0]) $("wv_results").querySelector("button").click(); });
  loadIndex();

  $("wv_file").addEventListener("change", (e) => open([...e.target.files]));
  const drop = $("wv_drop");
  for (const ev of ["dragenter", "dragover"]) document.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("is-over"); });
  for (const ev of ["dragleave", "drop"]) document.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove("is-over"); });
  document.addEventListener("drop", (e) => open([...e.dataTransfer.files]));

  // ---- Growscan 9000 (item 6016): every dropped item and every placed block of the world, with their counts ----------
  const scanBox = document.createElement("div");
  scanBox.className = "wv-scan"; scanBox.hidden = true;
  document.body.appendChild(scanBox);
  async function growscan() {
    if (!world) return;
    const placed = new Map(), dropped = new Map();
    for (const t of world.tiles) for (const id of [t.fg, t.bg]) if (id) placed.set(id, (placed.get(id) || 0) + 1);
    for (const o of world.objects || []) dropped.set(o.item, (dropped.get(o.item) || 0) + (o.count || 1));
    const list = (m) => [...m].sort((a, b) => b[1] - a[1]).map(([id, n]) => `<li data-id="${id}"><img alt=""><span>${esc(name(id))}</span><b>${n.toLocaleString("en")}</b></li>`).join("") || "<li class=\"wv-scan-none\">Nothing here.</li>";
    scanBox.innerHTML = `<div class="wv-scan-box" role="dialog" aria-label="Growscan 9000 Results"><header><img class="wv-scan-icon" alt=""><b>Growscan 9000 Results:</b><button type="button" class="wv-scan-x" aria-label="Close">✕</button></header>
      <div class="wv-scan-tabs"><button type="button" data-tab="0" class="is-on">Floating Items (${dropped.size})</button><button type="button" data-tab="1">World Blocks (${placed.size})</button></div>
      <ul class="wv-scan-list" data-tab="0">${list(dropped)}</ul><ul class="wv-scan-list" data-tab="1" hidden>${list(placed)}</ul></div>`;
    scanBox.hidden = false;
    const icon = async (img, id) => { if (!item(id)) return; const c = await ItemIcons.render(asItem(id)); if (c) img.src = c.toDataURL(); };
    icon(scanBox.querySelector(".wv-scan-icon"), 6016);
    for (const li of scanBox.querySelectorAll("li[data-id]")) icon(li.querySelector("img"), +li.dataset.id);
  }
  scanBox.addEventListener("click", (e) => {
    if (e.target === scanBox || e.target.closest(".wv-scan-x")) { scanBox.hidden = true; return; }
    const tab = e.target.closest(".wv-scan-tabs button"); if (!tab) return;
    for (const b of scanBox.querySelectorAll(".wv-scan-tabs button")) b.classList.toggle("is-on", b === tab);
    for (const l of scanBox.querySelectorAll(".wv-scan-list")) l.hidden = l.dataset.tab !== tab.dataset.tab;
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !scanBox.hidden) scanBox.hidden = true; });
  $("wv_scan").onclick = growscan;

  // pan with drag, zoom with the wheel or the buttons, click picks a tile
  let drag = null;
  canvas.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, moved: false }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag && world) {
      const r = canvas.getBoundingClientRect();
      const x = Math.floor((cam.x + (e.clientX - r.left) / cam.z) / TILE), y = Math.floor((cam.y + (e.clientY - r.top) / cam.z) / TILE);
      const t = x >= 0 && y >= 0 && x < world.width && y < world.height && world.tiles[y * world.width + x];
      const h = t && t.extra && (t.extra.kind === "sign" || t.extra.kind === "door" || t.extra.kind === "seed") ? { x, y } : null;
      if ((h && (!hover || h.x !== hover.x || h.y !== hover.y)) || (!h && hover)) { hover = h; draw(); }
    }
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
    cam.x = drag.cx - dx / cam.z; cam.y = drag.cy - dy / cam.z; draw();
  });
  canvas.addEventListener("pointerup", (e) => {
    if (drag && !drag.moved) {
      const r = canvas.getBoundingClientRect();
      const tx = Math.floor((cam.x + (e.clientX - r.left) / cam.z) / TILE), ty = Math.floor((cam.y + (e.clientY - r.top) / cam.z) / TILE);
      // while walking a left click punches (like the game), the right button picks a tile to read about it
      if (e.button === 2 || !WorldView.walking) pick(tx, ty);
      else document.dispatchEvent(new CustomEvent("worldview:punch", { detail: { x: tx, y: ty } }));
    }
    drag = null;
  });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); const r = canvas.getBoundingClientRect(); zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  $("wv_in").onclick = () => zoomAt(1.5, canvas.clientWidth / 2, canvas.clientHeight / 2);
  $("wv_out").onclick = () => zoomAt(1 / 1.5, canvas.clientWidth / 2, canvas.clientHeight / 2);
  $("wv_fit").onclick = fit;
  $("wv_png").onclick = () => { if (!image) return; const a = document.createElement("a"); a.download = `${world.name}.png`; a.href = image.toDataURL("image/png"); a.click(); };
  // lock areas, as WorldRenderer::DrawLockAreas (4.03) draws them: every tile a small lock covers (and the lock) gets an edge
  // on each side whose neighbour belongs to another lock. lock_outline.png is 4 x 4 cells of 32: the column is the side
  // (0 right, 1 below, 2 left, 3 above), the row the animation frame (tick / 200 % 4). The colour multiplies it:
  // 0xffff for a lock you can't build in, 0xffffff for a public lock (lock tile flag 0x80); Proton's MAKE_RGBA keeps alpha
  // in the low byte, then red, green, blue, so those are red and yellow.
  // World locks are left out, like in the client.
  let showLocks = true, lockImg = null;
  loadOverlay("lock_outline").then((i) => { lockImg = i; draw(); });
  const lockEdges = new Map();
  overlays.push((c, T) => {
    if (!showLocks || hide.music || !world || !lockImg) return;
    const W = world.width, H = world.height;
    const owner = (i) => { const t = world.tiles[i]; return t.lockIndex || (t.extra && t.extra.kind === "lock" ? i : 0); };
    // a world lock covers the whole world without marking tiles: a lock no tile points to is one
    const used = world._lockUsers ||= new Set(world.tiles.map((t) => t.lockIndex).filter(Boolean));
    const isWorldLock = (k) => !used.has(k);
    const frame = Math.floor(performance.now() / 200) % 4;
    for (let i = 0; i < world.tiles.length; i++) {
      const k = owner(i); if (!k || isWorldLock(k)) continue;
      const x = i % W, y = Math.floor(i / W);
      const rgb = world.tiles[k].flags & 0x80 ? [255, 255, 0] : [255, 0, 0];
      [[x + 1, y], [x, y + 1], [x - 1, y], [x, y - 1]].forEach(([nx, ny], side) => {
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || owner(ny * W + nx) === k) return;
        const key = `${side},${frame},${rgb}`;
        let cell = lockEdges.get(key);
        if (!cell) { cell = document.createElement("canvas"); cell.width = cell.height = T; cell.getContext("2d").drawImage(tinted(lockImg, side, frame, rgb), 0, 0); lockEdges.set(key, cell); }
        c.drawImage(cell, x * T, y * T);
      });
    }
  });
  $("wv_locks").onclick = () => { showLocks = !showLocks; $("wv_locks").setAttribute("aria-pressed", String(showLocks)); draw(); };
  for (const key of Object.keys(hide)) {
    const input = $(`wv_hide_${key}`);
    input.checked = hide[key];
    input.onchange = async () => {
      hide[key] = input.checked;
      try { localStorage.setItem("growkit-world-hide", JSON.stringify(hide)); } catch {}
      if (key === "music") {
        for (const o of opened) o.image = null; // each world is drawn again when it is shown
        const entry = shown, on = hide.music;
        if (entry) {
          const drawn = await render(entry.world);
          if (shown !== entry || hide.music !== on) return; // another world or setting was picked meanwhile
          image = entry.image = drawn;
          sheetNote();
        }
      }
      startAnim(); draw();
    };
  }
  function sheetNote() { status(hide.music && world && !world.tiles.some(isSheet) ? "This world has no sheet music." : ""); }
  window.addEventListener("resize", draw);
  draw();

  window.WorldView = { current: () => world, items: () => items, name, item, addOverlay: (f) => { overlays.push(f); draw(); }, redraw: draw, near: null, who, hide,
    camera: () => cam, canvas, info, TILE,
    // a punch on a block that switches (solid-if-off / solid-if-on, or one whose look depends on TILE_FLAG_IS_ON):
    // flips its IS_ON flag and redraws the world; returns true when it switched
    playAt,
    step,
    // switch a tile's ON flag (a checkpoint the avatar takes) and draw the world again
    setOn: async (x, y, v) => {
      if (!world) return; const t = world.tiles[y * world.width + x]; if (!t) return;
      if (!!(t.flags & ON) === v) return;
      t.flags = v ? t.flags | ON : t.flags & ~ON;
      image = await render(world); if (shown) shown.image = image; startAnim(); draw();
    },
    trigger,
    toggle: async (x, y) => {
      if (!world || x < 0 || y < 0 || x >= world.width || y >= world.height) return false;
      const t = world.tiles[y * world.width + x], r = item(t.fg);
      // no block in front: a background music block (Art Wall...: ITEM_TYPE_BACK_BOOMBOX) switches (TILE_FLAG_BG_IS_ON)
      if (!r) {
        const b = item(t.bg); if (!b || b[F.action] !== 23) return false;
        t.flags ^= 0x100; updateMusic();
        image = await render(world); if (shown) shown.image = image; startAnim(); draw();
        return true;
      }
      // a block that sounds when punched (drums, horns: ITEM_TYPE_SFX_WITH_EXTRA_FRAME) plays once and shows its extra
      // cell for its effect time; it does not switch
      if (r[F.action] === 11) { trigger(x, y); return true; }
      let can = r[F.collision] === 4 || r[F.collision] === 9;
      if (!can) {
        const a = WorldVisual.pick(world, x, y, 0, r, 0, 64, 0).v;
        t.flags ^= ON; const b = WorldVisual.pick(world, x, y, 0, r, 0, 64, 0).v; t.flags ^= ON;
        can = a !== b;
      }
      if (!can) return false;
      t.flags ^= ON;
      updateMusic(); // music blocks play through updateMusic
      image = await render(world); if (shown) shown.image = image;
      document.dispatchEvent(new Event("worldview:changed"));
      startAnim(); draw();
      return true;
    },
    // centre the camera on a world point at a given zoom
    follow: (x, y, z) => { if (z) cam.z = z; cam.x = x - canvas.clientWidth / cam.z / 2; cam.y = y - canvas.clientHeight / cam.z / 2; draw(); },
    // keep a world rectangle (in pixels) on screen, moving the camera only when it gets near an edge
    keepInView: (x, y, w, h) => {
      const W = canvas.clientWidth / cam.z, H = canvas.clientHeight / cam.z, m = Math.min(W, H) * 0.15;
      if (x < cam.x + m || x + w > cam.x + W - m) cam.x = x + w / 2 - W / 2;
      if (y < cam.y + m || y + h > cam.y + H - m) cam.y = y + h / 2 - H / 2;
      draw();
    } };
})();
