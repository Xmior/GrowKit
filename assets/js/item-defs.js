// New items, their seeds, and item_definitions.txt: the text file the original server turned into items.dat.
// Defaults, seed rules, rarity and grow time follow the 2017 server's ItemInfoManager. Items have items-codec.js's shape.
const ItemDefs = (() => {
  const VERSIONS = { min: 1, max: 27 };
  const SEED = 19, CLOTHES = 20;
  const zeros = (n) => Array(n).fill("00").join(" ");
  const pos80Size = (v) => (v >= 10 ? 80 : v >= 9 ? 72 : v >= 8 ? 8 : 0);

  // The fields each version added, with their empty values
  function versionFields(v) {
    return {
      ...(v >= 4 && { pet_name: "", pet_prefix: "", pet_suffix: "" }), ...(v >= 5 && { pet_ability: "" }),
      ...(v >= 7 && { val2: 0, is_rayman: 0, extra_options: "" }), ...(v >= 8 && { texture2: "", extra_options2: "" }),
      data_position_80: zeros(pos80Size(v)).trim(),
      ...(v >= 11 && { punch_options: "" }), ...(v >= 12 && { data_version_12: "00 00 00 00 09 09 09 09 09 09 09 09 09" }), ...(v >= 13 && { int_version_13: 0 }),
      ...(v >= 14 && { int_version_14: 0 }), ...(v >= 15 && { data_version_15: zeros(25), str_version_15: "" }), ...(v >= 16 && { str_version_16: "" }),
      ...(v >= 17 && { int_version_17: 0 }), ...(v >= 18 && { int_version_18: 0 }), ...(v >= 19 && { int_version_19: zeros(9) }),
      ...(v >= 20 && { int_version_21: 0 }), ...(v >= 22 && { str_version_22: "No info." }), ...(v >= 23 && { ingredient1: 0, ingredient2: 0 }),
      ...(v >= 24 && { int_version_24: 0 }), ...(v >= 25 && { str_version_25: "", int_version_25: 0 }), ...(v >= 26 && { int_version_26: 0 }),
      ...(v >= 27 && { str_version_27: "" }),
    };
  }

  const white = () => ({ a: 255, r: 255, g: 255, b: 255 });
  function blank(id, version) {
    return {
      item_id: id, editable_type: 0, item_category: 0, action_type: 17, hit_sound_type: 0, name: "", texture: "", texture_hash: 0,
      item_kind: 0, val1: -1, texture_x: 0, texture_y: 0, spread_type: 1, is_stripey_wallpaper: 0, collision_type: 1, break_hits: 4,
      drop_chance: 8, clothing_type: 0, rarity: 1, max_amount: 200, extra_file: "", extra_file_hash: 0, audio_volume: 400,
      seed_base: 0, seed_overlay: 0, tree_base: 0, tree_leaves: 0, seed_color: white(), seed_overlay_color: white(), grow_time: 0,
      ...versionFields(version),
    };
  }

  // Flags every item of a type has, whether set_flags names them or not
  const EDITABLE_TYPES = new Set([2, 3, 9, 10, 12, 26, 31, 36, 43, 52, 101]); // doors, locks, gateways, signs...
  function typeFlags(item) {
    const type = Number(item.action_type);
    if (EDITABLE_TYPES.has(type)) item.editable_type |= 0x02;
    if (type === 3) { item.editable_type |= 0x0c; item.item_category |= 0x02; } // locks: Seedless, Permanent, Auto Pickup
    if (type === CLOTHES) item.editable_type |= 0x04; // clothes: Seedless
    return item;
  }

  const growTime = (rarity) => (rarity === 999 ? 3600 : (rarity * rarity + 30) * rarity);
  // A seed nobody gave colours gets bright ones from its ID, always the same
  function brightColor(n) {
    const h = (n * 137.508) % 360, f = (k) => { const t = (k + h / 60) % 6; return Math.round(255 * (1 - 0.8 * Math.max(0, Math.min(t, 4 - t, 1)))); };
    return { a: 255, r: f(5), g: f(3), b: f(1) };
  }
  const SEED_NAMES = { 611: "Magic Egg", 2035: "Starseed", 2037: "Galactic Starseed", 4455: "Mutated Seed" };
  function seedOf(item, version) {
    const id = item.item_id + 1, n = id >> 1;
    return {
      ...structuredClone(item), ...versionFields(version), item_id: id, action_type: SEED, name: SEED_NAMES[id] || `${item.name} Seed`,
      editable_type: Number(item.editable_type) & 0x04, item_category: Number(item.item_category) & 0x4d, // Seedless; Beta, Mod, Random Grow, Holiday
      item_kind: 0, val1: -1, collision_type: 0, break_hits: 20, drop_chance: 2, extra_file: "", extra_file_hash: 0, audio_volume: 400,
      seed_base: n & 15, seed_overlay: (n * 2) & 15, tree_base: n & 7, tree_leaves: (n * 2) & 7,
      seed_color: brightColor(id), seed_overlay_color: brightColor(id + 1000), grow_time: growTime(Number(item.rarity)),
    };
  }

  function nullItem(id, version) {
    return { ...blank(id, version), name: `null_item${id}`, texture: "tiles_page1.rttex", spread_type: 2, editable_type: 20, item_category: 5, break_hits: "1r", drop_chance: 2 };
  }

  // ---- item_definitions.txt ----
  const squash = (s) => String(s).toUpperCase().replace(/[^A-Z0-9]/g, "");
  const table = (names, extra = {}) => {
    const map = {};
    for (const [value, label] of Object.entries(names)) map[squash(label)] = Number(value);
    return Object.assign(map, extra);
  };
  const TYPES = table(ACTION_TYPES, { DIRT: 17, ROCK: 17, WOOD: 17, GLASS: 17 });
  const MATERIALS = table(ENUMS.hit_sound_type, { ROCKS: 2, DIRT: 0 });
  const EFFECTS = table(ENUMS.item_kind, { ANIM: 4, GLOWTINT1: 3, PETANIM: 7, WAVEYANIM: 10, ANIMMASK: 16, COLORIZEANIM: 22, HIGHFACEANIM: 24, BACKFORE: 26, SKINTINT: 14, VERYLOWHAIR: 47 });
  const STORAGES = { SINGLEFRAMEALONE: 0, SINGLEFRAME: 1, SINGLEFRAMEINTILESHEET: 1, SMARTEDGE: 2, SMARTEDGEHORIZ: 3, SMARTCLING: 4, SMARTOUTER: 5, RANDOM: 6, SMARTEDGEVERT: 7, SMARTEDGEHORIZCAVE: 8, SMARTCLING2: 9, SMARTEDGEDIAGON: 10 };
  const COLLISIONS = table(ENUMS.collision_type);
  const BODY = table(ENUMS.clothing_type, { FACEITEM: 4, CHESTITEM: 8 });
  const FLAG_BITS = {
    ...Object.fromEntries(FLAGS.editable_type.map((n, bit) => [squash(n), bit])),
    ...Object.fromEntries(FLAGS.item_category.map((n, bit) => [squash(n), 8 + bit])), RANDGROW: 11,
  };
  const FX_BITS = Object.fromEntries([...FLAGS.val2, ...FLAGS.is_rayman].map((n, bit) => [squash(n).replace(/LAYER(\d)$/, "LAYER$1"), bit]));
  // Commands about what the server does with an item; items.dat has no place for them
  const SERVER_ONLY = new Set(["goodie", "force_rarity", "item_effect", "set_lock_power", "effect_flag", "set_color", "quit_processing_items_now", "set_element"]);

  // [first item, IDs] of the sets that grow at random from one recipe, from the server's GetBaseItem
  const RANDOM_SETS = [[582, 10], [616, 4], [626, 24], [742, 8], [802, 12], [4308, 12], [1258, 14], [2074, 120], [2194, 10], [2292, 10], [2308, 10], [2320, 10], [2332, 10],
    [2648, 12], [2660, 12], [2684, 12], [2672, 12], [2814, 20], [2834, 20], [3500, 12], [3478, 16], [4784, 8]];

  // text: the file's bytes as Latin-1, one character a byte, like every other string here
  // asWritten: for reading an old file, not making items.dat: odd IDs may be items (tile_definitions.txt), gaps stay out of `defined`
  function parse(text, version, asWritten = false) {
    const items = [], warnings = [], recipes = new Map(), forced = new Map(), bloom = new Map(), ignored = new Set(), defined = new Set();
    let last = null, stopped = false;
    const warn = (line, message) => warnings.push({ line, message });
    const pick = (map, word, prefix, line, what, fallback) => {
      const key = squash(String(word).replace(prefix, ""));
      if (key in map) return map[key];
      warn(line, `${what} "${word}" isn't known; used ${fallback}`);
      return fallback;
    };
    const num = (s, fallback = 0) => (Number.isFinite(parseFloat(s)) ? parseFloat(s) : fallback);
    const add = (item) => {
      while (items.length < item.item_id) { const n = nullItem(items.length, version); items.push(n, seedOf(n, version)); }
      typeFlags(item);
      defined.add(item.item_id);
      items[item.item_id] = item;
      items[item.item_id + 1] = seedOf(item, version);
      last = item;
    };
    // The seed is rewritten after its item's flags are read, keeping what setup_seed gave it
    const reseed = (item) => {
      const old = items[item.item_id + 1], fresh = seedOf(item, version);
      items[item.item_id + 1] = { ...fresh, seed_color: old.seed_color, seed_overlay_color: old.seed_overlay_color };
    };
    const newId = (word, line) => {
      const id = parseInt(word, 10);
      if (!Number.isInteger(id) || id < 0 || id > 65534) { warn(line, `"${word}" isn't an item ID; line skipped`); return -1; }
      if (id % 2 && !asWritten) { warn(line, `Item ${id} skipped: odd IDs belong to seeds`); return -1; }
      if (asWritten ? defined.has(id) : id < items.length) warn(line, `Item ${id} is defined twice; the later one is used`);
      return id;
    };
    // Written as r,g,b,a; 0,0,0,0 leaves the seed the colour made from its ID
    const color = (s, own) => { const [r = 0, g = 0, b = 0, a = 255] = String(s).split(",").map((n) => Number(n) & 255); return r || g || b || a ? { a, r, g, b } : asWritten ? undefined : own; };

    text.split(/\r?\n/).forEach((raw, index) => {
      const line = index + 1, row = raw.trim();
      if (stopped || !row || row.startsWith("//")) return;
      const p = row.split("|"), command = p[0].trim().toLowerCase();
      if (command === "add_item" || command === "add_tile") {
        const id = newId(p[1], line); if (id < 0) return;
        // The 2012 add_tile has no type of its own: its material doubles as one
        const old = command === "add_tile", o = old ? 0 : 1;
        if (p.length < (asWritten ? 12 : 14) + o) return warn(line, `Item ${id} has too few columns; line skipped`);
        const material = old ? squash(p[3].replace(/^TILE_MATERIAL_/, "")) : "";
        add({
          ...blank(id, version), name: p[2],
          action_type: old ? TYPES[material] ?? 17 : pick(TYPES, p[3], /^TYPE_/, line, "Type", 17),
          hit_sound_type: old ? MATERIALS[material] ?? 0 : pick(MATERIALS, p[4], /^MATERIAL_/, line, "Material", 0),
          item_kind: pick(EFFECTS, p[4 + o], /^(TILE_)?VISUAL_EFFECT_/, line, "Visual effect", 0),
          spread_type: pick(STORAGES, p[5 + o], /^(TILE_)?STORAGE_/, line, "Storage", 1),
          texture_x: num(p[6 + o]) & 255, texture_y: num(p[7 + o]) & 255, texture: p[8 + o], texture_hash: num(p[9 + o]) | 0,
          is_stripey_wallpaper: num(p[10 + o]) & 255, collision_type: pick(COLLISIONS, p[11 + o], /^TILE_COLLISION_/, line, "Collision", 0),
          break_hits: num(p[12 + o], 4), drop_chance: num(p[13 + o], 8),
        });
      } else if (command === "add_clothes") {
        const id = newId(p[1], line); if (id < 0) return;
        const o = /^(TYPE_|TILE_MATERIAL_)/.test(p[3]) ? 1 : 0; // some old files leave the type out
        if (p.length < 10 + o) return warn(line, `Item ${id} has too few columns; line skipped`);
        add({
          ...blank(id, version), name: p[2], action_type: o ? pick(TYPES, p[3], /^(TYPE_|TILE_MATERIAL_)/, line, "Type", CLOTHES) : CLOTHES,
          item_kind: pick(EFFECTS, p[3 + o], /^(TILE_)?VISUAL_EFFECT_/, line, "Visual effect", 0),
          spread_type: pick(STORAGES, p[4 + o], /^(TILE_)?STORAGE_/, line, "Storage", 1),
          texture_x: num(p[5 + o]) & 255, texture_y: num(p[6 + o]) & 255, texture: p[7 + o], texture_hash: num(p[8 + o]) | 0,
          clothing_type: pick(BODY, p[9 + o], /^$/, line, "Body part", 0), hit_sound_type: num(p[10 + o], 1) & 255, break_hits: 0, drop_chance: 0,
        });
      } else if (command === "null_items") {
        for (let id = num(p[1]); id <= num(p[2]); id += 2) add(nullItem(id, version));
      } else if (command === "quit_processing_items_now") {
        stopped = true;
        warn(line, "The file says to stop reading here");
      } else if (!last) {
        warn(line, `"${command}" comes before any item; line skipped`);
      } else if (command === "desc") {
        if (version >= 22) last.str_version_22 = p[1] || "";
        else ignored.add("desc");
      } else if (command === "set_flags") {
        let bits = Number(last.editable_type) | (Number(last.item_category) << 8);
        for (const word of p.slice(1).map((w) => w.trim()).filter(Boolean)) {
          if (squash(word) in FLAG_BITS) bits |= 1 << FLAG_BITS[squash(word)];
          else if (word === "SERVER_ALTMODE") ignored.add(word);
          else warn(line, `Flag "${word}" isn't known; skipped`);
        }
        last.editable_type = bits & 255;
        last.item_category = (bits >> 8) & 255;
        reseed(last);
      } else if (command === "setup_seed") {
        const id = parseInt(p[1], 10), seed = items[id];
        if (id !== last.item_id + 1) return warn(line, `setup_seed names ${p[1]}, but the item above it is ${last.item_id}; line skipped`);
        defined.add(id);
        const value = (key) => { const i = p.indexOf(key); return i > 0 ? p[i + 1] : undefined; };
        if (value("bg_color")) seed.seed_color = color(value("bg_color"), seed.seed_color);
        if (value("fg_color")) seed.seed_overlay_color = color(value("fg_color"), seed.seed_overlay_color);
        const parents = [num(value("seed1")), num(value("seed2"))];
        recipes.set(last.item_id, parents);
        if (version >= 23) [seed.ingredient1, seed.ingredient2] = parents;
        bloom.set(last.item_id, num(value("seconds_to_bloom")));
      } else if (command === "force_rarity") {
        forced.set(last.item_id, num(p[1], 1));
      } else if (command === "set_extra_string") {
        const target = items[parseInt(p[1], 10)] || last; // it names its item, which needn't be the one above
        target.extra_file = p[2] || "";
        const i = p.indexOf("anim_ms"); if (i > 0) target.audio_volume = num(p[i + 1], 400);
      } else if (command === "setup_provider") {
        last.extra_file = p[1] || ""; last.audio_volume = num(p[2], 400);
        last.grow_time = num(p[6]) * 60; // minutes until it can be collected again
      } else if (command === "set_cook") {
        last.val1 = num(p[1], -1);
      } else if (command === "set_max_can_hold") {
        const target = items[parseInt(p[1], 10)]; if (target) target.max_amount = num(p[2]) & 255;
      } else if (command === "pet_name") {
        if (version >= 4) [last.pet_name, last.pet_prefix, last.pet_suffix] = [p[1] || "", p[2] || "", p[3] || ""];
        if (version >= 5) last.pet_ability = p[4] || "";
        if (version < 4) ignored.add("pet_name");
      } else if (command === "set_fx_flags") {
        if (version < 7) return void ignored.add("set_fx_flags");
        readFx(last, p.slice(1).filter(Boolean), version, (m) => warn(line, m));
      } else if (SERVER_ONLY.has(command)) {
        ignored.add(command);
      } else warn(line, `"${command}" isn't a command this tool knows; line skipped`);
    });

    // Rarity: what force_rarity says, else both parents added up (a seed counts as its item), 1 without a recipe, 999 at most
    const seen = new Set();
    const rarityOf = (id) => {
      id &= ~1;
      if (!forced.has(id) && Number(items[id]?.item_category) & 0x08) { // Random Grow: a set counts as its first item
        const set = RANDOM_SETS.find(([first, size]) => id >= first && id < first + size);
        if (set) id = set[0];
      }
      if (forced.has(id)) return forced.get(id);
      const parents = recipes.get(id);
      if (!parents || !parents[0]) return 1;
      if (seen.has(id)) { warn(0, `The recipe of item ${id} leads back to itself; its rarity is a guess`); return 1; }
      seen.add(id);
      const value = Math.min(999, rarityOf(parents[0]) + rarityOf(parents[1]));
      seen.delete(id);
      forced.set(id, value);
      return value;
    };
    if (items.length % 2) items.push(nullItem(items.length, version)); // only when odd IDs are items
    for (let id = 0; id < items.length; id += 2) {
      const rarity = rarityOf(id);
      items[id].rarity = items[id + 1].rarity = rarity;
      items[id + 1].grow_time = bloom.get(id) || growTime(rarity);
    }
    return { data: { version, item_count: items.length, items }, warnings, ignored: [...ignored], defined };
  }

  // An old text file as the archive shows it: only the items it lists, without the fields it says nothing about
  function parseArchived(text) {
    const has = (command) => new RegExp(`^\\s*${command}\\|`, "m").test(text);
    const { data, warnings, defined } = parse(text, 23, true);
    const columns = text.match(/^add_(?:item|tile)\|.*$/m)?.[0].split("|").length ?? 0;
    const drop = ["max_amount"];
    if (columns < 15) drop.push("break_hits", "drop_chance"); // tile_definitions.txt has no HP
    if (!has("set_flags")) drop.push("editable_type", "item_category");
    // Without rarities the seeds' looks and grow times would be today's rules, not the file's
    if (!has("force_rarity")) drop.push("rarity", "grow_time", "seed_base", "seed_overlay", "tree_base", "tree_leaves", "ingredient1", "ingredient2");
    const items = data.items.filter((item) => defined.has(item.item_id));
    for (const item of items) {
      for (const key of drop) delete item[key];
      if (!has("desc") || item.str_version_22 === "No info.") delete item.str_version_22;
    }
    return { data: { version: "text", item_count: items.length, items }, warnings };
  }

  const hex = (n) => (Number(n) & 255).toString(16).toUpperCase().padStart(2, "0");
  function readFx(item, words, version, warn) {
    let bits = Number(item.val2) | (Number(item.is_rayman) << 16), list = null;
    const lists = { 1: [], 2: [] };
    for (let i = 0; i < words.length; i++) {
      const w = squash(words[i]);
      const edge = w.match(/^MULTIANIM(2?)(START|END)$/);
      if (edge) { list = edge[2] === "START" ? lists[edge[1] || 1] : null; if (list) bits |= 1 << FX_BITS[`MULTIANIM${edge[1]}`]; }
      else if (/^\d+,\d+$/.test(words[i])) { if (list) list.push(words[i]); }
      else if (w === "DUALLAYER") {
        bits |= 1 << FX_BITS.DUALLAYER;
        // the second layer's cell: two u32 at the start of the 80-byte block
        const cell = /^(\d+),(\d+)$/.exec(words[i + 1] || "");
        if (cell) {
          i++;
          const bytes = item.data_position_80.split(" ");
          if (bytes.length >= 8) { bytes[0] = hex(cell[1]); bytes[4] = hex(cell[2]); item.data_position_80 = bytes.join(" "); }
        }
      } else if (/\.rttex$/i.test(words[i])) { if (version >= 8) item.texture2 = words[i]; }
      else if (w in FX_BITS) bits |= 1 << FX_BITS[w];
      else warn(`Render flag "${words[i]}" isn't known; skipped`);
    }
    if (lists[1].length) item.extra_options = lists[1].map((c) => c + "|").join("");
    if (lists[2].length && version >= 8) item.extra_options2 = lists[2].map((c) => c + "|").join("");
    item.val2 = bits & 0xffff;
    item.is_rayman = bits >>> 16;
  }

  // The same items for another version: fields it lacks are left out by the encoder, new ones start empty
  function convert(data, version) {
    const fresh = versionFields(version);
    const items = data.items.map((item) => {
      const out = { ...fresh };
      for (const key in item) if (item[key] !== undefined) out[key] = item[key];
      const bytes = String(item.data_position_80 || "").split(" ").filter(Boolean), size = pos80Size(version);
      out.data_position_80 = [...bytes, ...Array(size).fill("00")].slice(0, size).join(" ");
      return out;
    });
    return { version, item_count: items.length, items };
  }

  return { VERSIONS, convert, SEED, CLOTHES, blank, seedOf, typeFlags, nullItem, parse, parseArchived, growTime, versionFields };
})();
