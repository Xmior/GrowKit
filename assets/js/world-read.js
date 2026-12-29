// Reads a Growtopia world in the game server's own world format (.map: the same bytes the server keeps for a world and
// sends in tank packet SEND_MAP_DATA, from the version field on; old .gtworld files are the same bytes), the way the
// 5.61 client's world loader does: world header, tile map, dropped objects, weather. See tools/WORLD-FORMATS.md.
// Works in the browser (window.WorldRead) and in Node (require).
//
//   WorldRead.parse(bytes, items)  -> { version, flags, name, width, height, tiles: [{fg, bg, parent, flags, lockIndex,
//                                       extra, raw}], objects: [...], weather: {...}, problems: [...] }
//   WorldRead.write(world)         -> Uint8Array in the same format. Tiles keep their bytes (raw) unless you delete
//                                     raw; a tile without raw is written from fg/bg/parent/flags/lockIndex/extra.
// items: the rows of assets/data/items.json (index = item id), used for the per-item parts of the format.
(function (root) {
  "use strict";

  class Reader {
    constructor(buf) { this.b = buf; this.v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength); this.p = 0; }
    left() { return this.b.length - this.p; }
    need(n) { if (this.p + n > this.b.length) throw new Error(`data ends early at ${this.p} (wanted ${n})`); }
    u8() { this.need(1); return this.b[this.p++]; }
    u16() { this.need(2); const x = this.v.getUint16(this.p, true); this.p += 2; return x; }
    i16() { this.need(2); const x = this.v.getInt16(this.p, true); this.p += 2; return x; }
    u32() { this.need(4); const x = this.v.getUint32(this.p, true); this.p += 4; return x; }
    i32() { this.need(4); const x = this.v.getInt32(this.p, true); this.p += 4; return x; }
    f32() { this.need(4); const x = this.v.getFloat32(this.p, true); this.p += 4; return x; }
    bytes(n) { this.need(n); const x = this.b.subarray(this.p, this.p + n); this.p += n; return x; }
    str() { const n = this.u16(); let s = ""; for (const c of this.bytes(n)) s += String.fromCharCode(c); return s; }
    skip(n) { this.need(n); this.p += n; }
  }

  // Tile extra data, by type byte. Each returns a plain object; unknown layouts throw so the problem is visible.
  const EXTRA = {
    1: (r) => ({ kind: "door", label: r.str(), locked: r.u8() }),
    2: (r) => ({ kind: "sign", text: r.str(), end: r.i32() }),
    3: (r, t) => {
      const e = { kind: "lock", settings: r.u8(), owner: r.u32() };
      const n = r.u32();
      e.access = []; for (let i = 0; i < n; i++) e.access.push(r.i32());
      // a negative entry in the access list is the world's music tempo (BPM)
      const bpm = e.access.find((x) => x < 0);
      if (bpm !== undefined) e.bpm = -bpm;
      e.minLevel = r.u8(); e.rest = Array.from(r.bytes(7));
      return e;
    },
    4: (r) => ({ kind: "seed", age: r.u32(), fruit: r.u8() }),
    6: (r) => ({ kind: "mailbox", a: r.str(), b: r.str(), c: r.str(), d: r.u8() }),
    7: (r) => ({ kind: "bulletin", a: r.str(), b: r.str(), c: r.str(), d: r.u8() }),
    8: (r) => ({ kind: "dice", value: r.u8() }),
    9: (r, t) => { const e = { kind: "provider", age: r.u32() }; if (t.fg === 10656) e.extra = r.u32(); return e; },
    10: (r) => ({ kind: "achievement", owner: r.u32(), achievement: r.u8() }),
    11: (r) => ({ kind: "heart-monitor", user: r.u32(), name: r.str() }),
    12: (r) => ({ kind: "donation", a: r.str(), b: r.str(), c: r.str(), d: r.u8() }),
    14: (r) => {
      const e = { kind: "mannequin", label: r.str(), a: r.u8(), b: r.u16(), c: r.u16() };
      e.clothes = []; for (let i = 0; i < 9; i++) e.clothes.push(r.u16());
      return e;
    },
    15: (r) => ({ kind: "bunny-egg", eggs: r.u32() }),
    16: (r) => ({ kind: "team", team: r.u8() }),
    17: () => ({ kind: "game-generator" }),
    18: (r) => ({ kind: "xenonite", a: r.u8(), b: r.u32() }),
    19: (r) => { const e = { kind: "phone-booth", clothes: [] }; for (let i = 0; i < 9; i++) e.clothes.push(r.u16()); return e; },
    20: (r) => ({ kind: "crystal", text: r.str() }),
    21: (r) => ({ kind: "crime", text: r.str(), a: r.u32(), b: r.u8() }),
    23: (r) => ({ kind: "display", item: r.u32() }),
    24: (r) => ({ kind: "vending", item: r.u32(), price: r.i32() }),
    25: (r) => {
      const e = { kind: "fish-tank", flags: r.u8(), fish: [] };
      const n = r.u32() / 2;
      for (let i = 0; i < n; i++) e.fish.push([r.u32(), r.u32()]);
      return e;
    },
    26: (r) => ({ kind: "solar", a: r.u8(), b: r.u32() }),
    27: (r) => ({ kind: "forge", temperature: r.u32() }),
    28: (r) => ({ kind: "giving-tree", a: r.u16(), b: r.u32() }),
    30: (r) => ({ kind: "steam-organ", instrument: r.u8(), note: r.u32() }),
    31: (r) => ({ kind: "silkworm", a: r.u8(), name: r.str(), age: r.u32(), b: r.u32(), c: r.u32(), sick: r.u8(), color: [r.u32(), r.u32(), r.u32(), r.u32()] }),
    32: (r) => { const n = r.u32(); const e = { kind: "sewing", items: [] }; for (let i = 0; i < n; i++) e.items.push(r.u32()); return e; },
    33: (r, t) => (t.fg === 3394 ? { kind: "flag", country: r.str() } : { kind: "flag" }),  // only the Country Flag carries text
    34: () => ({ kind: "lobster-trap" }),
    35: (r) => ({ kind: "easel", item: r.u32(), label: r.str() }),
    36: (r) => { const e = { kind: "pet-cage", name: r.str(), pets: [] }; for (let i = 0; i < 3; i++) e.pets.push(r.u32()); return e; },
    37: (r) => { const e = { kind: "pet-trainer", name: r.str(), pets: [] }; const n = r.u32(); for (let i = 0; i < n; i++) e.pets.push(r.u32()); e.b = r.u32(); return e; },  // b: found from AUCTION6
    38: (r) => ({ kind: "steam-engine", temperature: r.u32() }),
    39: (r) => ({ kind: "lock-bot", time: r.u32() }),
    40: (r) => ({ kind: "weather-machine", settings: r.u32() }),
    41: (r) => ({ kind: "spirit-storage", ghosts: r.u32() }),
    42: (r) => ({ kind: "data-bedrock", data: Array.from(r.bytes(21)) }),
    43: (r) => ({ kind: "shelf", items: [r.u32(), r.u32(), r.u32(), r.u32()] }),
    44: (r) => { const e = { kind: "vip-entrance", a: r.u8(), owner: r.u32(), access: [] }; const n = r.u32(); for (let i = 0; i < n; i++) e.access.push(r.u32()); return e; },
    45: () => ({ kind: "challenge-timer" }),
    47: (r) => ({ kind: "fish-mount", label: r.str(), item: r.u32(), lb: r.u8() }),
    49: (r) => ({ kind: "weather-49", a: r.u32(), b: r.u32(), c: r.u8() }),
    50: (r) => ({ kind: "fossil-prep", a: r.u32() }),
    51: () => ({ kind: "dna-extractor" }),
    52: () => ({ kind: "howler" }),
    53: (r) => ({ kind: "chemsynth", a: r.u32(), b: r.u32() }),
    54: (r) => { const n = r.u16(); return { kind: "storage-box", data: Array.from(r.bytes(n)) }; },
    56: (r) => ({ kind: "audio-rack", note: r.str(), volume: r.u32() }),
    57: (r) => ({ kind: "geiger-charger", a: r.u32() }),
    58: () => ({ kind: "adventure-begins" }),
    59: () => ({ kind: "tomb-robber" }),
    60: (r) => ({ kind: "balloon-o-matic", a: r.u32(), b: r.u8() }),
    62: (r) => ({ kind: "item-sucker", item: r.u32(), count: r.u32(), flags: r.u16(), limit: r.u32() }),
    66: (r) => ({ kind: "growscan", a: r.u8() }),
    70: (r) => ({ kind: "temporary-platform", a: r.u32() }),
    72: (r) => ({ kind: "storm-cloud", a: r.u32(), b: r.u32(), c: r.u32() }),  // 12 bytes: found from 13 captured worlds
    // from the 5.61 client's extra reader (jump table at 0x101290f40)
    22: () => ({ kind: "spotlight" }),
    // + 10 bytes after the four u32s: found from 16 captured worlds that read whole only with them (c / d look like colours)
    // TileExtra::Serialize TYPE_PORTRAIT: name, emotion + 1, char flags, hair dye, skin, face / hat / hair, the two char
    // flag words when one of them is 5712 or 10044 (world version 4+), the role skin (version 9+), the Infinity Crown's
    // text (12958, version 23+)
    48: (r, t, w) => {
      const e = { kind: "portrait", label: r.str(), emotion: r.u32(), charFlags: r.u32(), hairDye: r.u32(), skin: r.u32(), face: r.u16(), hat: r.u16(), hair: r.u16() };
      if (w.version >= 4 && [e.face, e.hat, e.hair].some((id) => id === 5712 || id === 10044)) { e.flags1 = r.u32(); e.flags2 = r.u32(); }
      if (w.version > 8) e.role = r.u32();
      if (w.version > 22 && e.hat === 12958) e.text = r.str();
      return e;
    },
    63: (r) => {
      const e = { kind: "cybot", commands: [] };
      const n = r.u32();
      for (let i = 0; i < n; i++) e.commands.push({ item: r.u32(), on: r.u8(), a: r.u32(), b: r.u32(), text: r.str() });
      e.a = r.u32(); e.b = r.u32();
      return e;
    },
    65: () => ({ kind: "guild-item" }),
    29: () => ({ kind: "giving-tree-stump" }),
    55: (r, t, w) => {
      const e = { kind: "oven", temperature: r.u32(), ingredients: [] };
      const n = r.u32(); for (let i = 0; i < n; i++) e.ingredients.push(r.u32());
      e.b = r.u32();
      if (w.version >= 14) e.c = Array.from(r.bytes(8));
      return e;
    },
    74: () => ({ kind: "safe-vault" }),  // its contents are not sent with the world
    77: (r) => { const e = { kind: "infinity-weather", interval: r.u32(), weathers: [] }; const n = r.u32(); for (let i = 0; i < n; i++) e.weathers.push(r.u32()); return e; },
    81: (r) => ({ kind: "friends-entrance", a: r.u32(), b: r.u32() }),
    71: (r, t, w) => { const e = { kind: "type-71", a: r.u32(), b: r.u32(), c: r.u32() }; if (w.version >= 8) e.d = r.u32(); return e; },
    75: (r) => ({ kind: "counting-cloud", a: r.u32(), text: r.str() }),
    68: (r) => {
      const e = { kind: "spirit-board", a: r.u32(), text1: r.str(), text2: r.str(), list: [] };
      const n = r.u32(); for (let i = 0; i < n; i++) e.list.push(r.u32());
      return e;
    },
    73: (r) => ({ kind: "dunking-bucket", a: r.u32() }),
    80: (r) => ({ kind: "kranken", a: r.u32(), color: r.u32() }),
  };

  // The part every extra shares at the end (client 0x100ae1b80): guild items carry their guild data, a few items more.
  function extraTail(r, t, w, type, items) {
    const id = t.fg;
    if (id === 5814 || type === 65) {  // guild items
      if (id !== 5814) t.extra.guildFlag = r.u8();
      t.extra.guild = [r.u32(), r.u32(), r.u32(), r.u32()];
    } else if (id === 6546 && w.version >= 5) {
      t.extra.tail = [r.u32(), r.u32(), r.u32(), r.u32(), r.u32(), r.u32(), r.u32()];  // 7: checked on TALE
    }  // (data bedrock's 8-byte tail is part of its 21 bytes above)
  }

  // Items that carry a component (client 0x10080ba84 / 0x100a9c260): from world version 21 on, the tile is followed
  // by a u32 length and that many bytes (a small msgpack map).
  const COMPONENT = new Set([3548, 14662, 14666, 15376, 15546, 16094]);  // 12598 and 14668 have a component that sends nothing (checked against captured worlds)
  for (let id = 8624; id <= 8684; id += 6) COMPONENT.add(id);
  for (let id = 8690; id <= 8714; id += 6) COMPONENT.add(id);

  function parse(input, items) {
    const buf = input instanceof Uint8Array ? input : new Uint8Array(input);
    const r = new Reader(buf);
    const w = { problems: [] };
    w.version = r.u16(); w.flags = r.u32(); w.name = r.str();
    w.width = r.u32(); w.height = r.u32();
    const count = r.u32();
    w.header = Array.from(r.bytes(5));  // network-only: u32 + u8 the client skips
    w.tiles = [];
    const nItems = items ? items.length : 65536;
    for (let i = 0; i < count; i++) {
      const at = r.p;
      const t = { fg: r.u16(), bg: r.u16(), parent: r.u16(), flags: r.u16() };
      if (t.fg >= nItems || t.bg >= nItems) {
        w.problems.push(`tile ${i} (x ${i % w.width}, y ${Math.floor(i / w.width)}) at byte ${at}: item ids ${t.fg}/${t.bg} out of range; the previous tile's layout is wrong (${JSON.stringify(w.tiles[i - 1])})`);
        break;
      }
      if (t.flags & 0x2) t.lockIndex = r.u16();
      if (t.flags & 0x1) {
        const type = r.u8();
        const read = EXTRA[type];
        if (!read) { w.problems.push(`tile ${i} (x ${i % w.width}, y ${Math.floor(i / w.width)}): extra type ${type} on item ${t.fg} (${items?.[t.fg]?.[1] ?? "?"}) not known yet`); break; }
        try { t.extra = read(r, t, w); } catch (e) { w.problems.push(`tile ${i}: extra type ${type}: ${e.message}`); break; }
        t.extra.type = type; t.extra.at = at;
        extraTail(r, t, w, type, items);
      }
      if (w.version >= 21 && COMPONENT.has(t.fg)) {
        const n = r.u32();
        if (n) t.component = Array.from(r.bytes(n));
      }
      t.raw = buf.subarray(at, r.p);
      w.tiles.push(t);
    }
    w.complete = w.tiles.length === count && !w.problems.length;
    const lastTile = w.tiles[w.tiles.length - 1];
    w.tileEnd = lastTile ? lastTile.raw.byteOffset - buf.byteOffset + lastTile.raw.length : r.p;
    w.after = buf.subarray(w.tileEnd);  // everything after the last tile read, kept so write() gives the same bytes back
    if (w.complete) {
      try {
        w.beforeObjects = Array.from(r.bytes(12));
        const n = r.u32(); w.lastObjectId = r.u32();
        w.objects = [];
        for (let i = 0; i < n; i++) w.objects.push({ item: r.u16(), x: r.f32(), y: r.f32(), count: r.u8(), flags: r.u8(), id: r.u32() });
        if (w.version >= 3) w.weather = { base: r.u16(), a: r.u16(), current: r.u16(), b: r.u16(), c: r.u32() };
        if (w.version >= 0x1b && r.left() >= 4) w.tail = r.u32();
        if (w.version >= 0x1c && r.left() >= 6) w.tail28 = Array.from(r.bytes(6));  // seen in one world, meaning not known
        w.left = r.left();
      } catch (e) { w.problems.push(`after the tiles: ${e.message}`); }
    }
    return w;
  }

  // ---- writing ----------------------------------------------------------------------------------------------------
  class Writer {
    constructor() { this.a = []; }
    u8(x) { this.a.push(x & 255); }
    u16(x) { this.u8(x); this.u8(x >> 8); }
    u32(x) { this.u16(x & 0xffff); this.u16(x >>> 16); }
    i32(x) { this.u32(x >>> 0); }
    f32(x) { const d = new DataView(new ArrayBuffer(4)); d.setFloat32(0, x, true); for (let i = 0; i < 4; i++) this.u8(d.getUint8(i)); }
    str(s) { s = String(s ?? ""); this.u16(s.length); for (const c of s) this.u8(c.charCodeAt(0)); }
    bytes(b) { for (const x of b) this.u8(x); }
    out() { return Uint8Array.from(this.a); }
  }
  // The extras a new tile can carry when written without raw bytes (the ones a built world needs).
  const WRITE = {
    door: (o, e) => { o.str(e.label); o.u8(e.locked | 0); },
    sign: (o, e) => { o.str(e.text); o.i32(e.end ?? -1); },
    lock: (o, e) => {
      o.u8(e.settings | 0); o.u32(e.owner | 0);
      const access = (e.access || []).filter((x) => x > 0 || x === -e.bpm);  // the BPM entry stays where it was
      if (e.bpm && !access.includes(-e.bpm)) access.push(-e.bpm);
      o.u32(access.length); for (const x of access) o.i32(x);
      o.u8(e.minLevel | 0); o.bytes(e.rest || [0, 0, 0, 0, 0, 0, 0]);
    },
    seed: (o, e) => { o.u32(e.age | 0); o.u8(e.fruit | 0); },
    display: (o, e) => o.u32(e.item | 0),
    vending: (o, e) => { o.u32(e.item | 0); o.i32(e.price | 0); },
    "audio-rack": (o, e) => { o.str(e.note); o.u32(e.volume | 0); },
  };
  const TYPE = { door: 1, sign: 2, lock: 3, seed: 4, display: 23, vending: 24, "audio-rack": 56 };

  function write(w) {
    const o = new Writer();
    o.u16(w.version ?? 27); o.u32(w.flags | 0); o.str(w.name);
    o.u32(w.width); o.u32(w.height); o.u32(w.width * w.height);
    o.bytes(w.header || [0, 0, 0, 0, 0]);
    for (const t of w.tiles) {
      if (t.raw) { o.bytes(t.raw); continue; }
      const kind = t.extra && t.extra.kind, wr = WRITE[kind];
      if (t.extra && !wr) throw new Error(`write: cannot write a new "${kind}" tile yet`);
      const flags = ((t.flags | 0) & ~3) | (t.extra ? 1 : 0) | (t.lockIndex ? 2 : 0);
      o.u16(t.fg | 0); o.u16(t.bg | 0); o.u16(t.parent | 0); o.u16(flags);
      if (t.lockIndex) o.u16(t.lockIndex);
      if (t.extra) { o.u8(TYPE[kind]); wr(o, t.extra); }
      if ((w.version ?? 27) >= 21 && COMPONENT.has(t.fg)) o.u32(0);
    }
    if (w.after && !w.rebuildAfter) { o.bytes(w.after); return o.out(); }  // dropped items, weather and the rest as read
    o.bytes(w.beforeObjects || new Array(12).fill(0));
    const objs = w.objects || [];
    o.u32(objs.length); o.u32(w.lastObjectId ?? objs.length);
    for (const b of objs) { o.u16(b.item); o.f32(b.x); o.f32(b.y); o.u8(b.count); o.u8(b.flags | 0); o.u32(b.id); }
    const wt = w.weather || { base: 0, a: 0, current: 0, b: 0, c: 0 };
    o.u16(wt.base); o.u16(wt.a); o.u16(wt.current); o.u16(wt.b); o.u32(wt.c);
    if ((w.version ?? 27) >= 0x1b) o.u32(w.tail | 0);
    if ((w.version ?? 27) >= 0x1c) o.bytes(w.tail28 || [0, 0, 0, 0, 0, 0]);
    return o.out();
  }

  const api = { parse, write, Reader, Writer, EXTRA, COMPONENT };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.WorldRead = api;
})(typeof window !== "undefined" ? window : globalThis);
