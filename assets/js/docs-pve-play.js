// PvE page: a Growtopian you move around, wearing a PvE item. Every pose is a recording of the v4.03 Android client's
// own AvatarRenderer (run in an emulator) in one movement state: standing, walking, rising, falling or punching, facing
// right or left (tools/build-pve-moves.py). The page only does the moving: it picks the state's recording and draws it
// where the avatar is. Draws use the same format as the death and respawn player:
// [texture, frameX, frameY, x, y, scaleX, scaleY, alignment, colour, rotation, pivotX, pivotY, flips, blend]
(() => {
  const box = document.getElementById("pve_play");
  if (!box) return;
  const canvas = document.getElementById("pve_play_canvas");
  const select = document.getElementById("pve_play_item");
  const note = document.getElementById("pve_play_note");
  const root = document.documentElement.dataset.root;
  const DATA = root + "assets/data/docs/";
  const TEX = root + "assets/docs/pve/avatar/";
  const ctx = canvas.getContext("2d");

  const SKIN = 0x96ace1ff; // the fifth wardrobe skin colour, as on the player above
  const rgba = (c) => [(c >>> 8) & 255, (c >>> 16) & 255, (c >>> 24) & 255, c & 255];
  const ALIGN = [[0, 0], [0.5, 0.5], [0.5, 1], [1, 0], [0, 1], [0.5, 0], [0, 0.5], [1, 1], [1, 0.5]];

  // ---- the world: 32-pixel tiles, solid ground and a few blocks to jump on ----
  // the last two rows are dirt under the ground, where the touch buttons sit
  const T = 32, COLS = 16, ROWS = 10, SCALE = 2;
  const MAP = [
    "................",
    "................",
    "................",
    "..........###...",
    "................",
    "....##.......#..",
    "#.............##",
    "################",
    "################",
    "################",
  ];
  const solid = (c, r) => c < 0 || c >= COLS || r >= ROWS || (r >= 0 && MAP[r][c] === "#");
  canvas.width = COLS * T * SCALE;
  canvas.height = ROWS * T * SCALE;

  // ---- movement: the numbers of a default character state (SET_CHARACTER_STATE: speed 250, acceleration 1000,
  // gravity 1000); a jump starts at 450 pixels per second upward, as the client's jump did in the emulator ----
  const SPEED = 250, ACCEL = 1000, GRAVITY = 1000, JUMP = 450, MAX_FALL = 600;
  const W = 25, H = 30; // collision box (NetMoving::SetCollisionSize in the client's test world)
  const me = { x: 3 * T, y: 6 * T - H, vx: 0, vy: 0, ground: true, left: false, state: "idle", t: 0, punch: -1 };
  const keys = { left: false, right: false, jump: false, punch: false };

  function moveX(dx) {
    me.x += dx;
    const top = Math.floor(me.y / T), bottom = Math.floor((me.y + H - 0.01) / T);
    if (dx > 0) {
      const c = Math.floor((me.x + W - 0.01) / T);
      for (let r = top; r <= bottom; r++) if (solid(c, r)) { me.x = c * T - W; me.vx = 0; break; }
    } else if (dx < 0) {
      const c = Math.floor(me.x / T);
      for (let r = top; r <= bottom; r++) if (solid(c, r)) { me.x = (c + 1) * T; me.vx = 0; break; }
    }
  }
  function moveY(dy) {
    me.y += dy;
    me.ground = false;
    const l = Math.floor(me.x / T), rgt = Math.floor((me.x + W - 0.01) / T);
    if (dy > 0) {
      const r = Math.floor((me.y + H - 0.01) / T);
      for (let c = l; c <= rgt; c++) if (solid(c, r)) { me.y = r * T - H; me.vy = 0; me.ground = true; break; }
    } else if (dy < 0) {
      const r = Math.floor(me.y / T);
      for (let c = l; c <= rgt; c++) if (solid(c, r)) { me.y = (r + 1) * T; me.vy = 0; break; }
    }
  }
  function step(dt) {
    const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    if (dir) {
      me.vx = Math.max(-SPEED, Math.min(SPEED, me.vx + dir * ACCEL * dt));
      me.left = dir < 0;
    } else if (me.vx) {
      const s = Math.sign(me.vx);
      me.vx -= s * ACCEL * dt;
      if (Math.sign(me.vx) !== s) me.vx = 0;
    }
    if (keys.jump && me.ground) { me.vy = -JUMP; me.ground = false; }
    me.vy = Math.min(MAX_FALL, me.vy + GRAVITY * dt);
    moveX(me.vx * dt);
    // still standing on something? (a zero move re-tests the floor)
    moveY(me.vy * dt || 0.01);
  }

  // ---- the recording ----
  let rec = null, tex = [], override = {};
  const images = new Map();
  const load = (src) => {
    if (!images.has(src)) images.set(src, new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; }));
    return images.get(src);
  };
  const placeholders = new Map();
  // An item cell with no texture yet: a tinted box saying which cell the client asked for
  function placeholder(t, fx, fy) {
    const k = `${t.cw}x${t.ch}:${fx},${fy}`;
    if (!placeholders.has(k)) {
      const c = document.createElement("canvas");
      c.width = t.cw; c.height = t.ch;
      const g = c.getContext("2d");
      g.fillStyle = "rgba(190, 60, 200, 0.55)";
      g.fillRect(0, 0, t.cw, t.ch);
      g.strokeStyle = "rgba(90, 20, 100, 0.9)";
      g.strokeRect(0.5, 0.5, t.cw - 1, t.ch - 1);
      g.fillStyle = "#fff";
      g.font = 'bold 8px "GK Gothic", "Century Gothic", CenturyGothic, Verdana, sans-serif';
      g.textAlign = "center";
      g.textBaseline = "middle";
      const rel = fx >= rec.base[0] && fy >= rec.base[1];
      g.fillText(rel ? `+${fx - rec.base[0]},${fy - rec.base[1]}` : `${fx},${fy}`, t.cw / 2, t.ch / 2);
      placeholders.set(k, c);
    }
    return placeholders.get(k);
  }

  async function open(key) {
    const res = await fetch(DATA + "pve-moves/" + key + ".json");
    if (!res.ok) { rec = null; note.textContent = "This recording is not available yet."; return; }
    const r = await res.json();
    const o = override[r.item];
    tex = await Promise.all(r.tex.map(async (t) => {
      if (t.name === "item") {
        const img = o ? await load(root + o.texture) : null;
        return { ...t, item: true, img, cw: o?.cellWidth || t.cw, ch: o?.cellHeight || t.ch };
      }
      return { ...t, img: await load(TEX + t.name + ".png") };
    }));
    const needsAdd = new Set(r.frames.flatMap((f) => f.filter((d) => d[13] === 1).map((d) => d[0])));
    await Promise.all([...needsAdd].map(async (i) => { tex[i].add = await load(TEX + tex[i].name + ".add.png"); }));
    rec = r;
    me.t = 0;
    const has = r.tex.some((t) => t.name === "item");
    note.innerHTML = `Drawn by <code>${r.render || "AvatarRenderer"}</code>, worn as ${r.slot}.` + (has && !o
      ? " Its own texture is missing, so its cells show as boxes: <code>+x,y</code> is that many cells after the item's own cell, a plain <code>x,y</code> is a fixed cell of its texture."
      : "");
  }

  const tint = document.createElement("canvas");
  const tctx = tint.getContext("2d");
  function draw(d, ox, oy) {
    const t = tex[d[0]];
    let img = d[13] === 1 ? t.add || t.img : t.img;
    let fx = d[1], fy = d[2];
    if (t.item) {
      const o = override[rec.item];
      if (o && img) {
        // the item's own cell is (base); draws after it move with the texture's start, others are fixed cells
        if (fx >= rec.base[0] && fy >= rec.base[1]) { fx = o.x + fx - rec.base[0]; fy = o.y + fy - rec.base[1]; }
      } else {
        img = placeholder(t, fx, fy);
        fx = 0; fy = 0;
      }
    }
    if (!img) return;
    const [r, g, b, a] = rgba(d[8] === rec.skinMark ? SKIN : d[8] >>> 0);
    if (a === 0) return;
    const sx = fx * t.cw, sy = fy * t.ch;
    const w = t.cw * d[5], h = t.ch * d[6];
    const [ax, ay] = ALIGN[d[7]] || [0, 0];
    const x = Math.trunc(d[3] + ox), y = Math.trunc(d[4] + oy);
    let src = img, srcx = sx, srcy = sy;
    if (r !== 255 || g !== 255 || b !== 255) {
      tint.width = t.cw; tint.height = t.ch;
      tctx.globalCompositeOperation = "source-over";
      tctx.drawImage(img, sx, sy, t.cw, t.ch, 0, 0, t.cw, t.ch);
      tctx.globalCompositeOperation = "multiply";
      tctx.fillStyle = `rgb(${r},${g},${b})`;
      tctx.fillRect(0, 0, t.cw, t.ch);
      tctx.globalCompositeOperation = "destination-in";
      tctx.drawImage(img, sx, sy, t.cw, t.ch, 0, 0, t.cw, t.ch);
      src = tint; srcx = 0; srcy = 0;
    }
    ctx.save();
    ctx.globalCompositeOperation = d[13] === 1 ? "lighter" : "source-over";
    ctx.globalAlpha = a / 255;
    const px = x + d[10], py = y + d[11];
    ctx.translate(px, py);
    ctx.rotate((d[9] * Math.PI) / 180);
    ctx.translate(-px, -py);
    let dx = x - ax * w, dy = y - ay * h;
    if (d[12] & 1) { ctx.translate(dx + w, 0); ctx.scale(-1, 1); dx = 0; }
    if (d[12] & 2) { ctx.translate(0, dy + h); ctx.scale(1, -1); dy = 0; }
    ctx.drawImage(src, srcx, srcy, t.cw, t.ch, dx, dy, w, h);
    ctx.restore();
  }

  // the recording for what the avatar is doing now
  function pick() {
    const side = me.left ? "left" : "right";
    if (me.punch >= 0) return "punch_" + side;
    if (!me.ground) return (me.vy < 0 ? "rise_" : "fall_") + side;
    if (Math.abs(me.vx) > 1) return "walk_" + side;
    return "idle_" + side;
  }

  function drawWorld() {
    ctx.fillStyle = "#9fd3f0";
    ctx.fillRect(0, 0, COLS * T, ROWS * T);
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      if (MAP[r][c] !== "#") continue;
      const x = c * T, y = r * T, top = r === 0 || MAP[r - 1][c] !== "#";
      ctx.fillStyle = "#8a5a2b";
      ctx.fillRect(x, y, T, T);
      ctx.fillStyle = "#6e4520";
      ctx.fillRect(x + 4, y + 12, 6, 5); ctx.fillRect(x + 19, y + 22, 7, 5); ctx.fillRect(x + 22, y + 6, 4, 4);
      if (top) { ctx.fillStyle = "#4caf3a"; ctx.fillRect(x, y, T, 6); ctx.fillStyle = "#3b8f2c"; ctx.fillRect(x, y + 6, T, 2); }
      ctx.strokeStyle = "rgba(0,0,0,.25)";
      ctx.strokeRect(x + 0.5, y + 0.5, T - 1, T - 1);
    }
  }

  const FIXED = 1 / 60;
  let last = performance.now(), acc = 0;
  function tick(now) {
    acc = Math.min(acc + (now - last) / 1000, 0.25);
    last = now;
    while (acc >= FIXED) {
      step(FIXED);
      if (me.punch >= 0) me.punch += FIXED * 1000;
      acc -= FIXED;
    }
    if (rec) {
      const p = rec.clips["punch_right"];
      const punchMs = (p[1] - p[0]) * rec.frameMs;
      if (me.punch >= punchMs) me.punch = keys.punch ? 0 : -1;
      const state = pick();
      if (state !== me.state) { me.state = state; me.t = now; }
      const [a, b] = rec.clips[state];
      const elapsed = state.startsWith("punch") ? me.punch : now - me.t;
      const n = a + (Math.floor(elapsed / rec.frameMs) % (b - a));
      ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
      ctx.imageSmoothingEnabled = false;
      drawWorld();
      for (const d of rec.frames[n]) draw(d, Math.round(me.x), Math.round(me.y));
    }
    requestAnimationFrame(tick);
  }

  // ---- input: keyboard while the box has focus, and the touch buttons of the mobile client ----
  const KEYMAP = { ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", ArrowUp: "jump", KeyW: "jump",
    Space: "jump", KeyF: "punch", KeyX: "punch", ControlLeft: "punch", Enter: "punch" };
  function press(k, on) {
    if (k === "punch" && on && !keys.punch && me.punch < 0) me.punch = 0;
    keys[k] = on;
  }
  box.addEventListener("keydown", (e) => { const k = KEYMAP[e.code]; if (k) { e.preventDefault(); press(k, true); } });
  box.addEventListener("keyup", (e) => { const k = KEYMAP[e.code]; if (k) { e.preventDefault(); press(k, false); } });
  box.addEventListener("blur", () => { for (const k in keys) keys[k] = false; }, true);
  canvas.addEventListener("pointerdown", () => box.focus());
  for (const b of box.querySelectorAll("[data-key]")) {
    const k = b.dataset.key;
    const up = (e) => { e.preventDefault(); b.classList.remove("on"); press(k, false); };
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch { /* a pointer that is already gone */ } b.classList.add("on"); press(k, true); });
    b.addEventListener("pointerup", up);
    b.addEventListener("pointercancel", up);
    b.addEventListener("lostpointercapture", up);
    b.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  (async () => {
    const [list, ov] = await Promise.all([
      fetch(DATA + "pve-moves.json").then((r) => (r.ok ? r.json() : [])),
      fetch(DATA + "pve-item-textures.json").then((r) => (r.ok ? r.json() : {})),
    ]);
    override = ov;
    if (!list.length) { note.textContent = "The recordings are not available yet."; return; }
    select.innerHTML = list.map((it) => `<option value="${it.key}">${it.title}${it.item ? ` (${it.item})` : ""}</option>`).join("");
    select.addEventListener("change", () => { open(select.value); box.focus(); });
    await open(list[0].key);
    requestAnimationFrame(tick);
  })();
})();
