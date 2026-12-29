// The parts of the items.dat editor that make things: new files, new items, the reader's own textures and the sprite picker.
const ItemMaker = (() => {
  const $ = (id) => document.getElementById(id);
  const TILE = 32;
  const CLIENTS = { 3: "2015–2016", 5: "2017", 10: "2018", 11: "2019–2020", 14: "2023", 15: "2023", 16: "2023–2024", 17: "2024", 18: "2024", 19: "v5.10", 21: "v5.11–5.18",
    22: "v5.24–5.33", 23: "v5.36–5.37", 24: "v5.39–5.40", 25: "v5.46", 26: "v5.47–5.57", 27: "v5.59–5.63" };
  for (const id of ["new_version", "save_version"]) {
    for (let v = ItemDefs.VERSIONS.max; v >= ItemDefs.VERSIONS.min; v--) $(id).add(new Option(CLIENTS[v] ? `${v} (${CLIENTS[v]})` : v, v));
  }

  const own = new Map(); // file name -> { canvas, hash, bytes, fromImage }
  let adding = null; // index of an item that is dropped again if its form is closed without applying

  function show(data) {
    data_json = data;
    window.onItemsDecoded(data);
  }
  function opened(data) {
    $("save_version").value = data.version;
    listTextures();
  }

  // ---- New files ----
  function siteItems() {
    return fetch("assets/data/items.dat").then((r) => { if (!r.ok) throw new Error(); return r.blob(); }).then((blob) => new Promise((resolve) => {
      const normal = window.onItemsDecoded;
      window.onItemsDecoded = (data) => { window.onItemsDecoded = normal; resolve(data); };
      const txt = $("using_txt_mode"), was = txt.checked; // the decoder writes colours differently in TXT mode
      txt.checked = false;
      item_decoder(blob, true);
      const wait = setInterval(() => { if (window.onItemsDecoded === normal) { clearInterval(wait); txt.checked = was; } }, 50);
    }));
  }
  const mayReplace = () => !data_json.items?.length || confirm("This replaces the items open in the editor. Continue?");

  $("new_file").addEventListener("click", async () => {
    if (!mayReplace()) return;
    const version = Number($("new_version").value);
    $("defs_report").replaceChildren();
    if ($("new_start").value === "basics") {
      try {
        const data = await siteItems();
        show(ItemDefs.convert({ items: data.items.slice(0, 50) }, version));
      } catch { GK.toast("The basic items couldn't be loaded.", "error"); }
      return;
    }
    const first = { ...ItemDefs.blank(0, version), name: "Blank", texture: "tiles_page1.rttex", texture_x: 16, texture_y: 1, collision_type: 0, editable_type: 20, item_category: 133 };
    show({ version, item_count: 2, items: [first, ItemDefs.seedOf(first, version)] });
  });

  // items.dat strings are bytes, so the text file is read one character a byte
  function latin1(buffer) {
    const bytes = new Uint8Array(buffer);
    let text = "";
    for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return text;
  }
  GK.bindDrop($("defs_drop"), async ([file]) => {
    const { data, warnings, ignored } = ItemDefs.parse(latin1(await file.arrayBuffer()), Number($("new_version").value));
    if (!data.items.length) return GK.toast("No add_item lines were found in this file.", "error");
    if (!mayReplace()) return;
    const report = $("defs_report");
    const total = document.createElement("p");
    total.textContent = `${data.items.length.toLocaleString("en-US")} items, seeds included.` + (ignored.length ? ` Left out, as items.dat has no place for them: ${ignored.join(", ")}.` : "");
    report.replaceChildren(total);
    if (warnings.length) {
      const box = document.createElement("details");
      const title = document.createElement("summary");
      title.textContent = `${warnings.length} line${warnings.length === 1 ? "" : "s"} to check`;
      const list = document.createElement("ul");
      list.append(...warnings.slice(0, 200).map((w) => { const li = document.createElement("li"); li.textContent = w.line ? `Line ${w.line}: ${w.message}` : w.message; return li; }));
      box.append(title, list);
      report.append(box);
    }
    show(data);
  });

  // ---- New items ----
  function add(from) {
    const { items, version } = data_json;
    if (items.length % 2) items.push(ItemDefs.seedOf(items.at(-1), version)); // an item left without its seed
    const id = items.length;
    if (id > 65534) return GK.toast("Item IDs end at 65534.", "error");
    const base = from && Number(from.action_type) === ItemDefs.SEED ? items[from.item_id - 1] || from : from;
    const item = base ? { ...structuredClone(base), item_id: id, name: `${base.name} Copy` } : { ...ItemDefs.blank(id, version), name: "New Item", texture: own.keys().next().value || "tiles_page1.rttex" };
    if (!base) item.texture_hash = hashOf(item.texture);
    items.push(item, ItemDefs.seedOf(item, version));
    if (base && items[base.item_id + 1]) for (const key of ["seed_color", "seed_overlay_color"]) items[id + 1][key] = structuredClone(items[base.item_id + 1][key]);
    data_json.item_count = items.length;
    adding = id;
    editItems(id);
  }
  $("add_item").addEventListener("click", () => add());

  // After "Apply changes": what to say, or nothing for a plain edit
  function edited(index) {
    const { items, version } = data_json, item = items[index], seed = items[index + 1];
    const isNew = adding === index;
    adding = null;
    for (const key of ["item_id", "action_type", "rarity", "texture_x", "texture_y"]) item[key] = Number(item[key]) || 0;
    item.item_id = index; // an item's ID is its place in the file
    if (isNew) ItemDefs.typeFlags(item);
    if (!$("seed_sync").checked || $("seed_sync_wrap").hidden || !seed) return summary(isNew ? `Added item ${index}.` : "");
    const keep = {};
    for (const key of ["seed_base", "seed_overlay", "tree_base", "tree_leaves", "seed_color", "seed_overlay_color", "ingredient1", "ingredient2", "str_version_22"]) if (seed[key] !== undefined) keep[key] = seed[key];
    items[index + 1] = { ...ItemDefs.seedOf(item, version), ...keep };
    return summary(isNew ? `Added item ${index} and its seed, ${index + 1}.` : "Item and seed updated. Download items.dat to save them to a file.");
  }
  function summary(message) {
    $("items_summary").textContent = `Version ${data_json.version} · ${data_json.items.length} items`;
    listTextures();
    return message;
  }
  const dialog = $("modal-editItems");
  const openEdit = window.onItemEditOpened;
  window.onItemEditOpened = (index) => {
    openEdit(index);
    const item = data_json.items[index], seeded = index % 2 === 0 && Number(data_json.items[index + 1]?.action_type) === ItemDefs.SEED;
    $("seed_sync_wrap").hidden = !seeded;
    $("seed_sync").checked = adding === index;
    $("remove_item").hidden = adding === index || index < 2 || index % 2 === 1;
    $("item_id").readOnly = true;
    $("editItemsButton").textContent = adding === index ? "Add item" : "Apply changes";
    dialog.dataset.index = item.item_id;
  };
  dialog.addEventListener("close", () => {
    if (adding === null) return; // applied, or an old item
    data_json.items.length = data_json.item_count = adding;
    adding = null;
  });
  // IDs can't have gaps: the last item goes away, any other becomes an empty one like the game's own null_items
  $("remove_item").addEventListener("click", () => {
    const { items, version } = data_json, id = Number(dialog.dataset.index), last = id + 2 >= items.length;
    if (!confirm(last ? `Remove ${items[id].name} (${id}) and its seed?` : `Empty item ${id}, ${items[id].name}, and its seed? The IDs after it stay the same.`)) return;
    if (last) items.length = id;
    else { items[id] = ItemDefs.nullItem(id, version); items[id + 1] = ItemDefs.seedOf(items[id], version); }
    data_json.item_count = items.length;
    dialog.close();
    summary();
    applySearch(true);
    GK.toast(last ? "Item removed." : `Item ${id} is now empty.`);
  });

  // ---- Seed colours from the item's picture ----
  const SEED_TINTED = new Set([20, 22, 27, 36, 38, 39]); // drawn white and coloured by the seed, so there is nothing to read
  async function spriteColors(item) {
    if (SEED_TINTED.has(Number(item.item_kind))) throw new Error("This item takes its own colors from the seed, so its texture has none to give.");
    const source = await ItemIcons.loadSheet(ItemIcons.sheetPath(item.texture));
    if (!source) throw new Error(`${item.texture} isn't on this site. Add it under "My textures" first.`);
    let [x, y] = ItemIcons.iconCell(item);
    if (source.width === TILE && source.height === TILE) x = y = 0;
    const g = makeCanvas(TILE, TILE).getContext("2d");
    g.drawImage(source, x * TILE, y * TILE, TILE, TILE, 0, 0, TILE, TILE);
    const d = g.getImageData(0, 0, TILE, TILE).data;
    // Alike pixels are counted together; see-through ones and the dark outline are left out unless nothing else is there
    const count = (floor) => {
      const bins = new Map();
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 128 || Math.max(d[i], d[i + 1], d[i + 2]) < floor) continue;
        const key = ((d[i] >> 5) << 6) | ((d[i + 1] >> 5) << 3) | (d[i + 2] >> 5);
        const b = bins.get(key) || { n: 0, sum: [0, 0, 0] };
        b.n++;
        for (let c = 0; c < 3; c++) b.sum[c] += d[i + c];
        bins.set(key, b);
      }
      return [...bins.values()].map((b) => ({ n: b.n, rgb: b.sum.map((v) => Math.round(v / b.n)) })).sort((a, b) => b.n - a.n);
    };
    let colors = count(48);
    if (!colors.length) colors = count(0);
    if (!colors.length) throw new Error("The item's cell on the texture is empty.");
    const main = colors[0].rgb, away = (c) => Math.hypot(...c.rgb.map((v, i) => v - main[i]));
    const second = colors.filter((c) => away(c) > 60).sort((a, b) => b.n * away(b) - a.n * away(a))[0];
    // a sprite of one colour gets a pattern in a lighter shade of it, or a darker one when it is bright already
    const shade = Math.max(...main) > 200 && Math.min(...main) > 120 ? main.map((v) => Math.round(v * 0.7)) : main.map((v) => Math.round(v + (255 - v) * 0.4));
    return [main, second?.rgb || shade];
  }
  // In the seed's own form: the colours are filled in and kept once the changes are applied
  async function recolorForm() {
    const item = data_json.items[Number(dialog.dataset.index) - 1];
    if (!item) return;
    try {
      const [base, pattern] = await spriteColors(item);
      ItemForm.set({ seed_color: [255, ...base].join(","), seed_overlay_color: [255, ...pattern].join(",") });
    } catch (error) { GK.toast(error.message, "error"); }
  }

  // ---- Saving ----
  function save() {
    const version = Number($("save_version").value);
    for (const item of data_json.items) {
      for (const key in item) {
        if (typeof item[key] !== "string" || !/[^\x00-\xff]/.test(item[key])) continue;
        return GK.toast(`Item ${item.item_id}: "${item[key].slice(0, 40)}" has a character items.dat can't hold.`, "error");
      }
    }
    process_item_encoder(ItemDefs.convert(data_json, version), 0);
    saveDataBuffer(encoded_buffer_file, "items.dat");
    hash_buffer(encoded_buffer_file, "items_dat_hash_2", `items.dat version ${version}, hash: `);
    encoded_buffer_file = [];
  }

  // ---- The reader's textures ----
  const usedBy = (name) => data_json.items?.filter((item) => item.texture === name) || [];
  const hashOf = (name) => own.get(name)?.hash ?? data_json.items?.find((item) => item.texture === name && Number(item.texture_hash))?.texture_hash ?? 0;

  GK.bindDrop($("tex_drop"), async (files) => {
    for (const file of files) {
      try {
        const rttex = /\.rttex$/i.test(file.name);
        let bytes, canvas;
        if (rttex) {
          bytes = new Uint8Array(await file.arrayBuffer());
          const texture = RT.decodeTexture(RT.unpack(bytes)), full = RT.textureToCanvas(texture);
          canvas = document.createElement("canvas"); // without the padding up to a power of two
          canvas.width = texture.originalWidth || texture.width;
          canvas.height = texture.originalHeight || texture.height;
          canvas.getContext("2d").drawImage(full, 0, 0);
        } else {
          const image = await RT.loadImage(file);
          canvas = document.createElement("canvas");
          canvas.width = image.width;
          canvas.height = image.height;
          canvas.getContext("2d").drawImage(image, 0, 0);
          bytes = RT.pack(RT.encodeTexture(image));
        }
        const name = `${GK.baseName(file.name)}.rttex`;
        own.set(name, { canvas, bytes, hash: GK.protonHash(bytes), fromImage: !rttex, pieces: [], undo: [] });
        ItemIcons.setSheet(name, canvas);
      } catch (error) {
        GK.toast(`${file.name}: ${error.message || "not a picture this browser can read"}`, "error");
      }
    }
    listTextures();
    renderTable();
  });

  function listTextures() {
    $("own_count").textContent = own.size ? `(${own.size})` : "";
    $("own_list").replaceChildren(...[...own].map(([name, t]) => {
      const row = document.createElement("div");
      row.className = "own-row";
      const thumb = document.createElement("canvas");
      thumb.className = "checker";
      thumb.width = thumb.height = 64;
      const scale = Math.min(1, 64 / t.canvas.width, 64 / t.canvas.height), g = thumb.getContext("2d");
      g.imageSmoothingEnabled = false;
      g.drawImage(t.canvas, 0, 0, t.canvas.width * scale, t.canvas.height * scale);
      const text = document.createElement("div");
      const title = document.createElement("b"), info = document.createElement("small");
      const users = usedBy(name), stale = users.filter((item) => Number(item.texture_hash) !== t.hash);
      title.textContent = name;
      info.textContent = `${t.canvas.width}×${t.canvas.height} · hash ${t.hash} · used by ${users.length} item${users.length === 1 ? "" : "s"}`;
      text.append(title, info);
      row.append(thumb, text);
      if (stale.length) {
        const fix = document.createElement("button");
        fix.className = "btn-sm";
        fix.textContent = `Update the hash in ${stale.length}`;
        fix.title = "The game checks a texture against the hash in items.dat";
        fix.addEventListener("click", () => { for (const item of stale) item.texture_hash = t.hash; listTextures(); });
        row.append(fix);
      }
      const edit = document.createElement("button");
      edit.className = "btn-sm";
      edit.textContent = "Edit tiles";
      edit.addEventListener("click", () => editSheet(name));
      row.append(edit);
      if (t.fromImage) {
        const get = document.createElement("button");
        get.className = "btn-sm";
        get.textContent = "Download RTTEX";
        get.addEventListener("click", () => GK.download(t.bytes, name));
        row.append(get);
      }
      return row;
    }));
  }

  // ---- Sprite picker and sheet editor ----
  // Sheets of the reader's own can be changed: tiles are dropped in, dragged to another cell, erased.
  const sheetCanvas = $("pick_sheet");
  const MAX_SHEET = 2048, UNDO_STEPS = 8;
  let sheet = null, chosen = null, forItem = true, moving = false, drag = null;
  const clothesForm = () => forItem && Number(ItemForm.value("action_type")) === ItemDefs.CLOTHES && Number(ItemForm.value("clothing_type")) === 3;
  const rowHeight = () => (clothesForm() && !(frames && pickName() !== ItemForm.value("texture")) ? 2 : 1); // shoes are drawn 32×64, so their Y counts double
  const pickName = () => $("pick_texture").value;
  const editable = () => own.get(pickName());

  function makeCanvas(width, height) {
    const c = document.createElement("canvas");
    c.width = width;
    c.height = height;
    return c;
  }
  // The cells a click stands for: a whole picture the reader dropped in, or one cell
  function pieceAt([x, y]) {
    const p = editable()?.pieces?.find((q) => x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h);
    return p || { x, y, w: 1, h: rowHeight() };
  }
  const chosenCell = () => [chosen[0], chosen[1] * rowHeight()];

  // Every cell a placed block can show, from the client's own tables (world-tiles.js)
  function storageCells(storage, x, y) {
    const row = (n) => Array.from({ length: n }, (_, i) => [x + i, y]);
    if (storage === 4) return row(5); // hangs on a wall, ceiling or floor, or stands free
    if (storage === 6 || storage === 9) return row(4);
    const frames = new Set();
    for (const key in WorldTiles.TABLES) if (parseInt(key, 10) === storage) WorldTiles.TABLES[key].f.forEach((f) => frames.add(f));
    return [...frames].map((f) => WorldTiles.cell(null, 0, 0, 0, { tx: x, ty: y, spread: storage }, f));
  }

  function drawSheet() {
    if (!sheet) { sheetCanvas.width = sheetCanvas.height = 0; return; }
    const zoom = Number($("pick_zoom").value), g = sheetCanvas.getContext("2d");
    sheetCanvas.width = sheet.width;
    sheetCanvas.height = sheet.height;
    sheetCanvas.style.width = `${sheet.width * zoom}px`;
    g.drawImage(sheet, 0, 0);
    g.strokeStyle = "rgb(0 0 0 / .35)";
    g.beginPath();
    for (let x = TILE; x < sheet.width; x += TILE) { g.moveTo(x + .5, 0); g.lineTo(x + .5, sheet.height); }
    for (let y = TILE; y < sheet.height; y += TILE) { g.moveTo(0, y + .5); g.lineTo(sheet.width, y + .5); }
    g.stroke();
    g.lineWidth = 2;
    const outline = (color, x, y, w = 1, h = 1) => { g.strokeStyle = color; g.strokeRect(x * TILE + 1, y * TILE + 1, w * TILE - 2, h * TILE - 2); };
    if (drag?.to) {
      const { piece, to } = drag;
      g.globalAlpha = .75;
      g.drawImage(sheet, piece.x * TILE, piece.y * TILE, piece.w * TILE, piece.h * TILE, to.x * TILE, to.y * TILE, piece.w * TILE, piece.h * TILE);
      g.globalAlpha = 1;
      outline("#ffe45c", to.x, to.y, piece.w, piece.h);
      $("pick_status").textContent = `Move to X ${to.x}, Y ${to.y / rowHeight()}`;
      return;
    }
    $("pick_previews").hidden = !chosen || !forItem || !!frames;
    if ($("pick_previews").hidden) showStates([]);
    // drawn as the game does, so clothes come from their texture's own _icon sheet
    else ItemIcons.draw($("pick_icon"), { ...ItemForm.item(), texture: pickName(), texture_x: chosen[0], texture_y: chosen[1] }, { effects: true });
    if (frames) return drawFrameMarks(g, outline);
    if (!chosen) return;
    const [x, y] = chosen, rows = rowHeight();
    const [ix, iy] = forItem ? ItemIcons.iconCell({ texture_x: x, texture_y: y, spread_type: ItemForm.value("spread_type"), action_type: ItemForm.value("action_type"), clothing_type: ItemForm.value("clothing_type") }) : [x, y];
    const elsewhere = ix !== x || iy !== y * rows;
    // worn clothes don't go by the tile storage
    const others = forItem && Number(ItemForm.value("action_type")) !== ItemDefs.CLOTHES
      ? storageCells(Number(ItemForm.value("spread_type")), x, y).filter(([cx, cy]) => !(cx === x && cy === y) && !(cx === ix && cy === iy)) : [];
    for (const [cx, cy] of others) outline("#ffe100", cx, cy);
    const played = drawPlayed(outline, x, y, [[x, y], ...(others.length ? [[ix, iy]] : []), ...others], [ix, iy]);
    if (elsewhere) outline("#00e5ff", ix, iy);
    outline("#ff2d55", x, y * rows, 1, rows);
    $("pick_status").textContent = moving ? "Now click where it should go" : `X ${x}, Y ${y}` + (elsewhere ? ". Blue: the icon" : "") + (others.length ? `. Yellow: the other ${others.length} cells this tile storage uses` : "") + (played ? ". Green: played by its type, effect or frame list" : "");
  }

  // ---- Cells played by the item's type or visual effect (item-frames.js) ----
  let shown = []; // [{ state, canvas }], the previews under the status line
  let shownFor = "", shownBase = [0, 0];

  // cells: the chosen cell and the others of its tile storage; base: the cell the previews start from
  function drawPlayed(outline, x, y, cells, base) {
    if (!forItem) { showStates([]); return 0; }
    const item = {};
    for (const key of ["item_id", "str_version_16", "action_type", "item_kind", "spread_type", "audio_volume", "collision_type", "clothing_type", "val2", "extra_options", "extra_options2"]) item[key] = ItemForm.value(key);
    const states = ItemFrames.states(item), rows = rowHeight(), columns = Math.floor(sheet.width / TILE);
    const own = new Set(cells.map(String)), marks = new Map();
    for (const state of states) for (const offset of state.cells) for (const [cx, cy] of cells) {
      const at = ItemFrames.cell(cx, cy, offset, columns);
      if (!own.has(String(at))) marks.set(String(at), at);
    }
    for (const at of ItemFrames.lists(item)) if (!own.has(String(at))) marks.set(String(at), at);
    for (const [cx, cy] of marks.values()) outline("#3dff6e", cx, cy * rows, 1, rows);
    shownBase = rows > 1 ? [x, y] : base;
    showStates(states, JSON.stringify([item, pickName()]));
    return marks.size;
  }
  function showStates(states, key = "") {
    $("pick_states").hidden = !states.length;
    if (key === shownFor) return;
    shownFor = key;
    shown = states.map((state) => ({ state, canvas: makeCanvas(TILE, TILE) }));
    $("pick_states").replaceChildren(...shown.map(({ state, canvas }) => {
      const figure = document.createElement("figure"), caption = document.createElement("figcaption");
      canvas.className = "checker";
      caption.textContent = state.when;
      figure.append(canvas, caption);
      return figure;
    }));
    if (shown.length) requestAnimationFrame(playStates);
  }
  let playing = 0;
  function playStates(now) {
    cancelAnimationFrame(playing);
    if (!shown.length || !$("pick_dialog").open) { shown = []; shownFor = ""; return; }
    if (sheet) for (const { state, canvas } of shown) {
      const { right, down, half } = state.at(now), rows = rowHeight();
      const [x, y] = ItemFrames.cell(...shownBase, [right, down], Math.floor(sheet.width / TILE));
      const height = TILE * (state.half ? 1 : rows), top = y * rows * TILE + (half ? TILE : 0);
      canvas.width = TILE;
      canvas.height = height;
      canvas.getContext("2d").drawImage(sheet, x * TILE, top, TILE, height, 0, 0, TILE, height);
    }
    playing = requestAnimationFrame(playStates);
  }

  function refreshTools() {
    const t = editable();
    $("pick_copy").hidden = !!t || !sheet;
    $("pick_tools").hidden = !t;
    $("pick_move").disabled = $("pick_erase").disabled = !chosen;
    $("pick_move").setAttribute("aria-pressed", moving);
    $("pick_undo").disabled = !t?.undo?.length;
    $("pick_use").hidden = !forItem;
    $("pick_use").disabled = !frames && (!sheet || !chosen);
    $("pick_use").textContent = frames ? "Use these frames" : "Use this sprite";
    $("pick_edit").hidden = !!frames;
    $("frame_bar").hidden = !frames;
    sheetCanvas.classList.toggle("can-drag", !!t && !frames);
  }

  async function loadPick() {
    const name = pickName();
    const loaded = name ? await ItemIcons.loadSheet(ItemIcons.sheetPath(name)) : null;
    if (name !== pickName()) return;
    sheet = loaded;
    moving = false;
    $("pick_status").textContent = sheet ? (editable() ? "Click a cell, or drag a tile to another one" : "Click a cell") : name ? `${name} isn't on this site. Add it under "My textures".` : "Drop your tiles to start a sheet";
    refreshTools();
    drawSheet();
    if (frames) drawFrames();
  }

  function listNames(selected) {
    const now = forItem ? ItemForm.value("texture") : "";
    const used = data_json.items.map((item) => item.texture).filter(Boolean).sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
    const names = new Set([...own.keys(), ...(now ? [now] : []), ...used, "tiles_page1.rttex"]);
    $("pick_texture").replaceChildren(...[...names].map((n) => new Option(own.has(n) ? `${n} (yours)` : n, n)));
    $("pick_texture").value = selected || now || [...names][0];
  }
  function pick() {
    frames = null;
    forItem = true;
    $("pick_title").textContent = "Pick a sprite";
    listNames();
    chosen = [Number(ItemForm.value("texture_x")) || 0, Number(ItemForm.value("texture_y")) || 0];
    $("pick_dialog").showModal();
    loadPick();
  }
  function editSheet(name) {
    frames = null;
    forItem = false;
    $("pick_title").textContent = "Edit a sheet";
    listNames(name);
    chosen = null;
    $("pick_dialog").showModal();
    loadPick();
  }

  // ---- Animation frames ----
  // The same dialog, but every click adds the cell to the end of a list: a frame may come up more than once.
  let frames = null; // { field, list: [[x, y]...], at: the picked frame of the list or -1 }
  const MULTI_ANIM = 1, PING_PONG = 2, OVERLAY = 4, MULTI_ANIM_2 = 32, PING_PONG_2 = 64, CONSUMABLE = 8;
  const isClothes = () => Number(ItemForm.value("action_type")) === ItemDefs.CLOTHES;
  const plural = (n) => `${n} frame${n === 1 ? "" : "s"}`;

  function pickFrames(field) {
    const list = [...ItemForm.value(field).matchAll(/(\d+),(\d+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
    frames = { field, list, at: -1 };
    forItem = true;
    chosen = null;
    $("pick_title").textContent = field === "extra_options" ? "Pick the animation frames" : "Pick the frames of layer 2";
    // an overlay is drawn from the secondary texture, everything else from the item's own
    const second = ItemForm.value("texture2").split("/").pop();
    const names = [ItemForm.value("texture"), ...(second ? [second] : [])];
    $("pick_texture").replaceChildren(...[...new Set(names)].map((n) => new Option(n, n)));
    $("pick_texture").value = second && Number(ItemForm.value("val2")) & OVERLAY ? second : names[0];
    $("pick_dialog").showModal();
    loadPick();
    requestAnimationFrame(playFrames);
  }

  function drawFrameMarks(g, outline) {
    const rows = rowHeight(), marks = new Map();
    frames.list.forEach(([x, y], i) => { const k = `${x},${y}`; marks.set(k, [...(marks.get(k) || []), i + 1]); });
    g.font = 'bold 11px "GK Gothic", "Century Gothic", CenturyGothic, Verdana, sans-serif';
    g.textBaseline = "top";
    for (const [key, numbers] of marks) {
      const [x, y] = key.split(",").map(Number), text = numbers.length > 3 ? `${numbers.slice(0, 2)}…` : numbers.join();
      outline("#ff2d55", x, y * rows, 1, rows);
      g.fillStyle = "#ff2d55";
      g.fillRect(x * TILE, y * rows * TILE, Math.min(TILE, g.measureText(text).width + 5), 13);
      g.fillStyle = "#fff";
      g.fillText(text, x * TILE + 2, y * rows * TILE + 1, TILE - 4);
    }
    if (frames.at >= 0) { const [x, y] = frames.list[frames.at]; outline("#ffe100", x, y * rows, 1, rows); }
    const when = isClothes() || Number(ItemForm.value("action_type")) === CONSUMABLE || Number(ItemForm.value("val2")) & OVERLAY ? "" : frames.field === "extra_options" ? " They play while the block is switched on." : " They play while the block is switched off.";
    $("pick_status").textContent = `${frames.list.length ? plural(frames.list.length) : "Click the cells in the order they should play"}.${when} Drag along a row to add several.`;
  }
  function frameImage(canvas, [x, y]) {
    const rows = rowHeight();
    canvas.width = TILE;
    canvas.height = TILE * rows;
    if (sheet) canvas.getContext("2d").drawImage(sheet, x * TILE, y * rows * TILE, TILE, TILE * rows, 0, 0, TILE, TILE * rows);
  }
  function drawFrames() {
    $("frame_list").replaceChildren(...frames.list.map((cell, i) => {
      const button = document.createElement("button"), image = document.createElement("canvas"), number = document.createElement("span");
      button.type = "button";
      button.title = `Frame ${i + 1}: X ${cell[0]}, Y ${cell[1]}`;
      button.setAttribute("aria-pressed", i === frames.at);
      frameImage(image, cell);
      number.textContent = i + 1;
      button.append(image, number);
      button.addEventListener("click", () => { frames.at = frames.at === i ? -1 : i; drawFrames(); });
      return button;
    }));
    const { at, list } = frames;
    $("frame_left").disabled = at < 1;
    $("frame_right").disabled = at < 0 || at === list.length - 1;
    $("frame_remove").disabled = $("frame_clear").disabled = !list.length;
    $("frame_remove").textContent = at < 0 ? "Remove last" : "Remove";
    drawSheet();
  }
  // cells between two points of one row, in the direction they were dragged
  function addFrames(from, to = from) {
    const row = Math.floor(from[1] / rowHeight()), columns = Math.floor(sheet.width / TILE);
    if ((row + 1) * rowHeight() * TILE > sheet.height) return;
    const last = Math.max(0, Math.min(columns - 1, to[0])), step = Math.sign(last - from[0]) || 1;
    for (let x = from[0]; x !== last + step; x += step) frames.list.push([x, row]);
    frames.at = -1;
    drawFrames();
    $("frame_list").scrollTop = $("frame_list").scrollHeight;
  }
  function moveFrame(by) {
    const { list, at } = frames;
    [list[at], list[at + by]] = [list[at + by], list[at]];
    frames.at += by;
    drawFrames();
  }
  $("frame_left").addEventListener("click", () => moveFrame(-1));
  $("frame_right").addEventListener("click", () => moveFrame(1));
  $("frame_remove").addEventListener("click", () => {
    frames.list.splice(frames.at < 0 ? frames.list.length - 1 : frames.at, 1);
    frames.at = Math.min(frames.at, frames.list.length - 1);
    drawFrames();
  });
  $("frame_clear").addEventListener("click", () => { frames.list = []; frames.at = -1; drawFrames(); });

  // Timing as in the client: worn items swing on a sine wave for ping pong (GenericAvatarRenderObject), blocks step
  // back through the list (WorldRenderer::PickVisualOnTheFly). 200 ms is what the client uses when none is set.
  function frameAt(now, count) {
    const flags = Number(ItemForm.value("val2")), time = Number(ItemForm.value("audio_volume")) || 200;
    const second = frames.field === "extra_options2";
    if (isClothes()) {
      if (!(flags & (second ? PING_PONG_2 : PING_PONG))) return Math.floor(now / time) % count;
      const length = Math.max(1, count * time - 1);
      return Math.min(count - 1, Math.floor((Math.sin(((Math.floor(now) % length) / length) * Math.PI * 2) * .5 + .5) * count));
    }
    if (!(flags & PING_PONG) || count < 2) return Math.floor(now / time) % count;
    const i = Math.floor(now / time) % (count * 2 - 1);
    return i < count ? i : count - 2 - (i % count);
  }
  function playFrames(now) {
    if (!frames || !$("pick_dialog").open) return;
    const { list } = frames, preview = $("frame_preview");
    if (list.length) frameImage(preview, list[Math.max(0, frameAt(now, list.length))]);
    else preview.getContext("2d").clearRect(0, 0, preview.width, preview.height);
    requestAnimationFrame(playFrames);
  }
  function useFrames() {
    const { field, list } = frames, flag = field === "extra_options" ? MULTI_ANIM : MULTI_ANIM_2;
    const flags = Number(ItemForm.value("val2"));
    // without its flag the client ignores the list
    ItemForm.set({ [field]: list.map(([x, y]) => `${x},${y}|`).join(""), val2: list.length ? flags | flag : flags & ~flag });
    $("pick_dialog").close();
  }

  // ---- Changing a sheet ----
  function newSheet() {
    let n = 1;
    while (own.has(`my_tiles${n}.rttex`)) n++;
    const typed = prompt("Name of the new sheet:", `my_tiles${n}`);
    if (typed === null) return null;
    const name = `${typed.trim().replace(/\.(rttex|png)$/i, "").replace(/[^\w-]+/g, "_") || `my_tiles${n}`}.rttex`;
    if (own.has(name)) { GK.toast(`${name} already exists.`, "error"); return null; }
    addOwn(name, makeCanvas(512, 512));
    return name;
  }
  function addOwn(name, canvas) {
    own.set(name, { canvas, pieces: [], undo: [], fromImage: true, changed: true, hash: 0, bytes: null });
    ItemIcons.setSheet(name, canvas);
    pack(name);
    $("own_tex").open = true;
  }
  // The RTTEX and its hash are made again once the changes are done; items that had the old hash get the new one
  function pack(name) {
    const t = own.get(name);
    if (!t?.changed) return t;
    const old = t.hash;
    t.bytes = RT.pack(RT.encodeTexture(t.canvas));
    t.hash = GK.protonHash(t.bytes);
    t.changed = false;
    if (old) for (const item of usedBy(name)) if (Number(item.texture_hash) === old) item.texture_hash = t.hash;
    return t;
  }
  const packAll = () => { for (const name of own.keys()) pack(name); };

  function remember(t) {
    t.undo ||= [];
    t.pieces ||= [];
    const copy = makeCanvas(t.canvas.width, t.canvas.height);
    copy.getContext("2d").drawImage(t.canvas, 0, 0);
    t.undo.push({ canvas: copy, pieces: structuredClone(t.pieces) });
    if (t.undo.length > UNDO_STEPS) t.undo.shift();
  }
  function changed(t) {
    t.changed = true;
    t.fromImage = true; // its RTTEX is made here now, so it can be downloaded
    refreshTools();
    drawSheet();
  }
  function isEmpty(g, x, y, w, h) {
    if ((x + w) * TILE > g.canvas.width || (y + h) * TILE > g.canvas.height) return false;
    const d = g.getImageData(x * TILE, y * TILE, w * TILE, h * TILE).data;
    for (let i = 3; i < d.length; i += 4) if (d[i]) return false;
    return true;
  }
  function grow(t, width, height) {
    const old = makeCanvas(t.canvas.width, t.canvas.height);
    old.getContext("2d").drawImage(t.canvas, 0, 0);
    t.canvas.width = width;
    t.canvas.height = height;
    t.canvas.getContext("2d").drawImage(old, 0, 0);
  }
  // First free place for w × h cells, from a row and column on; the sheet doubles in size when it is full
  function freeSpot(t, w, h, from = [0, 0]) {
    for (;;) {
      const g = t.canvas.getContext("2d", { willReadFrequently: true });
      const columns = Math.floor(t.canvas.width / TILE), rows = Math.floor(t.canvas.height / TILE);
      for (const start of [from[1] * columns + from[0], 0]) {
        for (let i = start; i < columns * rows; i++) {
          const x = i % columns, y = Math.floor(i / columns);
          const taken = t.pieces.some((p) => p.x < x + w && x < p.x + p.w && p.y < y + h && y < p.y + p.h);
          if (!taken && isEmpty(g, x, y, w, h)) return { x, y };
        }
      }
      if (t.canvas.height < MAX_SHEET && t.canvas.height <= t.canvas.width) grow(t, t.canvas.width, t.canvas.height * 2);
      else if (t.canvas.width < MAX_SHEET) grow(t, t.canvas.width * 2, t.canvas.height);
      else return null;
    }
  }

  GK.bindDrop($("tile_drop"), async (files) => {
    const images = [];
    for (const file of files) {
      try { images.push(await RT.loadImage(file)); }
      catch { GK.toast(`${file.name}: not a picture this browser can read`, "error"); }
    }
    if (!images.length) return;
    if (!editable()) {
      // tiles go on a sheet of the reader's own, never on the site's
      const name = newSheet();
      if (!name) return;
      listNames(name);
      chosen = null;
      await loadPick();
    }
    const t = editable();
    remember(t);
    const start = chosen ? chosenCell() : [0, 0];
    let first = null, left = 0;
    for (const image of images) {
      const scale = image.width === 16 && image.height === 16 ? 2 : 1; // 16×16 art is drawn at double size
      const w = Math.ceil((image.width * scale) / TILE), h = Math.ceil((image.height * scale) / TILE);
      const spot = w * TILE <= MAX_SHEET && h * TILE <= MAX_SHEET && freeSpot(t, w, h, start);
      if (!spot) { left++; continue; }
      const g = t.canvas.getContext("2d");
      g.imageSmoothingEnabled = false;
      g.drawImage(image, spot.x * TILE, spot.y * TILE, image.width * scale, image.height * scale);
      if (w * h > 1) t.pieces.push({ ...spot, w, h });
      first ||= spot;
    }
    if (first) chosen = [first.x, Math.floor(first.y / rowHeight())];
    changed(t);
    if (left) GK.toast(`${left} picture${left === 1 ? " doesn't" : "s don't"} fit on the sheet.`, "error");
  });

  function clampTo(piece, x, y) {
    const columns = Math.floor(sheet.width / TILE), rows = Math.floor(sheet.height / TILE), step = rowHeight();
    return { x: Math.max(0, Math.min(columns - piece.w, x)), y: Math.floor(Math.max(0, Math.min(rows - piece.h, y)) / step) * step };
  }
  // Moves a piece; what was in its new place goes to the old one, unless the two overlap
  function movePiece(piece, to) {
    if (to.x === piece.x && to.y === piece.y) return;
    const t = editable(), g = t.canvas.getContext("2d");
    const { x, y, w, h } = piece, W = w * TILE, H = h * TILE;
    const cut = (cx, cy) => {
      const c = makeCanvas(W, H);
      c.getContext("2d").drawImage(t.canvas, cx * TILE, cy * TILE, W, H, 0, 0, W, H);
      return c;
    };
    const inside = (p, r) => p.x >= r.x && p.y >= r.y && p.x + p.w <= r.x + w && p.y + p.h <= r.y + h;
    const meets = (p, r) => p.x < r.x + w && r.x < p.x + p.w && p.y < r.y + h && r.y < p.y + p.h;
    const others = (t.pieces || []).filter((p) => !(p.x === x && p.y === y && p.w === w && p.h === h));
    const overlap = Math.abs(to.x - x) < w && Math.abs(to.y - y) < h;
    if (others.some((p) => meets(p, to) && (overlap || !inside(p, to)))) return GK.toast("A bigger picture is in the way. Move that one first.", "error");
    if (overlap && !isEmptyExcept(g, to, piece)) return GK.toast("Another tile is in the way.", "error");
    remember(t);
    const lifted = cut(x, y), there = overlap ? null : cut(to.x, to.y);
    g.clearRect(x * TILE, y * TILE, W, H);
    g.clearRect(to.x * TILE, to.y * TILE, W, H);
    g.drawImage(lifted, to.x * TILE, to.y * TILE);
    if (there) g.drawImage(there, x * TILE, y * TILE);
    for (const p of t.pieces) {
      if (p.x === x && p.y === y && p.w === w && p.h === h) { p.x = to.x; p.y = to.y; }
      else if (there && inside(p, to)) { p.x += x - to.x; p.y += y - to.y; }
    }
    chosen = [to.x, to.y / rowHeight()];
    changed(t);
  }
  function isEmptyExcept(g, to, piece) {
    for (let y = to.y; y < to.y + piece.h; y++) for (let x = to.x; x < to.x + piece.w; x++) {
      const mine = x >= piece.x && x < piece.x + piece.w && y >= piece.y && y < piece.y + piece.h;
      if (!mine && !isEmpty(g, x, y, 1, 1)) return false;
    }
    return true;
  }

  $("pick_new").addEventListener("click", () => {
    const name = newSheet();
    if (!name) return;
    listNames(name);
    chosen = null;
    loadPick();
  });
  $("new_sheet").addEventListener("click", () => { const name = newSheet(); if (name) editSheet(name); });
  $("pick_copy").addEventListener("click", () => {
    const name = pickName(), canvas = makeCanvas(sheet.width, sheet.height);
    canvas.getContext("2d").drawImage(sheet, 0, 0);
    addOwn(name, canvas);
    listNames(name);
    loadPick();
  });
  $("pick_move").addEventListener("click", () => { moving = !moving; refreshTools(); drawSheet(); });
  $("pick_erase").addEventListener("click", () => {
    const t = editable(), p = pieceAt(chosenCell());
    remember(t);
    t.canvas.getContext("2d").clearRect(p.x * TILE, p.y * TILE, p.w * TILE, p.h * TILE);
    t.pieces = t.pieces.filter((q) => q !== p);
    changed(t);
  });
  $("pick_undo").addEventListener("click", () => {
    const t = editable(), last = t.undo.pop();
    t.canvas.width = last.canvas.width;
    t.canvas.height = last.canvas.height;
    t.canvas.getContext("2d").drawImage(last.canvas, 0, 0);
    t.pieces = last.pieces;
    changed(t);
  });
  $("pick_save").addEventListener("click", () => { const name = pickName(); GK.download(pack(name).bytes, name); });
  $("pick_dialog").addEventListener("close", () => { packAll(); listTextures(); renderTable(); });

  $("pick_texture").addEventListener("change", () => { chosen = null; loadPick(); });
  let run = null; // where a drag along a row of frames began
  $("pick_zoom").addEventListener("input", drawSheet);

  function cellAt(e) {
    const box = sheetCanvas.getBoundingClientRect(), size = (TILE * box.width) / sheet.width;
    return [Math.floor((e.clientX - box.left) / size), Math.floor((e.clientY - box.top) / size)];
  }
  function choose([x, y]) {
    chosen = [x, Math.floor(y / rowHeight())];
    if (Math.max(...chosen) > 255 || x < 0 || y < 0) chosen = null; // X and Y are one byte each
    refreshTools();
    drawSheet();
  }
  sheetCanvas.addEventListener("pointerdown", (e) => {
    if (!sheet || e.button) return;
    const cell = cellAt(e);
    if (frames) {
      if (e.pointerType !== "touch") { run = cell; sheetCanvas.setPointerCapture(e.pointerId); }
      return;
    }
    // a finger scrolls the sheet, so touch moves tiles with the Move button
    if (!editable() || moving || e.pointerType === "touch") return;
    e.preventDefault();
    const snapped = [cell[0], Math.floor(cell[1] / rowHeight()) * rowHeight()], piece = pieceAt(snapped);
    drag = { piece, from: snapped, grab: [snapped[0] - piece.x, snapped[1] - piece.y], to: null };
    sheetCanvas.setPointerCapture(e.pointerId);
  });
  sheetCanvas.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const cell = cellAt(e);
    if (!drag.to && cell[0] === drag.from[0] && Math.floor(cell[1] / rowHeight()) * rowHeight() === drag.from[1]) return;
    drag.to = clampTo(drag.piece, cell[0] - drag.grab[0], cell[1] - drag.grab[1]);
    drawSheet();
  });
  sheetCanvas.addEventListener("mousedown", (e) => e.preventDefault()); // no text selection or native drag from here
  sheetCanvas.addEventListener("pointercancel", () => { drag = run = null; drawSheet(); });
  let dropped = false; // the click after a drag isn't a choice
  sheetCanvas.addEventListener("pointerup", (e) => {
    if (frames) {
      const to = run && cellAt(e);
      dropped = !!to && to[0] !== run[0];
      if (dropped) addFrames(run, to);
      run = null;
      return;
    }
    const done = drag;
    drag = null;
    dropped = !!done?.to;
    if (done?.to) { movePiece(done.piece, done.to); drawSheet(); }
  });
  sheetCanvas.addEventListener("click", (e) => {
    if (dropped) { dropped = false; return; }
    if (!sheet) return;
    const cell = cellAt(e);
    if (frames) return addFrames(cell);
    if (!moving) return choose(cell);
    const piece = pieceAt(chosenCell());
    moving = false;
    movePiece(piece, clampTo(piece, ...cell));
    refreshTools();
    drawSheet();
  });
  sheetCanvas.addEventListener("dblclick", () => { if (chosen && forItem && !frames) $("pick_use").click(); });
  $("pick_use").addEventListener("click", () => {
    if (frames) return useFrames();
    const name = pickName();
    pack(name);
    const hash = hashOf(name);
    ItemForm.set({ texture: name, texture_x: chosen[0], texture_y: chosen[1], ...(hash && { texture_hash: hash }) });
    $("pick_dialog").close();
  });

  return { opened, add, edited, save, pick, pickFrames, recolorForm };
})();
