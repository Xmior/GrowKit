// The Egg easter egg in Item Search: click the Egg (874) 5 times in a row. offering.mp3 plays, the page glitches away
// and a small world opens that you can walk around in, like the World Viewer's walk mode. The world is the user's own
// (local-worlds/easter/egg.json, built from world.gtw by tools/build-egg.js): its Dirt is drawn with the user's own
// pink dirt sheet (egg/dirt.png, the same 8 x 6 smart-edge layout, frames from WorldTiles like the game), and its one
// tree block is a big tree, drawn in front of you so you can walk behind it. Standing at the tree shows a label the
// way the game labels a tree you stand at ("Mysterious Tree" / "Press Z to accept"); pressing Z (or X) there plays the
// client's item pick-up sound (object_collect.wav: the game has no pickup.wav) and only then does the close button appear.
// The Growtopian walks slower than in the game and wears Messy Brown Hair dyed #2f2fdf, Plate Mail, Black Neon Pants,
// Rok's Shoes and a Sword, with skin #41c1c5 and a "-_-" face whose eyes are lost in shadow.
// The two MIDI files play in the background through WorldMusic, with nothing on screen.
// The avatar is drawn like world-walk.js draws it: recordings of the client's AvatarRenderer (walk-avatar.json), the
// same drawing code copied here. Walking speed, gravity, jump and falling speed are world-walk.js's client constants.
const EggScene = (() => {
  const ROOT = "local-worlds/easter/";
  const TEX = "assets/docs/pve/avatar/";
  const TILE = 32, BOX_W = 20, BOX_H = 30;
  const WALK = 150, ACCEL = 800, GRAVITY = 1000, JUMP = 450, MAX_FALL = 400, DRAG = 1000; // slower than the game's 250
  const DIRT = 2, TREE_SCALE = 4.5; // the 32 px tree sprite, 144 px tall: almost 5 times a Growtopian
  // colours as the avatar recordings store them: alpha in the low byte, then red, green, blue
  const col = (hex) => ((parseInt(hex.slice(5, 7), 16) << 24) | (parseInt(hex.slice(3, 5), 16) << 16) | (parseInt(hex.slice(1, 3), 16) << 8) | 0xff) >>> 0;
  const SKIN = col("#41c1c5"), HAIR = col("#2f2fdf");
  // slots: 0 hat, 1 shirt, 2 pants, 3 shoes, 4 face, 5 hand, 6 back, 7 hair, 8 chest
  const OUTFIT = { 1: 452, 2: 12966, 3: 12086, 5: 94, 7: 270 }; // Plate Mail, Black Neon Pants, Rok's Shoes, Sword, Messy Brown Hair
  const FACE = 14; // player_face cell whose mouth is one flat 4 px line: "-"
  const ALIGN = [[0, 0], [0.5, 0.5], [0.5, 1], [1, 0], [0, 1], [0.5, 0], [0, 0.5], [1, 1], [1, 0.5]];
  const rgba = (c) => [(c >>> 8) & 255, (c >>> 16) & 255, (c >>> 24) & 255, c & 255];
  let s = null; // the running scene

  const img = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

  async function loadAvatar() {
    let res = await fetch("assets/data/docs/walk-avatar.json");
    if (!res.ok) res = await fetch("assets/data/docs/pve-moves/plain.json");
    const r = await res.json();
    r.tex = await Promise.all(r.tex.map(async (t) => ({ ...t, img: await img(TEX + t.name + ".png") })));
    return r;
  }

  // world-walk.js drawPart(): one recorded draw call of the avatar
  const tintCache = new Map();
  function drawPart(ctx, rec, d, ox, oy) {
    const t = typeof d[0] === "object" ? d[0] : rec.tex[d[0]]; if (!t || !t.img) return;
    const [r, g, b, a] = rgba(d[8] === rec.skinMark ? SKIN : d[8] >>> 0);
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

  // world-walk.js frameDraws(): the recorded body plus what each worn item adds or hides in this frame
  const sheets = {};
  function itemSheet(texture) {
    if (!(texture in sheets)) { sheets[texture] = null; img("assets/game/" + texture.replace(/\.rttex$/i, ".png")).then((i) => { sheets[texture] = i; }); }
    return sheets[texture];
  }
  const itemRow = (id) => { const it = typeof byId !== "undefined" && byId.get(id); return it ? [id, it.name, it.texture, it.texture_x, it.texture_y] : null; };
  function frameDraws(rec, n) {
    const base = rec.frames[n], hide = new Set(), before = new Map();
    for (const slot of [6, 1, 2, 3, 8, 4, 7, 0, 5]) {
      const id = OUTFIT[slot], sl = rec.slots[slot], r = id && itemRow(id); if (!sl || !r) continue;
      const f = sl.frames[n]; if (!f) continue;
      f[0].forEach((i) => hide.add(i));
      for (const [at, d] of f[1]) {
        let draw = d;
        if (d[0] === -1) { const im = itemSheet(r[2]); if (!im) continue; draw = [{ img: im, cw: sl.cw, ch: sl.ch }, d[1] + r[3], d[2] + r[4] * (sl.cyMul || 1), ...d.slice(3)]; }
        if (slot === 7) { draw = draw.slice(); draw[8] = HAIR; } // the dye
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
  // the face: no eyes (player_eyes / player_eyes2 are left out), only the mouth part of the "-" face cell, and a shadow
  // over where the eyes would be, cut to the shape of the head
  let faceParts = null;
  function faceSetup(rec) {
    const ti = (nm) => rec.tex.findIndex((t) => t.name === nm);
    const face = rec.tex[ti("player_face")], head = rec.tex[ti("player_head")];
    const mouth = document.createElement("canvas"); mouth.width = mouth.height = 32;
    if (face.img) mouth.getContext("2d").drawImage(face.img, (FACE % 8) * 32, Math.floor(FACE / 8) * 32 + 8, 32, 24, 0, 8, 32, 24);
    const shade = document.createElement("canvas"); shade.width = shade.height = 32;
    if (head.img) {
      const g = shade.getContext("2d");
      g.drawImage(head.img, 0, 0, 32, 32, 0, 0, 32, 32);
      g.globalCompositeOperation = "source-in";
      const gr = g.createLinearGradient(0, 0, 0, 32);
      gr.addColorStop(0, "rgba(0,0,0,.55)"); gr.addColorStop(0.12, "rgba(0,0,0,.9)"); gr.addColorStop(0.28, "rgba(0,0,0,.85)"); gr.addColorStop(0.36, "rgba(0,0,0,0)");
      g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    }
    faceParts = { eyes: new Set([ti("player_eyes"), ti("player_eyes2")]), face: ti("player_face"), head: ti("player_head"),
      mouth: { img: mouth, cw: 32, ch: 32 }, shade: { img: shade, cw: 32, ch: 32 } };
  }
  function drawAvatar(ctx, rec, n, ox, oy) {
    if (!faceParts) faceSetup(rec);
    for (const d of frameDraws(rec, n)) {
      if (faceParts.eyes.has(d[0])) continue;
      if (d[0] === faceParts.face) {
        if (d[2] >= 4) continue; // the eyelid layer
        drawPart(ctx, rec, [faceParts.mouth, 0, 0, ...d.slice(3)], ox, oy);
        continue;
      }
      drawPart(ctx, rec, d, ox, oy);
      if (d[0] === faceParts.head) drawPart(ctx, rec, [faceParts.shade, 0, 0, ...d.slice(3, 8), 0xffffffff, ...d.slice(9)], ox, oy);
    }
  }

  // the label the game shows over a tree you stand at (Red Glass Block Tree / (Punch to harvest)), in screen pixels
  function drawLabel(ctx, x, y, lines, k) {
    ctx.save();
    ctx.font = `bold ${Math.round(15 * k)}px "GK Gothic", "Century Gothic", CenturyGothic, AppleGothic, sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const lh = 19 * k, padX = 10 * k, padY = 6 * k;
    const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + padX * 2, h = lines.length * lh + padY * 2;
    const bx = Math.round(x - w / 2), by = Math.round(y - h);
    const r = 4 * k;
    const box = (px, py, pw, ph, rr) => { ctx.beginPath(); ctx.roundRect(px, py, pw, ph, rr); };
    box(bx - 3 * k, by - 3 * k, w + 6 * k, h + 6 * k, r + 2 * k); ctx.fillStyle = "#1c2a0b"; ctx.fill();
    box(bx - 1.5 * k, by - 1.5 * k, w + 3 * k, h + 3 * k, r + 1 * k); ctx.fillStyle = "#c8dea0"; ctx.fill();
    box(bx, by, w, h, r); ctx.fillStyle = "#2f4614"; ctx.fill();
    lines.forEach((l, i) => {
      const ty = by + padY + lh * (i + 0.5);
      ctx.fillStyle = "#0e1505"; ctx.fillText(l, x + 1.5 * k, ty + 1.5 * k);
      ctx.fillStyle = "#fbeaa6"; ctx.fillText(l, x, ty);
    });
    ctx.restore();
  }

  // ---- the world ---------------------------------------------------------------------------------------------------
  function buildWorld(data) {
    const w = data.world;
    const tiles = w.fg.map((fg, i) => ({ fg: fg === 10486 ? 0 : fg, bg: w.bg[i], flags: 0 })); // the tree block is drawn as the tree
    return { width: w.width, height: w.height, tiles };
  }
  const solid = (w, x, y) => x < 0 || x >= w.width || y >= w.height ? true : y < 0 ? false : w.tiles[y * w.width + x].fg === DIRT;

  // dirt frames, worked out once: WorldTiles.frame (the client's smart edges, spread type 2) -> cell of the 8 x 6 sheet
  function dirtCells(w) {
    const info = (id) => (id === DIRT ? { spread: 2 } : null);
    return w.tiles.map((t, i) => {
      if (t.fg !== DIRT) return null;
      const x = i % w.width, y = Math.floor(i / w.width);
      const fr = WorldTiles.frame(w, x, y, 0, info);
      return [fr & 7, fr >> 3];
    });
  }

  // ---- moving ------------------------------------------------------------------------------------------------------
  function move(dt) {
    const p = s.p, w = s.world, k = s.keys;
    const dir = (k.has("ArrowRight") || k.has("d") ? 1 : 0) - (k.has("ArrowLeft") || k.has("a") ? 1 : 0);
    if (dir) { p.vx += dir * ACCEL * dt * (Math.sign(p.vx) === -dir ? 2 : 1); p.vx = Math.max(-WALK, Math.min(WALK, p.vx)); p.face = dir; }
    else { const d = DRAG * dt; p.vx = Math.abs(p.vx) <= d ? 0 : p.vx - Math.sign(p.vx) * d; }
    if ((k.has("ArrowUp") || k.has("w") || k.has(" ")) && p.ground) { p.vy = -JUMP; p.ground = false; }
    p.vy = Math.min(MAX_FALL, p.vy + GRAVITY * dt);
    // x, then y, against solid tiles
    p.x += p.vx * dt;
    for (const ty of [Math.floor(p.y / TILE), Math.floor((p.y + BOX_H - 1) / TILE)]) {
      if (p.vx > 0 && solid(w, Math.floor((p.x + BOX_W - 1) / TILE), ty)) { p.x = Math.floor((p.x + BOX_W - 1) / TILE) * TILE - BOX_W; p.vx = 0; }
      if (p.vx < 0 && solid(w, Math.floor(p.x / TILE), ty)) { p.x = (Math.floor(p.x / TILE) + 1) * TILE; p.vx = 0; }
    }
    p.y += p.vy * dt;
    p.ground = false;
    for (const tx of [Math.floor(p.x / TILE), Math.floor((p.x + BOX_W - 1) / TILE)]) {
      // the feet test the row the bottom edge touches (not the last pixel row inside the box): standing exactly on a
      // tile counts as ground every frame, instead of sinking a pixel first and showing the falling clip in between
      if (p.vy >= 0 && solid(w, tx, Math.floor((p.y + BOX_H) / TILE))) { p.y = Math.floor((p.y + BOX_H) / TILE) * TILE - BOX_H; p.vy = 0; p.ground = true; }
      if (p.vy < 0 && solid(w, tx, Math.floor(p.y / TILE))) { p.y = (Math.floor(p.y / TILE) + 1) * TILE; p.vy = 0; }
    }
    if (p.y > w.height * TILE) spawn();
    // at (behind) the tree: the label shows, Z or X accepts; document event "egg:tree" (detail true/false) for later parts
    const behind = s.tree && p.x + BOX_W > s.tree.l + 12 && p.x < s.tree.r - 12 && p.y + BOX_H > s.tree.t;
    if (behind !== s.behind) { s.behind = behind; document.dispatchEvent(new CustomEvent("egg:tree", { detail: behind })); }
  }
  function spawn() {
    const w = s.world;
    // the left edge, standing on the first ground from the top
    const x = 1;
    let y = 0; while (y < w.height - 1 && !solid(w, x, y + 1)) y++;
    s.p = { x: x * TILE + (TILE - BOX_W) / 2, y: y * TILE + TILE - BOX_H, vx: 0, vy: 0, ground: false, face: 1 };
  }
  function pickClip() {
    const p = s.p, side = p.face < 0 ? "left" : "right";
    if (!p.ground) return (p.vy < 0 ? "rise_" : "fall_") + side;
    return (Math.abs(p.vx) > 1 ? "walk_" : "idle_") + side;
  }

  // ---- drawing -----------------------------------------------------------------------------------------------------
  function draw(now) {
    const { ctx, canvas, world: w } = s;
    const W = canvas.width, H = canvas.height;
    ctx.imageSmoothingEnabled = false;
    // a dusky sky
    // the sky and everything outside the world: pitch black
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
    // the world fills the screen's height (or width, if that is smaller); the camera follows you
    const z = Math.max(1, Math.min(H / (w.height * TILE), W / (8 * TILE)));
    const vw = W / z, vh = H / z;
    // a world smaller than the screen sits centred, on the bottom edge
    const WW = w.width * TILE, WH = w.height * TILE;
    const cx = vw >= WW ? (WW - vw) / 2 : Math.max(0, Math.min(WW - vw, s.p.x + BOX_W / 2 - vw / 2));
    const cy = vh >= WH ? WH - vh : Math.max(0, Math.min(WH - vh, s.p.y + BOX_H / 2 - vh / 2));
    s.cam.x += (cx - s.cam.x) * 0.15; s.cam.y += (cy - s.cam.y) * 0.15;
    if (!s.cam.ready) { s.cam.x = cx; s.cam.y = cy; s.cam.ready = true; }
    ctx.save();
    ctx.scale(z, z);
    ctx.translate(-Math.round(s.cam.x), -Math.round(s.cam.y));
    w.tiles.forEach((t, i) => {
      const c = s.cells[i]; if (!c) return;
      const x = (i % w.width) * TILE, y = Math.floor(i / w.width) * TILE;
      if (s.dirt) ctx.drawImage(s.dirt, c[0] * TILE, c[1] * TILE, TILE, TILE, x, y, TILE, TILE);
      else { ctx.fillStyle = "#7a2b5c"; ctx.fillRect(x, y, TILE, TILE); }
    });
    // the Growtopian
    const rec = s.rec, state = pickClip();
    if (state !== s.anim.state) { s.anim.state = state; s.anim.t = now; }
    const clip = rec.clips[state] || rec.clips["idle_" + state.split("_")[1]];
    const n = clip[0] + (Math.floor((now - s.anim.t) / rec.frameMs) % (clip[1] - clip[0]));
    drawAvatar(ctx, rec, n, Math.round(s.p.x - (25 - BOX_W) / 2), Math.round(s.p.y));
    // the tree, in front of you
    if (s.tree && s.treeImg) ctx.drawImage(s.treeImg, s.tree.l, s.tree.t, s.tree.r - s.tree.l, s.tree.b - s.tree.t);
    ctx.restore();
    if (s.behind && !s.accepted && s.tree) {
      const k = Math.max(1, Math.min(2.2, z * 0.75));
      drawLabel(ctx, ((s.tree.l + s.tree.r) / 2 - Math.round(s.cam.x)) * z, (s.tree.t - Math.round(s.cam.y)) * z - 6 * k, ["Mysterious Tree", "Press Z to accept"], k);
    }
  }

  function accept() {
    if (!s || !s.behind || s.accepted) return;
    s.accepted = true;
    new Audio(ROOT + "egg/object_collect.wav").play().catch(() => {});
    // only now can you leave: the game's own close button, at the edge
    const close = document.createElement("button");
    close.type = "button";
    close.className = "egg-close";
    close.title = "Close";
    close.setAttribute("aria-label", "Close");
    close.addEventListener("click", stop);
    document.body.append(close);
    s.close = close;
    document.dispatchEvent(new CustomEvent("egg:accept"));
  }

  function loop(now) {
    if (!s) return;
    const dt = Math.min(1 / 30, (now - s.last) / 1000 || 0);
    s.last = now;
    s.raf = requestAnimationFrame(loop);
    try { move(dt); draw(now); } catch (e) { console.error(e); }
  }

  function size() {
    if (!s) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    s.canvas.width = Math.round(innerWidth * dpr); s.canvas.height = Math.round(innerHeight * dpr);
  }

  // ---- start and stop ----------------------------------------------------------------------------------------------
  async function start() {
    if (s) return;
    s = { starting: true };
    const offering = new Audio(ROOT + "egg/offering.mp3");
    offering.play().catch(() => {});
    // the page glitches away while the world loads
    const main = document.querySelector("main");
    document.body.classList.add("egg-glitching");
    const [data, rec, dirt, treeImg] = await Promise.all([
      fetch(ROOT + "egg.json").then((r) => (r.ok ? r.json() : null)).catch(() => null),
      loadAvatar().catch(() => null), img(ROOT + "egg/dirt.png"), img(ROOT + "egg/tree.png"),
      new Promise((ok) => setTimeout(ok, 1400)),
    ]);
    if (!data || !rec) { document.body.classList.remove("egg-glitching"); s = null; console.info("Egg data is missing: run node tools/build-egg.js"); return; }
    document.body.classList.remove("egg-glitching");
    document.body.classList.add("egg-on");
    if (typeof modal !== "undefined" && modal.open) modal.close();

    const canvas = document.createElement("canvas");
    canvas.className = "egg-scene";
    canvas.tabIndex = 0;
    canvas.setAttribute("aria-label", "A small, dark world. Walk with the arrow keys or A and D, jump with W, Up or Space.");
    document.body.append(canvas);

    const world = buildWorld(data);
    s = { canvas, close: null, accepted: false, ctx: canvas.getContext("2d"), world, cells: dirtCells(world), dirt, treeImg, rec, offering, main,
      keys: new Set(), anim: { state: "", t: 0 }, cam: { x: 0, y: 0, ready: false }, behind: false, last: performance.now(), raf: 0 };
    if (data.tree) {
      const [tx, ty] = data.tree, size = TILE * TREE_SCALE;
      const l = tx * TILE + TILE / 2 - size / 2, b = (ty + 1) * TILE;
      s.tree = { l, r: l + size, t: b - size, b };
    }
    spawn();
    // the background music: both MIDI files, looping, nothing drawn
    s.player = WorldMusic.player("");
    const song = { bpm: data.song.bpm, step: data.song.step, steps: data.song.steps.map((st) => ({ notes: st.map(([inst, n, vol]) => ({ inst, n, vol })) })) };
    s.player.setVolume(0.6);
    s.player.play(song);

    s.down = (e) => {
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (k === "z" || k === "x") { accept(); return; }
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " ", "a", "d", "w"].includes(k)) { e.preventDefault(); s.keys.add(k); }
    };
    s.up = (e) => { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; s.keys.delete(k); };
    addEventListener("keydown", s.down);
    addEventListener("keyup", s.up);
    addEventListener("resize", size);
    size();
    canvas.focus();
    s.raf = requestAnimationFrame(loop);
  }

  function stop() {
    if (!s || s.starting) return;
    cancelAnimationFrame(s.raf);
    s.player.stop();
    s.offering.pause();
    removeEventListener("keydown", s.down);
    removeEventListener("keyup", s.up);
    removeEventListener("resize", size);
    const { canvas, close } = s;
    canvas.classList.add("is-leaving"); close?.remove();
    setTimeout(() => canvas.remove(), 500);
    document.body.classList.remove("egg-on");
    s = null;
  }

  return { start, stop, running: () => !!s };
})();
