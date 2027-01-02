// Draws a "command|value|" dialog the way the game client does: the client's layout on a virtual game screen, its two
// fonts, its box textures and its texture filtering. Everything is painted into plain RGBA pixels, because a canvas
// rounds text and stretched borders differently in every browser.
const DialogRender = (() => {
  const root = GK.root;
  const WHITE = [255, 255, 255, 255];
  const BUTTON = [135, 184, 204, 255];
  const BUTTON_HOVER = [165, 218, 232, 255];
  const CANCEL = [253, 204, 4, 255];
  const clamp = (v, low, high) => Math.min(high, Math.max(low, v));

  /* Pixels */
  const surface = (width, height, px = new Uint8ClampedArray(width * height * 4)) => ({ width, height, w: width, h: height, px });

  function fromCanvas(canvas) {
    const { width, height } = canvas;
    // A decoded RTTEX keeps its own pixels: a canvas loses colour in nearly transparent ones
    const out = surface(width, height, canvas._rgba || canvas.getContext("2d").getImageData(0, 0, width, height).data);
    if (canvas._original) [out.w, out.h] = canvas._original; // the picture without its power of two padding
    return out;
  }

  async function loadPng(path) {
    const image = new Image();
    image.src = root + path;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.getContext("2d").drawImage(image, 0, 0);
    return fromCanvas(canvas);
  }

  function blend(px, at, r, g, b, a) {
    if (a === 255) {
      px[at] = r; px[at + 1] = g; px[at + 2] = b; px[at + 3] = 255;
      return;
    }
    const under = px[at + 3];
    if (under < 255) {
      const left = (under * (255 - a)) / 255;
      const sum = a + left;
      px[at] = (r * a + px[at] * left) / sum;
      px[at + 1] = (g * a + px[at + 1] * left) / sum;
      px[at + 2] = (b * a + px[at + 2] * left) / sum;
      px[at + 3] = sum;
      return;
    }
    const rest = 255 - a;
    px[at] = Math.floor((r * a + px[at] * rest + 127) / 255);
    px[at + 1] = Math.floor((g * a + px[at + 1] * rest + 127) / 255);
    px[at + 2] = Math.floor((b * a + px[at + 2] * rest + 127) / 255);
  }

  function fillRect(dst, x, y, w, h, [r, g, b, a]) {
    if (!a || w <= 0 || h <= 0) return;
    const x1 = Math.min(dst.width, Math.round(x + w));
    const y1 = Math.min(dst.height, Math.round(y + h));
    for (let py = Math.max(0, Math.round(y)); py < y1; py++) {
      for (let px = Math.max(0, Math.round(x)); px < x1; px++) blend(dst.px, (py * dst.width + px) * 4, r, g, b, a);
    }
  }

  // Where each destination pixel along one axis reads its two source pixels: [first, second, share of the second]
  function axis(start, end, at) {
    const count = Math.max(0, end - start);
    const table = { start, end, low: new Int32Array(count), high: new Int32Array(count), share: new Float64Array(count) };
    for (let i = 0; i < count; i++) {
      const { v, min, max } = at(start + i);
      const c = clamp(v - 0.5, min, max - 1);
      const low = Math.floor(c);
      table.low[i] = v < min - 0.5 || v > max + 0.5 ? -1 : low;
      table.high[i] = Math.min(low + 1, max - 1);
      table.share[i] = c - low;
    }
    return table;
  }

  // Bilinear copy, weighted by alpha so clear pixels add no dark edge. tint multiplies the picture; flat paints only its shape.
  function paint(dst, src, columns, rows, tint, opacity, flat) {
    const p = src.px;
    const out = dst.px;
    const [tr, tg, tb] = tint;
    const plain = tr === 255 && tg === 255 && tb === 255;
    const opaque = plain && !flat && opacity === 1;
    for (let py = rows.start; py < rows.end; py++) {
      const j = py - rows.start;
      if (rows.low[j] < 0) continue;
      const top = rows.low[j] * src.width;
      const bottom = rows.high[j] * src.width;
      const fy = rows.share[j];
      for (let px = columns.start; px < columns.end; px++) {
        const i = px - columns.start;
        const x0 = columns.low[i];
        if (x0 < 0) continue;
        const x1 = columns.high[i];
        const fx = columns.share[i];
        const i00 = (top + x0) * 4, i10 = (top + x1) * 4, i01 = (bottom + x0) * 4, i11 = (bottom + x1) * 4;
        const all = p[i00 + 3] + p[i10 + 3] + p[i01 + 3] + p[i11 + 3];
        if (!all) continue; // most of a letter's box is empty
        const f11 = fx * fy, f10 = fx - f11, f01 = fy - f11, f00 = 1 - fx - f01;
        if (all === 1020 && opaque) {
          const at = (py * dst.width + px) * 4; // the array rounds by itself
          out[at] = p[i00] * f00 + p[i10] * f10 + p[i01] * f01 + p[i11] * f11;
          out[at + 1] = p[i00 + 1] * f00 + p[i10 + 1] * f10 + p[i01 + 1] * f01 + p[i11 + 1] * f11;
          out[at + 2] = p[i00 + 2] * f00 + p[i10 + 2] * f10 + p[i01 + 2] * f01 + p[i11 + 2] * f11;
          out[at + 3] = 255;
          continue;
        }
        const a00 = p[i00 + 3] * f00;
        const a10 = p[i10 + 3] * f10;
        const a01 = p[i01 + 3] * f01;
        const a11 = p[i11 + 3] * f11;
        const sum = a00 + a10 + a01 + a11;
        const a = Math.round(Math.round(sum) * opacity);
        if (!a) continue;
        let r = tr, g = tg, b = tb;
        if (!flat) {
          r = Math.round((p[i00] * a00 + p[i10] * a10 + p[i01] * a01 + p[i11] * a11) / sum);
          g = Math.round((p[i00 + 1] * a00 + p[i10 + 1] * a10 + p[i01 + 1] * a01 + p[i11 + 1] * a11) / sum);
          b = Math.round((p[i00 + 2] * a00 + p[i10 + 2] * a10 + p[i01 + 2] * a01 + p[i11 + 2] * a11) / sum);
          if (!plain) {
            r = Math.floor((r * tr + 127) / 255);
            g = Math.floor((g * tg + 127) / 255);
            b = Math.floor((b * tb + 127) / 255);
          }
        }
        blend(out, (py * dst.width + px) * 4, r, g, b, a);
      }
    }
  }

  // Everything in a dialog is painted once on a layer of its own. Scrolling moves it by full pixels, so the layer is kept.
  const layers = new Map();
  const LAYER_LIMIT = 800;
  const MARGIN = 16; // letters and shadows reach a little outside their line
  function drawLayer(dst, step, x, y) {
    const left = Math.floor(x);
    const top = Math.floor(y);
    const fx = x - left;
    const fy = y - top;
    const key = [step.id, step.w, step.h, fx.toFixed(3), fy.toFixed(3)].join();
    let layer = layers.get(key);
    if (!layer) {
      if (layers.size >= LAYER_LIMIT) layers.clear();
      layer = surface(Math.ceil(fx + step.w) + MARGIN * 2, Math.ceil(fy + step.h) + MARGIN * 2);
      step.paint(layer, fx + MARGIN, fy + MARGIN);
      layers.set(key, layer);
    }
    const ox = left - MARGIN;
    const oy = top - MARGIN;
    const x0 = Math.max(0, -ox);
    const x1 = Math.min(layer.width, dst.width - ox);
    const y1 = Math.min(layer.height, dst.height - oy);
    const px = layer.px;
    for (let row = Math.max(0, -oy); row < y1; row++) {
      let from = (row * layer.width + x0) * 4;
      let to = ((row + oy) * dst.width + x0 + ox) * 4;
      for (let i = x0; i < x1; i++, from += 4, to += 4) {
        const a = px[from + 3];
        if (a) blend(dst.px, to, px[from], px[from + 1], px[from + 2], a);
      }
    }
  }

  function blit(dst, src, sx, sy, sw, sh, x, y, w, h, tint = WHITE, smooth = true) {
    if (!src || w <= 0.25 || h <= 0.25 || !tint[3]) return;
    const line = (at, size, from, count, limit) => axis(Math.max(0, Math.floor(at)), Math.min(limit, Math.ceil(at + size)), (p) => {
      const t = (p + 0.5 - at) / size;
      const v = from + t * count;
      return { v: t < 0 || t >= 1 ? -9 : smooth ? v : Math.floor(v) + 0.5, min: from, max: from + count };
    });
    const columns = line(x, w, sx, Math.min(sw, src.width - sx), dst.width);
    const rows = line(y, h, sy, Math.min(sh, src.height - sy), dst.height);
    paint(dst, src, columns, rows, tint, tint[3] / 255, false);
  }

  /* Text */
  // Dialog files are read one byte per character, so the UTF-8 of a Growmoji is joined back here
  function codePoints(text) {
    const out = [];
    for (let i = 0; i < text.length;) {
      const c = text.charCodeAt(i);
      const extra = c > 0xff ? 0 : (c & 0xe0) === 0xc0 ? 1 : (c & 0xf0) === 0xe0 ? 2 : (c & 0xf8) === 0xf0 ? 3 : 0;
      let joined = extra && i + extra < text.length;
      for (let k = 1; joined && k <= extra; k++) joined = (text.charCodeAt(i + k) & 0xffc0) === 0x80; // not for a lone ö
      if (joined) {
        let code = c & (0x3f >> extra);
        for (let k = 1; k <= extra; k++) code = (code << 6) | (text.charCodeAt(i + k) & 0x3f);
        out.push(code);
        i += extra + 1;
      } else {
        out.push(text.codePointAt(i));
        i += c >= 0xd800 && c < 0xdc00 ? 2 : 1;
      }
    }
    return out;
  }

  // Codes that are not in the font's own table
  const COLORS = { b: [18, 18, 18, 255] };
  const FALLBACK_COLOR = [255, 252, 197, 255];
  const TICK = 96;
  const SPACE = 32;

  class Font {
    static async load(path) {
      const response = await fetch(root + path);
      if (!response.ok) throw new Error(`${path} was not found.`);
      const bytes = RT.unpack(new Uint8Array(await response.arrayBuffer()));
      if (RT.magic(bytes) !== "RTFONT") throw new Error("Not a valid RTFONT file.");
      return new Font(bytes);
    }

    constructor(bytes) {
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      this.height = view.getInt16(10, true);
      this.first = view.getInt16(18, true);
      const count = view.getInt16(20, true) - this.first;
      this.blank = view.getInt16(22, true);
      this.spaceGlyph = this.first < 33 && this.first + count > 32;
      const states = view.getInt16(24, true);
      const kernings = view.getInt16(26, true);
      let pos = 152;
      this.glyphs = Array.from({ length: count }, (_, i) => {
        const [x, y, w, h, ox, oy] = [0, 2, 4, 6, 8, 10].map((o) => view.getInt16(pos + i * 32 + o, true));
        return { x, y, w, h, ox, oy, advance: view.getInt16(pos + i * 32 + 28, true) || w };
      });
      pos += count * 32;
      this.kernings = new Map();
      for (let i = 0; i < kernings; i++, pos += 6) this.kernings.set((view.getUint16(pos, true) << 8) + view.getUint16(pos + 2, true), view.getInt8(pos + 4));
      this.colors = { ...COLORS };
      for (let i = 0; i < states; i++, pos += 8) this.colors[String.fromCharCode(bytes[pos + 4])] = [bytes[pos + 1], bytes[pos + 2], bytes[pos + 3], 255];
      const atlas = RT.decodeTexture(RT.unpack(bytes.subarray(pos)));
      this.atlas = surface(atlas.width, atlas.height, atlas.rgba);
    }

    advance(code, previous) {
      if (code === SPACE && !this.spaceGlyph) return this.blank;
      const glyph = this.glyphs[code - this.first];
      return glyph ? glyph.advance + (previous ? this.kernings.get((previous << 8) + code) || 0 : 0) : 0;
    }

    // Kerning counts only between two characters that have a glyph
    links(code) {
      return (code !== SPACE || this.spaceGlyph) && this.glyphs[code - this.first] ? code : 0;
    }

    measure(text, scale) {
      const codes = codePoints(text);
      let x = 0, width = 0, height = 0, line = 0, previous = 0;
      for (let i = 0; i < codes.length; i++) {
        const code = codes[i];
        if (code === 10) {
          width = Math.max(width, x);
          x = previous = 0;
          line++;
        } else if (code === TICK && codes[i + 1] < 128) i++;
        else {
          x += this.advance(code, previous) * scale;
          previous = this.links(code);
          const glyph = previous && this.glyphs[code - this.first];
          if (glyph) height = Math.max(height, line * this.height * scale + (glyph.oy + glyph.h) * scale);
        }
      }
      return { w: Math.max(width, x), h: height };
    }

    // Splits text into lines of { codes, width }, and repeats the open colour codes on every new line
    wrap(text, maxWidth, scale) {
      const limit = Math.max(20, maxWidth);
      const codes = codePoints(text);
      const lines = [];
      let stack = [], line = [], width = 0, previous = 0, stop = null;
      const start = () => {
        line = stack.flatMap((c) => [TICK, c]);
        width = previous = 0;
        stop = null;
      };
      for (let i = 0; i < codes.length;) {
        const code = codes[i];
        if (code === 13) { i++; continue; }
        if (code === 10) {
          lines.push({ codes: line, width });
          start();
          i++;
          continue;
        }
        if (code === TICK && i + 1 < codes.length) {
          const next = codes[i + 1];
          line.push(TICK, next);
          stack = next === TICK ? stack.slice(0, -1) : [...stack, next];
          i += 2;
          continue;
        }
        const step = this.advance(code, previous) * scale;
        if (code !== SPACE && width > 0 && width + step > limit) {
          if (stop) {
            const head = line.slice(0, stop.length);
            while (head[head.length - 1] === SPACE) head.pop();
            lines.push({ codes: head, width: stop.width });
            stack = stop.stack;
            i = stop.next;
          } else lines.push({ codes: line, width });
          start();
          continue;
        }
        line.push(code);
        width += step;
        previous = this.links(code) || (code === SPACE ? 0 : previous);
        i++;
        if (code === SPACE) stop = { length: line.length, width, stack, next: i };
      }
      if (line.length || !lines.length) lines.push({ codes: line, width });
      return lines;
    }

    draw(dst, text, x, y, scale, alpha, shadow) {
      const codes = typeof text === "string" ? codePoints(text) : text;
      if (shadow) {
        const off = Math.max(1, 1.5 * scale);
        this.pass(dst, codes, x + off, y + off, scale, alpha, [0, 0, 0, shadow]);
      }
      this.pass(dst, codes, x, y, scale, alpha, null);
    }

    pass(dst, codes, x, y, scale, alpha, solid) {
      const stack = [solid || WHITE];
      let penX = x, penY = y, previous = 0;
      for (let i = 0; i < codes.length; i++) {
        const code = codes[i];
        if (code === 13) continue;
        if (code === 10) {
          penX = x;
          penY += this.height * scale;
          previous = 0;
          continue;
        }
        if (code === TICK && i + 1 < codes.length) {
          const next = codes[++i];
          if (solid) continue;
          if (next !== TICK) stack.push(this.colors[String.fromCodePoint(next)] || FALLBACK_COLOR);
          else if (stack.length > 1) stack.pop();
          continue;
        }
        const link = this.links(code);
        const advance = this.advance(code, previous) * scale;
        const glyph = link && this.glyphs[code - this.first];
        if (glyph) {
          if (glyph.w > 0 && glyph.h > 0) this.glyph(dst, glyph, penX + advance - glyph.advance * scale + glyph.ox * scale, penY + glyph.oy * scale, scale, stack[stack.length - 1], alpha, solid);
        }
        penX += advance;
        previous = link;
      }
    }

    glyph(dst, g, x, y, scale, color, alpha, solid) {
      const line = (at, size, from, limit, edge) => axis(Math.max(0, Math.floor(at)), Math.min(limit, Math.ceil(at + size * scale)),
        (p) => ({ v: from + (p + 0.5 - at) / scale, min: from, max: Math.min(edge, from + size) }));
      paint(dst, this.atlas, line(x, g.w, g.x, dst.width, this.atlas.width), line(y, g.h, g.y, dst.height, this.atlas.height), color, (color[3] / 255) * alpha, solid);
    }
  }

  /* Game files */
  let assets = null;
  let assetsReady = null;
  function load() {
    return assetsReady ||= (async () => {
      const [small, big, frame, solid, check, cross, itembox, achieve, achieve2, world] = await Promise.all([
        Font.load("assets/interface/font_century_gothicx2.rtfont"),
        Font.load("assets/interface/font_century_gothic_bigx2.rtfont"),
        ...["assets/img/gui_box_white.png", "assets/img/gui_box_upwhite.png", "assets/img/checkbox_game.png", "assets/interface/cross.png",
          "assets/game/gui_itembox.png", "assets/img/achieve_icons.png", "assets/img/achieve_icons2.png"].map(loadPng),
        loadPng("assets/img/dialog_background.webp").catch(() => null),
      ]);
      assets = { small, big, frame, solid, check, cross, itembox, achieve: [achieve, achieve2], world };
    })();
  }

  // The client asks for a number of text lines per screen, and takes the big font once the small one would be enlarged
  function pickFont(screenH, lines) {
    const scale = screenH / lines / assets.small.height;
    return scale <= 1 ? [assets.small, scale] : [assets.big, screenH / lines / assets.big.height];
  }

  // gui_box textures are 3 x 3 cells of 10 pixels. The middle is never drawn: it is filled with the background colour.
  function drawBox(dst, x, y, w, h, background, border, isButton) {
    if (w <= 2 || h <= 2) return;
    if (!isButton && w > 13 && h > 14) fillRect(dst, x + 6, y + 7, w - 13, h - 14, background);
    const cell = Math.min(10, w / 2, h / 2);
    const columns = [[x, cell], [x + cell, w - cell * 2], [x + w - cell, cell]];
    const rows = [[y, cell], [y + cell, h - cell * 2], [y + h - cell, cell]];
    rows.forEach(([dy, dh], row) => columns.forEach(([dx, dw], column) => {
      if (row !== 1 || column !== 1) blit(dst, isButton ? assets.solid : assets.frame, column * 10, row * 10, 10, 10, dx, dy, dw, dh, border);
    }));
    if (isButton && w > 15 && h > 16) fillRect(dst, x + 7, y + 8, w - 15, h - 16, background);
  }

  const SEED = 19;
  function drawItem(dst, icons, id, x, y, size, frame, alpha) {
    const tint = [255, 255, 255, Math.round(clamp(alpha, 0, 1) * 255)];
    let scale = size / 32;
    if (frame >= 0) {
      scale *= 0.8;
      x += (size - 32 * scale) / 2;
      y += (size - 32 * scale) / 2;
      const cell = frame === 9 ? 9 : frame === 10 ? 11 : frame;
      blit(dst, assets.itembox, (cell % 3) * 40, Math.floor(cell / 3) * 40, 40, 40, x - 4 * scale, y - 4 * scale, 40 * scale, 40 * scale, tint);
    }
    const icon = icons.get(id);
    if (!icon) return;
    // Seeds are 16 pixels wide in the client, in the middle of the 32 pixel cell
    const inset = icon.seed ? 8 * scale : 0;
    blit(dst, icon.image, 0, 0, 32, 32, x + inset, y + inset, 32 * scale - inset * 2, 32 * scale - inset * 2, tint, false);
  }

  /* Reading the file */
  const FRAMES = { blue: 0, frame: 0, beige: 1, red: 2, green: 3, yellow: 4, purple: 5, orange: 6, grey: 7, white: 8, pink: 9, gold: 9, redFavTab: 10 };
  const FLAG_FRAMES = [["staticBlueFrame", 0], ["staticYellowFrame", 4], ["staticPurpleFrame", 5], ["staticGreyFrame", 7], ["frame", 0]];
  const flagFrame = (flags) => (FLAG_FRAMES.find(([name]) => flags.includes(name)) || [0, -1])[1];
  const number = (text, fallback = 0) => { const v = parseFloat(text); return Number.isNaN(v) ? fallback : v; };
  const integer = (text, fallback = 0) => { const v = parseInt(text, 10); return Number.isNaN(v) ? fallback : v; };
  const properties = (text) => Object.fromEntries((text || "").split(";").map((part) => part.trim()).filter((part) => part.includes(":")).map((part) => {
    const at = part.indexOf(":");
    return [part.slice(0, at).trim(), part.slice(at + 1).trim()];
  }));
  const breaks = (text) => (text || "").replaceAll("<CR>", "\n");
  function colorList(text, fallback) {
    const parts = (text || "").split(",");
    return parts.length < 3 ? fallback : fallback.map((v, i) => clamp(integer(parts[i], v), 0, 255));
  }
  // Colours in the client are numbers with blue in the highest byte and alpha in the lowest
  function packedColor(text) {
    const v = integer(text, 0xccb887ff) >>> 0;
    return [(v >>> 8) & 255, (v >>> 16) & 255, v >>> 24, v & 255];
  }

  // The game stops at a line with fewer values than its command needs
  const NEEDED = { add_button: 4, add_url_button: 6, add_image_button: 6, add_achieve: 5 };
  const SILENT = new Set(["embed_data", "set_survey_enabled"]);

  function parse(source) {
    const dialog = { background: [43, 125, 159, 210], border: [...BUTTON], resize: true, exit: false, cancel: "", ok: "", elements: [], problems: [] };
    let color = "$";
    const colored = (text) => `\`${color}${breaks(text)}\`\``;
    const add = (kind, values = {}) => dialog.elements.push({ kind, ...values });

    source.replace(/\\n/g, "\n").split("\n").forEach((raw, index) => {
      const line = raw.replace(/^[ \t\r]+|[ \t\r]+$/g, "");
      if (!line) return;
      const f = line.split("|");
      const command = f[0].trim();
      const at = (i) => f[i] ?? "";
      const tag = (i) => at(i).trim();
      if (NEEDED[command] > f.length) {
        dialog.problems.push(`Line ${index + 1}: ${command} needs at least ${NEEDED[command]} values, so the game rejects it.`);
        return;
      }
      switch (command) {
        case "set_default_color": {
          const code = tag(1);
          if (code) color = code[0] === "`" && code.length > 1 ? code[1] : code[0];
          break;
        }
        case "set_bg_color": dialog.background = colorList(f[1], dialog.background); break;
        case "set_border_color": dialog.border = colorList(f[1], dialog.border); break;
        case "disable_resize": dialog.resize = false; break;
        case "add_quick_exit": dialog.exit = true; break;
        case "end_dialog": dialog.cancel = breaks(f[2]); dialog.ok = breaks(f[3]); break;
        case "text_scaling_string": add("scaling", { text: at(1) }); break;
        case "set_labelXMult": add("labelMult", { x: number(f[1], 1.5) || 1.5 }); break;
        case "add_label_with_icon": case "add_label_icon": case "add_label_with_ele_icon": case "add_dual_layer_icon_label": {
          const options = properties(f[5]);
          add("label", { size: tag(1), text: colored(f[2]), align: tag(3), item: integer(f[4]), frame: options.iconFrame ? 0 : -1, disabled: options.state === "disabled" });
          break;
        }
        case "add_label_with_icon_button":
          add("label", { size: tag(1), text: colored(f[2]), align: tag(3), item: integer(f[4]), name: at(5), frame: Math.max(0, flagFrame(at(6))) });
          break;
        case "add_label": case "add_inline_label": case "add_label_with_counter":
          add("label", { size: tag(1), text: colored(f[2]), align: tag(3), item: 0 });
          break;
        case "add_textbox": add("text", { lines: 20, text: colored(f[1]), align: tag(2) }); break;
        case "add_custom_textbox": {
          const p = properties(f[2]);
          add("text", { lines: p.size ? labelLines(p.size) : 20, text: colored(f[1]), align: p.alignment, opacity: p.state === "disabled" ? 0.2 : 1 });
          break;
        }
        case "add_smalltext": case "add_smalltext_forced": add("text", { lines: 27, text: colored(f[1]), align: tag(2) }); break;
        case "add_smalltext_forced_alpha": add("text", { lines: 27, text: colored(f[1]), align: tag(3), opacity: clamp(number(f[2], 1), 0, 1) }); break;
        case "add_spacer": add("spacer", { size: tag(1) }); break;
        case "add_layout_spacer": add("layoutSpacer", { layout: tag(1) }); break;
        case "add_checkbox": case "dud_checkbox":
          add("checkbox", { name: command === "add_checkbox" ? at(1) : "", text: colored(f[2]), checked: !["", "0"].includes(tag(3)) });
          break;
        case "add_checkicon":
          add("icon", { name: at(1), toggle: true, text: colored(f[2]), frame: flagFrame(at(3)), item: integer(f[4]), count: at(5), checked: tag(6) === "1" });
          break;
        case "add_button_with_icon": {
          const end = ["END_LIST", "END_ROW"].includes(at(2)) ? at(2) : "";
          add(end ? "iconRowEnd" : "icon", { end, name: at(1), text: at(2) && colored(f[2]), frame: flagFrame(at(3)), disabled: at(3).includes("disabled"), item: integer(f[4]), count: at(5),
            countLabel: at(3).includes("is_count_label"), tight: at(3).includes("no_padding_x") });
          break;
        }
        case "add_text_input": case "add_text_input_password": case "add_text_box_input":
          add("input", { name: at(1), text: at(2) && colored(f[2]), value: at(3), max: Math.max(1, integer(f[4], 20)), password: command === "add_text_input_password" });
          break;
        case "add_button": case "add_url_button": case "add_community_button": case "add_small_font_button":
          add("button", { name: at(1), text: colored(f[2]), small: command === "add_small_font_button", disabled: at(3).includes("off") });
          break;
        case "add_item_picker": case "add_confirm_item_picker": case "add_player_picker":
          add("button", { name: at(1), text: colored(f[2]) });
          break;
        case "add_image_button":
          add("imageButton", { name: at(1), image: at(2), layout: tag(3), x: number(f[6]) });
          break;
        case "add_image": add("image", { image: at(1), scale: number(f[4], 1) }); break;
        case "add_achieve": case "add_achieve_button":
          add("achieve", { title: colored(f[1]), text: colored(f[2]), align: tag(3), icon: integer(f[4], -1) });
          break;
        case "add_player_info": case "add_player_info_small": {
          const level = integer(f[2]);
          const done = level >= 125;
          add("progress", { text: colored(f[1]), lines: command === "add_player_info" ? 13 : 20, before: `Level ${level}`, after: done ? "(MAX!)" : `(${integer(f[3])}/${integer(f[4])})`,
            ratio: done ? 1 : integer(f[3]) / Math.max(1, integer(f[4])), color: WHITE });
          break;
        }
        case "add_progress_bar":
          add("progress", { text: colored(f[1]), lines: tag(2) === "small" ? 27 : 13, before: breaks(f[3]), after: breaks(f[6]), ratio: integer(f[4]) / Math.max(1, integer(f[5])), color: packedColor(f[7]) });
          break;
        case "add_custom_button": {
          const p = properties(f[2]);
          const margin = (p.margin || "").split(",");
          add("customButton", { name: at(1), text: breaks(p.textLabel), width: number(p.width), maxWidth: number(p.max_width), item: integer(p.icon), image: p.image || "",
            disabled: p.state === "disabled", frame: FRAMES[p.border] ?? -1, background: p.middle_colour ? packedColor(p.middle_colour) : BUTTON,
            border: p.border_colour ? packedColor(p.border_colour) : BUTTON, opacity: clamp(number(p.opacity, 1), 0, 1), shift: (p.margin_rself || "0,0").split(",").map((v) => number(v)), anchor: p.anchor || "",
            left: number(p.left), top: number(p.top), placed: "left" in p || "top" in p, margin: margin.length > 1 ? margin.map((v) => number(v)) : null, display: p.display || "" });
          break;
        }
        case "add_custom_label": {
          const p = properties(f[2]);
          add("customLabel", { text: breaks(f[1]), target: p.target || "", left: number(p.left), top: number(p.top), size: p.size || "small", align: integer(p.alignment, 1), disabled: p.state === "disabled" });
          break;
        }
        case "add_custom_margin": case "add_custom_spacer": case "set_custom_spacing": {
          const p = properties(f[1]);
          add({ set_custom_spacing: "spacing", add_custom_spacer: "share", add_custom_margin: "move" }[command], { x: number(p.x), y: number(p.y) });
          break;
        }
        case "add_custom_break": add("break"); break;
        case "reset_placement_x": add("resetX"); break;
        case "set_custom_start": add("start", { x: number(properties(f[1]).x) }); break;
        default:
          if (!SILENT.has(command) && !/^(#|\/\/)/.test(command)) dialog.problems.push(`Line ${index + 1}: ${command.slice(0, 40)} is not drawn by this preview.`);
      }
    });
    return dialog;
  }

  const labelLines = (size) => ({ tiny: 39, large: 13, big: 13, medium: 20 })[size] || 27;

  /* Layout: GenericDialogMenuCreate in the client. Returns paint steps, bounds and the areas that can be clicked. */
  let pictureCount = 0;
  const ANCHORS = [[0, 0], [0.5, 0.5], [0.5, 1], [1, 0], [0, 1], [0.5, 0], [0, 0.5], [1, 1], [1, 0.5]];
  const GAPS = { 3: 20, 5: 10, 7: 25 };
  function imageLayout(layout) {
    const match = /^(.*?)imageslayout(.*)$/.exec(layout);
    if (!match) return { columns: 1, gap: 20, fit: layout === "bannerlayout" };
    const columns = Math.max(1, integer(match[1]));
    return { columns, gap: match[2] ? integer(match[2]) : GAPS[columns] || 0, fit: columns > 1 };
  }

  function layout(dialog, screenW, screenH, state, media) {
    const ipadX = (v) => (screenW * v) / 1024;
    const ipadY = (v) => (screenH * v) / 768;
    const marginY = ipadX(28);
    const marginX = Math.max(marginY, screenW * 0.05);
    const insetX = (screenW * 5) / 480;
    const insetY = (screenH * 5) / 320;
    const maxW = screenW - marginX * 2;
    const maxScrollW = maxW - (insetX * 2 + 10);
    const maxScrollH = screenH - marginY * 2 - insetY * 2;
    const available = maxW - 60;

    const steps = [];
    const bounds = { x0: 0, y0: 0, x1: 0, y1: 0, any: false };
    const named = new Map();
    let lastCustom = null;
    let startX = 5, x = 5, y = 5;
    let spacingX = 0, spacingY = 0, labelMult = 1.5, scaling = "";
    let column = 0, rowHeight = 0; // the open row of add_image_button

    const reach = (bx, by, w, h) => {
      if (w <= 0 && h <= 0) return;
      bounds.x0 = Math.min(bounds.x0, bx);
      bounds.y0 = Math.min(bounds.y0, by);
      bounds.x1 = bounds.any ? Math.max(bounds.x1, bx + w) : bx + w;
      bounds.y1 = bounds.any ? Math.max(bounds.y1, by + h) : by + h;
      bounds.any = true;
    };
    const step = (id, sx, sy, w, h, paint, hit = null) => steps.push({ id: id.join("|"), x: sx, y: sy, w, h, paint, hit });
    const hitOf = (type, el) => (el.name && !el.disabled ? { type, name: el.name } : null);
    const textStep = (font, scale, text, tx, ty, w, h, { alpha = 1, shadow = 0, hit = null } = {}) =>
      step(["text", font.height, scale, alpha, shadow, text], tx, ty, w, h, (dst, px, py) => font.draw(dst, text, px, py, scale, alpha, shadow), hit);
    const itemStep = (el, ix, iy, size, alpha, hit) =>
      step(["item", el.item, media.icons.has(el.item), el.frame, alpha], ix, iy, size, size, (dst, px, py) => drawItem(dst, media.icons, el.item, px, py, size, el.frame, alpha), hit);
    const imageStep = (image, ix, iy, w, h, alpha, hit) =>
      step(["picture", image.id ||= ++pictureCount, alpha], ix, iy, w, h, (dst, px, py) => blit(dst, image, 0, 0, image.w, image.h, px, py, w, h, [255, 255, 255, Math.round(alpha * 255)]), hit);

    // Text is measured over the whole width first, then its box gets 10 pixels more than the longest line, up to a limit
    const boxWidth = (font, scale, text, limit) => Math.min(Math.max(...font.wrap(text, available, scale).map((l) => l.width)) + 10, limit);
    const wrapped = (font, scale, text, tx, ty, width, center, alpha) => {
      const lines = font.wrap(text, width, scale);
      const height = font.height * scale;
      lines.forEach((line, i) => textStep(font, scale, line.codes, center ? tx - line.width / 2 : tx, ty + i * height, line.width, height, { alpha }));
      const w = Math.min(Math.max(...lines.map((l) => l.width)) + 10, width);
      reach(center ? tx - w / 2 : tx, ty, w, lines.length * height);
      return lines.length * height;
    };

    // The client's rectangle for a text button. Returns where it ended up.
    const textButton = (text, tx, ty, font, scale, { background, border = background, hit, alpha = 1 }) => {
      const size = font.measure(text, scale);
      const h = Math.max(size.h, font.height * scale);
      const box = { x: tx - 10 > 0 ? tx - 10 : 5, y: ty - 6, w: size.w + 20, h: h + 18 };
      step(["button", background, border], box.x, box.y, box.w, box.h, (dst, px, py) => drawBox(dst, px, py, box.w, box.h, background, border, true), hit);
      textStep(font, scale, text, tx, ty, size.w, h, { alpha, shadow: 150 });
      return { ...box, text: { x: tx, y: ty, w: size.w, h } };
    };
    const buttonScale = screenH / 15.6 / assets.big.height;
    const isHovered = (el) => el.name && el.name === state.hover;

    // Size of an icon with its label, which is made smaller when it is wider than the icon's place in the row
    const iconParts = (el) => {
      const size = (screenH / 13) * 1.5;
      const cell = size * labelMult;
      const [font, base] = pickFont(screenH, 27);
      let scale = base;
      if (el.text && !el.countLabel) {
        const widest = font.measure(scaling || el.text, base).w;
        if (widest > cell - 5) scale *= (cell - 5) / widest;
      }
      return { size, cell, font, base, scale, label: el.text ? font.measure(el.text, scale).w : 0, height: el.text ? font.height * scale : 0 };
    };

    // Moves on to the next image column, and below the row after its last one
    const nextColumn = (columns) => {
      if (column === columns - 1) {
        y += rowHeight;
        rowHeight = 0;
      }
      column = (column + 1) % columns;
    };

    const place = {
      scaling(el) { scaling = el.text; },
      labelMult(el) { labelMult = el.x; },
      start(el) { startX = el.x; }, // not scaled to the screen, and x stays until the next row
      resetX() { x = startX; },
      move(el) { x += ipadX(el.x); y += ipadY(el.y); },
      share(el) { x += available * el.x; y += (screenH - marginY * 2) * el.y; },
      spacing(el) { spacingX = el.x; spacingY = el.y; },
      break() {
        if (!lastCustom || y >= lastCustom.y + lastCustom.h) return;
        y = lastCustom.y + lastCustom.h;
        x = startX;
      },
      // Only these lines end a row of icons. Without one the game draws the next element over the row.
      iconRowEnd(el) {
        const { size, height } = iconParts(el);
        y += size + (el.end === "END_LIST" ? height + ipadY(8) : 0);
        x = startX;
      },

      spacer(el) {
        y += (el.size === "big" ? assets.big : assets.small).height;
        reach(x, y, 1, 0);
      },

      label(el) {
        const [font, scale] = pickFont(screenH, el.size === "big" ? 13 : 20);
        const height = font.height * scale;
        const center = el.align === "center";
        const alpha = el.disabled ? 0.2 : 1;
        let tx = center ? available / 2 : x + 10;
        if (el.item) {
          itemStep(el, tx, y, height, alpha, hitOf("button", el));
          reach(tx, y, height, height);
          tx += height + ipadX(16);
        }
        y += wrapped(font, scale, el.text, tx, y, boxWidth(font, scale, el.text, available - height), center, alpha);
      },

      text(el) {
        const [font, scale] = pickFont(screenH, el.lines);
        const center = el.align === "center";
        y += 5 + wrapped(font, scale, el.text, center ? available / 2 : x + 10, y, available, center, el.opacity ?? 1);
      },

      checkbox(el) {
        y += 5;
        const font = assets.small;
        const size = Math.max(24, 2 * font.measure("BW", 1).h);
        const checked = state.checks.get(el.name) ?? el.checked;
        const bx = x + 10;
        const tx = bx + size + (screenW * 8) / 480;
        const hit = hitOf("check", { ...el, checked });
        step(["check", checked], bx, y, size, size, (dst, px, py) => blit(dst, assets.check, checked ? 32 : 0, 0, 32, 32, px, py, size, size), hit);
        const lines = font.wrap(el.text, available * 0.95, 1);
        const height = lines.length * font.height;
        lines.forEach((line, i) => textStep(font, 1, line.codes, tx, y + size * 0.45 - height / 2 + i * font.height, line.width, font.height, { hit }));
        // The client adds the text to the size of the box in both directions
        reach(bx, y, tx - bx + Math.max(...lines.map((l) => l.width)), size + height);
        y += size + height + 5;
      },

      input(el) {
        y += 5;
        const [font, scale] = pickFont(screenH, 20);
        const height = font.height * scale;
        let bx = x + 10;
        if (el.text) {
          const { w } = font.measure(el.text, scale);
          textStep(font, scale, el.text, bx, y + ipadY(5), w, height);
          reach(bx, y, w, height);
          bx += w + 10;
        }
        const wanted = font.measure("w", scale).w * el.max;
        const w = (bx + wanted + 10 >= available ? Math.max(60, available - bx - 20) : wanted) + 10;
        const h = Math.max(30, height * 1.3);
        const focused = el.name && el.name === state.focus;
        step(["input", focused], bx, y, w, h, (dst, px, py) => drawBox(dst, px, py, w, h, [43, 125, 159, 160], focused ? [255, 240, 150, 255] : BUTTON, false), hitOf("input", el));
        const value = state.inputs.get(el.name) ?? el.value;
        const shown = (el.password ? "*".repeat(value.length) : value) + (focused ? "_" : "");
        if (shown) textStep(font, scale, `\`w${shown}\`\``, bx + 8, y + (h - height) / 2, w - 16, height);
        reach(bx, y, w, h);
        y += h;
      },

      button(el) {
        y += 5;
        const font = el.small ? assets.small : assets.big;
        const scale = (screenH / 15.6 / font.height) * (el.small ? 0.4 : 1);
        const box = textButton(el.text, x + 20, y, font, scale, { background: isHovered(el) && !el.disabled ? BUTTON_HOVER : BUTTON, hit: hitOf("button", el), alpha: el.disabled ? 0.3 : 1 });
        if (el.name) named.set(el.name, box.text).set(`_button_${el.name}`, box.text);
        lastCustom = box.text;
        reach(box.x, box.y, box.w, box.h);
        y += box.h;
      },

      imageButton(el) {
        const { columns, gap, fit } = imageLayout(el.layout);
        if (!column) y += 5;
        const image = media.images.get(el.image);
        // Without the file only its usual shape is known: wide for a banner or three columns, square for icons
        const picture = image ? { w: image.w, h: image.h } : columns > 3 ? { w: 128, h: 128 } : columns > 1 ? { w: 640, h: 360 } : { w: 985, h: 256 };
        let ix = el.x + 10 + x;
        let scale = 1;
        if (fit) {
          const w = (available - ipadX(20) - ix - (columns - 1) * gap) / columns;
          scale = w / picture.w;
          ix += column * (w + gap);
        } else {
          if (picture.w + 30 > available) scale = available / (picture.w + 30);
          if (el.layout === "center") ix = (available - ipadX(20) - ix - picture.w * scale) / 2;
        }
        const w = picture.w * scale;
        const h = picture.h * scale;
        if (image) imageStep(image, ix, y, w, h, 1, hitOf("button", el));
        else step(["missing", el.image], ix, y, w, h, (dst, px, py) => {
          fillRect(dst, px, py, w, h, [18, 36, 48, 150]);
          const name = el.image.split("/").pop();
          const size = Math.min(0.8, (w - 12) / Math.max(1, assets.small.measure(name, 1).w));
          if (size > 0) assets.small.draw(dst, name, px + 6, py + (h - assets.small.height * size) / 2, size, 1, 0);
        });
        reach(ix, y, w, h);
        rowHeight = Math.max(rowHeight, h);
        nextColumn(columns);
      },

      layoutSpacer(el) {
        if (!column) y += 5;
        nextColumn(imageLayout(el.layout).columns);
      },

      image(el) {
        const image = media.images.get(el.image);
        if (!image) return;
        const w = image.w * el.scale;
        const h = image.h * el.scale;
        imageStep(image, x + 10, y, w, h, 1, null);
        reach(x + 10, y, w, h);
        y += h + 5;
      },

      achieve(el) {
        y += 5;
        const [titleFont, titleScale] = pickFont(screenH, 20);
        const [font, scale] = pickFont(screenH, 27);
        const titleHeight = titleFont.height * titleScale;
        const height = titleHeight + font.height * scale;
        const limit = available - titleHeight;
        const width = Math.max(boxWidth(titleFont, titleScale, el.title, limit), boxWidth(font, scale, el.text, limit));
        const center = el.align === "center";
        let tx = center ? available / 2 : x + 10;
        if (el.icon >= 0) {
          step(["achieve", el.icon], tx, y, height, height, (dst, px, py) => {
            // 16 icons in a row, 128 on a sheet. The last row is drawn half transparent.
            const row = Math.floor((el.icon % 128) / 16);
            blit(dst, assets.achieve[el.icon > 127 ? 1 : 0], (el.icon % 16) * 32, row * 32, 32, 32, px, py, height, height, row === 7 ? [255, 255, 255, 128] : WHITE);
          });
          reach(tx, y, height, height);
          tx += height + ipadX(16);
        }
        const title = wrapped(titleFont, titleScale, el.title, tx, y, width, center, 1);
        y += title + wrapped(font, scale, el.text, tx, y + titleHeight, width, center, 1);
      },

      // A title, and below it a text, a bar as wide as twelve X and another text
      progress(el) {
        const [titleFont, titleScale] = pickFont(screenH, el.lines);
        const titleHeight = titleFont.height * titleScale;
        const [font, scale] = pickFont(screenH, 27);
        const height = font.height * scale;
        const widthOf = (text) => font.measure(text, scale).w;
        const space = widthOf(" ");
        const w = widthOf("XXXXXXXXXXXX");
        const h = height * 0.6;
        const edge = Math.max(1, h * 0.1);
        const row = y + titleHeight;
        const title = wrapped(titleFont, titleScale, el.text, x, y, boxWidth(titleFont, titleScale, el.text, available - titleHeight), false, 1);
        const before = widthOf(el.before);
        if (el.before) textStep(font, scale, el.before, x, row, before, height);
        const bx = x + space + before;
        const inner = clamp(el.ratio, 0, 1) * (w - edge * 2);
        step(["bar", el.ratio, el.color], bx, row + height * 0.25, w, h, (dst, px, py) => {
          fillRect(dst, px, py, w, h, [0, 0, 0, 255]);
          if (inner > 0) fillRect(dst, px + edge, py + edge, inner, h - edge * 2, el.color);
        });
        const ax = bx + edge + space + w;
        const after = widthOf(el.after);
        if (el.after) textStep(font, scale, el.after, ax, row, after, height);
        reach(x, row, ax + after - x, height);
        y += title + height;
      },

      icon(el) {
        const { size, cell, font, base, scale, label, height } = iconParts(el);
        if (available - ipadX(20) - x < cell) {
          y += size + height;
          x = startX;
        }
        x -= Math.min(0, x + size / 2 - label / 2); // the label may not start left of the dialog
        const checked = el.toggle && (state.checks.get(el.name) ?? el.checked);
        const alpha = el.disabled || (el.toggle && !checked) ? 0.3 : 1;
        itemStep(el, x, y, size, alpha, hitOf(el.toggle ? "check" : "button", { ...el, checked }));
        reach(x, y, size, size);
        if (el.count) {
          const { w } = font.measure(el.count, base);
          const h = font.height * base;
          textStep(font, base, `\`w${el.count}\`\``, x + size - w - ipadX(5), y + size - h - ipadY(4), w, h, { alpha: el.disabled ? 0.3 : 1, shadow: 150 });
        }
        if (el.text) {
          const tx = x + size / 2 - label / 2;
          const ty = y + size + (el.countLabel ? ipadY(12) - height / 2 : 0);
          textStep(font, scale, el.text, tx, ty, label, height, { alpha: el.disabled ? 0.3 : 1, shadow: 150 });
          reach(tx, ty, label, height);
        }
        x += cell - (el.tight ? size / 2 : 0);
      },

      customButton(el) {
        let px = x, py = y;
        if (el.placed) {
          const anchor = named.get(el.anchor) || { x: 0, y: 0, w: maxScrollW, h: maxScrollH };
          px = anchor.x + anchor.w * el.left;
          py = anchor.y + anchor.h * el.top;
        }
        if (el.margin) {
          px += ipadX(el.margin[0]);
          py += ipadY(el.margin[1]);
        }
        const alpha = el.opacity; // a disabled button only stops reacting
        const hit = hitOf("button", el);
        let box = { x: px, y: py, w: 0, h: 0 };
        if (el.item || el.image) {
          const base = (screenH / 13) * 1.5;
          const wanted = Math.min(el.width * available, el.maxWidth > 0 ? el.maxWidth : Infinity);
          const image = !el.item && media.images.get(el.image);
          let w = image ? image.w : base;
          let h = image ? image.h : base;
          if (el.width > 0) {
            const scale = wanted / Math.max(1, w);
            w = (el.item ? 32 : w) * scale;
            h = (el.item ? 32 : h) * scale;
          }
          px += w * el.shift[0];
          py += h * (el.shift[1] || 0);
          if (el.item) itemStep(el, px, py, w, alpha, hit);
          else if (image) imageStep(image, px, py, w, h, alpha, hit);
          box = { x: px, y: py, w, h };
        } else if (el.text) {
          const background = isHovered(el) && !el.disabled ? el.background.map((v, i) => (i < 3 ? Math.min(255, v + 24) : v)) : el.background;
          // The entity is the text. Its rectangle does not count for what follows or for labels on it.
          const drawn = textButton(`\`w${el.text}\`\``, el.margin ? px : px + 20, py, assets.big, buttonScale, { background, border: el.border, hit, alpha });
          reach(drawn.x, drawn.y, drawn.w, drawn.h);
          box = drawn.text;
        }
        if (el.name) named.set(el.name, box);
        lastCustom = box;
        reach(box.x, box.y, box.w, box.h);
        const down = () => { x = startX; y += box.h + ipadY(spacingY); };
        if (el.display === "block") return down();
        x += box.w + ipadX(spacingX);
        if (el.display !== "inline_free" && x + box.w > available) down();
      },

      customLabel(el) {
        const target = el.target ? named.get(el.target) : { x, y, w: 0, h: 0 };
        if (!target) return;
        const [font, scale] = pickFont(screenH, labelLines(el.size));
        const size = font.measure(el.text, scale);
        const h = Math.max(size.h, font.height * scale);
        // Which point of the label sits on the target, by the number of the client's alignment. Without one it is the centre.
        const [ax, ay] = ANCHORS[el.align] || ANCHORS[0];
        const box = { x: target.x + target.w * el.left - size.w * ax, y: target.y + target.h * el.top - h * ay, w: size.w, h };
        textStep(font, scale, el.text, box.x, box.y, box.w, h, { alpha: el.disabled ? 0.2 : 1 });
        lastCustom = box;
        reach(box.x, box.y, box.w, box.h);
      },
    };

    for (const el of dialog.elements) place[el.kind](el);

    if (dialog.cancel || dialog.ok) {
      y += 5 + ipadY(10);
      let bx = x + 20;
      for (const [text, name, color] of [[dialog.cancel, "__cancel__", CANCEL], [dialog.ok, "__ok__", BUTTON]]) {
        if (!text) continue;
        const background = state.hover === name ? color.map((v, i) => (i < 3 ? Math.min(255, v + 22) : v)) : color;
        const box = textButton(`\`w${text}\`\``, bx, y, assets.big, buttonScale, { background, hit: { type: "button", name } });
        reach(box.x, box.y, box.w, box.h);
        bx += box.text.w + 60;
      }
    }

    const contentW = bounds.any ? Math.max(80, bounds.x1 - bounds.x0) : 260;
    const contentH = bounds.any ? Math.max(40, bounds.y1 - bounds.y0) : 120;
    const scrollW = dialog.resize ? Math.min(contentW, maxScrollW) + 10 : maxScrollW;
    // state.full: the window is as tall as what's in it, so nothing scrolls inside
    const scrollH = state.full ? contentH + 10 : dialog.resize ? Math.min(contentH, maxScrollH) + 10 : maxScrollH;
    const w = scrollW + insetX + 20;
    const h = scrollH + insetY + 10;
    const tall = state.full ? Math.max(screenH, Math.ceil(h + marginY * 2)) : screenH;
    return { steps, contentH, scrollW, scrollH, insetX, insetY, tall, x: (screenW - w) / 2, y: (tall - h) / 2, w, h, maxScroll: Math.max(0, contentH + 10 - scrollH) };
  }

  /* Painting */
  // The world behind the dialog: fills the screen and is cut evenly at the sides. Plain sky without the picture.
  function scenery(dst) {
    const { world } = assets;
    if (world) {
      const scale = Math.max(dst.width / world.w, dst.height / world.h);
      const w = world.w * scale;
      const h = world.h * scale;
      blit(dst, world, 0, 0, world.w, world.h, (dst.width - w) / 2, (dst.height - h) / 2, w, h);
      return;
    }
    for (let y = 0; y < dst.height; y++) {
      const t = y / Math.max(1, dst.height - 1);
      fillRect(dst, 0, y, dst.width, 1, [Math.round(96 + 22 * t), Math.round(206 - 18 * t), Math.round(244 - 16 * t), 255]);
    }
  }

  function copy(from, fx, fy, to, tx, ty, w, h) {
    for (let row = 0; row < h; row++) {
      const sy = fy + row, dy = ty + row;
      if (sy < 0 || sy >= from.height || dy < 0 || dy >= to.height) continue;
      const skip = Math.max(0, -fx, -tx);
      const count = Math.min(w, from.width - fx, to.width - tx) - skip;
      if (count > 0) to.px.set(from.px.subarray((sy * from.width + fx + skip) * 4, (sy * from.width + fx + skip + count) * 4), (dy * to.width + tx + skip) * 4);
    }
  }

  let backdrop = null;
  let planned = null;
  // state: { scroll, checks, inputs, hover, focus }. media: { icons, images }, both maps from load.
  // state.bare leaves out the world, and the returned image is only the window and its close button.
  function render(dialog, screenW, screenH, state, media) {
    // Scrolling alone does not move anything inside the dialog
    const situation = JSON.stringify([screenW, screenH, !!state.full, state.hover, state.focus, [...state.checks], [...state.inputs], media.icons.size, [...media.images.keys()]]);
    if (planned?.dialog !== dialog || planned.situation !== situation) planned = { dialog, situation, plan: layout(dialog, screenW, screenH, state, media) };
    const { plan } = planned;
    screenH = plan.tall;
    // The world and the empty dialog only change with its size, not while it scrolls
    const key = [screenW, screenH, plan.w, plan.h, dialog.background, dialog.border, !!state.bare].join();
    if (backdrop?.key !== key) {
      backdrop = { key, image: surface(screenW, screenH) };
      if (!state.bare) scenery(backdrop.image);
      drawBox(backdrop.image, plan.x, plan.y, plan.w, plan.h, dialog.background, dialog.border, false);
    }
    const out = surface(screenW, screenH, backdrop.image.px.slice());

    const scroll = clamp(state.scroll, 0, plan.maxScroll);
    const originX = plan.x + plan.insetX;
    const originY = plan.y + plan.insetY;
    // The content is painted on its own surface over a copy of the background, which cuts it off at the border
    const view = surface(Math.max(1, Math.round(plan.scrollW + 10)), Math.max(1, Math.round(plan.scrollH)));
    copy(out, Math.round(originX), Math.round(originY), view, 0, 0, view.width, view.height);
    const hits = [];
    for (const s of plan.steps) {
      const y = s.y - scroll;
      if (y + s.h < -8 || y > view.height + 8) continue;
      drawLayer(view, s, s.x, y);
      if (!s.hit) continue;
      const top = Math.max(originY + y, originY);
      const bottom = Math.min(originY + y + s.h, originY + plan.scrollH);
      if (bottom > top) hits.push({ ...s.hit, x: originX + s.x, y: top, w: s.w, h: bottom - top });
    }
    copy(view, 0, 0, out, Math.round(originX), Math.round(originY), view.width, view.height);

    if (plan.maxScroll > 1) {
      const track = Math.max(24, plan.scrollH - 8);
      const thumb = Math.max(24, track * (plan.scrollH / (plan.contentH + 10)));
      fillRect(out, plan.x + plan.w - 13, originY + 4 + (track - thumb) * (scroll / plan.maxScroll), 5, thumb, [230, 245, 240, 140]);
    }
    if (dialog.exit) {
      const scale = screenW * 0.00097656;
      const box = { x: plan.x + plan.w - 32 * scale, y: plan.y - 12 * scale, w: assets.cross.w * scale, h: assets.cross.h * scale };
      blit(out, assets.cross, 0, 0, assets.cross.w, assets.cross.h, box.x, box.y, box.w, box.h, state.hover === "__quick_exit__" ? [255, 220, 220, 255] : WHITE);
      hits.push({ type: "button", name: "__quick_exit__", ...box });
    }
    if (!state.bare) return { image: new ImageData(out.px, screenW, screenH), hits, maxScroll: plan.maxScroll };
    const cross = hits.find((h) => h.name === "__quick_exit__");
    const left = Math.max(0, Math.floor(plan.x));
    const top = Math.max(0, Math.floor(Math.min(plan.y, cross?.y ?? plan.y)));
    const right = Math.min(screenW, Math.ceil(Math.max(plan.x + plan.w, cross ? cross.x + cross.w : 0)));
    const bottom = Math.min(screenH, Math.ceil(plan.y + plan.h));
    const crop = surface(right - left, bottom - top);
    copy(out, left, top, crop, 0, 0, crop.width, crop.height);
    return { image: new ImageData(crop.px, crop.width, crop.height), hits: hits.map((h) => ({ ...h, x: h.x - left, y: h.y - top })), maxScroll: plan.maxScroll };
  }

  return { load, parse, render, fromCanvas, SEED };
})();
