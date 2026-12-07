// Which picture of a block to draw, copied from the Growtopia client (iOS 5.x arm64).
// Many blocks connect to their neighbours (dirt, glass, platforms, pipes...). The client works out a "frame" number for
// each tile from its 8 neighbours (TileMap 0x100b105e8 and the functions it calls per spread type), then turns the frame
// into a cell of the item's texture (0x100b7df7c). The frame functions were run in an emulator over every possible
// neighbour answer, so the tables below are exactly what the client computes; the neighbour tests themselves
// (0x100b0fea8, 0x100b104d0, 0x100b1041c, 0x100b10578) are copied by hand and were checked against the emulator.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WorldTiles = factory();
})(this, function () {
  'use strict';
  // key "<spread type>/<0 foreground|1 background>" -> q: the neighbour questions [helper, dx, dy, item (0 = itself), dir],
  // f: frame for each combination of answers (bit i = answer to question i)
  const TABLES = {"2/0":{"q":[["0fea8",-1,-1,0,0],["0fea8",-1,0,0,0],["0fea8",-1,1,0,0],["0fea8",0,-1,0,0],["0fea8",0,1,0,0],["0fea8",1,-1,0,0],["0fea8",1,0,0,0],["0fea8",1,1,0,0]],"f":"12,12,30,30,12,12,30,30,11,11,44,8,11,11,44,8,10,10,46,46,10,10,6,6,9,9,36,35,9,9,34,4,12,12,30,30,12,12,30,30,11,11,44,8,11,11,44,8,10,10,46,46,10,10,6,6,9,9,36,35,9,9,34,4,29,29,28,28,29,29,28,28,43,43,42,41,43,43,42,41,45,45,39,39,45,45,38,38,33,33,27,23,33,33,25,20,29,29,28,28,29,29,28,28,7,7,40,2,7,7,40,2,45,45,39,39,45,45,38,38,32,32,24,18,32,32,21,16,12,12,30,30,12,12,30,30,11,11,44,8,11,11,44,8,10,10,46,46,10,10,6,6,9,9,36,35,9,9,34,4,12,12,30,30,12,12,30,30,11,11,44,8,11,11,44,8,10,10,46,46,10,10,6,6,9,9,36,35,9,9,34,4,29,29,28,28,29,29,28,28,43,43,42,41,43,43,42,41,5,5,37,37,5,5,1,1,31,31,26,22,31,31,17,14,29,29,28,28,29,29,28,28,7,7,40,2,7,7,40,2,5,5,37,37,5,5,1,1,3,3,19,15,3,3,13,0"},"2/1":{"q":[["104d0",-1,-1,0,0],["104d0",-1,0,0,0],["104d0",-1,1,0,0],["104d0",0,-1,0,0],["104d0",0,1,0,0],["104d0",1,-1,0,0],["104d0",1,0,0,0],["104d0",1,1,0,0]],"f":"12,12,30,30,12,12,30,30,11,11,44,8,11,11,44,8,10,10,46,46,10,10,6,6,9,9,36,35,9,9,34,4,12,12,30,30,12,12,30,30,11,11,44,8,11,11,44,8,10,10,46,46,10,10,6,6,9,9,36,35,9,9,34,4,29,29,28,28,29,29,28,28,43,43,42,41,43,43,42,41,45,45,39,39,45,45,38,38,33,33,27,23,33,33,25,20,29,29,28,28,29,29,28,28,7,7,40,2,7,7,40,2,45,45,39,39,45,45,38,38,32,32,24,18,32,32,21,16,12,12,30,30,12,12,30,30,11,11,44,8,11,11,44,8,10,10,46,46,10,10,6,6,9,9,36,35,9,9,34,4,12,12,30,30,12,12,30,30,11,11,44,8,11,11,44,8,10,10,46,46,10,10,6,6,9,9,36,35,9,9,34,4,29,29,28,28,29,29,28,28,43,43,42,41,43,43,42,41,5,5,37,37,5,5,1,1,31,31,26,22,31,31,17,14,29,29,28,28,29,29,28,28,7,7,40,2,7,7,40,2,5,5,37,37,5,5,1,1,3,3,19,15,3,3,13,0"},"3/0":{"q":[["0fea8",-1,0,0,0],["0fea8",1,0,0,0]],"f":"3,2,0,1"},"3/1":{"q":[["104d0",-1,0,0,0],["104d0",1,0,0,0]],"f":"3,2,0,1"},"5/0":{"q":[["0fea8",-1,0,0,0],["0fea8",0,-1,0,2],["0fea8",0,1,0,1],["0fea8",1,0,0,0]],"f":"12,15,11,8,10,6,9,4,14,13,7,2,5,1,3,0"},"5/1":{"q":[["104d0",-1,0,0,0],["104d0",0,-1,0,2],["104d0",0,1,0,1],["104d0",1,0,0,0]],"f":"12,15,11,8,10,6,9,4,14,13,7,2,5,1,3,0"},"7/0":{"q":[["0fea8",0,-1,0,2],["0fea8",0,1,0,1]],"f":"3,0,2,1"},"7/1":{"q":[["104d0",0,-1,0,0],["104d0",0,1,0,0]],"f":"3,0,2,1"},"8/0":{"q":[["0fea8",-1,0,0,0],["0fea8",0,1,3566,0],["0fea8",1,0,0,0]],"f":"3,2,9,9,0,1,9,9"},"8/1":{"q":[["0fea8",0,1,3566,0],["104d0",-1,0,0,0],["104d0",1,0,0,0]],"f":"3,9,2,9,0,9,1,9"},"10/0":{"q":[["1041c",-1,1,0,0],["1041c",1,-1,0,0]],"f":"3,2,0,1"},"10/1":{"q":[["10578",-1,1,0,0],["10578",1,-1,0,0]],"f":"3,2,0,1"},"3b/0":{"q":[["1041c",-1,0,0,0],["1041c",1,0,0,0]],"f":"3,2,0,1"},"3b/1":{"q":[["10578",-1,0,0,0],["10578",1,0,0,0]],"f":"3,2,0,1"},"7b/0":{"q":[["1041c",0,-1,0,0],["1041c",0,1,0,0]],"f":"3,0,2,1"},"7b/1":{"q":[["10578",0,-1,0,0],["10578",0,1,0,0]],"f":"3,0,2,1"}};
  for (const k in TABLES) TABLES[k].f = TABLES[k].f.split(',').map(Number);

  const FLIPPED = 0x20, GLUED = 0x800;

  // world: {width, height, tiles:[{fg, bg, flags}]}
  function at(w, x, y) { return x < 0 || y < 0 || x >= w.width || y >= w.height ? null : w.tiles[y * w.width + x]; }

  // 0x100acd60c, the part used here: steam blocks and a few items that join with Steam Tubes
  const STEAMY = new Set([3286, 3498, 3592, 3724, 3772, 3770]);
  function steamy(f, items) { const r = items && items(f); return (r && r.action >= 69 && r.action <= 71) || STEAMY.has(f); }

  // 0x100b0fea8: does the foreground at (x,y) join a foreground block of item id, looking in direction dir
  function fgJoins(w, x, y, id, dir, items) {
    const t = at(w, x, y); if (!t) return true;
    const f = t.fg;
    if (f && !(f & 1) && (t.flags & GLUED)) return true;
    let w22 = 0;
    const L74 = () => { w22 = 0; return L78(); };
    const L78 = () => {
      if (f >= 0xdfc && f < 0xe01) return true;
      if (w22 && f === 0xe02) return true;
      return Lac();
    };
    const same = () => f === id;
    const Lac = () => {
      if (dir === 0) {
        if (id <= 9383) { if (id === 7846) return f === 7852 || same(); if (id === 9380) return L10110(); return same(); }
        if (id === 9384) return L1026c();
        if (id === 9386) return f === 9380 || f === 9384 || same();
        if (id === 10596) return f === 10664 || same();
        return same();
      }
      if (id === 5830 || id === 5832) return (f >= 5834 && f < 5933) || same();
      if (id === 7846) return f === 7852 || same();
      if (id === 8934 && dir === 2) return f === 8932 || same();
      if (id === 9308 && dir === 2) return f === 9306 || same();
      if (id === 8344 && dir === 2) return f === 9026 || same();
      if (id > 9385) { if (id === 9386) return f === 9380 || f === 9384 || same(); if (id === 10596) return f === 10664 || same(); return same(); }
      if (id === 9380) return L10110();
      if (id === 9384) return L1026c();
      return same();
    };
    const L10110 = () => f === 9386 || f === 9384 || same();
    const L1026c = () => f === 9386 || f === 9380 || same();
    if (id === 0xdec && dir !== 0 && f === 0xdee) return true;
    if (id === 0xdec && dir === 2) { if (f === 0xdf0) return true; return L74(); }
    if (id === 0xdec && dir === 1) { if (f === 0xdf2) return true; return L74(); }
    w22 = dir === 0 ? 1 : 0;
    if (id === 0xdec && dir === 0) { w22 = 1; if (f === 0xdf4) return true; return L78(); }
    if (id === 0xdee && dir === 2) return f === 0xdf4 || same();
    if (id === 0xdec) return L74();
    if (id <= 4701) {
      if (id <= 0xeaf) {
        if (id === 2) return f === 5032 || Lac();
        if (id === 8) return f === 0xeb0 || Lac();
        if (id === 0xe08) return steamy(f, items) || Lac();
        return Lac();
      }
      if (id === 0xeb0) return f === 8 || f === 7372 || Lac();
      if (id === 4194) { if (f === 4196) return true; if (f === 4206) return dir !== 2; return Lac(); }
      if (id === 4202) { if (f === 4206) return !!w22; return Lac(); }
      return Lac();
    }
    if (id <= 14909) {
      if (id === 4702) return f === 4718 || Lac();
      if (id === 7372) return f === 0xeb0 || Lac();
      if (id === 14908) return f === 14910 || Lac();
      return Lac();
    }
    if (id === 14910) return f === 14908 || Lac();
    if (id === 16206) return f === 16208 || Lac();
    if (id === 16208) return f === 16206 || Lac();
    return Lac();
  }

  // 0x100b104d0: the same for backgrounds
  function bgJoins(w, x, y, id, dir) {
    const t = at(w, x, y); if (!t) return true;
    const b = t.bg;
    if (!b) return b === id;
    if (t.flags & GLUED) return true;
    if (id === 8930 && dir === 0) return b === 8928 || b === id;
    const w9 = b === 10196 || (dir === 2 && b === 10198);
    if (id === 1194 && w9) return true;
    if (id === 0xde4 && b === 9390) return true;
    return b === id;
  }

  // 0x100b1041c / 0x100b10578: same item and facing the same way (used by blocks that can be flipped)
  function fgSameFacing(w, x, y, id, dir) {
    const t = at(w, x, y); if (!t) return true;
    const f = t.fg;
    if (f && !(f & 1) && (t.flags & GLUED)) return true;
    return f === id ? (((t.flags & FLIPPED) === 0 ? 1 : 0) ^ dir) === 1 : false;
  }
  function bgSameFacing(w, x, y, id, dir) {
    const t = at(w, x, y); if (!t) return true;
    const b = t.bg;
    if (b && (t.flags & GLUED)) return true;
    return b === id ? (((t.flags & FLIPPED) === 0 ? 1 : 0) ^ dir) === 1 : false;
  }
  const HELPERS = { '0fea8': fgJoins, '104d0': bgJoins, '1041c': fgSameFacing, '10578': bgSameFacing };

  // 0x100b105e8: the frame for one layer of tile (x,y). info(id) -> {spread, flag62} (flag62 = ItemInfo+0x62 bit 0)
  function frame(w, x, y, layer, info) {
    const t = w.tiles[y * w.width + x];
    const id = layer ? t.bg : t.fg; if (!id) return 0;
    const it = info(id); if (!it) return 0;
    let key = it.spread;
    if ((key === 3 || key === 7) && it.flag62) key += 'b';
    const tb = TABLES[key + '/' + layer]; if (!tb) return 0;
    let m = 0;
    tb.q.forEach(([h, dx, dy, item, dir], i) => { if (HELPERS[h](w, x + dx, y + dy, item || id, dir, info)) m |= 1 << i; });
    return tb.f[m];
  }

  // 0x100b7df7c: texture cell [col,row] for an item drawn with a frame. it = {tx, ty, spread}
  function cell(w, x, y, layer, it, fr, attaches) {
    const s = it.spread;
    if (s === 2 || s === 5) return [it.tx + (fr & 7), it.ty + (fr >> 3)];
    if (s === 3 || s === 8 || s === 7 || s === 10) return [it.tx + fr, it.ty];
    if (s === 6) { const i = y * w.width + x; return [it.tx + ((((Math.imul(i, 0x343fd) + 0x29ec3) >>> 16) & 3)), it.ty]; }
    if (s === 4 || s === 9) {
      // things that hang on a neighbour (torches, signs on walls...): below +3, above +1, left +0, right +2, else free
      // (the client's test for "something to hang on" is approximated by attaches(tile))
      const below = at(w, x, y + 1), above = at(w, x, y - 1), left = at(w, x - 1, y), right = at(w, x + 1, y);
      let d;
      if (layer) {
        if (below && below.bg) d = 3; else if (above && above.bg) d = 1; else if (left && left.bg) d = 0; else if (right && right.bg) d = 2; else d = s === 4 ? 4 : 3;
      } else if (below && attaches(below)) d = 3; else if (above && attaches(above)) d = 1; else if (left && attaches(left)) d = 0; else if (right && attaches(right)) d = 2; else d = s === 4 ? 4 : 3;
      return [it.tx + d, it.ty];
    }
    return [it.tx, it.ty];
  }

  return { TABLES, frame, cell, fgJoins, bgJoins, fgSameFacing, bgSameFacing, FLIPPED, GLUED };
});
