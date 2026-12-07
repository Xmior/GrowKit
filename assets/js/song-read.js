// Reads and writes .GMSF songs (Growtopia Music Simulator) and turns one into a world the viewer can draw and play.
// Works in the browser (window.SongRead) and in Node (require). The format is described in tools/WORLD-FORMATS.md.
//
//   SongRead.parse(bytes)        -> { variant, version, bpm, width, height, gearId, unknown, metadata, cells }
//                                   cells[y][x] = note id, or { id, gear: [[noteId, row] x5], volume } for an audio gear
//   SongRead.write(song)         -> Uint8Array, the simulator's own layout (variant "final", with META/FSMG)
//   SongRead.toWorld(song, name) -> a world object like WorldRead.parse gives (music on the background layer)
(function (root) {
  "use strict";
  const GEAR_SLOTS = 5;  // AUDIOGEARSPACE in the simulator

  // Note ids as the simulator numbers them (assets/Free/Scripts/init.lua): [instrument, accidental, item id in the game]
  const NOTE = {
    1: ["piano", 0, 420], 2: ["piano", 1, 422], 3: ["piano", -1, 424],
    4: ["bass", 0, 414], 5: ["bass", 1, 416], 6: ["bass", -1, 418],
    7: ["drum", 0, 426], 8: ["blank", 0, 412],
    9: ["sax", 0, 4634], 10: ["sax", 1, 4636], 11: ["sax", -1, 4638],
    12: ["repeat-begin", 0, 4640], 13: ["repeat-end", 0, 4642],
    14: ["spooky", 0, 4192], 15: ["audio-gear", 0, 4632],
    16: ["flute", 0, 5726], 17: ["flute", 1, 5728], 18: ["flute", -1, 5730],
    19: ["festive", 0, 5370],
    20: ["spanish_guitar", 0, 6030], 21: ["spanish_guitar", 1, 6032], 22: ["spanish_guitar", -1, 6034],
    23: ["violin", 0, 6808], 24: ["violin", 1, 6810], 25: ["violin", -1, 6812],
    26: ["lyre", 0, 7218], 27: ["lyre", 1, 7220], 28: ["lyre", -1, 7222],
    29: ["electric_guitar", 0, 10528], 30: ["electric_guitar", 1, 10530], 31: ["electric_guitar", -1, 10532],
    32: ["mexican_trumpet", 0, 10828], 33: ["mexican_trumpet", 1, 10830], 34: ["mexican_trumpet", -1, 10832],
  };
  // the letter an audio gear / Audio Rack uses for each instrument, and the note names of the 14 rows (top first)
  const LETTER = { piano: "P", bass: "B", drum: "D", sax: "S", flute: "F", spanish_guitar: "G", violin: "V", lyre: "L", electric_guitar: "E", mexican_trumpet: "T" };
  const ROW_NAMES = "BAGFEDCbagfedc";

  const ascii = (b, at, n) => String.fromCharCode(...b.subarray(at, at + n));

  function parse(input) {
    const b = input instanceof Uint8Array ? input : new Uint8Array(input);
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    if (ascii(b, 0, 4) !== "GMSF") throw new Error("not a GMSF song");
    const s = { problems: [] };
    let p;
    if (b[5] === 0) {
      // "short" variant (the songs in songs-batch*.zip): u16 version, u16 bpm, u16 width, u16 unknown; always 14 rows,
      // audio gear id 15, no metadata, nothing after the cells
      s.variant = "short"; s.version = v.getUint16(4, true); s.bpm = v.getUint16(6, true); s.width = v.getUint16(8, true);
      s.unknown = v.getUint16(10, true); s.height = 14; s.gearId = 15; p = 12;
    } else {
      // the simulator's own layout (GrowtopiaMusicSimulatorFinal saveSong): u8 version, u8 gear id, s16 bpm, width, height
      s.variant = "final"; s.version = b[4]; s.gearId = b[5]; s.bpm = v.getInt16(6, true); s.width = v.getInt16(8, true);
      s.height = v.getInt16(10, true); p = 12;
    }
    s.cells = [];
    for (let y = 0; y < s.height; y++) {
      const row = [];
      for (let x = 0; x < s.width; x++) {
        if (p >= b.length) throw new Error(`song ends early at row ${y}, column ${x}`);
        const id = b[p++];
        if (id === s.gearId) {
          if (p + GEAR_SLOTS * 2 + 1 > b.length) throw new Error(`song ends inside an audio gear at row ${y}, column ${x}`);
          const gear = [];
          for (let i = 0; i < GEAR_SLOTS; i++) gear.push([b[p + i * 2], b[p + i * 2 + 1]]);
          row.push({ id, gear, volume: b[p + GEAR_SLOTS * 2] });
          p += GEAR_SLOTS * 2 + 1;
        } else row.push(id);
      }
      s.cells.push(row);
    }
    if (s.variant === "final" && ascii(b, p, 4) === "META") {
      const n = b[p + 4]; s.metadata = new TextDecoder().decode(b.subarray(p + 5, p + 5 + n)); p += 5 + n;
      if (ascii(b, p, 4) === "FSMG") p += 4; else s.problems.push("no FSMG end marker");
    }
    if (p !== b.length) s.problems.push(`${b.length - p} bytes after the song`);
    return s;
  }

  function write(s) {
    const out = [];
    const u16 = (x) => out.push(x & 255, (x >> 8) & 255);
    out.push(...[..."GMSF"].map((c) => c.charCodeAt(0)), 1, s.gearId || 15);
    u16(s.bpm); u16(s.width); u16(s.height);
    for (const row of s.cells) for (const c of row) {
      if (typeof c === "number") { out.push(c); continue; }
      out.push(c.id); for (const [id, r] of c.gear) out.push(id, r); out.push(c.volume ?? 100);
    }
    const meta = new TextEncoder().encode(s.metadata || "").subarray(0, 255);
    out.push(..."META".split("").map((c) => c.charCodeAt(0)), meta.length, ...meta, ..."FSMG".split("").map((c) => c.charCodeAt(0)));
    return Uint8Array.from(out);
  }

  // An audio gear as Audio Rack text: "<instrument letter><row note name><- # or b>" per filled slot, like "Pc- Ee- Gg-"
  function gearText(gear) {
    return gear.filter(([id]) => id && NOTE[id] && LETTER[NOTE[id][0]])
      .map(([id, r]) => LETTER[NOTE[id][0]] + ROW_NAMES[r % 14] + (NOTE[id][1] > 0 ? "#" : NOTE[id][1] < 0 ? "b" : "-")).join(" ");
  }

  // The song laid out as a world: each 14-row band of the song is one band of the world, notes as sheet music on the
  // background, audio gears as Audio Racks, a World Lock in the corner carrying the BPM.
  function toWorld(s, name) {
    const width = s.width, height = s.height + 1;  // one row of bedrock below the music
    const tiles = [];
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      if (y === s.height) { tiles.push({ fg: 8, bg: 0, parent: 0, flags: 0 }); continue; }
      const c = s.cells[y][x], id = typeof c === "number" ? c : c.id;
      const t = { fg: 0, bg: 0, parent: 0, flags: 0 };
      if (id && NOTE[id]) t.bg = NOTE[id][2];
      if (typeof c === "object") { t.flags = 1; t.extra = { kind: "audio-rack", note: gearText(c.gear), volume: c.volume, type: 56 }; }
      tiles.push(t);
    }
    const lock = tiles[(height - 1) * width];  // World Lock on the bedrock row, holding the tempo
    Object.assign(lock, { fg: 242, flags: 1, extra: { kind: "lock", settings: 0, owner: 0, access: [-s.bpm], bpm: s.bpm, minLevel: 0, rest: [0, 0, 0, 0, 0, 0, 0], type: 3 } });
    return { version: 27, flags: 0, name: String(name || "SONG").toUpperCase(), width, height, header: [0, 0, 0, 0, 0], tiles, objects: [], weather: { base: 0, a: 0, current: 0, b: 0, c: 0 }, complete: true, problems: s.problems.slice(), song: s };
  }

  const api = { parse, write, toWorld, gearText, NOTE, LETTER, ROW_NAMES };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.SongRead = api;
})(typeof window !== "undefined" ? window : globalThis);
