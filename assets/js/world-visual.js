// WorldRenderer::PickVisualOnTheFly (Growtopia client v5.43, from the custom client's readable source), ported line by
// line. It picks which cell of an item's texture a tile shows: switched on, animated, the lock's frame, and so on.
//
//   WorldVisual.pick(w, x, y, layer, row, v, framesX, now) -> { v, anim }
//
// v is the cell the tile would show without this (y * framesX + x, after the smart-edge choice WorldTiles makes);
// the result is the cell to draw. anim is true when the result depends on the time (the tile has to be redrawn).
// Things only a running game has (effect timers, the local player, adventure state, music) are taken as "not active":
// a saved world shows no timers and nobody is playing it.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.WorldVisual = factory();
})(this, function () {
  // items.json row fields
  const R = { id: 0, tx: 3, ty: 4, storage: 5, type: 6, kind: 12, collision: 15, effectMS: 18, renderFx: 19, animFrames: 20, randomPos: 21 };
  // eItemImageStorage
  const S = { ALONE: 0, SINGLE: 1, EDGE: 2, HORIZ: 3, CLING: 4, OUTER: 5, RANDOM: 6, VERT: 7, HORIZ_CAVE: 8, CLING2: 9, DIAGON: 10 };
  // eTileVisualEffect
  const VE_ANIM = 4, VE_WAVEY_ANIM = 10, VE_COLORIZE = 20, VE_NEXT_FRAME_IF_ON = 42;
  const FX_MULTI_ANIM = 1, FX_PINGPONG_ANIM = 2;
  // eItemType
  const T = { LOCK: 3, TRAMPOLINE: 7, SFX_WITH_EXTRA_FRAME: 11, BOOMBOX: 12, BACKGD_SFX_EXTRA_FRAME: 22, BACK_BOOMBOX: 23, BOUNCY: 24,
    NORMAL_WITH_EXTRA_FRAME: 21, CHECKPOINT: 27, MUSICNOTE: 28, SWITCHEROO: 31, CHEST: 32, MAILBOX: 33, DICE: 36, PROVIDER: 38, LAB: 39,
    WEATHER_MACHINE: 41, SUNGATE: 43, DEADLY_IF_ON: 45, HEART_MONITOR: 46, DONATION_BOX: 47, TOYBOX: 48, VENDING: 62, SOLAR: 65,
    STEAM_LAVA_IF_ON: 70, LOBSTER_TRAP: 75, WEATHER_SPECIAL: 81, SPIRIT_STORAGE: 82, WEATHER_SPECIAL2: 89, FOSSIL: 90, FOSSIL_PREP: 91,
    DNA_MACHINE: 92, BLASTER: 93, VALHOWLA: 94, CHEMSYNTH: 95, CHEMTANK: 96, OVEN: 98, FACTION: 103, TRAMPOLINE_MOMENTUM: 108,
    FISHING_BLOCK: 110, ROBOT: 113, ARCHITECT_MACHINE: 119, BOOMBOX2: 122, INFINITY_WEATHER_MACHINE: 134, CLIMB: 145 };
  const COLL = { GATEWAY: 3, VIP: 6, GUILD: 11, FRIENDS_ENTRANCE: 13 };
  const ID = { PITON: 4700, LOCKED_ADVENTURE_DOOR: 4698, TEAM_RED: 4834, TEAM_GREEN: 4836, TEAM_BLUE: 4838, GEIGER: 4654, STEAM_LAMP: 3770,
    CHECKOUT_HORIZ: 9270, TOPIARY: 7866, SPOOKY_BUNTING: 9030, ICE_SCULPTURES: 9200, CRACKED_SLAB: 7394, STEAM_CRANK: 3768, CAVE_DIRT: 3564,
    MAGIC_STONE: 9380, PLAYING_CARD: 9346, BUILDERS_LOCK: 4994, HEADBANGER: 4380, ADV_BARRIER: 4706, ADV_IDOL_GATE: 4710,
    ADV_TOMB_GATE: 4744, DOOMSDAY: 5958, INFINITY_WEATHER: 10058, GORILLA: 4712, STEAM_SPIKES: 3772, TRICKSTER: 8020,
    DARK_CAVE_BG: 3556, SPACE_ASCENDED: 9722, SPACE_DESTROYED: 9724, MAGIC_STONE_BG: 9382, DARK_SNOWY_CAVE_BG: 7458, FIELD_GRASS: 6668 };
  const ON = 64, BG_ON = 256, ALT = 512;

  const at = (w, x, y) => (x < 0 || y < 0 || x >= w.width || y >= w.height ? null : w.tiles[y * w.width + x]);
  const div = (a, b) => Math.floor(a / (b || 1));

  const effects = new Map(); // tile index -> effect timer end (performance.now())
  const isGate = (r) => [COLL.GATEWAY, COLL.VIP, COLL.GUILD, COLL.FRIENDS_ENTRANCE].includes(r[R.collision]) || [4834, 4836, 4838].includes(r[R.id]);
  function pick(w, x, y, layer, r, v, FX, now, items) {
    const t = w.tiles[y * w.width + x];
    const st = r[R.storage], type = r[R.type], kind = r[R.kind], eff = r[R.effectMS] || 1, id = r[R.id];
    const edgeish = st === S.HORIZ || st === S.VERT || st === S.DIAGON;
    let anim = false;
    const tick = () => { anim = true; return Math.floor(now); };

    // multi-frame animation from the item's m_animFrames, while the tile is switched on
    if (st === S.SINGLE && r[R.renderFx] & FX_MULTI_ANIM && t.flags & ON) {
      const frames = r[R.animFrames] ? String(r[R.animFrames]).split("|") : []; // StringTokenize keeps the empty last piece
      if (frames.length > 0) {
        const mod = r[R.renderFx] & FX_PINGPONG_ANIM ? frames.length * 2 - 3 : frames.length - 1;
        let frame = div(tick(), eff) % (mod || 1);
        if (frame >= frames.length - 1) frame = frames.length - (frame % (frames.length - 1)) - 3;
        const c = (frames[frame] || "").split(",");
        if (c.length > 1) v = parseInt(c[1], 10) * FX + parseInt(c[0], 10);
      }
    }

    // Looming Shadows, Laser Grid, ... (DrawTile): the frame follows the tile's effect timer, which the server
    // starts; with no server it is run as a 3000 ms loop
    const LOOM = { 5238: [0, 3], 5666: [0, 3], 6402: [8, 2], 7116: [8, 3], 8526: [4, 0], 8712: [8, 3] };
    if (!layer && LOOM[id]) {
      const left = 3000 - (tick() % 3000), tl = left <= 1500 ? left : 3000 - left;
      return { v: LOOM[id][1] * FX + LOOM[id][0] - Math.trunc(tl / 188) + 7, anim };
    }
    if (!layer) {
      if (r[R.collision] === COLL.GATEWAY || r[R.collision] === COLL.VIP || id === ID.LOCKED_ADVENTURE_DOOR || id === ID.TEAM_RED
        || id === ID.TEAM_GREEN || id === ID.TEAM_BLUE || r[R.collision] === COLL.GUILD || r[R.collision] === COLL.FRIENDS_ENTRANCE) {
        // the open/close effect timer: the walking avatar standing in the gate sets it to 200 ms (NetAvatar::
        // ProcessTileWeAreDirectlyOverForTileEffects), the gate shows its next cell while it runs
        anim = true;
        if ((effects.get(y * w.width + x) || 0) > now) v++;
      }
      if (id === ID.GEIGER && t.flags & ON) v += 1; // growth (charge) needs the server's clock: taken as 0
      if (id === ID.STEAM_LAMP && t.flags & ON) v++;
      if (id === ID.CHECKOUT_HORIZ) { if (t.flags & 32) v++; }
      else if (id === ID.TOPIARY || id === ID.SPOOKY_BUNTING || id === ID.ICE_SCULPTURES) {
        if (t.flags & BG_ON) v += (t.flags & ALT ? 1 : 0) * 2 + 1;
        else if (t.flags & ALT) v += 2;
      }
      if (type === T.FACTION && t.extra && t.extra.faction != null) v += t.extra.faction;
      if (id === ID.CRACKED_SLAB && t.flags & ON) v++;
      if (id === ID.STEAM_CRANK && t.flags & ON) v++;
      if (id === ID.CAVE_DIRT && t.flags & ON) v += 32;
      if (id === ID.MAGIC_STONE && t.flags & BG_ON) v += 64;
      if (id === ID.CHECKOUT_HORIZ && !(t.flags & ON)) v++;
      if (id === ID.PLAYING_CARD && t.extra && t.extra.otherData != null) v += t.extra.otherData;
      if (r[R.randomPos] && t.flags & ON) v += r[R.randomPos];

      switch (type) {
        case T.LOCK:
          v += 2; // nobody is playing: GetLocalPlayer() is NULL
          if (id === ID.BUILDERS_LOCK && t.extra && t.extra.settings & 0x40) v += 16;
          break;
        case T.SFX_WITH_EXTRA_FRAME: case T.PROVIDER:
          // the extra cell while the effect timer runs (set when it is punched), animated for TILE_VISUAL_EFFECT_ANIM
          anim = true;
          if ((effects.get(y * w.width + x) || 0) > now) { v++; if (type !== T.PROVIDER && kind === 4 && div(tick(), 200) % 2) v++; }
          break;
        case T.BOOMBOX:
          if (t.flags & ON) {
            if (id === ID.HEADBANGER) {
              v++;
              const k = tick() % 800;
              if (k < 75) v++; else if (k < 175) v += 2; else if (k < 250) v++;
            } else v += div(tick(), eff) % 2 ? 1 : 2;
          }
          break;
        case T.BOOMBOX2: // PickVisualOnTheFly_BoomBox2 (Vintage Jukebox...): on, it plays its two cells unless it animates itself
          if (t.flags & ON && (st !== S.SINGLE || !(r[R.renderFx] & FX_MULTI_ANIM))) v += div(tick(), eff) % 2 === 0 ? 2 : 1;
          break;
        case T.TRAMPOLINE: case T.BOUNCY: case T.TRAMPOLINE_MOMENTUM:
          // the bounce frame while the tile's effect timer runs (NetAvatar::OnTrampoline sets it)
          anim = true;
          if ((effects.get(y * w.width + x) || 0) > now) v += kind === VE_COLORIZE ? 2 : st === S.HORIZ || st === S.VERT || st === S.DIAGON ? FX : 1;
          break;
        case T.NORMAL_WITH_EXTRA_FRAME:
          if (div(tick(), eff) % 2) v++;
          break;
        case T.CHECKPOINT:
          if (t.flags & ON) v += div(tick(), eff) % 2 ? 1 : 2;
          break;
        case T.SWITCHEROO: case T.CHEST: case T.LAB:
          if (id !== ID.ADV_BARRIER && id !== ID.ADV_IDOL_GATE && id !== ID.ADV_TOMB_GATE) {
            if (t.flags & ON) {
              v += edgeish ? FX : 1;
              if (kind === VE_ANIM) v += div(tick(), eff) % 2;
            }
            break;
          }
          // closed adventure gates fall through and act like an on/off tile
        case T.MAILBOX: case T.DONATION_BOX: case T.TOYBOX: case T.LOBSTER_TRAP: case T.FISHING_BLOCK: case T.ARCHITECT_MACHINE:
          if (t.flags & ON) v++;
          break;
        case T.DICE:
          if (t.extra && t.extra.fruit != null) v += t.extra.fruit;
          break;
        case T.WEATHER_MACHINE: case T.WEATHER_SPECIAL: case T.WEATHER_SPECIAL2: case T.INFINITY_WEATHER_MACHINE: {
          const active = w.weather ? w.weather.current : 0;
          if (id === ID.DOOMSDAY || id === ID.INFINITY_WEATHER) {
            if (t.flags & ON) { v++; if (div(tick(), 300) % 2) v++; }
          } else if (r[R.effectMS] === active || (active === 0 && r[R.effectMS] === 4)) {
            v++; if (div(tick(), 300) % 2) v++;
          }
          break;
        }
        case T.SUNGATE: {
          let lit = 0;
          for (const o of w.tiles) if (o.fg === 974 && o.flags & ON) lit++; // CountObelisks
          if (lit < 7) v += lit;
          else { v += 7; if (div(tick(), eff) % 2) v++; }
          break;
        }
        case T.DEADLY_IF_ON:
          if (id === ID.GORILLA) { if (!(t.flags & ON)) v += 2; v += div(tick(), 400) % 2; }
          else if (t.flags & ON && id !== ID.STEAM_SPIKES) v++;
          break;
        case T.HEART_MONITOR:
          if (t.flags & ON) v += 2;
          if (div(tick(), 500) % 2) v++;
          break;
        case T.VENDING:
          // server protocol > 29 (every world we have): an "on" machine keeps its cell and skips the rest
          return { v: t.flags & ON ? v : v + 1, anim };
        case T.SOLAR:
          break; // growth needs the server's clock
        case T.STEAM_LAVA_IF_ON:
          if (t.flags & ON) v++;
          break;
        case T.FOSSIL:
          if (t.flags & ON) v += 16;
          break;
        case T.FOSSIL_PREP:
          if (t.extra && t.flags & ON) v += 3; // growth unknown in a saved world: taken as 0
          break;
        case T.DNA_MACHINE:
          v += div(tick(), 200) % 4;
          break;
        case T.BLASTER:
          if (id === ID.TRICKSTER && t.flags & ON) v += (div(tick(), 500) % 2) + 1;
          break;
        case T.VALHOWLA:
          if (t.flags & ON) v += 2; else v += div(tick(), eff) % 2;
          break;
        case T.CHEMSYNTH:
          if (t.flags & ON) v += (div(tick(), 200) % 2) + 1;
          break;
        case T.CHEMTANK:
          if (t.flags & ON) v++;
          break;
        case T.OVEN:
          if (t.extra && t.extra.otherData > 0) v++;
          break;
      }
    } else {
      const bg = t.bg;
      if (bg === ID.DARK_CAVE_BG && t.flags & BG_ON) v += 32;
      else if ((bg === ID.SPACE_ASCENDED || bg === ID.SPACE_DESTROYED || bg === ID.MAGIC_STONE_BG || bg === ID.DARK_SNOWY_CAVE_BG) && t.flags & BG_ON) v += 64;
      else if (bg === ID.FIELD_GRASS) v += div(x, 2) % 2;
      if (r[R.randomPos] && t.flags & BG_ON) v += r[R.randomPos];
      if (type === T.BACKGD_SFX_EXTRA_FRAME) {
        if (t.flags & BG_ON) { if (st === S.OUTER) v = r[R.effectMS]; else v++; }
      } else if (type === T.BACK_BOOMBOX) {
        if (t.flags & BG_ON) v += div(tick(), eff) % 2 ? 1 : 2;
      }
    }

    // a provider ready to harvest shows +2 (growth needs the server's clock: taken as not ready)
    if (kind === VE_NEXT_FRAME_IF_ON) {
      if (t.flags & ON) v++;
    } else if ((kind === VE_ANIM || kind === VE_WAVEY_ANIM) && type !== T.SFX_WITH_EXTRA_FRAME && type !== T.LAB) {
      if (st === S.HORIZ || st === S.CLING || st === S.VERT || st === S.HORIZ_CAVE || st === S.CLING2 || st === S.DIAGON) {
        v += (div(tick(), eff) % 2) * FX;
      } else if (st === S.OUTER) {
        return { v: v + (div(tick(), eff) % 2) * FX * 2, anim };
      } else {
        if (type === T.ROBOT && t.extra && t.extra.b > 0) v += 2; // cybot extra: a = m_timer, b = m_otherData
        v += div(tick(), eff) % 2;
      }
    }
    return { v, anim };
  }

  // ---- how a tile is drawn (WorldRenderer::DrawTile, v5.43) ---------------------------------------------------------
  const VE = { WAVEY: 9, WAVEY_ANIM: 10, PULSE: 19, BACKFORE: 26, SPIN: 29, DISCOLOR: 36, TILTY: 40, TILTY_DARK: 41, WOBBLE: 43, SCROLL: 44, LIGHT_PULSE: 45 };
  const FX_GLOW = 4096;
  const sinPulse = (ms, t) => Math.sin(((((Math.floor(t) % ms) + ms) % ms) / ms) * Math.PI * 2);
  // true when the way the tile is drawn changes with the time
  function moves(r) {
    const k = r[R.kind];
    return k === VE.WAVEY || k === VE.WAVEY_ANIM || k === VE.WOBBLE || k === VE.SPIN || k === VE.SCROLL || k === VE.PULSE || k === VE.LIGHT_PULSE || !!(r[R.renderFx] & FX_GLOW);
  }
  // DISCOLOR items take the colour of their seed's overlay (GetItemByID(id + 1)->m_growInfo.m_overlayColor)
  function colour(r, items) {
    if (r[R.kind] !== VE.DISCOLOR) return null;
    const seed = items(r[R.id] + 1);
    return seed ? seed[11] : null;
  }
  // draws one tile: blit(g, src, sx, sy) draws a 32 x 32 cell of src at the tile's top-left on g (tinting done by the
  // caller's src); x, y in tiles; FX = cells per row of the sheet. Returns nothing.
  function draw(g, img, cx, cy, x, y, flip, r, mapIndex, now, cellOf) {
    const k = r[R.kind], eff = r[R.effectMS] || 1, T = 32;
    const px = x * T, py = y * T;
    const src = cellOf(cx, cy); // [canvas or image, sx, sy] for that cell, already tinted
    const blitAt = (dx, dy, sx = 1, sy = 1, angle = 0, alpha = 1, mode) => {
      g.save();
      g.globalAlpha = alpha; if (mode) g.globalCompositeOperation = mode;
      g.translate(px + 16 + dx, py + 16 + dy);
      if (angle) g.rotate((angle * Math.PI) / 180);
      g.scale(sx * (flip ? -1 : 1), sy);
      g.drawImage(src[0], src[1], src[2], T, T, -16, -16, T, T);
      g.restore();
    };
    // RENDER_FX_GLOW: four additive copies around the tile, pulsing over a second
    if (r[R.renderFx] & FX_GLOW) {
      const p = sinPulse(1000, now) * 0.5 + 0.5;
      for (let i = 0; i < 4; i++) {
        const a = (i * 90 * Math.PI) / 180;
        blitAt((Math.cos(a) - Math.sin(a)) * 8 * p + p * 16, (Math.cos(a) + Math.sin(a)) * 8 * p + p * 16, 1 + p, 1 + p, 0, 0.25, "lighter"); // colour 0x80808080
      }
    }
    if (k === VE.WOBBLE) {
      blitAt(0, 0, sinPulse(1000, x * 577 + now + y * 371) * 0.2 + 0.9, sinPulse(800, y * 371 + now + x * 577) * 0.2 + 0.9);
      return;
    }
    if (k === VE.SPIN) {
      let a = ((Math.floor(now) % eff) * 360) / eff;
      if (flip) a = 360 - a;
      blitAt(0, 0, 1, 1, a);
    } else if (k === VE.TILTY || k === VE.TILTY_DARK) {
      const tilt = ((((Math.imul(214013, mapIndex) + 2531011) >>> 16) & 0x7fff) % 10) - 5;
      blitAt(0, 0, 1.07, 1.07, tilt);
    } else if (k === VE.SCROLL) {
      // the cell scrolls up through itself (a negative effect time scrolls the other way), drawn additive
      const sy = eff <= 0 ? 32 - ((Math.floor(now) % -eff) * 32) / -eff : ((Math.floor(now) % eff) * 32) / eff;
      g.save(); g.globalCompositeOperation = "lighter";
      g.beginPath(); g.rect(px, py, T, T); g.clip();
      for (const off of [0, 32]) g.drawImage(src[0], src[1], src[2], T, T, px, py - sy + off, T, T);
      g.restore();
      return;
    } else {
      const wave = k === VE.WAVEY || k === VE.WAVEY_ANIM ? [sinPulse(2700, now) * 2, sinPulse(1700, now) * 2] : [0, 0];
      blitAt(wave[0], wave[1]);
    }
    // PULSE / LIGHTSOURCE_PULSE: the next cell fades in and out over the item's effect time
    if (k === VE.PULSE || k === VE.LIGHT_PULSE) {
      const st = r[R.storage];
      const next = st === S.HORIZ || st === S.VERT || st === S.HORIZ_CAVE ? [cx, cy + 1] : [cx + 1, cy];
      const glow = (sinPulse(eff, y * Math.floor(eff / 13) + now + x * Math.floor(eff / 10)) + 1) * 0.5;
      const n = cellOf(next[0], next[1]);
      g.save(); g.globalAlpha = glow;
      if (flip) { g.translate(px + T, py); g.scale(-1, 1); g.drawImage(n[0], n[1], n[2], T, T, 0, 0, T, T); }
      else g.drawImage(n[0], n[1], n[2], T, T, px, py, T, T);
      g.restore();
    }
  }

  return { pick, moves, colour, draw, effects, isGate };
});
