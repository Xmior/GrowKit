// Editor for the game's "command|value|value|" dialog files. Command names come from the game client.
// The client does not name their parameters, so templates follow news.txt, rules.txt and common use.
const PARTS = {
  "Text": {
    add_textbox: ["add_textbox|`oText here``|left|", "Text, alignment"],
    add_smalltext: ["add_smalltext|`oSmall text``|left|", "Text, alignment"],
    add_label: ["add_label|small|`oLabel``|left|", "Size (big or small), text, alignment"],
    add_label_with_icon: ["add_label_with_icon|small|`oText``|left|18|", "Size, text, alignment, item ID"],
    add_label_with_icon_button: ["add_label_with_icon_button|small|`oText``|left|18|name|", "Size, text, alignment, item ID, button name (the last two are not confirmed)"],
    add_label_with_ele_icon: ["add_label_with_ele_icon|big|`wAbout Dirt``|left|2|0|", "Size, text, alignment, item ID, element (the element is not confirmed)"],
    add_spacer: ["add_spacer|small|", "Size: small or big"],
    text_scaling_string: ["text_scaling_string|aaaaaaaaaaaaaaa|", "Sample text used to size the dialog"],
  },
  "Buttons": {
    add_button: ["add_button|name|`wButton``|noflags|0|0|", "Name, text, flags, then two numbers"],
    add_small_font_button: ["add_small_font_button|name|`wButton``|noflags|0|0|", "Name, text, flags, then two numbers"],
    add_url_button: ["add_url_button|comment|`wLink``|noflags|https://www.growtopiagame.com|Open this link?|0|0|", "Name, text, flags, URL, confirmation text, then two numbers"],
    add_button_with_icon: ["add_button_with_icon|name|`wItem``|staticBlueFrame|18||", "Name, text, frame (staticBlueFrame, staticGreyFrame, staticPurpleFrame or noflags), item ID. Use END_ROW or END_LIST as the text to end a row"],
    add_image_button: ["add_image_button|banner|interface/large/news_banner.rttex|noflags|||", "Name, image file, flags"],
    add_quick_exit: ["add_quick_exit|", "Adds the close cross"],
    end_dialog: ["end_dialog|popup||Continue|", "Dialog name, cancel text, OK text"],
  },
  "Achievements and pickers": {
    add_achieve: ["add_achieve|name|Earned for doing something|left|1|", "At least four values. Name, description, alignment, achievement ID (order is a best reading of the server)"],
    add_achieve_button: ["add_achieve_button|name|Earned for doing something|left|1|noflags|", "At least four values. Same as add_achieve, then flags (order is a best reading)"],
    add_checkbox: ["add_checkbox|checkbox_name|`oOption``|0|", "Name, text, 0 or 1"],
    add_checkicon: ["add_checkicon|name|`oOption``|noflags|18||0|", "Name, text, flags, item ID, then checked state (order not confirmed)"],
    add_text_input: ["add_text_input|name|Label||32|", "Name, label, default text, max length"],
    add_item_picker: ["add_item_picker|name|`wPick an item``|Choose an item!|", "Name, button text, hint"],
    add_player_picker: ["add_player_picker|playerNetID|`wChoose a player``|", "Name, button text"],
    add_player_info: ["add_player_info|Name|1|100|100|", "Name, level, current, max (order not confirmed)"],
  },
  "Dialog settings": {
    set_default_color: ["set_default_color|`o", "Default text colour code"],
    set_bg_color: ["set_bg_color|0,0,0,180|", "Background R,G,B,A"],
    set_border_color: ["set_border_color|255,255,255,255|", "Border R,G,B,A"],
    disable_resize: ["disable_resize|", "Keeps the dialog size fixed"],
    embed_data: ["embed_data|name|value|", "Hidden data sent back with the dialog"],
  },
};

const source = document.getElementById("dialog_source");
const partSelect = document.getElementById("dialog_part");
// The Gazette Archive (gazette-archive.html) uses only the preview: it has no editor controls
const EDITOR = !!partSelect;
const hint = document.getElementById("part_hint");
const finder = document.getElementById("item_find");
const items = new Map();
const byName = new Map();
let fileName = "untitled.txt";
let pending = false;
let lineEnding = "\n";

if (EDITOR) for (const [group, parts] of Object.entries(PARTS)) {
  const el = document.createElement("optgroup");
  el.label = group;
  el.append(...Object.keys(parts).map((name) => new Option(name, name)));
  partSelect.appendChild(el);
}
const partOf = (name) => Object.values(PARTS).find((group) => group[name])[name];
function showHint() {
  hint.textContent = partOf(partSelect.value)[1];
}
if (EDITOR) {
partSelect.addEventListener("change", showHint);
showHint();

function insertLine(text) {
  const at = source.selectionStart;
  const before = source.value.slice(0, at);
  const lead = before && !before.endsWith("\n") ? "\n" : "";
  source.setRangeText(`${lead}${text}\n`, at, source.selectionEnd, "end");
  source.focus();
  refresh();
}

document.getElementById("dialog_insert").addEventListener("click", () => insertLine(partOf(partSelect.value)[0]));
document.getElementById("item_use").addEventListener("click", () => {
  const item = byName.get(finder.value.trim().toLowerCase());
  if (!item) return GK.toast("Pick an item from the list first.", "error");
  source.setRangeText(String(item.item_id), source.selectionStart, source.selectionEnd, "end");
  source.focus();
  refresh();
});
}

/* Preview: dialog-render.js paints a whole game screen; this part scrolls it and handles the mouse and keyboard */
const canvas = document.getElementById("dialog_canvas");
const screenSelect = document.getElementById("dialog_screen");
const notes = document.getElementById("dialog_notes");
const views = new WeakMap();
const icons = new Map();
const pictures = new Map();
const NO_MEDIA = { icons, images: new Map() };

// add_image_button and other pictures come from window.DialogImage(path) -> canvas
function pictureOf(path) {
  if (!pictures.has(path)) {
    pictures.set(path, Promise.resolve().then(() => window.DialogImage(path)).then(DialogRender.fromCanvas).catch(() => {
      pictures.delete(path); // asked for again on the next change
      return null;
    }));
  }
  return pictures.get(path);
}

async function iconOf(id) {
  if (icons.has(id)) return;
  const item = items.get(id);
  if (!item) return;
  icons.set(id, { image: DialogRender.fromCanvas(await ItemIcons.render(item)), seed: Number(item.action_type) === DialogRender.SEED && id !== 611 && id !== 4455 });
}

function viewOf(target) {
  if (views.has(target)) return views.get(target);
  const view = { target, text: null, dialog: null, frame: null, images: new Map(), token: 0, queued: false,
    state: { scroll: 0, checks: new Map(), inputs: new Map(), hover: "", focus: "" } };
  views.set(target, view);
  target.tabIndex = 0;
  bindView(view);
  return view;
}

function paint(view) {
  const { target, state } = view;
  const [w, h] = (state.screen || screenSelect?.value || "1280x960").split("x").map(Number);
  view.frame = DialogRender.render(view.dialog, w, h, state, { ...NO_MEDIA, images: view.images });
  const { width, height } = view.frame.image;
  if (target.width !== width || target.height !== height) {
    target.width = width;
    target.height = height;
  }
  state.scroll = Math.min(state.scroll, view.frame.maxScroll);
  target.getContext("2d").putImageData(view.frame.image, 0, 0);
  target.style.touchAction = view.frame.maxScroll > 1 ? "none" : "";
}

function repaint(view) {
  if (view.queued) return;
  view.queued = true;
  requestAnimationFrame(() => {
    view.queued = false;
    if (view.dialog) paint(view);
  });
}

function bindView(view) {
  const { target, state } = view;
  let drag = null;
  const point = (event) => {
    const box = target.getBoundingClientRect();
    return { x: ((event.clientX - box.left) * target.width) / box.width, y: ((event.clientY - box.top) * target.height) / box.height };
  };
  const hitAt = ({ x, y }) => view.frame?.hits.findLast((h) => x >= h.x && x < h.x + h.w && y >= h.y && y < h.y + h.h);
  // Returns false at either end, so the page itself can scroll on
  const scrollBy = (amount) => {
    const next = Math.min(view.frame?.maxScroll || 0, Math.max(0, Math.round(state.scroll + amount)));
    if (Math.abs(next - state.scroll) < 0.5) return false;
    state.scroll = next;
    repaint(view);
    return true;
  };

  target.addEventListener("wheel", (event) => {
    const lines = event.deltaMode === 1 ? 32 : 1;
    if (!event.ctrlKey && scrollBy(event.deltaY * lines)) event.preventDefault();
  }, { passive: false });
  target.addEventListener("pointerdown", (event) => {
    if (event.button) return;
    drag = { ...point(event), scroll: state.scroll, moved: false };
    target.setPointerCapture(event.pointerId);
  });
  target.addEventListener("pointermove", (event) => {
    const at = point(event);
    if (drag) {
      if (Math.abs(at.y - drag.y) > 8) drag.moved = true;
      if (drag.moved) scrollBy(drag.scroll + drag.y - at.y - state.scroll);
      return;
    }
    const hit = hitAt(at);
    target.style.cursor = hit ? (hit.type === "input" ? "text" : "pointer") : "";
    if (state.hover === (hit?.name || "")) return;
    state.hover = hit?.name || "";
    repaint(view);
  });
  target.addEventListener("pointerup", (event) => {
    const click = drag && !drag.moved;
    drag = null;
    if (!click) return;
    const hit = hitAt(point(event));
    state.focus = hit?.type === "input" ? hit.name : "";
    if (hit?.type === "check") state.checks.set(hit.name, !(state.checks.get(hit.name) ?? view.dialog.elements.find((el) => el.name === hit.name)?.checked));
    repaint(view);
  });
  target.addEventListener("pointercancel", () => { drag = null; });
  target.addEventListener("pointerleave", () => {
    if (!state.hover) return;
    state.hover = "";
    repaint(view);
  });
  target.addEventListener("blur", () => {
    if (!state.focus) return;
    state.focus = "";
    repaint(view);
  });
  target.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const input = state.focus && view.dialog.elements.find((el) => el.kind === "input" && el.name === state.focus);
    if (input) {
      const value = state.inputs.get(input.name) ?? input.value;
      if (event.key === "Backspace") state.inputs.set(input.name, value.slice(0, -1));
      else if (event.key.length === 1 && value.length < input.max) state.inputs.set(input.name, value + event.key);
      else if (event.key === "Enter" || event.key === "Escape") state.focus = "";
      else return;
      event.preventDefault();
      repaint(view);
      return;
    }
    const page = target.height * 0.8;
    const amount = { ArrowDown: 60, ArrowUp: -60, PageDown: page, PageUp: -page, Home: -1e6, End: 1e6 }[event.key];
    if (amount && scrollBy(amount)) event.preventDefault();
  });
}

async function draw(text = source.value, target = canvas) {
  pending = false;
  const view = viewOf(target);
  const token = ++view.token;
  if (text !== view.text) {
    view.text = text;
    view.state.checks.clear();
    view.state.inputs.clear();
  }
  const dialog = DialogRender.parse(text);
  await Promise.all([...new Set(dialog.elements.map((el) => el.item).filter(Boolean))].map(iconOf));
  if (token !== view.token) return;
  view.dialog = dialog;
  paint(view);
  if (notes) notes.textContent = dialog.problems.join("\n");
  // Pictures come over the network, so the text shows first
  const paths = [...new Set(dialog.elements.map((el) => el.image).filter(Boolean))];
  if (!window.DialogImage) return;
  await Promise.all(paths.map(async (path) => {
    const image = await pictureOf(path);
    if (!image || token !== view.token || view.images.get(path) === image) return;
    view.images.set(path, image);
    repaint(view);
  }));
}

function refresh() {
  if (!EDITOR) return;
  if (pending) return;
  pending = true;
  setTimeout(() => ready.then(() => draw(), () => {}), 30); // the message about a failed load is shown below
}
const ready = (async () => {
  await Promise.all([DialogRender.load(), loadItems()]);
})();
// For pages that only show dialogs: DialogPreview.draw(text, canvas) paints just the window, without a world behind it.
// full: as tall as its content, with no scrolling inside. screen: the game screen's size, "1280x960".
window.DialogPreview = { draw: async (text, target, { full = false, screen = "" } = {}) => {
  await ready;
  pictures.clear();
  Object.assign(viewOf(target).state, { bare: true, full, screen });
  return draw(text, target);
} };
if (EDITOR) {
// The newest cache that has the picture. The list of caches is only loaded for a dialog with pictures in it.
let cdn = null;
window.DialogImage = async (path) => {
  await (cdn ||= CDN.load());
  const name = path.replace(/^\/+/, "");
  const cache = CDN.caches.findLast((c) => CDN.version("cache", name, c.i));
  if (!cache) throw new Error("not on the CDN");
  const image = CDN.toCanvas(await CDN.fetchBytes(cache.id, "cache", name));
  if (!image) throw new Error("not a texture");
  return image;
};
screenSelect.addEventListener("change", refresh);
source.addEventListener("input", refresh);

// Files are single-byte text: read and write them byte for byte
GK.bindDrop(document.getElementById("dialog_drop"), async ([file]) => {
  const loaded = new TextDecoder("latin1").decode(await file.arrayBuffer());
  // Text boxes turn CRLF into LF, so the file's line ending is restored on save
  lineEnding = loaded.includes("\r\n") ? "\r\n" : "\n";
  source.value = loaded;
  fileName = file.name;
  document.getElementById("dialog_name").textContent = fileName;
  document.getElementById("dialog_hash").textContent = "";
  refresh();
});

document.getElementById("dialog_save").addEventListener("click", () => {
  const text = source.value.replace(/\r?\n/g, lineEnding);
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code > 255) return GK.toast(`This character can't be saved in the file: ${text[i]}`, "error");
    bytes[i] = code;
  }
  GK.download(bytes, fileName);
  document.getElementById("dialog_hash").textContent = `${fileName} · hash ${GK.protonHash(bytes)}`;
});
}

async function loadItems() {
  const response = await fetch((GK.root || "") + "assets/data/items.json");
  if (!response.ok) return;
  const list = document.createDocumentFragment();
  for (const row of (await response.json()).items) {
    const [item_id, name, texture, texture_x, texture_y, spread_type, action_type, clothing_type, seed_base, seed_overlay, c1, c2, item_kind, item_category] = row;
    const item = { item_id, name, texture, texture_x, texture_y, spread_type, action_type, clothing_type, seed_base, seed_overlay, item_kind, item_category,
      seed_color: { r: c1[0], g: c1[1], b: c1[2] }, seed_overlay_color: { r: c2[0], g: c2[1], b: c2[2] } };
    items.set(item_id, item);
    if (action_type === 19) continue;
    byName.set(name.toLowerCase(), item);
    if (!EDITOR) continue;
    const option = document.createElement("option");
    option.value = name;
    list.appendChild(option);
  }
  if (EDITOR) document.getElementById("item_names").appendChild(list);
  ItemIcons.setLookup((id) => items.get(id));
}
ready.then(refresh, (error) => {
  const reason = location.protocol === "file:"
    ? "The preview needs a web server: browsers block the game's fonts on pages opened as a file. Run \"python -m http.server\" in the site's folder and open http://localhost:8000/gazette.html"
    : `The preview could not be loaded: ${error.message}`;
  if (notes) notes.textContent = reason;
  GK.toast(reason, "error");
});
