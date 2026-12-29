// A world's sheet music, played the way the Growtopia client plays it, and saved as a MIDI file.
// Copied from the client (iOS 5.x arm64):
//  - 0x100b7d484 finds where the song starts and ends. The world is read in bands of 14 rows (rows 0-13, 14-27, ...);
//    the song starts at the first column of the first band that has music, and ends at the last such column.
//  - 0x100b7c8ac is one step of the song: it plays every note in the current column of the band, then moves one
//    column right; past the right edge it goes on with the next band. Repeat Begin/End jump back once.
//  - A note's sound is <instrument>_<n>.wav, n = SCALE[y % 14] (+1 for the sharp block, -1 for the flat one).
//    Drums use drum_<(y % 14) % 7>.
//  - One step lasts 60 / (BPM * 4) seconds (0x100b7d660), 0.15 s when the World Lock sets no BPM (= 100 BPM).
//  - An Audio Rack in the band plays its note text (like "Pc Ee Gg") as one chord, at its volume (0x100b7c1f4).
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.WorldMusic = factory();
})(this, function () {
  "use strict";
  const SCALE = [24, 22, 20, 18, 17, 15, 13, 12, 10, 8, 6, 5, 3, 1]; // 0x1012985fa: top row of a band is the highest
  const BAND = 14;

  // instrument: sound file prefix, lowest sample as a MIDI note (measured from the samples), General MIDI program
  const INSTRUMENTS = {
    piano: { file: "piano", base: 59, program: 0, name: "Piano" },
    bass: { file: "bass", base: 23, program: 33, name: "Bass" },
    drum: { file: "drum", drums: [36, 38, 42, 39, 45, 47, 49], name: "Drums" },
    sax: { file: "sax", base: 47, program: 65, name: "Sax" },
    flute: { file: "flute", base: 71, program: 73, name: "Flute" },
    spanish_guitar: { file: "spanish_guitar", base: 47, program: 24, name: "Spanish Guitar" },
    violin: { file: "violin", base: 59, program: 40, name: "Violin" },
    lyre: { file: "lyre", base: 47, program: 46, name: "Lyre" },
    electric_guitar: { file: "electric_guitar", base: 47, program: 29, name: "Electric Guitar" },
    mexican_trumpet: { file: "mexican_trumpet", base: 59, program: 56, name: "Mexican Trumpet" },
    spooky: { file: "spooky", base: 59, program: 52, name: "Spooky" },
    festive: { file: "festive", base: 59, program: 9, name: "Winterfest" },
  };
  // background item -> [instrument, -1 flat / 0 / +1 sharp] (0x100b7c988 onwards)
  const NOTES = {};
  const trio = (inst, natural, sharp, flat) => { NOTES[natural] = [inst, 0]; if (sharp) NOTES[sharp] = [inst, 1]; if (flat) NOTES[flat] = [inst, -1]; };
  trio("bass", 414, 416, 418); trio("piano", 420, 422, 424); trio("drum", 426);
  trio("spooky", 4192); trio("sax", 4634, 4636, 4638); trio("festive", 5370);
  trio("flute", 5726, 5728, 5730); trio("spanish_guitar", 6030, 6032, 6034); trio("violin", 6808, 6810, 6812);
  trio("lyre", 7218, 7220, 7222); trio("electric_guitar", 10528, 10530, 10532); trio("mexican_trumpet", 10828, 10830, 10832);
  const REPEAT_BEGIN = 4640, REPEAT_END = 4642, AUDIO_RACK_ACTION = 99;
  // Audio Rack text: instrument letters (0x100b7c2b4 bit mask)
  const LETTERS = { B: "bass", D: "drum", E: "electric_guitar", F: "flute", G: "spanish_guitar", L: "lyre", P: "piano", S: "sax", T: "mexican_trumpet", V: "violin" };

  // 0x100b7d484: does this background count as music when looking for the start/end of the song
  function isMusic(t, action) {
    const b = t.bg;
    if (b >= 412 && b < 427) return true;
    if (b >= 4634 && b <= 4642 && ((1 << (b - 4634)) & 351)) return true;
    if (b === 4192 || b === 5370) return true;
    for (const lo of [5726, 6030, 6808, 7218, 10528, 10828]) if (b >= lo && b < lo + 5) return true;
    return action(t.bg) === AUDIO_RACK_ACTION && t.extra && t.extra.volume >= 1;
  }

  function sample(inst, y, acc) {
    const s = SCALE[((y % BAND) + BAND) % BAND];
    if (inst === "drum") return (y % BAND) % 7;
    if (acc < 0) return Math.max(s, 1) - 1;
    if (acc > 0) return Math.min(s, 24) + 1;
    return Math.min(s, 25);
  }

  // 0x100b7c1f4: an Audio Rack's text -> notes
  function rackNotes(text, volume) {
    const out = [];
    for (let i = 0; i < text.length;) {
      const c = text[i];
      if (c === " ") { i++; continue; }
      const inst = LETTERS[c];
      if (!inst || i + 1 >= text.length) break;
      const letter = text.charCodeAt(i + 1);
      let idx;
      if (letter >= 97 && letter <= 103) idx = ((letter >= 99 ? 112 : 105) - letter) % 14;
      else if (letter >= 65 && letter <= 71) idx = ((letter >= 67 ? 73 : 66) - letter) % 14;
      else break;
      const accChar = text[i + 2];
      const acc = accChar === "#" ? 1 : accChar === "b" ? -1 : 0;
      let n;
      if (inst === "drum") n = ((((idx + acc) % 7) + 7) % 7);
      else n = Math.min(Math.max(SCALE[idx] + acc, 0), 25);
      out.push({ inst, n, vol: volume / 100 });
      i += 3;
    }
    return out;
  }

  // The song as steps: [{ notes: [{inst, n, vol, x, y}], x, band }]. items(id) -> items.json row.
  function song(w, items) {
    const action = (id) => (items(id) ? items(id)[6] : -1);
    const W = w.width, H = w.height, tile = (x, y) => w.tiles[y * W + x];
    let start = -1, end = -1;
    for (let b = 0; b < H; b += BAND) for (let x = 0; x < W; x++) for (let r = 0; r < BAND && b + r < H; r++) {
      if (isMusic(tile(x, b + r), action)) { if (start < 0) start = b * W + x; end = b * W + x; break; }
    }
    const lock = w.tiles.find((t) => t.extra && t.extra.kind === "lock" && t.extra.bpm);
    const bpm = lock ? lock.extra.bpm : 0;
    const step = bpm ? 60 / (bpm * 4) : 0.15;
    const out = { start, end, bpm: bpm || 100, step, steps: [] };
    if (start < 0) return out;
    const begin = new Array(BAND).fill(0), used = new Array(BAND).fill(0);
    let pos = start;
    for (let guard = 0; guard < 200000; guard++) {
      const x = pos % W, y0 = Math.floor(pos / W);
      const notes = [];
      let jump = -1;
      for (let r = 0; r < BAND && y0 + r < H; r++) {
        const t = tile(x, y0 + r), b = t.bg;
        const n = NOTES[b];
        if (n) notes.push({ inst: n[0], n: sample(n[0], y0 + r, n[1]), vol: 1, x, y: y0 + r });
        else if (action(b) === AUDIO_RACK_ACTION && t.extra && t.extra.volume >= 1) for (const m of rackNotes(t.extra.note || "", t.extra.volume)) notes.push({ ...m, x, y: y0 + r });
        if (b === REPEAT_BEGIN) begin[r] = pos;
        else if (b === REPEAT_END && jump === -1) {
          const index = (y0 + r) * W + x;
          if (used[r] < index) { jump = begin[r]; used[r] = index; }
        }
      }
      out.steps.push({ notes, x, band: y0 });
      if (jump !== -1) {
        if (jump <= start) jump = start;
        pos = jump;
        for (let r = 0; r < BAND; r++) if (begin[r] > pos) { begin[r] = 0; used[r] = 0; }
      } else {
        pos++;
        if (pos % W === 0) pos = (Math.floor(pos / W) + BAND - 1) * W;
      }
      if (pos > end) break; // the client starts over from the beginning here
    }
    return out;
  }

  // ---- MIDI --------------------------------------------------------------------------------------------------
  const PPQ = 96, STEP_TICKS = PPQ / 4; // a step is a sixteenth note
  function midiNote(inst, n) { const I = INSTRUMENTS[inst]; return I.drums ? I.drums[n] : I.base + n; }

  function toMidi(s, title) {
    const vlq = (n) => { const b = [n & 127]; while ((n >>= 7)) b.unshift((n & 127) | 128); return b; };
    const insts = [...new Set(s.steps.flatMap((st) => st.notes.map((n) => n.inst)))];
    const tracks = [];
    // track 0: tempo and name
    const t0 = [0, 0xff, 0x51, 3, ...[16, 8, 0].map((sh) => (Math.round(60e6 / s.bpm) >> sh) & 255)];
    const name = [...new TextEncoder().encode(title || "Growtopia world")].slice(0, 120);
    t0.push(0, 0xff, 0x03, ...vlq(name.length), ...name, 0, 0xff, 0x2f, 0);
    tracks.push(t0);
    let next = 0;
    for (const inst of insts) {
      const I = INSTRUMENTS[inst];
      let c = 9;
      if (!I.drums) { c = next++; if (c === 9) c = next++; }
      const ev = [];
      s.steps.forEach((st, i) => {
        for (const n of st.notes) if (n.inst === inst) {
          // one step long, the way the sheet is written (the samples ring longer, but as MIDI that smears the notes)
          const at = i * STEP_TICKS, len = STEP_TICKS;
          const note = midiNote(inst, n.n), vel = Math.max(1, Math.round(100 * n.vol));
          ev.push([at, 1, [0x90 | c, note, vel]], [at + len, 0, [0x80 | c, note, 0]]);
        }
      });
      ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const tname = [...new TextEncoder().encode(I.name)];
      const out = [0, 0xff, 0x03, ...vlq(tname.length), ...tname];
      if (!I.drums) out.push(0, 0xc0 | c, I.program);
      let last = 0;
      for (const [at, , bytes] of ev) { out.push(...vlq(at - last), ...bytes); last = at; }
      out.push(0, 0xff, 0x2f, 0);
      tracks.push(out);
    }
    const u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
    const bytes = [0x4d, 0x54, 0x68, 0x64, ...u32(6), 0, 1, 0, tracks.length, PPQ >> 8, PPQ & 255];
    for (const t of tracks) bytes.push(0x4d, 0x54, 0x72, 0x6b, ...u32(t.length), ...t);
    return new Uint8Array(bytes);
  }

  // ---- playing in the browser --------------------------------------------------------------------------------
  function player(root) {
    let ac = null, timer = null, at = 0, i = 0, cur = null, onStep = () => {}, master = null, volume = 0.8;
    const buffers = new Map();
    const url = (inst, n) => `${root}assets/audio/notes/${INSTRUMENTS[inst].file}_${n}.m4a`;
    function load(inst, n) {
      const k = `${inst}_${n}`;
      if (!buffers.has(k)) buffers.set(k, fetch(url(inst, n)).then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => (b ? ac.decodeAudioData(b) : null)).catch(() => null));
      return buffers.get(k);
    }
    async function play(s, from = 0) {
      stop();
      if (!s.steps.length) return;
      if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = volume;
        // many notes on one step add up past full scale and clip, which sounds boomy and distorted: a limiter keeps
        // the sum under 0 dB (it does nothing to a step that already fits)
        const limit = ac.createDynamicsCompressor();
        limit.threshold.value = -3; limit.knee.value = 0; limit.ratio.value = 20; limit.attack.value = 0.002; limit.release.value = 0.15;
        master.connect(limit).connect(ac.destination); }
      await ac.resume();
      cur = s;
      await Promise.all([...new Set(s.steps.flatMap((st) => st.notes.map((n) => `${n.inst}|${n.n}`)))].map((k) => { const [a, b] = k.split("|"); return load(a, +b); }));
      i = from; at = ac.currentTime + 0.1;
      const tick = async () => {
        // schedule a little ahead so the timing stays steady
        while (cur && at < ac.currentTime + 0.25) {
          const st = cur.steps[i];
          for (const n of st.notes) {
            const buf = await load(n.inst, n.n); if (!buf) continue;
            const src = ac.createBufferSource(); src.buffer = buf;
            const g = ac.createGain(); g.gain.value = n.vol;
            src.connect(g).connect(master); src.start(at);
          }
          const which = i, when = at;
          setTimeout(() => onStep(which, cur && cur.steps[which]), Math.max(0, (when - ac.currentTime) * 1000));
          at += cur.step;
          i = (i + 1) % cur.steps.length; // the client starts over at the end
        }
      };
      await tick();
      timer = setInterval(tick, 50);
    }
    function stop() { clearInterval(timer); timer = null; cur = null; }
    function setVolume(v) { volume = v; if (master) master.gain.value = v; }
    return { play, stop, setVolume, playing: () => !!cur, set onStep(f) { onStep = f; } };
  }

  return { SCALE, INSTRUMENTS, NOTES, song, toMidi, player, rackNotes, sample, isMusic };
});
