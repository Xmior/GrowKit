// A player sitting on a chair block, placed the way the client does it (AvatarRenderer::RenderSitting, v5.43), for the
// items.dat editor and its guide. Chair Info is 25 bytes: a switch and six 4-byte numbers.
const ChairView = (() => {
  const root = document.documentElement.dataset.root ?? "", DIR = root + "assets/docs/pve/avatar/";
  const FIELDS = ["Player X", "Player Y", "Armrest cell X", "Armrest cell Y", "Armrest X", "Armrest Y"];
  const SIZE = 96, AT = 32; // the picture is 3 by 3 blocks, with the chair in the middle
  const load = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
  const body = {};
  const part = (name) => body[name] ||= load(`${DIR}${name}.png`);

  function parse(text) {
    const b = String(text || "").trim().split(/\s+/).map((h) => parseInt(h, 16) || 0);
    while (b.length < 25) b.push(0);
    const view = new DataView(Uint8Array.from(b).buffer);
    return { on: b[0] === 1, values: FIELDS.map((_, i) => view.getInt32(1 + i * 4, true)) };
  }
  function bytes({ on, values }) {
    const view = new DataView(new ArrayBuffer(25));
    view.setUint8(0, on ? 1 : 0);
    values.forEach((v, i) => view.setInt32(1 + i * 4, v, true));
    return [...new Uint8Array(view.buffer)].map((b) => b.toString(16).toUpperCase().padStart(2, "0")).join(" ");
  }

  // the picture times the skin color
  function skin(img) {
    if (!img || img.skin) return img?.skin;
    const c = document.createElement("canvas"), g = c.getContext("2d");
    c.width = img.width; c.height = img.height;
    g.drawImage(img, 0, 0);
    g.globalCompositeOperation = "multiply"; g.fillStyle = "rgb(225,172,150)"; g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = "destination-in"; g.drawImage(img, 0, 0);
    return (img.skin = c);
  }
  async function armSheet(path) {
    const name = String(path || "").trim().replace(/^game\//i, "");
    if (!name) return null;
    if (/^player_sit2?\.rttex$/i.test(name)) return part(name.replace(/\.rttex$/i, "").toLowerCase());
    return ItemIcons.loadSheet(ItemIcons.sheetPath(name));
  }

  // chair: a 32x32 canvas or image of the block. Returns whether the armrest's texture was found.
  const turns = new WeakMap();
  async function draw(canvas, chair, { on, values }, arm, left = false) {
    const turn = (turns.get(canvas) || 0) + 1;
    turns.set(canvas, turn);
    const [sit, armPart, eyes, pupils, face, rest] = await Promise.all([part("player_sit"), part("player_arm"), part("player_eyes"), part("player_eyes2"), part("player_face"), on ? armSheet(arm) : null]);
    if (turns.get(canvas) !== turn) return true;
    canvas.width = canvas.height = SIZE;
    const g = canvas.getContext("2d");
    g.imageSmoothingEnabled = false;
    if (chair) g.drawImage(chair, AT, AT, 32, 32);
    if (!on) return true;
    const [px, py, ax, ay, dx, dy] = values, side = left ? -1 : 1;
    const put = (img, sx, sy, w, h, x, y) => { if (img) g.drawImage(img, sx, sy, w, h, x, y, w, h); };
    g.save();
    // the box of a player is 20 x 30, which puts the middle 4 pixels forward of the block's
    g.translate(AT + 16 + side * (4 + px), AT + 23 + py);
    g.scale(side, 1);
    put(skin(armPart), 0, 0, 6, 10, 5, -14);
    put(skin(sit), 0, 0, 32, 32, -16, -40);
    put(eyes, 0, 0, 32, 32, -16, -32);
    put(face, 0, 0, 32, 32, -16, -32);
    if (pupils) { g.save(); g.filter = "brightness(0)"; put(pupils, 0, 0, 32, 32, -16, -32); g.restore(); }
    put(skin(face), 0, 128, 32, 32, -16, -32);
    put(skin(sit), 32, 0, 32, 32, -16, -23);
    put(skin(armPart), 0, 0, 6, 10, -10, -14);
    put(rest, ax * 32, ay * 32, 32, 32, dx - 16, dy - 32);
    g.restore();
    return !String(arm || "").trim() || !!rest;
  }
  return { FIELDS, SIZE, parse, bytes, draw };
})();
