// Walk around the open world as a Growtopian. The body is drawn from recordings of the 4.03 client's own AvatarRenderer
// (assets/data/docs/pve-avatar, made for the PvE docs): the same textures, positions and skin colour.
// What a block does to you follows the client's collision types (TILE_COLLISION_* from the 2.994 Mac client's
// StringToTileCollisionType: 0 none, 1 solid, 2 jump-through, 3 gateway, 4 solid if off, 5 one-way, 6 VIP, 7 jump-down,
// 8 adventure, 9 solid if on, 10 faction, 11 guild, 12 cloud) and the items' action types (deadly, lava, spikes,
// trampolines, bouncy blocks, ice, checkpoints, climbing, wind, conveyors). Jump, fall, bounce, drag and the gravity
// mods are the client's own constants (NetAvatar.cpp LockFloats in the 2.994 Mac client); walking speed and gravity
// come from NetAvatar's constructor (speed 250, gravity 1000, acceleration 1200); checked again in the 4.03 Android client.
(() => {
  const root = document.documentElement.dataset.root ?? "";
  const TEX = root + "assets/docs/pve/avatar/";
  const TILE = 32, BOX_W = 20, BOX_H = 30;
  const SKIN = 0x96ace1ff;
  const rgba = (c) => [(c >>> 8) & 255, (c >>> 16) & 255, (c >>> 24) & 255, c & 255];
  const ALIGN = [[0, 0], [0.5, 0.5], [0.5, 1], [1, 0], [0, 1], [0.5, 0], [0, 0.5], [1, 1], [1, 0.5]];
  // Physics, in pixels and seconds
  // client: C_INTIAL_JUMP_BOOST -450, C_MAX_FALLING_SPEED 400, C_PLAYER_DRAG 1200, C_TRAMPOLINE_BOUNCE_POWER_Y 800,
  // C_BOUNCY_BOUNCE_POWER 500, C_LAVA_BOUNCE_POWER_X 300 / _Y 800, C_UNDER_WATER_GRAVITY_MOD 0.3,
  // C_PARASOL_GRAV_REDUCE_MOD 0.3, C_MARS_GRAVITY_MOD 0.75, C_CONTROL_MOD_WHEN_HURT 0.15, C_WIND_SPEED 1000
  const FLOAT_POWER = 5000, JUMP = 450, MAX_FALL = 400, DRAG = 1200, TRAMPOLINE = 800, BOUNCY = 500, LAVA_X = 300, LAVA_Y = 800;
  const WIND_AGAINST = 100, WATER_GRAV = 0.3, PARASOL_GRAV = 0.3, MARS_GRAV = 0.75, HURT_CONTROL = 0.15, WIND = 1000;
  // NetAvatar::NetAvatar() defaults in the 4.03 client (the server can change them with SET_CHARACTER_STATE)
  const WALK = 250, ACCEL = 1200, GRAVITY = 1000, GHOST_SPEED = 330; // NetAvatar C_GHOST_SPEED
  const CLIMB = 140;
  const MAIN_DOOR = 6;
  // playmods from clothing, switched on by hand in the viewer (strengths are our guess, not read from the client)
  // items that slow your fall while you hold jump (NetAvatar::gravity, client v5.43): hand, shoes, hat, back...
  const PARASOLS = [[5, [1020, 7696, 10186, 14238, 11292, 7034, 9424, 1876, 13694, 10714]], [3, [7144, 3074, 6372, 10666]], [0, [5278, 5322, 9132, 13370, 14022, 13610]],
    [6, [10718, 1762, 4880, 1784, 8286, 5206, 9088, 6758, 8552, 10754]], [2, [4946]], [7, [5482]], [8, [10632, 10634, 11318, 5200]]];
  const wearsParasol = () => PARASOLS.some(([slot, ids]) => ids.includes(outfit[slot]));
  const mods = { speedy: false, highJump: false, doubleJump: false, slowFall: false, mars: false, ghost: false };
  let airJumps = 0, upWas = false;
  // a switched-on Antigravity Generator (4992) or HyperTech Antigravity Field (6748) in the world: jump in the air
  // as often as you like
  let agWorld = null, agOn = false;
  function antigrav() {
    const w = WorldView.current(); if (!w) return false;
    if (agWorld !== w || agWorld._agStamp !== agStamp) { agWorld = w; w._agStamp = agStamp; agOn = w.tiles.some((t) => (t.fg === 4992 && t.flags & 0x40) || t.fg === 6748); }
    return agOn;
  }
  let agStamp = 0;
  document.addEventListener("worldview:changed", () => { agStamp++; });
  // items.dat action types used here
  const A = { DEADLY: 6, TRAMPOLINE: 7, LAVA: 16, BOUNCY: 24, POINTY: 25, CHECKPOINT: 27, ICE: 29, DEADLY_IF_ON: 45, WIND: 60,
    STEAM_LAVA_IF_ON: 70, TRAMPOLINE_MOMENTUM: 108, MUD: 128, SLIME: 135, ACID: 136, CONVEYOR: 144, CLIMB: 145 };
  const ON = 0x40, FLIPPED = 0x20, WET = 0x400, BURNING = 0x1000, GLUED = 0x800;
  let body = null, tex = [], skinMark = 0;
  const btn = document.getElementById("wv_walk");
  const hint = document.getElementById("wv_walk_hint");
  let on = false, p = null, keys = new Set(), last = 0;
  const tint = document.createElement("canvas"), tg = tint.getContext("2d");

  // The body: recordings of the 4.03 client's own AvatarRenderer (tools/emu/move_clips.py, nothing worn) in each
  // movement state, facing right and left. Draws: [texture, frameX, frameY, x, y, scaleX, scaleY, alignment, colour,
  // rotation, pivotX, pivotY, flips, blend], relative to the top-left of the client's 25 x 30 collision box.
  let rec = null, anim = { state: "", t: 0 }, punchT = -1;
  async function loadBody() {
    if (rec) return;
    // walk-avatar.json (body + clothing, tools/build-walk-avatar.py); the older body-only recording when it is missing
    let res = await fetch(root + "assets/data/docs/walk-avatar.json");
    if (!res.ok) res = await fetch(root + "assets/data/docs/pve-moves/plain.json");
    const r = await res.json();
    r.slots ||= {};
    skinMark = r.skinMark;
    tex = await Promise.all(r.tex.map((t) => new Promise((ok) => { const i = new Image(); i.onload = () => ok({ ...t, img: i }); i.onerror = () => ok({ ...t, img: null }); i.src = TEX + t.name + ".png"; })));
    rec = r; body = true;
  }
  // Clothing: walk-avatar.json has, per slot, what wearing a plain item of that slot adds to (and hides from) each
  // recorded frame. Draws from the item's own texture are kept relative to its texture cell, so any item of the slot
  // is drawn by its own texture and cell (tools/build-walk-avatar.py).
  const SLOT_NAMES = ["Hat", "Shirt", "Pants", "Shoes", "Face", "Hand", "Back", "Hair", "Chest"];
  const outfit = JSON.parse(localStorage.getItem("wv_outfit") || "{}");
  const itemSheets = {};
  function itemSheet(texture) {
    if (!(texture in itemSheets)) { itemSheets[texture] = null; const i = new Image(); i.onload = () => { itemSheets[texture] = i; WorldView.redraw(); }; i.src = root + "assets/game/" + texture.replace(/\.rttex$/i, ".png"); }
    return itemSheets[texture];
  }
  let sheetsMissing = false;
  function frameDraws(n, wear = outfit) {
    const base = rec.frames[n], hide = new Set(), before = new Map();
    // slots that add draws at the same place go in the client's order: hair before the hat on top of it
    for (const slot of [6, 1, 2, 3, 8, 4, 7, 0, 5]) { const id = wear[slot];
      const sl = rec.slots[slot], r = id && WorldView.item(id); if (!sl || !r) continue;
      const f = sl.frames[n]; if (!f) continue;
      f[0].forEach((i) => hide.add(i));
      for (const [at, d] of f[1]) {
        let draw = d;
        if (d[0] === -1) { const img = itemSheet(r[2]); if (!img) { sheetsMissing = true; continue; } draw = [{ img, cw: sl.cw, ch: sl.ch }, d[1] + r[3], d[2] + r[4] * (sl.cyMul || 1), ...d.slice(3)]; }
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
  // which recording fits what the avatar is doing (docs-pve-play.js pick())
  function pick() {
    const side = p.face < 0 ? "left" : "right";
    // AvatarRenderData::UpdateOuch: the ouch pose lasts until you are on the ground or in water
    if (hurtAt >= 0 && (p.ground || p.wet)) hurtAt = -1;
    if (hurtAt >= 0) return "hurt_" + side;
    if (punchT >= 0) return "punch_" + side;
    if (emoting) {
      const [ea, eb] = rec.clips[emoting.state];
      if (Math.abs(p.vx) > 1 || !p.ground || performance.now() - emoting.t > (eb - ea) * rec.frameMs) emoting = null; else return emoting.state;
    }
    // AvatarRenderData::UpdateSwim: on the ground the avatar stands or walks, in water it swims (the strokes follow its speed)
    if (p.wet && !p.ground) return (Math.hypot(p.vx, p.vy) > 1 ? "swimmove_" : "swim_") + side;
    if (!p.ground) return (p.vy < 0 ? "rise_" : "fall_") + side;
    if (Math.abs(p.vx) > 1) return "walk_" + side;
    return "idle_" + side;
  }
  const tileAt = (x, y) => { const w = WorldView.current(); return x < 0 || y < 0 || x >= w.width || y >= w.height ? null : w.tiles[y * w.width + x]; };
  const row = (id) => (id ? WorldView.item(id) : null);
  // How the foreground at (x, y) stops you: "solid", "platform" (stand on it from above), "drop" (a platform you can
  // drop through with Down), "oneway-r" / "oneway-l" (solid except when walking that way) or null.
  function block(x, y) {
    const w = WorldView.current();
    if (x < 0 || x >= w.width || y >= w.height) return "solid"; // the world's edges are walls
    if (y < 0) return null;
    const t = w.tiles[y * w.width + x];
    const r = row(t.fg); if (!r) return null;
    const on = !!(t.flags & ON);
    switch (r[15]) {
      case 1: return "solid";
      case 2: case 12: return "platform";
      // gateways and every entrance (VIP, adventure, team, guild, friends) let you through here, locked or not
      case 3: case 6: case 10: case 11: case 13: return null;
      // adventure (Tile::IsCollidable, nobody on an adventure): the Locked Adventure Door shuts, 12982 lets you
      // through, the Barrier, Idol Gate and Tomb Gate are solid until switched on, anything else is solid
      case 8: return t.fg === 12982 ? null : [4706, 4710, 4744].includes(t.fg) ? (on ? null : "solid") : "solid";
      case 4: return on ? null : "solid";                 // solid until switched on
      case 9: return on ? "solid" : null;                 // solid once switched on
      case 5: return t.flags & FLIPPED ? "oneway-l" : "oneway-r";
      case 7: return "drop";                              // jump-down: solid only from below
      default: return null;
    }
  }
  const stopsSideways = (k, dir) => k === "solid" || (k === "oneway-r" && dir < 0) || (k === "oneway-l" && dir > 0);
  const action = (t) => { const r = t && row(t.fg); return r ? r[6] : -1; };

  let respawnAt = null, hurt = 0, hurtAt = -1;
  function spawn() {
    const w = WorldView.current();
    let i = w.tiles.findIndex((t) => t.fg === MAIN_DOOR);
    if (i < 0) i = w.tiles.findIndex((t, k) => !t.fg && k > w.width);
    respawnAt = { x: i % w.width, y: Math.floor(i / w.width) };
    place(respawnAt);
  }
  function place(at) { p = { x: at.x * TILE + (TILE - BOX_W) / 2, y: at.y * TILE + TILE - BOX_H, vx: 0, vy: 0, ground: false, face: p ? p.face : 1 }; }
  // Dying: the plain death of the 4.03 client (recorded for the PvE docs, assets/data/docs/pve-avatar/0_1.json, frames
  // 25 "killed" to 100 "respawned"), then back at the checkpoint. Health is the server's (NetAvatar only keeps what it
  // sends): here every lava, spike or acid hit takes a quarter and it fills again after 5 s without a hit (our guess).
  let death = null, dying = null, health = 1, lastHit = 0;
  async function loadDeath() {
    if (death) return death;
    const d = await (await fetch(root + "assets/data/docs/pve-avatar/0_1.json")).json();
    d.tex = await Promise.all(d.tex.map((t) => new Promise((ok) => { const i = new Image(); i.onload = () => ok({ ...t, img: i }); i.onerror = () => ok({ ...t, img: null }); i.src = TEX + (t.name) + ".png"; })));
    const add = await Promise.all(d.tex.map((t) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = TEX + t.name + ".add.png"; })));
    d.tex.forEach((t, k) => { t.add = add[k]; });
    d.kill = d.events.find((e) => e[0] === "killed")[1]; d.back = d.events.find((e) => e[0] === "respawned")[1];
    return (death = d);
  }
  loadDeath().catch(() => {});
  function die() {
    if (dying || mods.ghost) return;
    health = 1; hurtAt = -1;
    if (!death) { place(respawnAt); return; }
    dying = { t: performance.now(), x: p.x, y: p.y, face: p.face };
    p.vx = 0; p.vy = 0;
  }

  // the tiles the body overlaps
  function touching() {
    const out = [];
    for (let ty = Math.floor(p.y / TILE); ty <= Math.floor((p.y + BOX_H - 1) / TILE); ty++)
      for (let tx = Math.floor(p.x / TILE); tx <= Math.floor((p.x + BOX_W - 1) / TILE); tx++) { const t = tileAt(tx, ty); if (t) out.push({ t, tx, ty }); }
    return out;
  }

  function move(dt) {
    if (dying) return; // the death plays where you died
    const left = keys.has("ArrowLeft") || keys.has("a"), right = keys.has("ArrowRight") || keys.has("d");
    const up = keys.has("ArrowUp") || keys.has("w") || keys.has(" "), down = keys.has("ArrowDown") || keys.has("s");
    const want = (right ? 1 : 0) - (left ? 1 : 0);
    if (want) p.face = want;
    if (hurt > 0) hurt -= dt;

    const here = touching();
    // NetAvatar::ProcessTileWeAreOverLocalOrNot: under water only while the tile at the box's centre is wet
    const wc = tileAt(Math.floor((p.x + BOX_W / 2) / TILE), Math.floor((p.y + BOX_H / 2) / TILE));
    const wet = !!(wc && wc.flags & WET) && !WorldView.hide.water;
    p.wet = wet;
    // NetAvatar::ProcessSpecialTilesWereTouching: wearing climbing gear (Climbing Boots, Spiked Gloves, ...), a falling
    // avatar over a climbing wall (the tile at its centre) hangs on it: no speed, and it can jump off again
    const CLIMB_GEAR = { 5: [3588, 8042], 3: [3590, 8018, 9034, 5440, 7094] };
    const gear = Object.entries(CLIMB_GEAR).some(([sl, ids]) => ids.includes(outfit[sl]));
    const centre = tileAt(Math.floor((p.x + BOX_W / 2) / TILE), Math.floor((p.y + BOX_H / 2) / TILE));
    const climb = gear && !p.ground && p.vy >= 0 && action(centre) === A.CLIMB;
    // what is under the feet
    const feetRow = Math.floor((p.y + BOX_H + 1) / TILE);
    const under = [Math.floor(p.x / TILE), Math.floor((p.x + BOX_W - 1) / TILE)].map((c) => tileAt(c, feetRow));
    if (p.ground) for (const c of [Math.floor(p.x / TILE), Math.floor((p.x + BOX_W - 1) / TILE)]) WorldView.step(c, feetRow);
    const conveyor = p.ground ? under.map((t) => (action(t) === A.CONVEYOR ? (t.flags & FLIPPED ? -1 : 1) : 0)).find((d) => d) || 0 : 0;

    // NetAvatar::ProcessAcceleration (client v5.43 source): accel is +-m_baseAccel (1200) while a key is held
    let accel = want * ACCEL;
    if (p.ice && p.vy <= 0) accel *= HURT_CONTROL;
    if (p.lava) accel *= HURT_CONTROL;
    let maxX = WALK * (mods.speedy ? 1.35 : 1);
    if (wet) maxX = maxX * 0.5;                                  // m_maxSpeedWaterX = m_maxSpeedX * 0.5
    if (p.mud) maxX *= 0.6;
    const over = tileAt(Math.floor((p.x + BOX_W / 2) / TILE), Math.floor((p.y + BOX_H / 2) / TILE));
    if (over && over.flags & GLUED && !over.bg) maxX *= 0.5;
    if (mods.ghost) maxX = GHOST_SPEED;                          // C_GHOST_SPEED replaces every other limit
    if (accel > 0) { if (p.vx < maxX) p.vx = Math.min(maxX, p.vx + dt * accel); else accel = 0; }
    else if (accel < 0) { if (p.vx > -maxX) p.vx = Math.max(-maxX, p.vx + dt * accel); else accel = 0; }
    if (accel === 0 && !p.lava && !p.ice) p.vx = Math.sign(p.vx) * Math.max(0, Math.abs(p.vx) - DRAG * dt); // drag
    // wind (ITEM_TYPE_WIND under you): pushed at C_WIND_SPEED, walking against it only C_WIND_SPEED_AGAINST
    if (over && action(over) === A.WIND) {
      if (over.flags & FLIPPED) { if (p.vx > WIND_AGAINST) p.vx = WIND_AGAINST; else if (p.vx <= 0 && p.vx > -WIND) p.vx = -WIND; if (p.vx < -maxX) p.vx = -maxX; }
      else { if (p.vx < -WIND_AGAINST) p.vx = -WIND_AGAINST; else if (p.vx >= 0 && p.vx < WIND) p.vx = WIND; if (p.vx > maxX) p.vx = maxX; }
    }

    if (climb) {
      p.vx = 0; p.vy = 0; airJumps = mods.doubleJump ? 1 : 0;
      if (up && !upWas) { p.vy = -JUMP; }
    } else {
      // ProcessJumpKey / OnJump: from the ground, or in water while sinking, or a double jump. Water, hay, snow
      // blocks (without Snowshoes) and mud give a weak jump (0.6)
      if (p.ground) airJumps = mods.doubleJump ? 1 : 0;
      const standId = under.map((t) => t && t.fg).find((id) => id);
      const weak = wet || standId === 5108 || (standId === 5396 && outfit[3] !== 5420) || p.mud;
      const jumpV = JUMP * (mods.highJump ? 1.3 : 1) * (weak ? 0.6 : 1);
      if (up && !upWas && (p.ground || (wet && p.vy > 0) || airJumps > 0 || mods.ghost || antigrav())) {
        if (!p.ground && !wet) airJumps--;
        p.vy = -jumpV; p.ground = false;
      }
      // NetAvatar::gravity()
      let g = GRAVITY, maxFall = MAX_FALL;
      if (p.vy < 0 && !up) g += FLOAT_POWER;                     // rising without holding jump: C_PLAYER_FLOAT_POWER
      else if (p.lava) g += (1 - HURT_CONTROL) * FLOAT_POWER;
      if (p.vy > 0 && up && !wet && (mods.slowFall || wearsParasol())) g *= PARASOL_GRAV;
      if (over && over.fg === 6748) g = MARS_GRAV * g * 0.5;      // Antigravity Field
      else if (mods.mars || (WorldView.current().weather || {}).current === 7) g *= MARS_GRAV;
      if (wet) { g *= WATER_GRAV; maxFall *= WATER_GRAV; }       // C_UNDER_WATER_GRAVITY_MOD on both
      else if (over && over.fg === 7952) { g *= WATER_GRAV; maxFall *= WATER_GRAV; } // Slippery Flag Pole
      p.vy = Math.min(maxFall, p.vy + g * dt);
    }

    upWas = up;
    // horizontal (a conveyor belt under you moves you at 150 px/s: PlayerMovementSystem::OnConveyorBelt GroundSpeed)
    p.x += (p.vx + conveyor * 150) * dt;
    const rows = [Math.floor(p.y / TILE), Math.floor((p.y + BOX_H - 1) / TILE)];
    // a ghost (CHAR_FLAG_GHOST) goes through blocks sideways, and up and down while jump or down is held; it only
    // stays inside the world (x from -32 to its right edge, never below the bottom)
    const W = WorldView.current();
    if (mods.ghost) p.x = Math.max(-32, Math.min(W.width * TILE, p.x));
    else if (p.vx > 0) { const c = Math.floor((p.x + BOX_W) / TILE); if (rows.some((r) => stopsSideways(block(c, r), 1))) { p.x = c * TILE - BOX_W; p.vx = 0; bump(c, rows, 1); } }
    else if (p.vx < 0) { const c = Math.floor(p.x / TILE); if (rows.some((r) => stopsSideways(block(c, r), -1))) { p.x = (c + 1) * TILE; p.vx = 0; bump(c, rows, -1); } }
    // vertical
    const before = p.y;
    p.y += p.vy * dt;
    const cols = [Math.floor(p.x / TILE), Math.floor((p.x + BOX_W - 1) / TILE)];
    p.ground = false;
    const free = mods.ghost && (up || down);
    if (mods.ghost) p.y = Math.min(p.y, W.height * TILE - BOX_H);
    if (free) { /* through everything */ }
    else if (p.vy > 0) {
      const r = Math.floor((p.y + BOX_H) / TILE);
      const topY = r * TILE, wasAbove = before + BOX_H <= topY + 0.5;
      const lands = cols.some((c) => {
        const k = block(c, r);
        if (k === "solid" || k === "oneway-r" || k === "oneway-l") return true;
        // jump-through blocks hold you only at their top edge; jump-down blocks (waterfalls...) never hold you from
        // above (NetMoving::collideY: moving down, TILE_COLLISION_JUMP_DOWN is not solid)
        if (k === "platform" && wasAbove && !climb) return true;
        return false;
      });
      if (lands) {
        p.y = topY - BOX_H; p.vy = 0; p.ground = true;
        // ProcessFloor: what you stand on decides ice and mud until the next landing; a landing ends the lava bounce
        const floor = cols.map((c) => tileAt(c, r)).filter(Boolean);
        p.ice = floor.some((t) => action(t) === A.ICE || t.fg === 5602); p.mud = floor.some((t) => action(t) === A.MUD); p.lava = false;
        // trampolines and bouncy blocks throw you back up
        const acts = cols.map((c) => action(tileAt(c, r)));
        if (acts.includes(A.TRAMPOLINE) || acts.includes(A.TRAMPOLINE_MOMENTUM)) {
          p.vy = -TRAMPOLINE; p.ground = false;
          cols.forEach((c, i) => { if (acts[i] === A.TRAMPOLINE || acts[i] === A.TRAMPOLINE_MOMENTUM) WorldView.trigger(c, r); });
        }
        else if (!mods.ghost) { const bi = acts.indexOf(A.BOUNCY); if (bi >= 0) bouncy(cols[bi], r); }
        hazard(cols.map((c) => tileAt(c, r)));
      }
    } else if (p.vy < 0) {
      const r = Math.floor(p.y / TILE);
      // NetMoving::collideY: going up, everything but jump-through blocks stops you (one-way blocks too). The speed is
      // kept (CheckMove only gives up the move), so the avatar stays against the ceiling until gravity turns the jump
      if (cols.some((c) => { const k = block(c, r); return k === "solid" || k === "oneway-r" || k === "oneway-l" || k === "drop"; })) {
        const bc = cols.find((c) => action(tileAt(c, r)) === A.BOUNCY);
        p.y = (r + 1) * TILE;
        if (bc != null) bouncy(bc, r);
        hazard(cols.map((c) => tileAt(c, r)));
      }
    }
    if (p.y > W.height * TILE) die();

    // things you only have to touch
    const now = touching();
    for (const { t, tx, ty } of now) {
      const a = action(t);
      if (a === A.CHECKPOINT && (!respawnAt || respawnAt.x !== tx || respawnAt.y !== ty)) {
        // the server switches the taken checkpoint on (its waving frames) and the previous one off
        if (respawnAt) WorldView.setOn(respawnAt.x, respawnAt.y, false);
        respawnAt = { x: tx, y: ty }; WorldView.setOn(tx, ty, true);
      }
      if (t.flags & BURNING && !WorldView.hide.fire && !mods.ghost) { hurtBy(); break; }
    }
    hazard(now.map((x) => x.t));
    // the gate the avatar's centre is in opens for 200 ms, again each frame (ProcessTileWeAreDirectlyOverForTileEffects)
    { const gx = Math.floor((p.x + BOX_W / 2) / TILE), gy = Math.floor((p.y + BOX_H / 2) / TILE), g = tileAt(gx, gy), r = g && g.fg && WorldView.item(g.fg);
      if (r && WorldVisual.isGate(r)) {
        const k = gy * W.width + gx, t0 = performance.now();
        if (!((WorldVisual.effects.get(k) || 0) > t0)) WorldView.playAt(r[25] || "audio/gate_open.wav", gx * TILE, gy * TILE);
        WorldVisual.effects.set(k, t0 + 200);
      } }

    // a punch plays its recording once (F, X or Ctrl); holding the key punches again
    if (punchT >= 0 && rec) {
      punchT += dt * 1000;
      const [a, b] = rec.clips.punch_right;
      if (punchT >= (b - a) * rec.frameMs) punchT = keys.has("f") || keys.has("x") || keys.has("Control") ? 0 : -1;
    }

    // a sign under the player shows its text
    const cx = Math.floor((p.x + BOX_W / 2) / TILE), cy = Math.floor((p.y + BOX_H / 2) / TILE);
    const t = tileAt(cx, cy);
    WorldView.near = t && t.extra && (t.extra.kind === "sign" || t.extra.kind === "door" || t.extra.kind === "seed") ? { x: cx, y: cy } : null;
    talk();
  }
  // bouncy blocks also push you back sideways
  // NetAvatar::BumpedBouncy: thrown away from the block's centre at C_BOUNCY_BOUNCE_POWER, and slippery like ice
  function bouncy(c, r) {
    const a = Math.atan2(p.y + BOX_H / 2 - (r * TILE + 16), p.x + BOX_W / 2 - (c * TILE + 16));
    p.vx = Math.cos(a) * BOUNCY; p.vy = Math.sin(a) * BOUNCY; p.ground = false; p.ice = true;
    WorldView.trigger(c, r);
  }
  function bump(c, rows, dir) {
    { const r = rows.find((r) => action(tileAt(c, r)) === A.BOUNCY); if (r != null) bouncy(c, r); }
    hazard(rows.map((r) => tileAt(c, r)), dir);
  }
  // deadly blocks send you back to the last checkpoint (or the Main Door); lava, spikes and acid throw you up
  function hazard(tiles, side = 0) {
    if (mods.ghost) return; // ghosts are not hurt by anything
    for (const t of tiles) {
      if (t.flags & BURNING && !WorldView.hide.fire) return hurtBy(side); // a burning block hurts from any side, standing on it too
      const a = action(t); if (a < 0) continue;
      const on = !!(t.flags & ON);
      if (a === A.DEADLY || (a === A.DEADLY_IF_ON && on)) return die();
      if (a === A.LAVA || a === A.POINTY || a === A.ACID || (a === A.STEAM_LAVA_IF_ON && on)) return hurtBy(side);
    }
  }
  function hurtBy(side = 0) {
    // NetAvatar::HandleTileDamageVertically: thrown up at C_LAVA_BOUNCE_POWER_Y (a rising avatar is turned around), keeps
    // going the way it moved (or faces) at C_LAVA_BOUNCE_POWER_X at least, and steers badly until it lands
    hurtAt = performance.now(); hurt = 0.6; p.lava = true;
    if (performance.now() - lastHit > 5000) health = 1;
    lastHit = performance.now(); health -= 0.25;
    if (health <= 0.001) return die();
    if (side) {
      // HandleTileDamageHorizontally: thrown back the other way at C_LAVA_BOUNCE_POWER_X at least, the fall goes on
      p.vx = -side * Math.max(LAVA_X, Math.abs(p.vx));
      return;
    }
    p.vy = p.vy >= 0 ? -LAVA_Y : -p.vy;
    if (p.vx === 0) p.vx = p.face < 0 ? -1 : 1;
    if (Math.abs(p.vx) < LAVA_X) p.vx = Math.sign(p.vx) * LAVA_X;
    p.ground = false;
  }

  const tintCache = new WeakMap();
  function drawPart(ctx, d, ox, oy, skin = SKIN) {
    const t = typeof d[0] === "object" ? d[0] : tex[d[0]]; if (!t || !t.img) return;
    const [r, g, b, a] = rgba(d[8] === skinMark ? skin : d[8] >>> 0);
    if (!a) return;
    const w = t.cw * d[5], h = t.ch * d[6];
    const [ax, ay] = ALIGN[d[7]] || [0, 0];
    const x = Math.trunc(d[3] + ox), y = Math.trunc(d[4] + oy);
    let src = t.img, sx = d[1] * t.cw, sy = d[2] * t.ch;
    if (r !== 255 || g !== 255 || b !== 255) {
      // a tinted cell is made once and kept (tinting every draw of every frame made walking slow)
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

  WorldView.addOverlay((ctx) => {
    if (!on || !p || !rec) return;
    const now = performance.now();
    if (dying && death) {
      const f = death.kill + Math.floor((now - dying.t) / death.frameMs);
      if (f >= death.back) { dying = null; place(respawnAt); }
      else {
        const ox = Math.round(dying.x - (25 - BOX_W) / 2), oy = Math.round(dying.y);
        for (const d of death.frames[f] || []) {
          const t = death.tex[d[0]]; if (!t) continue;
          const src = d[13] === 1 && t.add ? { ...t, img: t.add } : t;
          drawPart(ctx, [src, ...d.slice(1)], ox, oy);
        }
        return;
      }
    }
    const state = pick();
    if (state !== anim.state) { anim.state = state; anim.t = now; }
    // a recording without swim or hurt clips falls back to standing or falling
    const clip = rec.clips[state] || rec.clips[(state.startsWith("hurt") ? "fall_" : "idle_") + state.split("_")[1]];
    const [a, b] = clip;
    const elapsed = state.startsWith("punch") ? punchT : state.startsWith("hurt") ? now - hurtAt : now - anim.t;
    const k = Math.floor(elapsed / rec.frameMs);
    const n = a + (state.startsWith("hurt") ? Math.min(k, b - a - 1) : k % (b - a)); // the ouch pose holds its last frame
    // the recording's box is 25 px wide, ours 20: centre it
    for (const d of frameDraws(n)) drawPart(ctx, d, Math.round(p.x - (25 - BOX_W) / 2), Math.round(p.y));
  });

  // Mannequins (WorldRenderer::DrawTile, ITEM_TYPE_MANNEQUIN): an avatar standing in the tile, facing the way the tile
  // is flipped, wearing the clothes the tile holds, skin 0xE6E6E6 (the Shiny Mannequin 0xFFFFFF)
  let dummies = null, dummyWorld = null, LIMBS = null;
  WorldView.addOverlay((ctx) => {
    const w = WorldView.current(); if (!w || WorldView.hide.music) return;
    if (!rec) { loadBody().then(() => WorldView.redraw()); return; }
    if (!LIMBS) LIMBS = new Set(["player_arm", "player_sleeve", "player_puncharm", "player_extraleg", "player_feet"].map((nm) => rec.tex.findIndex((t) => t.name === nm)));
    if (dummyWorld !== w) {
      dummyWorld = w; dummies = [];
      w.tiles.forEach((t, i) => {
        const e = t.extra; if (!e || e.kind !== "mannequin" || !t.fg) return;
        const r = WorldView.item(t.fg); if (!r || r[6] !== 49) return;
        const wear = {}; e.clothes.forEach((c, s) => { if (c) wear[s] = c; });
        dummies.push({ x: i % w.width, y: Math.floor(i / w.width), left: !!(t.flags & FLIPPED), wear, skin: t.fg === 13000 ? 0xffffffff : t.fg === 6214 ? 0xd2aa14b4 : 0xe6e6e6ff, face: [6214, 10072, 10074, 10076, 10078].includes(t.fg) ? 0 : 25 });
      });
      // Portraits (DrawTile, ITEM_TYPE_PORTRAIT, when the emotion word is not 0): AvatarRenderer::RenderPortrait draws
      // only the head with the face item, hat and hair, at scale 0.6 (0.5 under hat 7216), the head 14 px below the
      // tile's centre, facing the way the tile is flipped
      w.tiles.forEach((t, i) => {
        const e = t.extra; if (!e || e.kind !== "portrait" || !e.emotion) return;
        const wear = {}; if (e.hat) wear[0] = e.hat; if (e.face) wear[4] = e.face; if (e.hair) wear[7] = e.hair;
        dummies.push({ x: i % w.width, y: Math.floor(i / w.width), left: !!(t.flags & FLIPPED), wear, skin: e.skin >>> 0, face: 0, portrait: e.hat === 7216 ? 0.5 : 0.6 });
      });
    }
    // each dummy stands still: drawn once into its own canvas (redrawn until every item sheet it wears has loaded)
    const cam = WorldView.camera(), vw = WorldView.canvas.clientWidth / cam.z, vh = WorldView.canvas.clientHeight / cam.z;
    let builds = 0, more = false;
    for (const m of dummies) {
      const px = m.x * TILE, py = m.y * TILE;
      if (px + 2 * TILE < cam.x || py + 2 * TILE < cam.y || px - 2 * TILE > cam.x + vw || py - 2 * TILE > cam.y + vh) continue;
      if ((!m.img || m.partial) && builds++ >= 8) { more = true; continue; } // a few new dummies a frame
      if (!m.img || m.partial) {
        const c = m.img || document.createElement("canvas"); c.width = 4 * TILE; c.height = 4 * TILE;
        const cg = c.getContext("2d"); cg.imageSmoothingEnabled = false;
        sheetsMissing = false;
        const n = rec.clips[m.left ? "idle_left" : "idle_right"][0];
        // AvatarRenderer: eyes, face, pupils at cell (face % 8, face / 8) and the face layer 4 rows lower; mannequins use face 25
        const faceTex = new Set(["player_eyes", "player_face", "player_eyes2"].map((nm) => rec.tex.findIndex((t) => t.name === nm)));
        const face = m.face;
        const ox = 1.5 * TILE + Math.round((TILE - 25) / 2), oy = 2.5 * TILE + TILE - BOX_H - TILE;
        if (m.portrait) { cg.save(); cg.beginPath(); cg.rect(0, 0, c.width, oy + 15); cg.clip(); } // the head: above the neck line
        for (let d of frameDraws(n, m.wear)) {
          if (m.portrait && LIMBS.has(d[0])) continue;
          if (faceTex.has(d[0])) { d = d.slice(); d[1] = face % 8; d[2] = (d[2] >= 4 ? 4 : 0) + Math.floor(face / 8); }
          drawPart(cg, d, ox, oy, m.skin);
        }
        if (m.portrait) cg.restore();
        m.img = c; m.partial = sheetsMissing; m.ox = ox; m.oy = oy;
      }
      if (m.portrait) {
        // the neck line (local y 14 of the recording) goes to the tile's centre + 14 + 5 * scale - 16 * scale
        const k = m.portrait, nx = m.ox + 12, ny = m.oy + 14;
        ctx.save(); ctx.imageSmoothingEnabled = false;
        ctx.translate(px + TILE / 2, py + TILE / 2 + 14 + 5 * k - 16 * k); ctx.scale(k, k);
        ctx.drawImage(m.img, -nx, -ny); ctx.restore();
      } else ctx.drawImage(m.img, px - 1.5 * TILE, py - 1.5 * TILE);
    }
    if (more) requestAnimationFrame(() => WorldView.redraw());
  });

  function frame(now) {
    if (!on) return;
    const dt = Math.min(1 / 30, (now - last) / 1000 || 0);
    last = now;
    requestAnimationFrame(frame); // first, so one bad frame cannot stop the walk
    try { move(dt); } catch (e) { console.error(e); }
    const cam = WorldView.camera();
    WorldView.follow(p.x + BOX_W / 2, p.y + BOX_H / 2, mods.ghost ? cam.z : Math.max(cam.z, 0.75)); // /ghost: zoom out as far as you like
  }

  async function start() {
    if (!WorldView.current()) return;
    await loadBody();
    // a new world: a fresh avatar (no ouch, punch or fall left over) and only one frame loop
    const running = on;
    hurtAt = -1; punchT = -1; hurt = 0; anim.state = ""; p = null; dying = null; health = 1; airJumps = 0; WorldVisual.effects.clear();
    spawn();
    on = true; btn.textContent = "Stop walking"; btn.setAttribute("aria-pressed", "true"); hint.hidden = false; panel.hidden = false; WorldView.walking = true;
    WorldView.canvas.focus();
    last = performance.now();
    if (!running) requestAnimationFrame(frame);
  }
  function stop() { on = false; WorldView.near = null; WorldView.talk = null; WorldView.listener = null; btn.textContent = "Walk around"; btn.setAttribute("aria-pressed", "false"); hint.hidden = true; panel.hidden = true; WorldView.walking = false; keys.clear(); WorldView.redraw(); }

  // Playmods: a dialog over the world like the game's own (shown while walking, M opens and closes it)
  const MOD_LIST = [["speedy", "Speedy", "Run faster"], ["highJump", "High Jump", "Jump higher"], ["doubleJump", "Double Jump", "Jump again in the air"],
    ["slowFall", "Slow Fall", "Fall slowly, like with a parasol"], ["mars", "Mars Gravity", "Low gravity of Mars worlds"]];
  const panel = document.createElement("div");
  panel.className = "wv-mods"; panel.hidden = true; WorldView.walking = false;
  panel.innerHTML = `<button type="button" class="wv-mods-tab" aria-expanded="false">Playmods <kbd>M</kbd></button>
    <div class="wv-mods-box" hidden><b>Active Playmods</b>${MOD_LIST.map(([k, label, what]) =>
      `<label title="${what}"><input type="checkbox" data-mod="${k}"> ${label}</label>`).join("")}
      <b>Clothes</b><input type="search" class="wv-wear" placeholder="Wear an item (name or ID)" list="wv_wear_list"><datalist id="wv_wear_list"></datalist>
      <div class="wv-outfit"></div></div>`;
  WorldView.canvas.parentNode.appendChild(panel);
  const box = panel.querySelector(".wv-mods-box"), tab = panel.querySelector(".wv-mods-tab");
  const openMods = (v = box.hidden) => { box.hidden = !v; tab.setAttribute("aria-expanded", String(v)); };
  tab.onclick = () => { openMods(); WorldView.canvas.focus(); };
  panel.addEventListener("change", (e) => { const k = e.target.dataset.mod; if (k) { mods[k] = e.target.checked; WorldView.canvas.focus(); } });
  // what you wear: any clothing item (action type 20) by name or ID, one per slot (the item's body part)
  const wear = panel.querySelector(".wv-wear"), worn = panel.querySelector(".wv-outfit"), wearList = panel.querySelector("#wv_wear_list");
  function showOutfit() {
    localStorage.setItem("wv_outfit", JSON.stringify(outfit));
    worn.innerHTML = Object.entries(outfit).map(([s, id]) => { const r = WorldView.item(id); return r ? `<button type="button" data-slot="${s}" title="Take off">${SLOT_NAMES[s]}: ${r[1]} ✕</button>` : ""; }).join("");
  }
  wear.addEventListener("focus", () => {
    if (wearList.childElementCount) return;
    wearList.innerHTML = (WorldView.items() || []).filter((r) => r && r[6] === 20 && r[7] <= 8).map((r) => `<option value="${r[1]}">`).join("");
  });
  wear.addEventListener("change", () => {
    const q = wear.value.trim().toLowerCase(), all = WorldView.items() || [];
    const r = /^\d+$/.test(q) ? all[Number(q)] : all.find((x) => x && x[1].toLowerCase() === q);
    if (r && r[6] === 20 && r[7] <= 8) { outfit[r[7]] = r[0]; wear.value = ""; showOutfit(); }
    WorldView.canvas.focus();
  });
  worn.addEventListener("click", (e) => { const s = e.target.dataset.slot; if (s != null) { delete outfit[s]; showOutfit(); } });
  showOutfit();
  btn.addEventListener("click", () => (on ? stop() : start()));
  // for checking the physics from the console: WorldWalk.state(), WorldWalk.put(tileX, tileY)
  window.WorldWalk = { mods, step: (dt = 1 / 60, n = 1) => { for (let i = 0; i < n; i++) move(dt); }, keys, state: () => p && { ...p, hurt, health, dying: !!dying, respawnAt: { ...respawnAt } }, put: (x, y) => { place({ x, y }); } };
  // a left click while walking punches toward the clicked tile
  document.addEventListener("worldview:punch", (e) => {
    if (!on || !p) return;
    p.face = e.detail.x * TILE + TILE / 2 < p.x + BOX_W / 2 ? -1 : 1;
    if (punchT < 0) punchT = 0;
    punchAt(e.detail.x, e.detail.y);
  });
  // a punch switches a block that can be switched (within reach, like the game's punch range of a few tiles)
  function punchAt(x, y) {
    const cx = (p.x + BOX_W / 2) / TILE, cy = (p.y + BOX_H / 2) / TILE;
    if (Math.abs(x + 0.5 - cx) > 3.5 || Math.abs(y + 0.5 - cy) > 3.5) return;
    // an Achievement Block answers with the achievement it shows (the server's text; names from
    // assets/data/achievements.json, { "id": "name" }, when we have it)
    const t = tileAt(x, y), r = t && row(t.fg);
    if (r && r[6] === 40) {
      const id = t.extra && t.extra.kind === "achievement" ? t.extra.achievement : null;
      achNames().then((n) => { const name = id == null ? null : n[id]; WorldView.notice = { text: name ? `\`2${name}\`\`` : id == null ? "`wNo achievement``" : `\`wAchievement #${id}\`\``, x: x * TILE + TILE / 2, y: y * TILE, until: performance.now() + 4000 }; WorldView.redraw(); });
      return;
    }
    WorldView.toggle(x, y);
  }
  let achList = null;
  const achNames = () => (achList ||= fetch(root + "assets/data/achievements.json").then((r) => (r.ok ? r.json() : {})).catch(() => ({})));
  // the tile in front of the avatar (a punch from the keyboard)
  const front = () => [Math.floor((p.x + BOX_W / 2) / TILE) + (p.face < 0 ? -1 : 1), Math.floor((p.y + BOX_H / 2) / TILE)];
  // chat: Enter opens it; /ghost turns ghost mode on and off (like a moderator's /ghost)
  const chat = document.createElement("input");
  chat.className = "wv-chat"; chat.hidden = true; chat.placeholder = "Say something, or type / for commands"; chat.maxLength = 120;
  WorldView.canvas.parentNode.appendChild(chat);
  // commands: the emotes NetAvatar::OnAction knows (the server sends them back as an action) and /ghost
  const EMOTES = ["dance", "dab", "dance2", "march", "shower", "rolleyes", "furious", "sleep", "omg", "yes", "idk", "fold", "no",
    "sassy", "fp", "wave", "love", "lol", "troll", "cheer", "smh", "shy", "grumpy"];
  const COMMANDS = [["ghost", "walk through anything, zoom out freely"], ...EMOTES.map((e) => [e, "emote"])];
  const suggest = document.createElement("ul");
  suggest.className = "wv-suggest"; suggest.hidden = true;
  WorldView.canvas.parentNode.appendChild(suggest);
  let sel = 0, matches = [];
  function showSuggest() {
    const v = chat.value;
    matches = v.startsWith("/") && !v.includes(" ") ? COMMANDS.filter(([c]) => c.startsWith(v.slice(1).toLowerCase())) : [];
    if (sel >= matches.length) sel = 0;
    suggest.hidden = !matches.length || chat.hidden;
    suggest.innerHTML = matches.map(([c, what], i) => `<li class="${i === sel ? "is-on" : ""}" data-c="${c}"><b>/${c}</b> <span>${what}</span></li>`).join("");
  }
  chat.addEventListener("input", () => { sel = 0; showSuggest(); });
  suggest.addEventListener("mousedown", (e) => { const li = e.target.closest("li"); if (li) { e.preventDefault(); chat.value = "/" + li.dataset.c; showSuggest(); } });
  chat.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Escape") { chat.value = ""; chat.hidden = true; suggest.hidden = true; WorldView.canvas.focus(); return; }
    if (matches.length && (e.key === "ArrowDown" || e.key === "ArrowUp")) { sel = (sel + (e.key === "ArrowDown" ? 1 : matches.length - 1)) % matches.length; showSuggest(); e.preventDefault(); return; }
    if (matches.length && e.key === "Tab") { chat.value = "/" + matches[sel][0]; showSuggest(); e.preventDefault(); return; }
    if (e.key !== "Enter") return;
    const text = chat.value.trim(); chat.value = ""; chat.hidden = true; suggest.hidden = true; WorldView.canvas.focus();
    const cmd = text.startsWith("/") ? text.slice(1).toLowerCase() : null;
    if (cmd === "ghost") { mods.ghost = !mods.ghost; say(mods.ghost ? "`oGhost mode on``" : "`oGhost mode off``"); }
    else if (cmd !== null && EMOTES.includes(cmd)) emote(cmd);
    else if (cmd !== null) say("`4Unknown command.`` Type / to see the commands.");
    else if (text) say(text);
  });
  // an emote plays its recording (clip "emote_<name>_right/left" in walk-avatar.json) when there is one
  let emoting = null;
  function emote(name) {
    const side = p.face < 0 ? "left" : "right";
    if (rec.clips[`emote_${name}_${side}`]) emoting = { state: `emote_${name}_${side}`, t: performance.now() };
    else say(`\`o/${name}\`\` (this emote is not recorded yet)`);
  }
  // what the avatar says shows over its head for a while (TextItem::GetTiming: 90 ms a letter, at least 4 s)
  let said = null;
  function say(text) { said = { text, until: performance.now() + Math.max(4000, text.replace(/`./g, "").length * 90) }; }
  function talk() {
    if (said && performance.now() > said.until) said = null;
    WorldView.listener = on && p ? { x: p.x + BOX_W / 2, y: p.y + BOX_H / 2 } : null;
    WorldView.talk = on && p && said ? { text: said.text, x: p.x + BOX_W / 2, y: p.y - 6 } : null;
  }
  document.addEventListener("worldview:open", () => { if (on) start(); });
  const GAME_KEYS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " ", "a", "d", "w", "s", "f", "x", "Control"]);
  window.addEventListener("keydown", (e) => {
    if (!on || e.target.closest?.("input, select, textarea")) return;
    if (e.key === "Escape") return stop();
    if (e.key === "m" || e.key === "M") { openMods(); return; }
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (e.key === "Enter") { chat.hidden = false; chat.focus(); keys.clear(); e.preventDefault(); return; }
    if (GAME_KEYS.has(k)) {
      if ((k === "f" || k === "x" || k === "Control") && punchT < 0) { punchT = 0; if (!e.repeat) punchAt(...front()); }
      keys.add(k); e.preventDefault();
    }
  });
  window.addEventListener("keyup", (e) => keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key));
  window.addEventListener("blur", () => keys.clear());
})();
