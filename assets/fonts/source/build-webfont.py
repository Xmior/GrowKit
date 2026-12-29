#!/usr/bin/env python3
"""Makes site/assets/fonts/urw-gothic-*.woff from the free URW Gothic L Type 1 fonts that come with Ghostscript.

Standard library only. Curves become quadratic (TrueType), units per em 2000, kerning comes from the .afm.
Usage: python3 tools/build-webfont.py [folder with a010013l.pfb ...] [output folder]
"""
import os, re, struct, sys, unicodedata, zlib
SRC = sys.argv[1] if len(sys.argv) > 1 else "/usr/local/Cellar/ghostscript/10.04.0/share/ghostscript/fonts"
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "site/assets/fonts")
FACES = [("a010013l", "book", 400, 0), ("a010015l", "demi", 700, 0), ("a010033l", "book-oblique", 400, 1), ("a010035l", "demi-oblique", 700, 1)]
K = 2  # 1000 -> 2000 units per em
NAMED = dict(space=0x20, exclam=0x21, quotedbl=0x22, numbersign=0x23, dollar=0x24, percent=0x25, ampersand=0x26, quotesingle=0x27, quoteright=0x2019,
    parenleft=0x28, parenright=0x29, asterisk=0x2A, plus=0x2B, comma=0x2C, hyphen=0x2D, period=0x2E, slash=0x2F, colon=0x3A, semicolon=0x3B, less=0x3C,
    equal=0x3D, greater=0x3E, question=0x3F, at=0x40, bracketleft=0x5B, backslash=0x5C, bracketright=0x5D, asciicircum=0x5E, underscore=0x5F,
    grave=0x60, quoteleft=0x2018, braceleft=0x7B, bar=0x7C, braceright=0x7D, asciitilde=0x7E, exclamdown=0xA1, cent=0xA2, sterling=0xA3, currency=0xA4,
    yen=0xA5, brokenbar=0xA6, section=0xA7, dieresis=0xA8, copyright=0xA9, ordfeminine=0xAA, guillemotleft=0xAB, logicalnot=0xAC, registered=0xAE,
    macron=0xAF, degree=0xB0, plusminus=0xB1, twosuperior=0xB2, threesuperior=0xB3, acute=0xB4, mu=0xB5, paragraph=0xB6, periodcentered=0xB7,
    cedilla=0xB8, onesuperior=0xB9, ordmasculine=0xBA, guillemotright=0xBB, onequarter=0xBC, onehalf=0xBD, threequarters=0xBE, questiondown=0xBF,
    AE=0xC6, ae=0xE6, Oslash=0xD8, oslash=0xF8, Eth=0xD0, eth=0xF0, Thorn=0xDE, thorn=0xFE, germandbls=0xDF, multiply=0xD7, divide=0xF7, OE=0x152, oe=0x153,
    Lslash=0x141, lslash=0x142, dotlessi=0x131, Idotaccent=0x130, Idot=0x130, Dcroat=0x110, dcroat=0x111, florin=0x192, circumflex=0x2C6, caron=0x2C7, breve=0x2D8,
    dotaccent=0x2D9, ring=0x2DA, ogonek=0x2DB, tilde=0x2DC, hungarumlaut=0x2DD, endash=0x2013, emdash=0x2014, quotesinglbase=0x201A, quotedblleft=0x201C,
    quotedblright=0x201D, quotedblbase=0x201E, dagger=0x2020, daggerdbl=0x2021, bullet=0x2022, ellipsis=0x2026, perthousand=0x2030, guilsinglleft=0x2039,
    guilsinglright=0x203A, fraction=0x2044, Euro=0x20AC, trademark=0x2122, minus=0x2212)
NAMED.update({n: 0x30 + i for i, n in enumerate("zero one two three four five six seven eight nine".split())})
MARKS = dict(grave=0x300, acute=0x301, circumflex=0x302, tilde=0x303, macron=0x304, breve=0x306, dotaccent=0x307, dieresis=0x308, ring=0x30A, hungarumlaut=0x30B,
             caron=0x30C, commaaccent=0x327, cedilla=0x327, ogonek=0x328)


def code_of(name):
    if name in NAMED: return NAMED[name]
    if len(name) == 1: return ord(name)
    m = re.fullmatch(r"uni([0-9A-F]{4})", name)
    if m: return int(m[1], 16)
    m = re.fullmatch(r"([A-Za-z])(\w+)", name)
    if m and m[2] in MARKS:
        c = unicodedata.normalize("NFC", m[1] + chr(MARKS[m[2]]))
        if len(c) == 1: return ord(c)


def decrypt(data, r, skip):
    out = bytearray()
    for b in data:
        out.append(b ^ (r >> 8)); r = ((b + r) * 52845 + 22719) & 0xFFFF
    return bytes(out[skip:])


def load(path):
    d, parts, i = open(path, "rb").read(), [], 0
    while d[i] == 0x80 and d[i + 1] != 3:
        n = struct.unpack("<I", d[i + 2:i + 6])[0]; parts.append((d[i + 1], d[i + 6:i + 6 + n])); i += 6 + n
    private = decrypt(b"".join(p for t, p in parts if t == 2), 55665, 4)
    iv = re.search(rb"/lenIV (\d+)", private); iv = int(iv[1]) if iv else 4
    subrs, chars, at = {}, {}, private.index(b"/CharStrings")
    pos = private.index(b"/Subrs")
    rx = re.compile(rb"dup (\d+) (\d+) (?:RD|-\|) ")
    while (m := rx.search(private, pos)) and m.start() < at:
        n = int(m[2]); subrs[int(m[1])] = decrypt(private[m.end():m.end() + n], 4330, iv); pos = m.end() + n
    pos, rx = at, re.compile(rb"/([\w.]+) (\d+) (?:RD|-\|) ")
    while m := rx.search(private, pos):
        n = int(m[2]); chars[m[1].decode()] = decrypt(private[m.end():m.end() + n], 4330, iv); pos = m.end() + n
    return subrs, chars


STD = {}
def standard(afm):
    for m in re.finditer(r"C (\d+) ; WX [\d.]+ ; N (\w+)", afm): STD[int(m[1])] = m[2]


def outline(name, subrs, chars):
    """-> (width, contours); a contour is [start, segment...], a segment 1 point (line) or 3 (cubic)"""
    st, ps, contours = [], [], []
    s = dict(x=0, y=0, w=0, sb=0, flex=None, seac=None)

    def move(dx, dy):
        s["x"] += dx; s["y"] += dy
        if s["flex"] is not None: s["flex"].append((s["x"], s["y"]))
        else: contours.append([(s["x"], s["y"])])

    def line(dx, dy):
        s["x"] += dx; s["y"] += dy; contours[-1].append([(s["x"], s["y"])])

    def curve(a, b, c, d, e, f):
        p = (s["x"] + a, s["y"] + b); q = (p[0] + c, p[1] + d); s["x"], s["y"] = q[0] + e, q[1] + f
        contours[-1].append([p, q, (s["x"], s["y"])])

    def run(code):
        i = 0
        while i < len(code):
            b = code[i]; i += 1
            if b >= 32:
                if b <= 246: st.append(b - 139)
                elif b <= 250: st.append((b - 247) * 256 + code[i] + 108); i += 1
                elif b <= 254: st.append(-(b - 251) * 256 - code[i] - 108); i += 1
                else: st.append(struct.unpack(">i", code[i:i + 4])[0]); i += 4
                continue
            if b == 12: b = 100 + code[i]; i += 1
            if b == 10: 
                if run(subrs[int(st.pop())]): return True
                continue
            if b == 11: return False
            if b == 14: return True
            if b == 112: y = st.pop(); st.append(st.pop() / y); continue
            if b == 117: st.append(ps.pop() if ps else 0); continue
            if b == 116:
                o, n = int(st.pop()), int(st.pop()); args = [st.pop() for _ in range(n)]
                if o == 1: s["flex"] = []
                elif o == 0:
                    f, s["flex"] = s["flex"], None
                    contours[-1] += [[f[1], f[2], f[3]], [f[4], f[5], f[6]]]
                    ps[:] = [s["y"], s["x"]]
                elif o == 3: ps[:] = [3]
                elif o != 2: ps[:] = args
                continue
            if b == 13: s["sb"], s["w"] = st; s["x"] = st[0]
            elif b == 107: s["sb"], s["w"], s["x"], s["y"] = st[0], st[2], st[0], st[1]
            elif b == 106: s["seac"] = list(st); return True
            elif b == 21: move(*st[-2:])
            elif b == 22: move(st[-1], 0)
            elif b == 4: move(0, st[-1])
            elif b == 5: line(*st)
            elif b == 6: line(st[0], 0)
            elif b == 7: line(0, st[0])
            elif b == 8: curve(*st)
            elif b == 30: curve(0, st[0], st[1], st[2], st[3], 0)
            elif b == 31: curve(st[0], 0, st[1], st[2], 0, st[3])
            elif b == 133: s["x"], s["y"] = st[-2:]
            st.clear()
        return False
    run(chars[name])
    if s["seac"]:
        asb, adx, ady, bc, ac = s["seac"]
        w, base = outline(STD[bc], subrs, chars); _, acc = outline(STD[ac], subrs, chars)
        dx = s["sb"] - asb + adx; mv = lambda p: (p[0] + dx, p[1] + ady)
        contours = base + [[mv(c[0])] + [[mv(p) for p in g] for g in c[1:]] for c in acc]
    return s["w"], contours


def quads(p0, p1, p2, p3):
    """cubic -> [(control, end)], split until it stays within a third of a unit"""
    d = max(abs(p3[i] - 3 * p2[i] + 3 * p1[i] - p0[i]) for i in (0, 1)) * K
    n = 1
    while d / n ** 3 * 0.0481 * 1.42 > 0.35: n += 1
    pt = lambda t: tuple((1 - t) ** 3 * a + 3 * t * (1 - t) ** 2 * b + 3 * t * t * (1 - t) * c + t ** 3 * e for a, b, c, e in zip(p0, p1, p2, p3))
    dv = lambda t: tuple(3 * ((1 - t) ** 2 * (b - a) + 2 * t * (1 - t) * (c - b) + t * t * (e - c)) for a, b, c, e in zip(p0, p1, p2, p3))
    out = []
    for i in range(n):
        a, b, h = pt(i / n), pt((i + 1) / n), 1 / n
        da, db = dv(i / n), dv((i + 1) / n)
        out.append((tuple((a[j] + b[j]) / 2 + (da[j] - db[j]) * h / 4 for j in (0, 1)), b))
    return out


def glyph(contours):
    ends, pts = [], []
    for c in contours:
        run, last = [(c[0], 1)], c[0]
        for g in c[1:]:
            if len(g) == 1: run.append((g[0], 1))
            else:
                for q, e in quads(last, *g): run += [(q, 0), (e, 1)]
            last = g[-1]
        run = [((round(p[0] * K), round(p[1] * K)), on) for p, on in run]
        run = [r for i, r in enumerate(run) if not i or r != run[i - 1]]
        if len(run) > 1 and run[0] == run[-1]: run.pop()
        if len(run) > 2: pts += run; ends.append(len(pts) - 1)
    if not pts: return b"", None, 0, 0
    xs, ys = [p[0][0] for p in pts], [p[0][1] for p in pts]
    box = (min(xs), min(ys), max(xs), max(ys))
    flags, bx, by, lx, ly = bytearray(), b"", b"", 0, 0
    for (x, y), on in pts:
        f = on
        for v, short, same in ((x - lx, 2, 16), (y - ly, 4, 32)):
            if v == 0: f |= same; b = b""
            elif abs(v) < 256: f |= short | (same if v > 0 else 0); b = bytes([abs(v)])
            else: b = struct.pack(">h", v)
            if short == 2: bx += b
            else: by += b
        flags.append(f); lx, ly = x, y
    d = struct.pack(">5h", len(ends), *box) + struct.pack(f">{len(ends)}H", *ends) + b"\0\0" + bytes(flags) + bx + by
    return d + b"\0" * (-len(d) % 4), box, len(pts), len(ends)


def build(src, name, weight, slant):
    afm = open(f"{SRC}/{src}.afm", encoding="latin-1").read(); standard(afm)
    subrs, chars = load(f"{SRC}/{src}.pfb")
    cmap, order = {}, [".notdef"]
    for n in sorted(chars):
        c = code_of(n)
        if c and c not in cmap: cmap[c] = len(order); order.append(n)
    for a, b in ((0xA0, 0x20), (0xAD, 0x2D), (0x2011, 0x2D), (0x2C9, 0xAF)): cmap.setdefault(a, cmap[b])
    glyf, loca, hm, boxes, mp, mc = b"", [0], [], [], 0, 0
    for n in order:
        w, cs = outline(n, subrs, chars) if n in chars else (500, [])
        g, box, p, c = glyph(cs)
        glyf += g; loca.append(len(glyf)); hm.append((round(w * K), box[0] if box else 0)); mp, mc = max(mp, p), max(mc, c)
        if box: boxes.append((*box, round(w * K)))
    n, B = len(order), [min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes)]
    up, down = 1006 * K, -220 * K  # Century Gothic's own line height, so nothing on the pages moves
    gid = {g: i for i, g in enumerate(order)}
    pairs = sorted({(gid[a], gid[b]): round(float(v) * K) for a, b, v in re.findall(r"KPX (\S+) (\S+) (-?[\d.]+)", afm) if a in gid and b in gid
                    and code_of(a) < 0x250 and code_of(b) < 0x250}.items())[:10900]
    es = len(bin(len(pairs))) - 3; sr = 2 ** es * 6
    kern = struct.pack(">HHHHHHHHH", 0, 1, 0, 14 + 6 * len(pairs), 1, len(pairs), sr, es, 6 * len(pairs) - sr) + b"".join(struct.pack(">HHh", a, b, v) for (a, b), v in pairs)
    segs = []
    for c in sorted(cmap):
        if segs and c == segs[-1][1] + 1 and cmap[c] - c == segs[-1][2]: segs[-1][1] = c
        else: segs.append([c, c, cmap[c] - c])
    segs.append([0xFFFF, 0xFFFF, 1]); sc = len(segs); e = len(bin(sc)) - 3; r = 2 ** e * 2
    body = b"".join([struct.pack(f">{sc}H", *[s[1] for s in segs]), b"\0\0", struct.pack(f">{sc}H", *[s[0] for s in segs]),
                     struct.pack(f">{sc}H", *[s[2] & 0xFFFF for s in segs]), b"\0\0" * sc])
    cm = struct.pack(">HHHHI", 0, 1, 3, 1, 12) + struct.pack(">HHHHHHH", 4, 14 + len(body), 0, sc * 2, r, e, sc * 2 - r) + body
    fam, sub = "GrowKit Gothic", {(400, 0): "Regular", (700, 0): "Bold", (400, 1): "Italic", (700, 1): "Bold Italic"}[weight, slant]
    names = {0: "Copyright (URW)++ Design & Development; Cyrillic by Valek Filippov. Converted from URW Gothic L.", 1: fam, 2: sub, 3: f"{fam} {sub} {src}", 4: f"{fam} {sub}",
             5: "Version 1.0", 6: f"GrowKitGothic-{sub.replace(' ', '')}", 13: "GNU General Public License with the font embedding exception; see COPYING.txt"}
    recs, strs = b"", b""
    for i, t in names.items():
        t = t.encode("utf-16-be"); recs += struct.pack(">6H", 3, 1, 0x409, i, len(t), len(strs)); strs += t
    italic = -10.5 if slant else 0
    T = {
        b"head": struct.pack(">IIIIHHQQ4hHHhhh", 0x10000, 0x10000, 0, 0x5F0F3CF5, 3, 1000 * K, 3600000000, 3600000000, *B, (weight > 400) | slant << 1, 8, 2, 1, 0),
        b"hhea": struct.pack(">IhhhHhhhhhh4hhH", 0x10000, up, down, 0, max(w for w, _ in hm), B[0], min(b[4] - b[2] for b in boxes), B[2], 1, 0, 0, 0, 0, 0, 0, 0, n),
        b"maxp": struct.pack(">I14H", 0x10000, n, mp, mc, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0),
        b"hmtx": b"".join(struct.pack(">Hh", *h) for h in hm), b"loca": struct.pack(f">{n + 1}I", *loca), b"glyf": glyf, b"cmap": cm, b"kern": kern,
        b"name": struct.pack(">HHH", 0, len(names), 6 + len(recs)) + recs + strs,
        b"post": struct.pack(">IihhIIIII", 0x30000, int(italic * 65536), -106 * K, 58 * K, 0, 0, 0, 0, 0),
        b"OS/2": struct.pack(">HhHHH10hh10s4I4sHHHhhhHHIIhhHHH", 4, round(sum(w for w, _ in hm) / n), weight, 5, 0, *[v * K for v in (650, 600, 0, 75, 650, 600, 0, 350, 50, 258)], 0,
                             bytes(10), 0xA7, 0, 0, 0, b"URW ", (0x40 if weight == 400 and not slant else 0) | (0x20 if weight > 400 else 0) | slant, min(cmap), min(max(cmap), 0xFFFF),
                             up, down, 0, up, -down, 0x97, 0, 547 * K, 739 * K, 0, 32, 2),
    }
    def csum(d):
        d += b"\0" * (-len(d) % 4); return sum(struct.unpack(f">{len(d) // 4}I", d)) & 0xFFFFFFFF
    tags = sorted(T); nt = len(tags); e = len(bin(nt)) - 3; r = 2 ** e * 16
    off, dire, total = 12 + 16 * nt, b"", 0
    for t in tags:
        dire += struct.pack(">4sIII", t, csum(T[t]), off, len(T[t])); off += len(T[t]) + -len(T[t]) % 4; total += csum(T[t])
    head = struct.pack(">IHHHH", 0x10000, nt, r, e, nt * 16 - r) + dire
    adj = (0xB1B0AFBA - csum(head) - total) & 0xFFFFFFFF
    sums = {t: csum(T[t]) for t in tags}; T[b"head"] = T[b"head"][:8] + struct.pack(">I", adj) + T[b"head"][12:]
    at, ents, data = 44 + 20 * nt, b"", b""
    for t in tags:
        z = zlib.compress(T[t], 9); z = z if len(z) < len(T[t]) else T[t]
        ents += struct.pack(">4sIIII", t, at + len(data), len(z), len(T[t]), sums[t]); data += z + b"\0" * (-len(z) % 4)
    woff = struct.pack(">4sIIHHIHHIIIII", b"wOFF", 0x10000, at + len(data), nt, 0, off, 1, 0, 0, 0, 0, 0, 0) + ents + data
    open(f"{OUT}/urw-gothic-{name}.woff", "wb").write(woff)
    print(name, n, "glyphs", len(pairs), "kerns", len(woff), "bytes; missing:", [c for c in "ğşıİçöüéñ“”’–—…•×₲€" if ord(c) not in cmap])


for face in FACES: build(*face)
