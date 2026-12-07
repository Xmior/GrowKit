// Two hidden things in Item Search. Loaded before item-search.js; everything here runs only after the page is ready,
// so it can use that file's globals (all, byId, applyFilter, render, modal, field, plain, ItemIcons...).
//
//  - Cardboard Box (1864): click it 5 times in a row and the search switches to Caferius' Item Database
//    (assets/data/caferius/, the fan-made items). Five more clicks on any box-mode item's icon, or the banner, go back.
//    In box mode the filters switch to the database's own fields (category, body part, event, status), clothes get
//    the white item box and backgrounds the beige one, and the Shifty Easter Island Head never keeps one colour.
//  - Egg (874): click it 5 times in a row for a small walkable world (egg-scene.js).
//  - Apple (676): click it 5 times in a row and it gets angry (redder, shaking); 3 more clicks and Bad Apple plays.
//    The Devilfruit (1964) starts it straight away with 3 clicks. The video plays at its own 30 fps, drawn with Black
//    and White Blocks until the beat drops, then with Tangram Block pieces; the music is the sheet music of a captured world
//    (local-worlds/easter/badapple.json, built by tools/build-badapple.js). The sheet music blocks sit behind the page
//    exactly where they are placed in that world, and the camera follows the playhead along each band. The page
//    itself hides; the eye button brings it back, in black and white. The Apple and the Devilfruit slowly turn
//    black and white. Click either 5 times to stop.
//  - In Caferius' list, "Bad Apple!!!" works the same way: 5 clicks start Bad Apple. If Bad Apple was already
//    playing when the list was opened, 5 clicks on it stop it instead, and the item becomes "(Not That) Bad Apple!!!"
//    with the words typed in front of its name (once; it still starts and stops Bad Apple after that). While Bad Apple plays, the list's
//    Green Apple and Yellow Apple turn black and white too (colour only: clicks on them do nothing special).
const Secrets = (() => {
  const BOX = 1864, APPLE = 676, FRUIT = 1964, EGG = 874, BLACK = 166, WHITE = 168, PIANO = 420, DRUM = 426;
  const RESET_MS = 2500;
  let streak = { id: null, n: 0, at: 0 };

  function count(id) {
    const now = Date.now();
    if (streak.id !== id || now - streak.at > RESET_MS) streak = { id, n: 0, at: now };
    streak.n++;
    streak.at = now;
    return streak.n;
  }

  // ---- Caferius' Item Database --------------------------------------------------------------------------------
  const CAF = "assets/data/caferius/";
  const STATUS = { 0: "Suggested on the forums", 1: "Added to Growtopia", 2: "Not suggested yet" };
  let caf = null, normal = null, sheet = null, topics = [];

  const loadImage = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

  // ---- box mode filters: the database's own fields instead of items.dat ones
  const PARTS = ["Hat", "Hair", "Face", "Shirt", "Neck", "Back", "Hand", "Pants", "Feet", "Artifact"];
  function category(type) {
    const t = String(type || "").toLowerCase();
    if (/artifact|clothing|^(hat|hair|face|shirt|neck|back|hand|pants|feet|chest|mask)\b/.test(t)) return "Clothing";
    if (/background/.test(t)) return "Background";
    if (/seed/.test(t)) return "Seed";
    if (/consumable/.test(t)) return "Consumable";
    if (/compo|key|icon/.test(t)) return "Component";
    if (/\block\b/.test(t)) return "Lock";
    if (/npc/.test(t)) return "NPC";
    if (/sign|door|portal|provider|treasure|platform|perma|pain|block|foreground/.test(t)) return "Block";
    return t ? "Other" : "Unknown";
  }
  function bodyPart(type) {
    const t = String(type || "").toLowerCase();
    return PARTS.find((p) => t.startsWith(p.toLowerCase()) || t.includes(p.toLowerCase() + " (")) || (/pet/.test(t) ? "Hand" : "");
  }
  // the sheet spells some events several ways
  const eventName = (e) => String(e || "").trim().replace(/^PAW$/i, "Player Appreciation Week").replace(/^Role Up!/i, "Role UP!").replace(/^VoucherDayz$/i, "Voucher Dayz")
    .replace(/^St\.\s*Patrick/i, "St. Patrick").replace(/^Com+is+ion/i, "Commission");
  const BOX_ACTION = { Clothing: 20, Background: 18, Seed: 19, Consumable: 8, Lock: 3, Component: 37, Block: 17, NPC: 17, Other: 17, Unknown: 17 };

  let filterGrid = null, cafGrid = null;
  function swapFilters(on) {
    const grid = document.querySelector(".item-filters .filter-grid");
    if (!grid) return;
    if (on) {
      if (!cafGrid) {
        const opts = (list) => list.map(([v, t]) => new Option(t, v));
        const sel = (id, label, list, hidden) => {
          const l = document.createElement("label"); l.className = "field"; l.hidden = !!hidden;
          const sp = document.createElement("span"); sp.textContent = label;
          const s = document.createElement("select"); s.id = id; s.append(...opts(list));
          s.addEventListener("input", () => { if (id === "caf_category") { document.getElementById("caf_part").closest("label").hidden = s.value !== "Clothing"; if (s.value !== "Clothing") document.getElementById("caf_part").value = ""; } applyFilter(); });
          l.append(sp, s); return l;
        };
        const counts = (key) => { const m = new Map(); for (const i of caf) if (i.caferius[key]) m.set(i.caferius[key], (m.get(i.caferius[key]) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };
        cafGrid = document.createElement("div");
        cafGrid.className = "filter-grid";
        cafGrid.append(
          sel("caf_category", "Category", [["", "Any"], ...counts("category").map(([k, n]) => [k, `${k} (${n})`])]),
          sel("caf_part", "Body Part", [["", "Any"], ...PARTS.map((p) => [p, p])], true),
          sel("caf_event", "Event", [["", "Any"], ...counts("event").map(([k, n]) => [k, `${k} (${n})`])]),
          sel("caf_status", "Status", [["", "Any"], ["1", STATUS[1]], ["0", STATUS[0]], ["2", STATUS[2]], ["photos", "Has gameplay photos"], ["topic", "Has a forum topic"]]),
          sel("caf_sort", "Sort by", [["id", "Database order"], ["name", "Name"], ["date_up", "Release date, oldest first"], ["date_down", "Release date, newest first"]]),
        );
      }
      filterGrid = grid;
      grid.replaceWith(cafGrid);
    } else if (filterGrid && cafGrid?.isConnected) {
      cafGrid.replaceWith(filterGrid);
    }
  }
  const val = (id) => document.getElementById(id)?.value || "";
  // dates are dd-mm-yyyy in the sheet
  const dateKey = (c) => { const m = String(c["Release Date"] || "").match(/(\d+)\D(\d+)\D(\d{4})/); return m ? +m[3] * 10000 + +m[2] * 100 + +m[1] : 0; };
  // used by applyFilter() in box mode
  function match(item) {
    const c = item.caferius;
    if (val("caf_category") && c.category !== val("caf_category")) return false;
    if (val("caf_part") && c.part !== val("caf_part")) return false;
    if (val("caf_event") && c.event !== val("caf_event")) return false;
    const st = val("caf_status");
    if (st === "photos") return (Array.isArray(c["Gameplay Photos"]) ? c["Gameplay Photos"].length : !!c["Gameplay Photos"]);
    if (st === "topic") return !!String(c["Growtopia Forums Link"] || "").trim();
    if (st && String(c.isSuggested ?? 2) !== st) return false;
    return true;
  }
  function sorter() {
    const k = val("caf_sort");
    if (k === "name") return (a, b) => a.name.localeCompare(b.name);
    if (k === "date_up") return (a, b) => (dateKey(a.caferius) || 1e9) - (dateKey(b.caferius) || 1e9) || a.item_id - b.item_id;
    if (k === "date_down") return (a, b) => dateKey(b.caferius) - dateKey(a.caferius) || a.item_id - b.item_id;
    return null;
  }

  function drawCaferius(canvas, item) {
    canvas.width = canvas.height = 32;
    canvas.classList.toggle("is-shifty", /^shifty /i.test(item.name));
    if (!sheet) return;
    const i = item.caferius.index;
    canvas.getContext("2d").drawImage(sheet, (i % 32) * 32, Math.floor(i / 32) * 32, 32, 32, 0, 0, 32, 32);
  }

  function banner(on) {
    let b = document.getElementById("secret_banner");
    if (!on) { b?.remove(); return; }
    if (!b) {
      b = document.createElement("div");
      b.id = "secret_banner";
      b.className = "secret-banner";
      b.innerHTML = `<span>📦 You opened the box: <b>Caferius' Item Database</b>, ${caf.length} fan-made items.</span>`;
      const back = document.createElement("button");
      back.type = "button";
      back.className = "btn-sm";
      back.textContent = "Back to Growtopia items";
      back.addEventListener("click", closeBox);
      b.append(back);
      document.getElementById("item_results").before(b);
    }
  }

  async function openBox() {
    if (!caf) {
      const [list, img, tp] = await Promise.all([
        fetch(CAF + "items.json").then((r) => (r.ok ? r.json() : null)).catch(() => null),
        loadImage(CAF + "tilesheet.png"),
        fetch(CAF + "topics.json").then((r) => (r.ok ? r.json() : [])).catch(() => []),
      ]);
      if (!list) return;
      sheet = img; topics = tp;
      caf = list.map((raw, index) => {
        const c = { ...raw, index, category: category(raw["Item Type"]), part: bodyPart(raw["Item Type"]), event: eventName(raw.Event) };
        // an action type only so the grid picks the matching item box colour (white clothes, beige backgrounds...)
        return { name: raw.Name || `Item ${index}`, item_id: 100000 + index, action_type: BOX_ACTION[c.category] ?? 17, rarity: 999, caferius: c };
      });
    }
    normal = { all, info: document.getElementById("search_info").textContent };
    modal.open && modal.close();
    all = caf;
    document.body.classList.add("secret-box");
    swapFilters(true);
    document.getElementById("search_info").textContent = `${caf.length} items from Caferius' Item Database. Click an item to open it.`;
    banner(true);
    applyFilter();
  }

  function closeBox() {
    if (!normal) return;
    all = normal.all;
    document.getElementById("search_info").textContent = normal.info;
    normal = null;
    modal.open && modal.close();
    document.body.classList.remove("secret-box");
    swapFilters(false);
    banner(false);
    applyFilter();
  }

  function openCaferius(item) {
    const c = item.caferius;
    current = item;
    document.getElementById("about_icon").dataset.id = "";
    document.getElementById("about_title").textContent = `About ${item.name}`;
    drawCaferius(document.getElementById("about_icon"), item);
    document.getElementById("about_element").hidden = true;
    document.getElementById("about_text").textContent = c["Item Desc"] || "No info.";
    const rarity = document.getElementById("about_rarity");
    rarity.hidden = false;
    rarity.textContent = STATUS[c.isSuggested] || STATUS[2];
    const lines = [["Type", c["Item Type"]], ["Event", c.event], ["Release date", c["Release Date"]]].filter(([, v]) => v);
    const props = lines.map(([k, v]) => { const p = document.createElement("p"); p.textContent = `${k}: ${v}`; return p; });
    const ids = String(c["Growtopia Forums Link"] || "").split(",").map((s) => s.trim()).filter(Boolean);
    for (const id of ids) {
      const t = topics.find((x) => x.ID === id);
      if (!t) continue;
      const p = document.createElement("p");
      const a = document.createElement("a");
      a.href = t.Link; a.target = "_blank"; a.rel = "noopener"; a.textContent = `Forum topic: ${t["Topic Name"]}`;
      p.append(a); props.push(p);
    }
    let photos = c["Gameplay Photos"] || [];
    if (typeof photos === "string") photos = [photos];
    if (photos.length) {
      const row = document.createElement("div");
      row.className = "secret-photos";
      for (const src of photos.slice(0, 6)) { const img = document.createElement("img"); img.src = src; img.alt = `${item.name} in game`; img.loading = "lazy"; row.append(img); }
      props.push(row);
    }
    if (c["Gameplay Photo Desc"]) { const p = document.createElement("p"); p.textContent = c["Gameplay Photo Desc"]; props.push(p); }
    document.getElementById("about_props").replaceChildren(...props);
    document.getElementById("sprite_panel").hidden = true;
    for (const id of ["about_sprites", "about_compare", "about_recipe", "about_wiki"]) document.getElementById(id).hidden = true;
    modal.showModal();
    const restore = () => { for (const id of ["about_sprites", "about_compare", "about_wiki"]) document.getElementById(id).hidden = false; };
    modal.addEventListener("close", restore, { once: true });
  }

  // ---- Bad Apple -----------------------------------------------------------------------------------------------
  let ba = null; // { data, player, layer, video, notes, raf, ... }

  async function sprite(id) {
    const item = byId.get(id);
    return item ? ItemIcons.render(item) : null;
  }

  // Now and then during Bad Apple, a fruit is thrown up from the bottom edge, turns in the air and falls out of sight
  // somewhere else: the Apple, the Devilfruit, and Caferius' Green Apple, Yellow Apple and Bad Apple!!!
  const CAF_FRUITS = [806, 807, 810]; // their places in Caferius' tilesheet
  let fruitPics = null;
  async function fruitSprites() {
    if (fruitPics) return fruitPics;
    const mine = await Promise.all([APPLE, FRUIT].map(sprite));
    const tiles = sheet || (await loadImage(CAF + "tilesheet.png"));
    const theirs = CAF_FRUITS.map((i) => {
      if (!tiles) return null;
      const c = document.createElement("canvas"); c.width = c.height = 32;
      c.getContext("2d").drawImage(tiles, (i % 32) * 32, Math.floor(i / 32) * 32, 32, 32, 0, 0, 32, 32);
      return c;
    });
    fruitPics = [...mine, ...theirs].filter(Boolean);
    return fruitPics;
  }
  function tossFruit(pics) {
    if (!pics.length || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const pic = pics[Math.floor(Math.random() * pics.length)];
    const el = document.createElement("canvas");
    el.className = "bad-apple-toss";
    el.width = el.height = 32;
    el.getContext("2d").drawImage(pic, 0, 0, 32, 32, 0, 0, 32, 32);
    const W = innerWidth, H = innerHeight, size = Math.round(Math.min(96, Math.max(56, W / 14)));
    el.style.width = el.style.height = size + "px";
    // thrown from the bottom edge, up to somewhere in the top third, landing a good way off to one side
    const g = H * 2.2; // px/s^2
    let x = W * (0.1 + Math.random() * 0.8), y = H + size;
    const peak = H * (0.12 + Math.random() * 0.25);
    let vy = -Math.sqrt(2 * g * (y - peak));
    const flight = (2 * -vy) / g; // up and back down to the edge
    const side = x < W / 2 ? 1 : -1;
    const vx = (side * W * (0.25 + Math.random() * 0.35)) / flight;
    let a = 0; const spin = (Math.random() < 0.5 ? -1 : 1) * (180 + Math.random() * 360);
    let last = performance.now();
    el.style.transform = `translate(${x - size / 2}px, ${y - size / 2}px)`; // below the edge until the first frame
    document.body.append(el);
    const step = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      vy += g * dt; x += vx * dt; y += vy * dt; a += spin * dt;
      el.style.transform = `translate(${x - size / 2}px, ${y - size / 2}px) rotate(${a}deg)`;
      if (y > H + size && vy > 0) { el.remove(); return; }
      if (!ba) { el.remove(); return; }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function fruitTimer() {
    // rare: one every 25 to 60 seconds
    ba.toss = setTimeout(async () => {
      if (!ba || ba.starting) return;
      tossFruit(await fruitSprites());
      if (ba) fruitTimer();
    }, 25000 + Math.random() * 35000);
  }

  async function startApple() {
    if (ba) return;
    ba = { starting: true };
    const data = await fetch("local-worlds/easter/badapple.json").then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (!data) { ba = null; console.info("Bad Apple data is missing: run node tools/build-badapple.js"); return; }
    modal.open && modal.close();
    // Tangram Block pieces by their 2 x 2 pattern (top left, top right, bottom left, bottom right; 1 = white)
    const TANGRAM = { 0b1101: 626, 0b1110: 628, 0b0111: 630, 0b1011: 632, 0b0100: 626, 0b1000: 628, 0b0001: 630, 0b0010: 632,
      0b0101: 634, 0b1010: 636, 0b1100: 638, 0b0011: 640, 0b1001: 642, 0b0110: 648, 0b1111: WHITE, 0b0000: BLACK };
    const ids = [...new Set([BLACK, WHITE, ...Object.values(TANGRAM), ...data.blocks.map((b) => b[2])])];
    const packed = await fetch("local-worlds/easter/" + data.frames).then((r) => (r.ok ? r.body.pipeThrough(new DecompressionStream("gzip")) : null))
      .then((st) => (st ? new Response(st).arrayBuffer() : null)).catch(() => null);
    if (!packed) { ba = null; console.info("Bad Apple frames are missing: run node tools/build-badapple.js"); return; }
    const sprites = new Map(await Promise.all(ids.map(async (id) => [id, await sprite(id)])));
    // both layers sit behind the page: the picture, then the sheet music laid out as it is in the world
    const video = document.createElement("canvas");
    video.className = "bad-apple-video";
    const notes = document.createElement("canvas");
    notes.className = "bad-apple-notes";
    document.body.append(video, notes);
    document.body.classList.add("bad-apple-on", "bad-apple-hidden");
    const eye = document.createElement("button");
    eye.type = "button";
    eye.className = "bad-apple-eye";
    eye.title = "Show the page";
    eye.setAttribute("aria-label", "Show the page");
    eye.addEventListener("click", () => {
      const hidden = document.body.classList.toggle("bad-apple-hidden");
      eye.title = hidden ? "Show the page" : "Hide the page";
      eye.setAttribute("aria-label", eye.title);
      eye.setAttribute("aria-pressed", String(!hidden));
    });
    document.body.append(eye);
    // the volume bar, next to the eye; the level is kept for next time
    const vol = document.createElement("label");
    vol.className = "bad-apple-volume";
    vol.title = "Volume";
    const volIn = document.createElement("input");
    volIn.type = "range"; volIn.min = "0"; volIn.max = "100"; volIn.step = "1";
    volIn.setAttribute("aria-label", "Bad Apple volume");
    const saved = Number(localStorage.getItem("gk-bad-apple-volume"));
    volIn.value = String(Number.isFinite(saved) && localStorage.getItem("gk-bad-apple-volume") !== null ? saved : 80);
    const fill = () => vol.style.setProperty("--fill", volIn.value + "%");
    // below 15% the sheet music and its playhead fade along with the sound (1 at 15% and up, 0 at silence)
    let fade = 1;
    fill();
    vol.append(volIn);
    document.body.append(vol);

    const [FW, FH] = data.frameSize;
    const PER = Math.ceil((FW * FH) / 8);
    const all = new Uint8Array(packed);
    const frameCount = Math.floor(all.length / PER);
    const px = (bits, x, y) => (bits[(y * FW + x) >> 3] >> ((y * FW + x) & 7)) & 1;
    const song = { bpm: data.bpm, step: data.step, steps: data.steps.map((st) => ({ notes: st.map(([i, n]) => ({ inst: data.insts[i], n, vol: 1 })) })) };
    const BAND = data.band || 14;
    const cellOf = new Map(data.blocks.map(([x, y, id]) => [x + "," + y, id]));

    const player = WorldMusic.player("");
    let started = performance.now(), step = 0, stepAt = performance.now(), lastFrame = -1;
    const lit = new Map(); // "x,y" -> time it was played
    player.onStep = (i, st) => {
      step = i; stepAt = performance.now();
      const [x, band] = data.at[i] || [0, 0];
      for (let r = 0; r < BAND; r++) if (cellOf.has(x + "," + (band + r))) lit.set(x + "," + (band + r), stepAt);
    };

    function size() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      for (const c of [video, notes]) { c.width = innerWidth * dpr; c.height = innerHeight * dpr; }
      lastFrame = -1;
    }
    size();
    addEventListener("resize", size);

    // 48 x 36 blocks from 96 x 72 pixels; from the drop on, Tangram pieces show the shapes inside each block
    function drawVideo(f, tangram) {
      const ctx = video.getContext("2d");
      ctx.imageSmoothingEnabled = false;
      const CW = FW / 2, CH = FH / 2;
      const cell = Math.ceil(Math.max(video.width / CW, video.height / CH));
      const ox = (video.width - cell * CW) / 2, oy = (video.height - cell * CH) / 2;
      const bits = all.subarray(f * PER, f * PER + PER);
      for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
        const pat = (px(bits, 2 * x, 2 * y) << 3) | (px(bits, 2 * x + 1, 2 * y) << 2) | (px(bits, 2 * x, 2 * y + 1) << 1) | px(bits, 2 * x + 1, 2 * y + 1);
        const white = (pat & 1) + ((pat >> 1) & 1) + ((pat >> 2) & 1) + ((pat >> 3) & 1) >= 2;
        const id = tangram ? TANGRAM[pat] : white ? WHITE : BLACK;
        const src = sprites.get(id);
        if (src) ctx.drawImage(src, 0, 0, 32, 32, ox + x * cell, oy + y * cell, cell, cell);
        else { ctx.fillStyle = white ? "#fff" : "#000"; ctx.fillRect(ox + x * cell, oy + y * cell, cell, cell); }
      }
    }

    // the camera follows the playhead like the player walking along the sheet: a band fills the screen's height
    const cam = { x: 0, y: 0, ready: false };
    function loop(now) {
      // the video at its own 30 fps, started where its sound starts so it keeps the song's beat (both 138 BPM)
      const vt = (data.videoStart || 0) + (now - started) / 1000;
      const f = Math.floor(vt * data.fps) % frameCount;
      if (f !== lastFrame) { drawVideo(f, f / data.fps >= data.drop); lastFrame = f; }
      const ctx = notes.getContext("2d");
      const W = notes.width, H = notes.height;
      ctx.clearRect(0, 0, W, H);
      ctx.imageSmoothingEnabled = false;
      const cell = Math.max(16, Math.floor(H / (BAND + 1)));
      const [px, band] = data.at[step] || [0, 0];
      // slide smoothly between steps
      const frac = Math.min(1, (now - stepAt) / (data.step * 1000));
      const head = (px + frac) * cell;
      const tx = head - W * 0.35, ty = band * cell - (H - BAND * cell) / 2;
      if (!cam.ready) { cam.x = tx; cam.y = ty; cam.ready = true; }
      cam.x += (tx - cam.x) * (Math.abs(tx - cam.x) > W ? 1 : 0.2);
      cam.y += (ty - cam.y) * 0.08;
      const x0 = Math.floor(cam.x / cell) - 1, x1 = Math.ceil((cam.x + W) / cell) + 1;
      const y0 = Math.floor(cam.y / cell) - 1, y1 = Math.ceil((cam.y + H) / cell) + 1;
      // the playhead column
      ctx.globalAlpha = 0.18 * fade;
      ctx.fillStyle = "#fff";
      ctx.fillRect(Math.round(px * cell - cam.x), Math.round(band * cell - cam.y), cell, BAND * cell);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const id = cellOf.get(x + "," + y);
        if (id === undefined) continue;
        const hit = lit.get(x + "," + y);
        const glow = hit ? Math.max(0, 1 - (now - hit) / 500) : 0;
        if (hit && glow === 0) lit.delete(x + "," + y);
        const grow = glow * cell * 0.25;
        ctx.globalAlpha = (0.42 + glow * 0.5) * fade;
        const sx = Math.round(x * cell - cam.x - grow / 2), sy = Math.round(y * cell - cam.y - grow / 2);
        const img = sprites.get(id);
        if (img) ctx.drawImage(img, 0, 0, 32, 32, sx, sy, cell + grow, cell + grow);
        else { ctx.fillStyle = "#fff"; ctx.fillRect(sx, sy, cell, cell); }
      }
      ctx.globalAlpha = 1;
      if (ba) ba.raf = requestAnimationFrame(loop);
    }
    ba = { player, layers: [video, notes, eye, vol], resize: size, raf: 0 };
    fruitTimer();
    // at 0 the sheet music disappears; the song keeps going silently underneath, so turning it back up joins it where it is now
    const level = () => { player.setVolume(volIn.value / 100); fade = Math.min(1, volIn.value / 15); document.body.classList.toggle("bad-apple-muted", volIn.value === "0"); };
    level();
    volIn.addEventListener("input", () => { fill(); level(); localStorage.setItem("gk-bad-apple-volume", volIn.value); });
    ba.raf = requestAnimationFrame(loop);
    started = performance.now();
    player.play(song);
  }

  function stopApple() {
    if (!ba || ba.starting) return;
    ba.player.stop();
    cancelAnimationFrame(ba.raf);
    clearTimeout(ba.toss);
    document.querySelectorAll(".bad-apple-toss").forEach((f) => f.remove());
    removeEventListener("resize", ba.resize);
    const layers = ba.layers;
    for (const l of layers) l.classList.add("is-leaving");
    setTimeout(() => layers.forEach((l) => l.remove()), 700);
    document.body.classList.remove("bad-apple-on", "bad-apple-hidden", "bad-apple-muted");
    ba = null;
    startedHere = false;
  }

  // ---- clicks --------------------------------------------------------------------------------------------------
  let calm = 0;
  function angry(on) {
    document.body.classList.toggle("apple-angry", on);
    clearTimeout(calm);
    if (on) calm = setTimeout(() => angry(false), RESET_MS);
  }
  // A click on the Apple: 5 make it angry, 3 more start Bad Apple. The Devilfruit needs no warming up: 3 start it.
  // While it plays, 5 clicks on either stop it.
  // Bad Apple and the Egg never run at the same time: while one is on, the other's item does nothing special
  const eggOn = () => typeof EggScene !== "undefined" && EggScene.running();
  function apple(id) {
    if (eggOn()) return false;
    const n = count(id);
    if (ba) { if (n >= 5) { streak.n = 0; stopApple(); return true; } return false; }
    if (id === FRUIT) { if (n >= 3) { streak.n = 0; startApple(); return true; } return false; }
    if (n >= 8) { streak.n = 0; angry(false); startApple(); return true; }
    if (n >= 5) { angry(true); return true; }
    return false;
  }

  // Caferius' "Bad Apple!!!": starts Bad Apple, or stops one that was playing before it and becomes "(Not That)".
  let startedHere = false;
  function cafApple(item) {
    if (eggOn()) return false;
    const n = count(item.item_id);
    if (n < 5) return false;
    streak.n = 0;
    if (!ba) { startedHere = true; startApple(); return true; }
    const rename = !startedHere;
    stopApple();
    if (rename && !item.notThat) notThat(item);
    return true;
  }
  function notThat(item) {
    item.notThat = true;
    item.name = "(Not That) " + item.name;
    for (const card of document.querySelectorAll(`#item_results [data-id="${item.item_id}"]`)) {
      if (card.title) card.title = "(Not That) " + card.title;
      card.setAttribute("aria-label", card.getAttribute("aria-label").replace(/^/, "(Not That) "));
      const words = document.createElement("span");
      words.className = "not-that";
      words.textContent = "(Not That) ";
      const name = card.querySelector(".item-row-name");
      if (name) name.prepend(words);
      else {
        const pop = document.createElement("span");
        pop.className = "not-that-pop";
        pop.append(words, document.createTextNode("Bad Apple!!!"));
        card.append(pop);
        setTimeout(() => pop.remove(), 4200);
      }
    }
  }
  const isCafApple = (item) => item.caferius && (item.notThat || item.name === "Bad Apple!!!");

  // Called by item-search.js for a click on a result; returns true when the click was used up here.
  function click(item) {
    if (isCafApple(item)) return cafApple(item);
    if (item.item_id === BOX && !normal) {
      if (count(BOX) >= 5) { streak.n = 0; openBox(); return true; }
      return false;
    }
    if (item.item_id === APPLE || item.item_id === FRUIT) return apple(item.item_id);
    if (item.item_id === EGG && typeof EggScene !== "undefined" && !ba) { if (count(EGG) >= 5) { streak.n = 0; EggScene.start(); return true; } return false; }
    if (item.caferius) streak = { id: null, n: 0, at: 0 };
    return false;
  }

  // Clicks on the big icon inside the item window count too, since the window covers the grid
  document.addEventListener("DOMContentLoaded", () => {
    document.getElementById("about_icon").addEventListener("click", () => {
      if (typeof current === "undefined" || !current) return;
      if (current.item_id === BOX && !normal && count(BOX) >= 5) { streak.n = 0; openBox(); }
      else if (current.item_id === APPLE || current.item_id === FRUIT) apple(current.item_id);
      else if (isCafApple(current)) cafApple(current);
      else if (current.item_id === EGG && typeof EggScene !== "undefined" && !ba && count(EGG) >= 5) { streak.n = 0; EggScene.start(); }
    });
  });

  return { click, drawCaferius, openCaferius, playing: () => !!ba, inBox: () => !!normal, match, sorter };
})();
