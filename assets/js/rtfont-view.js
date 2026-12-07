// RTFONT viewer: reads an .rtfont (glyph table, colour codes, texture) and draws it.
// Used by the Files Archive (cdn-files.js) and the RTFONT docs page. Needs rt-format.js (RT) and pako.
const RTFontView = {
  // bytes (RTPACK or RTFONT) -> { lineHeight, blank, first, last, glyphs: Map(code -> glyph), colors: [{ code, rgb }], kernings, atlas }
  read(bytes) {
    const d = RT.unpack(bytes);
    if (RT.magic(d) !== "RTFONT") throw new Error("Not an RTFONT file.");
    const v = new DataView(d.buffer, d.byteOffset, d.byteLength);
    const lineHeight = v.getUint16(10, true);
    const first = v.getUint16(18, true), last = v.getUint16(20, true);
    const blank = v.getUint16(22, true), stateCount = v.getUint16(24, true), kerningCount = v.getUint16(26, true);
    let pos = 18 + 10 + 124;
    const glyphs = new Map();
    for (let i = 0; i < last - first; i++, pos += 32) {
      const g = { x: v.getUint16(pos, true), y: v.getUint16(pos + 2, true), w: v.getUint16(pos + 4, true), h: v.getUint16(pos + 6, true),
        xo: v.getInt16(pos + 8, true), yo: v.getInt16(pos + 10, true), adv: v.getUint16(pos + 28, true) };
      if (g.w || g.adv) glyphs.set(first + i, g);
    }
    pos += kerningCount * 6;
    const colors = [];
    for (let i = 0; i < stateCount; i++, pos += 8) {
      colors.push({ code: String.fromCharCode(d[pos + 4]), rgb: [d[pos + 1], d[pos + 2], d[pos + 3]] });
    }
    const atlas = RT.textureToCanvas(RT.decodeTexture(RT.unpack(d.slice(pos))));
    return { lineHeight, blank, first, last, glyphs, colors, kernings: kerningCount, atlas };
  },

  hex: (rgb) => "#" + rgb.map((n) => n.toString(16).padStart(2, "0")).join(""),

  // Draws text the way the game does: `X switches to colour X, `` back to white; letters from U+0100 (Growmojis) keep their own colours.
  render(font, text, scale = 1) {
    const colorOf = new Map(font.colors.map((c) => [c.code, c.rgb]));
    const lines = text.split("\n");
    const measure = (line) => {
      let w = 0;
      for (let i = 0; i < line.length; i++) {
        if (line[i] === "`") { i++; continue; }
        const g = font.glyphs.get(line.codePointAt(i));
        w += g ? g.adv : font.blank;
      }
      return w;
    };
    const W = Math.max(1, ...lines.map(measure)) + 4, H = lines.length * font.lineHeight + 4;
    const canvas = document.createElement("canvas");
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext("2d");
    const tmp = document.createElement("canvas"), t = tmp.getContext("2d");
    lines.forEach((line, row) => {
      let x = 2, color = null;
      const y = 2 + row * font.lineHeight;
      for (let i = 0; i < line.length; i++) {
        if (line[i] === "`") { const c = line[++i]; color = c === "`" ? null : colorOf.get(c) || color; continue; }
        const code = line.codePointAt(i);
        const g = font.glyphs.get(code);
        if (!g) { x += font.blank; continue; }
        if (g.w && g.h) {
          if (color && code < 0x100) {
            tmp.width = g.w; tmp.height = g.h;
            t.drawImage(font.atlas, g.x, g.y, g.w, g.h, 0, 0, g.w, g.h);
            t.globalCompositeOperation = "multiply"; t.fillStyle = this.hex(color); t.fillRect(0, 0, g.w, g.h);
            t.globalCompositeOperation = "destination-in"; t.drawImage(font.atlas, g.x, g.y, g.w, g.h, 0, 0, g.w, g.h);
            t.globalCompositeOperation = "source-over";
            ctx.drawImage(tmp, x + g.xo, y + g.yo);
          } else ctx.drawImage(font.atlas, g.x, g.y, g.w, g.h, x + g.xo, y + g.yo, g.w, g.h);
        }
        x += g.adv;
      }
    });
    canvas.style.width = `${W * scale}px`;
    canvas.className = "rtf-sample";
    return canvas;
  },

  // A text summary (for comparing two versions line by line)
  summary(font) {
    const out = [`line height ${font.lineHeight}`, `space width ${font.blank}`, `characters U+${font.first.toString(16).toUpperCase().padStart(4, "0")} to U+${(font.last - 1).toString(16).toUpperCase().padStart(4, "0")}`,
      `${font.glyphs.size} glyphs, ${font.kernings} kerning pairs`, `texture ${font.atlas.width}×${font.atlas.height}`, "", "colour codes:"];
    for (const c of font.colors) out.push(`  \`${c.code}  ${this.hex(c.rgb)}`);
    out.push("", "glyphs (code  w×h  advance):");
    for (const [code, g] of font.glyphs) if (g.w) out.push(`  U+${code.toString(16).toUpperCase().padStart(4, "0")} ${code >= 32 && code < 0x100 ? String.fromCharCode(code) : ""}  ${g.w}×${g.h}  ${g.adv}`);
    return out.join("\n");
  },

  // The whole view: sample text, colour codes, growmojis and the texture
  view(font, el) {
    const sample = "The quick brown fox jumps over the lazy dog.\n0123456789 !?.,:;'\"()[]{}<>/\\@#$%^&*-+=_~|";
    const colorLine = font.colors.map((c) => `\`${c.code}${c.code === "`" ? "" : c.code}\`\``).join(" ");
    const emoji = [...font.glyphs.keys()].filter((c) => c >= 0x100 && font.glyphs.get(c).w).map((c) => String.fromCodePoint(c)).join("");
    const swatches = el("div", { class: "rtf-colors" }, font.colors.map((c) =>
      el("span", { class: "rtf-color", title: this.hex(c.rgb) }, el("i", { style: `background:${this.hex(c.rgb)}` }), el("code", { text: "`" + c.code }), el("small", { text: this.hex(c.rgb) }))));
    const parts = [
      el("p", { class: "rtf-facts", text: `${font.glyphs.size} glyphs · ${font.colors.length} colour codes · line height ${font.lineHeight} · texture ${font.atlas.width}×${font.atlas.height}` }),
      el("div", { class: "rtf-block" }, this.render(font, sample)),
    ];
    if (font.colors.length) parts.push(el("h4", { text: "Colour codes" }), swatches, el("div", { class: "rtf-block" }, this.render(font, colorLine)));
    if (emoji) parts.push(el("h4", { text: "Growmojis" }), el("div", { class: "rtf-block" }, this.render(font, emoji.match(/.{1,20}/gu).join("\n"))));
    font.atlas.classList.add("rtf-atlas");
    parts.push(el("h4", { text: "Texture" }), el("div", { class: "rtf-block checker" }, font.atlas));
    return el("div", { class: "rtf-view" }, parts);
  },
};
