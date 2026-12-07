// PvE docs page: the timeline (from assets/data/docs/pve.json), the texture gallery, and the Giant Eye boss drawn
// with the rules of the v4.03 Android client (PVE_Boss and PVE_Boss_Tentacle).
(() => {
  const root = document.documentElement.dataset.root;
  const TEX = root + "assets/docs/pve/";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  // ---------- Timeline ----------
  (async () => {
    const box = document.getElementById("pve_timeline");
    if (!box) return;
    const res = await fetch(root + "assets/data/docs/pve.json");
    if (!res.ok) return void (box.textContent = "Could not load the timeline.");
    const data = await res.json();
    const rows = data.groups
      .slice()
      .sort((a, b) => a.names[0].first.localeCompare(b.names[0].first, "en", { numeric: true }))
      .map((g) => {
        const last = g.last === data.scanned.last ? `${esc(g.last)} <span class="pve-still">(newest checked)</span>` : esc(g.last);
        const names = g.names
          .map((n) => `<li><code>${esc(n.name)}</code> <span class="pve-range">${esc(n.first)}${n.last !== n.first ? "–" + esc(n.last) : ""}</span></li>`)
          .join("");
        return `<tr><td>${esc(g.label)}</td><td class="num">${esc(g.first)}${g.firstDate ? `<br><span class="pve-range">${esc(g.firstDate)}</span>` : ""}</td><td class="num">${last}</td>
          <td><details><summary>${g.names.length} names</summary><ul class="pve-names">${names}</ul></details></td></tr>`;
      })
      .join("");
    const itemsBox = document.getElementById("pve_items");
    if (itemsBox && data.items) {
      const title = (e) => e.replace(/^ITEM_ID_/, "").toLowerCase().split("_").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
      const total = data.items.reduce((n, g) => n + g.items.length, 0);
      itemsBox.innerHTML = `<p class="pve-range">${total} items. "null_item" means the current items.dat has the ID as a blank entry.</p>` +
        data.items.map((g) => `<details class="pve-group"${g.items.length <= 21 ? " open" : ""}><summary>${esc(g.label)} <span class="pve-range">(${g.items.length})</span></summary>
          <table><thead><tr><th>ID</th><th>Name</th><th>Client enum</th><th>Render object</th><th>items.dat</th></tr></thead><tbody>${g.items
            .map((i) => `<tr><td class="num">${i.id}</td><td>${i.named ? `<strong>${esc(i.named)}</strong> <span class="pve-range">(${esc(title(i.enum))})</span>` : esc(title(i.enum))}</td><td><code>${esc(i.enum)}</code></td><td>${i.render ? `<code>${esc(i.render)}</code>` : ""}</td><td>${i.null ? "null_item" : "present"}</td></tr>`)
            .join("")}</tbody></table></details>`).join("");
    }
    box.innerHTML = `<p class="pve-range">Checked:${data.scanned.count} Android builds, ${esc(data.scanned.first)} to ${esc(data.scanned.last)}.</p>
      <table><thead><tr><th>Part</th><th>First</th><th>Last</th><th>Names in the client</th></tr></thead><tbody>${rows}</tbody></table>`;
  })();

  // ---------- Texture gallery ----------
  const GALLERY = [
    ["pv_bos1_body3", "Giant Eye: the eye, plain and red"], ["pv_bos1_body", "Giant Eye: upper shell"], ["pv_bos1_body2", "Giant Eye: lower shell"],
    ["pv_bos1_tent1", "Giant Eye: long tentacle, 4 frames"], ["pv_bos1_tent2", "Giant Eye: middle tentacle"], ["pv_bos1_tent3", "Giant Eye: short tentacle"],
    ["pv_rspdt", "Death and respawn effects"], ["pv_rspdt2", "Death and respawn effects 2"], ["pv_rwds", "Dungeon rewards"],
    ["dun_trees_mainbg", "Dungeon background: trees"], ["dun_trees_back1", "Dungeon background: far trees"], ["dun_leaves_ftop", "Dungeon foreground: leaves"],
    ["dun_roots_fbot", "Dungeon foreground: roots"], ["dun_forst_bg", "Dungeon background colour"], ["dun_spark1_additive", "Dungeon sparkle"],
    ["dun_spark2_additive", "Dungeon sparkle 2"], ["player_longweapon1", "Long weapons"], ["player_cosmetics1", "Cosmetics sheet"],
    ["tiles_page14", "Tile sheet with dungeon blocks"], ["particles5", "Particles"], ["attack_icon", "Attack button"],
    ["gui_store_pvetoken_top", "Store: PvE token header"], ["token_pve_icon_overlay", "PvE token icon"], ["store_buttons31", "Store buttons (\"PVE ITEM\")"],
  ];
  const gallery = document.getElementById("pve_textures");
  if (gallery) {
    gallery.innerHTML = GALLERY.map(([f, label]) =>
      `<figure><a href="${TEX}${f}.png"><img src="${TEX}${f}.png" alt="${esc(label)}" loading="lazy"></a><figcaption><code>${f}</code><br>${esc(label)}</figcaption></figure>`).join("");
  }

  // ---------- Giant Eye boss ----------
  const canvas = document.getElementById("pve_boss");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false; // the client turns smoothing off for every boss surface
  const load = (name) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = TEX + name + ".png"; });

  // eAlignment, and the offset Proton subtracts from the position for each
  const ALIGN = { UPPER_RIGHT: 3, DOWN_RIGHT: 7, RIGHT_CENTER: 8 };
  const alignOffset = (a, w, h) => ({ 3: [w, 0], 7: [w, h], 8: [w, h / 2] })[a] || [0, 0];

  // Random(n), RandomRange(a, b) and RandomRangeFloat(a, b) as in the Proton SDK
  const Random = (n) => Math.floor(Math.random() * n);
  const RandomRange = (a, b) => a + Random(b - a);
  const RandomRangeFloat = (a, b) => a + Math.random() * (b - a);

  // A SurfaceAnim: an image split into frames
  const anim = (img, fw, fh) => ({ img, fw, fh });

  // WorldCamera::RenderWithCameraAnim: frame (fx, fy) at pos, scaled, aligned, rotated (degrees) around pos, tinted by a
  // Proton colour. blend 1 is additive (src alpha, one).
  const tintCanvas = document.createElement("canvas");
  const tctx = tintCanvas.getContext("2d");
  function render(s, fx, fy, pos, scale, align, color, rot, blend = 0) {
    if (!s.img) return;
    const w = s.fw * scale[0], h = s.fh * scale[1];
    const [ox, oy] = alignOffset(align, w, h);
    // Proton's MAKE_RGBA: red in bits 8-15, green 16-23, blue 24-31, alpha 0-7
    const r = (color >>> 8) & 255, g = (color >>> 16) & 255, b = (color >>> 24) & 255, a = color & 255;
    let src = s.img, sx = fx * s.fw, sy = fy * s.fh;
    if (color >>> 0 !== 0xffffffff) {
      // Multiply the frame by the colour; in additive mode the colour's alpha also scales what gets added
      tintCanvas.width = s.fw; tintCanvas.height = s.fh;
      tctx.imageSmoothingEnabled = false;
      tctx.globalCompositeOperation = "source-over";
      tctx.drawImage(s.img, sx, sy, s.fw, s.fh, 0, 0, s.fw, s.fh);
      tctx.globalCompositeOperation = "multiply";
      tctx.fillStyle = `rgb(${r},${g},${b})`;
      tctx.fillRect(0, 0, s.fw, s.fh);
      tctx.globalCompositeOperation = "destination-in";
      tctx.drawImage(s.img, sx, sy, s.fw, s.fh, 0, 0, s.fw, s.fh);
      src = tintCanvas; sx = 0; sy = 0;
    }
    ctx.save();
    ctx.globalCompositeOperation = blend === 1 ? "lighter" : "source-over";
    ctx.globalAlpha = a / 255;
    ctx.translate(pos[0], pos[1]);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.drawImage(src, sx, sy, s.fw, s.fh, -ox, -oy, w, h);
    ctx.restore();
  }

  // GameTimer: the delta is the frame time in ms (capped at 100, averaged over recent frames) divided by 20
  const history = [];
  let lastTime = performance.now(), dt = 1;
  const GetTick = () => Math.floor(performance.now());

  const boss = { pos: [500, 500], state: 0, closeAnimEnd: 0, openAnimEnd: 10000, hitEnd: 0, hitDuration: 300, tentacles: [] };
  let surfaces = null, showAnchors = false;

  function newTentacle(surface, pos, fireChance) {
    // PVE_Boss_Tentacle::PVE_Boss_Tentacle
    return {
      surface, pos, fireChance,
      frameOffset: Random(4),
      angle: RandomRangeFloat(-45, 45),
      speed: RandomRange(1, 3),
      dir: Random(2) === 0,
      scale: [1, 1],
      retract: boss.state === 1,
    };
  }

  function loadSurfacesEyeball() {
    // PVE_Boss::LoadSurfacesEyeball, in the order the boss stores them (0x400: tent1, 0x600: tent2, 0x900: tent3)
    const P = boss.pos, t = [];
    for (let i = 0; i < 4; i++) t.push(newTentacle(surfaces.tent1, [P[0] + 10, P[1] + (i * 150 - 250)], 750));
    for (let i = 0; i < 6; i++) t.push(newTentacle(surfaces.tent2, [P[0] + 10, P[1] + (i * 100 - 250)], 375));
    for (let i = 0; i < 4; i++) t.push(newTentacle(surfaces.tent3, [P[0] - RandomRangeFloat(15, 60), P[1] + (i * 75 - 125)], 187));
    boss.tentacles = t;
  }

  function renderTentacle(t, color, blend) {
    // PVE_Boss_Tentacle::Render
    if (blend === 0) {
      if (t.retract) {
        if (t.angle > -90) t.angle = Math.max(t.angle - dt * t.speed * 2, -90);
      } else {
        t.angle += dt * t.speed * (1 - 2 * (t.dir ? 1 : 0));
        if (t.angle < -45) { t.angle = -45 + Math.abs(t.angle + 45); t.dir = false; }
        else if (t.angle > 45) { t.angle = 45 - (t.angle - 45); t.dir = true; }
      }
    }
    let frame = (Math.floor(GetTick() / 200) & 3) + t.frameOffset;
    if (frame > 3) frame -= 4;
    render(t.surface, 0, frame, t.pos, t.scale, ALIGN.RIGHT_CENTER, color, t.angle, blend);
  }

  function renderBackLayer(now) {
    // PVE_Boss::RenderBackLayer
    let fade = 255, base = 0xffffffff;
    if (now < boss.hitEnd) {
      const elapsed = now - boss.hitEnd + boss.hitDuration;
      fade = Math.trunc((1 - elapsed / boss.hitDuration) * 255);
      base = ((fade << 24) | (fade << 16) | 0xff00 | 0xff) >>> 0;
    }
    let up = boss.state === 0 ? 0 : 45, down = boss.state === 0 ? 0 : -45;
    if (boss.state === 0 && boss.closeAnimEnd > now) {
      const t = (boss.closeAnimEnd - now) / 300;
      up = t * 45; down = t * -45;
    } else if (boss.state === 1 && boss.openAnimEnd - 9700 > now) {
      const t = (boss.openAnimEnd - 9700 - now) / -300 + 1;
      up = t * 45; down = t * -45;
    }
    const S = [2, 2], P = boss.pos;
    render(surfaces.eye, 0, 0, P, S, ALIGN.RIGHT_CENTER, base, 0);
    render(surfaces.shellUp, 0, 0, P, S, ALIGN.DOWN_RIGHT, base, up);
    render(surfaces.shellDown, 0, 0, P, S, ALIGN.UPPER_RIGHT, base, down);
    if (now < boss.hitEnd) {
      const glow = (fade * 0x01010101) >>> 0;
      render(surfaces.eye, 0, 0, P, S, ALIGN.RIGHT_CENTER, glow, 0, 1);
      render(surfaces.shellUp, 0, 0, P, S, ALIGN.DOWN_RIGHT, glow, up, 1);
      render(surfaces.shellDown, 0, 0, P, S, ALIGN.UPPER_RIGHT, glow, down, 1);
    }
  }

  function renderFrontLayer(now) {
    // PVE_Boss::RenderFrontLayer: tent3, then tent2, then tent1, each with an additive glow while hit
    let glow = 0xffffffff;
    if (now < boss.hitEnd) glow = (Math.trunc(((now - boss.hitEnd + boss.hitDuration) / boss.hitDuration) * 255) * 0x01010101) >>> 0;
    const order = [...boss.tentacles.slice(10), ...boss.tentacles.slice(4, 10), ...boss.tentacles.slice(0, 4)];
    for (const t of order) {
      renderTentacle(t, 0xffffffff, 0);
      if (now < boss.hitEnd) renderTentacle(t, glow, 1);
    }
  }

  function toggleVulnerability() {
    // PVE_Boss::ToggleVulnerability
    const now = GetTick();
    if (boss.state === 0) {
      boss.state = 1;
      boss.openAnimEnd = now + 10000;
      for (const t of boss.tentacles) t.retract = true;
    } else {
      for (const t of boss.tentacles) t.retract = false;
      boss.state = 0;
      boss.closeAnimEnd = now + 300;
    }
    document.querySelector('[data-act="toggle"]').textContent = boss.state ? "Close shell" : "Open shell";
  }
  const onHit = () => { boss.hitEnd = GetTick() + boss.hitDuration; }; // PVE_Boss::OnHit

  function frame(time) {
    history.push(Math.min(time - lastTime, 100));
    if (history.length > 10) history.shift();
    lastTime = time;
    dt = history.reduce((a, b) => a + b, 0) / history.length / 20;
    const now = GetTick();
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#12161c";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#262c35";
    ctx.fillRect(boss.pos[0] + 10, 0, canvas.width, canvas.height); // the wall the boss is set in
    renderBackLayer(now);
    renderFrontLayer(now);
    if (showAnchors) {
      ctx.fillStyle = "#ff3b3b";
      for (const p of [boss.pos, ...boss.tentacles.map((t) => t.pos)]) ctx.fillRect(p[0] - 3, p[1] - 3, 6, 6);
    }
    requestAnimationFrame(frame);
  }

  (async () => {
    const [eye, shellUp, shellDown, t1, t2, t3] = await Promise.all(
      ["pv_bos1_body3", "pv_bos1_body", "pv_bos1_body2", "pv_bos1_tent1", "pv_bos1_tent2", "pv_bos1_tent3"].map(load));
    surfaces = {
      eye: anim(eye, 128, 256), shellUp: anim(shellUp, 128, 128), shellDown: anim(shellDown, 128, 128),
      tent1: anim(t1, t1 ? t1.width : 0, 64), tent2: anim(t2, t2 ? t2.width : 0, 64), tent3: anim(t3, t3 ? t3.width : 0, 64),
    };
    loadSurfacesEyeball();
    requestAnimationFrame(frame);
  })();

  canvas.addEventListener("click", onHit);
  document.querySelector(".pve-controls").addEventListener("click", (e) => {
    const act = e.target.closest("[data-act]")?.dataset.act;
    if (act === "toggle") toggleVulnerability();
    else if (act === "hit") onHit();
    else if (act === "reset") loadSurfacesEyeball();
  });
  document.querySelector('[data-act="anchors"]').addEventListener("change", (e) => { showAnchors = e.target.checked; });
})();

// ---------- Render reference (assets/data/docs/pve-renders.json, from emulator probes) ----------
(async () => {
  const box = document.getElementById("pve_renders");
  if (!box) return;
  const root = document.documentElement.dataset.root;
  const res = await fetch(root + "assets/data/docs/pve-renders.json");
  if (!res.ok) return void (box.textContent = "Not available yet.");
  const data = await res.json();
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const ALIGN = ["upper left", "center", "bottom center", "upper right", "bottom left", "upper center", "left center", "bottom right", "right center"];
  const STATES = { idle: "Standing", jump: "Jumping", punch: "Punching" };
  box.innerHTML = data.items.map((it) => {
    const tex = Object.entries(it.textures).map(([t, s]) => `<code>${esc(t)}</code>${s ? ` (${s[0]}×${s[1]} cells)` : ""}`).join(", ");
    const rows = Object.entries(it.states).flatMap(([st, cells]) => cells.map((c, i) =>
      `<tr>${i ? "" : `<td rowspan="${cells.length}">${STATES[st] || st}</td>`}<td><code>${esc(c.tex)}</code></td><td class="num">${c.offset ? (c.offset[0] || c.offset[1] ? `item cell + ${c.offset[0]}, ${c.offset[1]}` : "item cell") : `${c.cell[0]}, ${c.cell[1]}`}</td><td>${ALIGN[c.align] || c.align}</td><td><code>${esc(c.from)}</code></td></tr>`));
    return `<details class="pve-group"><summary>${esc(it.name)} <span class="pve-range">(${it.id}, ${esc(it.slot)}, <code>${esc(it.render)}</code>)</span></summary>
      <p>Textures: ${tex || "none"}</p>
      ${rows.length ? `<table><thead><tr><th>State</th><th>Texture</th><th>Cell</th><th>Anchor</th><th>Drawn by</th></tr></thead><tbody>${rows.join("")}</tbody></table>` : "<p>Draws nothing of its own.</p>"}</details>`;
  }).join("");
  const npc = document.getElementById("pve_render_npcs");
  npc.innerHTML = `<table><thead><tr><th>Enemy</th>${data.npcLists.map((n) => `<th><code>${n}</code></th>`).join("")}</tr></thead><tbody>${
    Object.entries(data.npcs).map(([name, lists]) => `<tr><td>${esc(name)}</td>${data.npcLists.map((_, i) =>
      `<td class="num">${lists[i] ? lists[i].map((c) => `${c[0]}, ${c[1]}`).join("<br>") : "–"}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  const icons = document.getElementById("pve_render_icons");
  icons.innerHTML = `<table><thead><tr><th>Effect</th><th>Kind</th><th>Texture</th><th>Cell size</th><th>Cell</th></tr></thead><tbody>${
    data.icons.map((r) => `<tr><td>${esc(r[0])}</td><td>${r[1]}</td><td><code>${r[2]}</code></td><td class="num">${r[3]}</td><td class="num">${r[4][0]}, ${r[4][1]}</td></tr>`).join("")}</tbody></table>`;
})();
