// The extra cells an item draws because of its type or visual effect, next to the one its Texture X and Y name.
// From the client: blocks WorldRenderer::PickVisualOnTheFly, clothes AvatarRenderer. Of what the client does by item ID, only vehicles and mounts are covered.
const ItemFrames = (() => {
  const CLOTHES = 20, SEED = 19, CONSUMABLE = 8;
  const MULTI_ANIM = 1, OVERLAY = 4, MULTI_ANIM_2 = 32;
  const COLORIZED = [20, 22, 27, 38, 39];
  const JOINED_ROWS = [3, 7, 10]; // horizontal, vertical, diagonal: their next picture is a row below

  // Each entry: [when it shows, (now, ms) => cells to the right, options]
  // on: the block's switch is on; row: joined blocks go a row down instead; alone: visual effects add nothing to it
  const swap = (a, b, time) => (now, ms) => (Math.floor(now / (time || ms)) % 2 ? a : b);
  const loop = (first, count, time) => (now) => first + (Math.floor(now / time) % count);
  const is = (n) => () => n;
  const BOUNCE = [["When bounced on", is(1), { row: true, bounce: true }]];
  const MUSIC = [["Switched on", swap(1, 2), { on: true }]];
  const ON = [["Switched on", is(1), { on: true }]];
  const SWITCH = [["Switched on", is(1), { on: true, row: true }]];
  const FILLED = [["With something inside", is(1), { on: true }]];
  const WEATHER = [["While its weather is on", swap(2, 1, 300)]];
  const TYPES = {
    3: [["Yours", is(3)], ["You have access", is(1)], ["Someone else's", is(2)]],
    7: BOUNCE, 24: BOUNCE, 108: BOUNCE,
    11: [["When punched", is(1), { punched: true }]],
    12: MUSIC, 23: MUSIC, 122: MUSIC,
    21: [["Always", swap(1, 0), { base: true }]],
    22: [["When punched", is(1), { on: true }]],
    27: [["Active checkpoint", swap(1, 2), { on: true }]],
    28: [["While its note plays", is(1)]],
    31: SWITCH, 32: SWITCH, 39: SWITCH,
    33: FILLED, 47: FILLED, 48: ON, 75: FILLED, 110: ON, 119: ON,
    36: [["Its six sides", loop(0, 6, 400)]],
    38: [["When punched", is(1)], ["Ready to harvest", is(2), { alone: true }]],
    41: WEATHER, 81: WEATHER, 89: WEATHER, 134: WEATHER,
    43: [["1 to 6 obelisks lit", loop(1, 6, 500)], ["All 7 lit", swap(8, 7)]],
    45: ON,
    46: [["Switched off", swap(1, 0, 500), { base: true }], ["Switched on", swap(3, 2, 500), { on: true }]],
    62: [["Switched off", is(1), { alone: true }]],
    65: [["Charged", is(1)]],
    70: ON,
    82: [["While working", is(1)]],
    90: [["Switched on", is(16), { on: true }]],
    91: [["While working", swap(1, 2, 500), { on: true }], ["Finished", is(3), { on: true }]],
    92: [["Always", loop(0, 4, 200), { base: true }]],
    93: [["While firing", loop(1, 2, 500)]],
    94: [["Switched off", swap(1, 0), { base: true }], ["Switched on", is(2), { on: true }]],
    95: [["Switched on", loop(1, 2, 200), { on: true }]],
    96: [["Switched on", is(1), { on: true }], ["Holding its target chemical", is(2)]],
    98: [["While cooking", is(1)]],
    145: [["Between two blocks", is(1)]],
  };
  const PASSED = [3, 6, 11, 13]; // collisions of entrances

  function listed(text) {
    return [...String(text || "").matchAll(/(\d+),(\d+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  }

  // [{ when, at(now) }]: at gives { right, down } from the item's own cell, or { x, y } for a cell named in a frame list
  function states(item) {
    const n = (key) => Number(item[key]) || 0;
    const type = n("action_type"), effect = n("item_kind"), flags = n("val2");
    if (type === SEED) return [];
    const out = type === CLOTHES ? worn(n("clothing_type"), effect, n("audio_volume"), item.str_version_16 ? 0 : n("item_id")) : placed(type, effect, n("spread_type"), n("audio_volume"), n("collision_type"), flags);
    return out.map((s) => ({ ...s, cells: collect(s.at, n("audio_volume")) }));
  }

  function placed(type, effect, storage, time, collision, flags) {
    const ms = Math.max(1, time), out = [];
    if (type === CONSUMABLE) return out;
    const add = (when, at, extra) => out.push({ when, at, ...extra });
    // the visual effect moves whatever the type picked
    const animated = (effect === 4 || effect === 10) && type !== 11 && type !== 39;
    const effectAt = (now, on) => {
      if (effect === 42) return { right: on ? 1 : 0, down: 0 };
      if (!animated || !(Math.floor(now / ms) % 2)) return { right: 0, down: 0 };
      if (storage === 5) return { right: 0, down: 2 };
      return [3, 4, 7, 8, 9, 10].includes(storage) ? { right: 0, down: 1 } : { right: 1, down: 0 };
    };
    let entries = TYPES[type] || [];
    if (type === 22 && storage === 5) entries = [];
    if (type === 122 && storage === 1 && flags & MULTI_ANIM) entries = [];
    if (PASSED.includes(collision)) entries = [...entries, ["When someone passes", is(1)]];
    if (effect === 42 && !entries.some((e) => e[2]?.on)) entries = [...entries, ["Switched on", is(0), { on: true }]];
    if (animated && !entries.some((e) => e[2]?.base)) add(entries.length ? "Otherwise" : "Always", (now) => effectAt(now, false));
    for (const [when, pick, options = {}] of entries) {
      add(when, (now) => {
        let right = pick(now, ms), down = 0;
        if (options.bounce && effect === 20) right = 2;
        else if (options.row && JOINED_ROWS.includes(storage)) { right = 0; down = 1; }
        if (options.punched && effect === 4) right += Math.floor(now / 200) % 2;
        // chests and switches add the animation once more themselves
        if (options.row && !options.bounce && effect === 4) right += Math.floor(now / ms) % 2;
        if (options.alone) return { right, down };
        const more = effectAt(now, options.on);
        return { right: right + more.right, down: down + more.down };
      });
    }
    if (effect === 20) add("Second layer, in the seed's overlay color", () => ({ right: 1, down: 0 }));
    if (effect === 19 || effect === 45) add("Glow that fades in and out on top", () => ([3, 7, 8].includes(storage) ? { right: 0, down: 1 } : { right: 1, down: 0 }));
    return out;
  }

  const SHOES = 3, FACE = 4, HAND = 5, BACK = 6, HAIR = 7, CHEST = 8;
  // Vehicles and mounts that show their next picture while a foot is lifted. The client has them as lists of IDs (IsACar, IsAHorse,
  // IsBicycle), so a new item can't join in. Left out: those it skips, and those drawn by code of their own.
  const VEHICLES = new Set([760, 766, 898, 1272, 1274, 1830, 1950, 1966, 2220, 2230, 2974, 3068, 4152, 4168, 4262, 4628, 4948, 5022, 5212, 6112, 6982, 7296, 7298, 7384,
    8952, 8956, 8958, 9056, 9426, 9434, 9442, 9650]);
  const MOUNTS = new Set([592, 1018, 1176, 1178, 1320, 1978, 2214, 2402, 2868, 2984, 3118, 3250, 4112, 4113, 4114, 4115, 4116, 4117, 4118, 4662, 4998, 5012, 5018, 5210,
    6038, 6040, 6194, 6196, 7146, 7348, 7562, 7640, 7642, 7906, 7976, 8054, 8314, 8356, 8368, 8608, 9208, 9360]);
  const FIRE_NADO = 2216;

  function worn(slot, effect, time, id) {
    const out = [];
    const animated = effect === 4 || effect === 7 || (effect === 16 && slot === HAIR) || (effect === 24 && (slot === FACE || slot === CHEST));
    const ms = slot === HAND && effect === 4 && time ? time : 200; // only hand items go by Animation (ms)
    const step = effect === 22 && slot === BACK ? 2 : animated ? 1 : 0;
    const right = (now) => (Math.floor(now / ms) % 2) * step;
    if (step) out.push({ when: "While worn", at: (now) => ({ right: right(now), down: 0 }) });
    if (slot === SHOES) {
      // a step takes about 100 ms at full speed, and mounts step half as fast
      const step = VEHICLES.has(id) ? 100 : MOUNTS.has(id) ? 200 : 0;
      if (step) out.push({ when: "While walking (tied to this item's ID)", at: (now) => ({ right: right(now) + (Math.floor(now / step) % 2), down: 0 }) });
      if (id === FIRE_NADO) out.push({ when: "While worn (tied to this item's ID)", at: (now) => ({ right: Math.floor(now / 150) % 2, down: 0 }) });
    }
    if (COLORIZED.includes(effect)) out.push({ when: "Second layer, in the seed's overlay color", at: (now) => ({ right: right(now) + 1, down: 0 }) });
    if (effect === 11 && slot === CHEST) out.push({ when: "Its back side", at: () => ({ right: 1, down: 0 }) });
    // the cell right of a winged shoe holds two pictures of the wing, one above the other
    if (effect === 31 && slot === SHOES) out.push({ when: "The wings: upper half, then lower half", half: true, at: (now) => ({ right: 1, down: 0, half: Math.floor(now / 70) % 2 }) });
    return out;
  }

  // every cell a state goes through
  function collect(at, time) {
    const seen = new Map(), step = Math.max(1, Math.min(100, (time || 200) / 2));
    for (let i = 0, now = 0; i < 600; i++, now += step) {
      const c = at(now);
      seen.set(`${c.right},${c.down}`, [c.right, c.down]);
    }
    return [...seen.values()].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  }

  // cells of the frame lists that are switched on by their flag and drawn from the item's own texture
  function lists(item) {
    const flags = Number(item.val2), type = Number(item.action_type);
    if (flags & OVERLAY || type === SEED) return [];
    return [...(flags & MULTI_ANIM ? listed(item.extra_options) : []), ...(flags & MULTI_ANIM_2 ? listed(item.extra_options2) : [])];
  }

  // the client counts cells left to right, so going past the edge of the sheet continues on the next row
  const cell = (x, y, [right, down], columns) => [(x + right) % columns, y + down + Math.floor((x + right) / columns)];

  return { states, lists, cell };
})();
