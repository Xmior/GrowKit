// PvE page: replays death and respawn effects recorded from the v4.03 client's own AvatarRenderer and ParticleSystem
// (run in an emulator). Every entry of a frame is one WorldCamera::RenderWithCameraAnim call:
// [texture, frameX, frameY, x, y, scaleX, scaleY, alignment, colour, rotation, pivotX, pivotY, flips, blend]
(() => {
  const canvas = document.getElementById("pve_avatar");
  if (!canvas) return;
  const root = document.documentElement.dataset.root;
  const DATA = root + "assets/data/docs/pve-avatar/";
  const TEX = root + "assets/docs/pve/avatar/";
  const ctx = canvas.getContext("2d");
  const SCALE = 3;
  // The skin colour: the fifth of the client's wardrobe colours (AddSkinColors), as a Proton colour
  const SKIN = 0x96ace1ff;
  // Proton's MAKE_RGBA: red in bits 8-15, green 16-23, blue 24-31, alpha 0-7
  const rgba = (c) => [(c >>> 8) & 255, (c >>> 16) & 255, (c >>> 24) & 255, c & 255];
  // eAlignment -> the part of the frame placed at the position
  const ALIGN = [[0, 0], [0.5, 0.5], [0.5, 1], [1, 0], [0, 1], [0.5, 0], [0, 0.5], [1, 1], [1, 0.5]];

  const images = new Map();
  const load = (src) => {
    if (!images.has(src)) {
      images.set(src, new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; }));
    }
    return images.get(src);
  };

  let scene = null, tex = [], start = 0, paused = false, pausedAt = 0, view = null;
  const timeLabel = document.getElementById("pve_avatar_time");
  const tint = document.createElement("canvas");
  const tctx = tint.getContext("2d");

  // A fixed view centred on the avatar: its head is the first player_head draw of the recording
  const VIEW = 180;
  function bounds(s) {
    const head = s.tex.findIndex((t) => t.name === "player_head");
    const d = s.frames.flat().find((x) => x[0] === head) || [0, 0, 0, 0, 0];
    return { x: Math.round(d[3] - VIEW / 2), y: Math.round(d[4] - 16 - VIEW / 2), w: VIEW, h: VIEW };
  }

  async function open(key) {
    const res = await fetch(DATA + key + ".json");
    if (!res.ok) {
      scene = null;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      timeLabel.textContent = "This recording is not available yet.";
      return false;
    }
    scene = await res.json();
    tex = await Promise.all(scene.tex.map(async (t) => ({ ...t, img: await load(TEX + t.name + ".png"), add: null })));
    // Additive draws use the texture with RGB already multiplied by alpha, as the client premultiplies on load
    const needsAdd = new Set(scene.frames.flatMap((f) => f.filter((d) => d[13] === 1).map((d) => d[0])));
    await Promise.all([...needsAdd].map(async (i) => { tex[i].add = await load(TEX + tex[i].name + ".add.png"); }));
    view = bounds(scene);
    canvas.width = view.w * SCALE;
    canvas.height = view.h * SCALE;
    start = performance.now();
    pausedAt = 0;
    return true;
  }

  function draw(d) {
    const t = tex[d[0]];
    const img = d[13] === 1 ? t.add || t.img : t.img;
    if (!img) return;
    const [r, g, b, a] = rgba(d[8] === scene.skinMark ? SKIN : d[8] >>> 0);
    if (a === 0) return;
    const sx = d[1] * t.cw, sy = d[2] * t.ch;
    const w = t.cw * d[5], h = t.ch * d[6];
    const [ax, ay] = ALIGN[d[7]] || [0, 0];
    // The camera truncates the position to whole pixels
    const x = Math.trunc(d[3]) - view.x, y = Math.trunc(d[4]) - view.y;
    let src = img, ox = sx, oy = sy;
    if (r !== 255 || g !== 255 || b !== 255) {
      tint.width = t.cw; tint.height = t.ch;
      tctx.globalCompositeOperation = "source-over";
      tctx.drawImage(img, sx, sy, t.cw, t.ch, 0, 0, t.cw, t.ch);
      tctx.globalCompositeOperation = "multiply";
      tctx.fillStyle = `rgb(${r},${g},${b})`;
      tctx.fillRect(0, 0, t.cw, t.ch);
      tctx.globalCompositeOperation = "destination-in";
      tctx.drawImage(img, sx, sy, t.cw, t.ch, 0, 0, t.cw, t.ch);
      src = tint; ox = 0; oy = 0;
    }
    ctx.save();
    ctx.globalCompositeOperation = d[13] === 1 ? "lighter" : "source-over";
    ctx.globalAlpha = a / 255;
    // Rotation is around the position plus the pivot offset
    const px = x + d[10], py = y + d[11];
    ctx.translate(px, py);
    ctx.rotate((d[9] * Math.PI) / 180);
    ctx.translate(-px, -py);
    let dx = x - ax * w, dy = y - ay * h;
    if (d[12] & 1) { ctx.translate(dx + w, 0); ctx.scale(-1, 1); dx = 0; }
    if (d[12] & 2) { ctx.translate(0, dy + h); ctx.scale(1, -1); dy = 0; }
    ctx.drawImage(src, ox, oy, t.cw, t.ch, dx, dy, w, h);
    ctx.restore();
  }


  function frame(now) {
    if (scene && view) {
      const elapsed = paused ? pausedAt : now - start;
      const n = Math.floor(elapsed / scene.frameMs) % scene.frames.length;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
      ctx.imageSmoothingEnabled = false;
      for (const d of scene.frames[n]) draw(d);
      const ev = scene.events.filter((e) => e[1] <= n).pop();
      timeLabel.textContent = `${((n * scene.frameMs) / 1000).toFixed(2)} s${ev ? " · " + ev[0] : ""}`;
    }
    requestAnimationFrame(frame);
  }

  const select = document.getElementById("pve_avatar_effect");
  select.addEventListener("change", () => open(select.value));
  const playBtn = document.getElementById("pve_avatar_play");
  playBtn.addEventListener("click", () => {
    if (paused) { start = performance.now() - pausedAt; paused = false; playBtn.textContent = "Pause"; }
    else { pausedAt = performance.now() - start; paused = true; playBtn.textContent = "Play"; }
  });
  document.getElementById("pve_avatar_restart").addEventListener("click", () => { start = performance.now(); pausedAt = 0; });
  // Open the first effect whose recording exists
  (async () => {
    for (const o of select.options) {
      if (await open(o.value)) { select.value = o.value; break; }
    }
  })();
  requestAnimationFrame(frame);
})();
