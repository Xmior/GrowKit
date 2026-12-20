// Version cards from assets/data/gtarchive/clients.json, newest first. The full grid is on clients-table.html.
const cardsBox = document.getElementById("version_cards");
const moreMark = document.getElementById("versions_more");
const BATCH = 25; // cards are added while scrolling, as all 500 at once would be slow
const listBox = document.getElementById("versions_list");
const IMAGES = "../assets/img/archive/";
const DOWNLOADS = [
  { platform: "Android", image: "download-android.webp", label: "Download for Android" },
  { platform: "iOS", image: "download-ios.png", label: "Download for iPhone/iPad" },
  { platform: "Windows", image: "download-windows.png", label: "Download for Windows" },
  { platform: "MacOS", image: "download-macos.png", label: "Download for MacOS" },
];
// Item sprites for each line, as in the wiki's version template: sheet, cell x, cell y
const SPRITES = {
  version: ["tiles_page4", 6, 1], android: ["tiles_page3", 3, 3], ios: ["player_hair", 4, 6], macos: ["tiles_page15", 20, 9],
  date: ["tiles_page2", 27, 22], whatsNew: ["tiles_page2", 28, 18], systems: ["tiles_page14", 31, 26],
};
const PLATFORM_SPRITES = { iOS: "ios", Android: "android", MacOS: "macos", Windows: "version", "Steam (Win)": "systems", "UbiConnect (Win)": "systems" };
const STATUS_NAMES = { found: "Found", lost: "Lost", unsure: "Might Exist", none: "Doesn't Exist", unknown: "Unknown" };
// The stores' own Windows builds: shown when the archive has one (ClientArchive/pc_unpack.py)
const STORE_PLATFORMS = { "Steam (Win)": "Steam", "UbiConnect (Win)": "Ubisoft Connect" };
const STATUS_PLATFORMS = ["Android", "iOS", "Windows", "MacOS"];
// Stretches where no client came out and the numbers jumped ahead, newest and oldest version of each
const VERSION_SKIPS = [
  { name: "Version Skip 3", from: "v4.74", to: "v4.99" },
  { name: "Version Skip 2", from: "v3.21", to: "v3.30" },
  { name: "Version Skip 1", from: "v3.03", to: "v3.19" },
];
let data = null;
let extra = { versions: {}, specials: [] };
let shown = [];
let drawn = 0;

const selected = () => decodeURIComponent(location.hash.slice(1));

// Newest first, with each skipped stretch folded into one entry
function buildItems() {
  const rows = data.rows;
  const items = [];
  let i = rows.length - 1;
  while (i >= 0) {
    const skip = VERSION_SKIPS.find((s) => s.to === rows[i].version);
    if (!skip) {
      items.push({ row: rows[i] });
      i--;
      continue;
    }
    const group = [];
    while (i >= 0) {
      group.push(rows[i]);
      i--;
      if (group[group.length - 1].version === skip.from) break;
    }
    items.push({ skip: skip.name, rows: group });
  }
  return items;
}

// console, localized beta and Ubisoft Connect builds go in by date, between the versions around them
function withSpecials(items) {
  const dateOf = (entry) => extra.versions[(entry.row || entry.rows?.[0])?.version]?.date || null;
  const out = [];
  const left = [...extra.specials].sort((a, b) => b.date.localeCompare(a.date));
  for (const entry of items) {
    const d = dateOf(entry);
    while (left.length && d && d < left[0].date) out.push({ special: left.shift() });
    out.push(entry);
  }
  out.push(...left.map((special) => ({ special })));
  return out;
}

const versionLink = (row) => {
  const item = document.createElement("li");
  const link = document.createElement("a");
  link.href = `#${encodeURIComponent(row.version)}`;
  link.textContent = row.version;
  if (row.version === selected()) link.setAttribute("aria-current", "true");
  item.append(link);
  return item;
};

function renderList() {
  listBox.replaceChildren(...shown.filter((entry) => !entry.special).map((entry) => {
    if (entry.row) return versionLink(entry.row);
    const item = document.createElement("li");
    const fold = document.createElement("details");
    fold.open = entry.rows.some((row) => row.version === selected());
    const summary = document.createElement("summary");
    summary.textContent = entry.skip;
    const inner = document.createElement("ul");
    inner.append(...entry.rows.map(versionLink));
    fold.append(summary, inner);
    item.append(fold);
    return item;
  }));
}

function sprite(name) {
  const [sheet, x, y] = SPRITES[name];
  const canvas = document.createElement("canvas");
  canvas.className = "version-sprite";
  canvas.width = canvas.height = 32;
  const image = new Image();
  image.onload = () => canvas.getContext("2d").drawImage(image, x * 32, y * 32, 32, 32, 0, 0, 32, 32);
  image.src = `../assets/game/${sheet}.png`;
  return canvas;
}

function fact(label, value, icon) {
  const line = document.createElement("p");
  line.className = "version-fact";
  if (icon) line.append(sprite(icon));
  const name = document.createElement("strong");
  name.textContent = `${label}: `;
  line.append(name, value);
  return line;
}

// Every card lists these, with Unknown for what the archive doesn't have yet
const PLATFORM_BOXES = [
  { platform: "iOS", icon: "ios", fields: ["iOS Build ID", "AppStore Version ID", "iOS Release Date"] },
  { platform: "Android", icon: "android", fields: ["Android Version Identifier", "Android Release Date"] },
  { platform: "MacOS", icon: "macos", fields: ["MacOS Version Identifier"] },
  { platform: "Windows", icon: "version", fields: ["Windows Release Date"] },
  { platform: "Steam (Win)", icon: "systems", fields: ["Release Date"] },
];

function platformFields(row) {
  const boxes = PLATFORM_BOXES.filter(({ platform }) => !row.notReleased?.includes(platform)).map(({ platform, icon, fields }) => {
    const values = row.fields?.[platform] || {};
    const box = document.createElement("section");
    box.className = "version-platform";
    const title = document.createElement("h3");
    title.append(sprite(icon), platform);
    box.append(title);
    const names = [...fields, ...Object.keys(values).filter((name) => !fields.includes(name))];
    for (const label of names) box.append(fact(label, values[label] || "Unknown"));
    return box;
  });
  // Ubisoft Connect only had a few builds, so its box appears only for those
  const ubisoft = row.fields?.["UbiConnect (Win)"];
  if (ubisoft) {
    const box = document.createElement("section");
    box.className = "version-platform";
    const title = document.createElement("h3");
    title.append(sprite("systems"), "Ubisoft Connect (Win)");
    box.append(title, ...Object.entries(ubisoft).map(([label, value]) => fact(label, value)));
    boxes.push(box);
  }
  return boxes;
}

function whatsNew(notes) {
  const box = document.createElement("details");
  box.className = "version-notes";
  const summary = document.createElement("summary");
  summary.append(sprite("whatsNew"), "What's New");
  box.append(summary);
  const stores = Object.keys(notes);
  if (!stores.length) {
    const none = document.createElement("p");
    none.textContent = "No update notes yet.";
    box.append(none);
    return box;
  }
  const tabs = document.createElement("div");
  tabs.className = "version-tabs";
  tabs.setAttribute("role", "group");
  tabs.setAttribute("aria-label", "Store");
  const text = document.createElement("div");
  text.className = "version-notes-text";
  const show = (store) => {
    text.textContent = notes[store];
    for (const tab of tabs.children) tab.setAttribute("aria-pressed", tab.textContent === store);
  };
  for (const store of stores) {
    const tab = document.createElement("button");
    tab.type = "button";
    tab.className = "btn-sm";
    tab.textContent = store;
    tab.addEventListener("click", () => show(store));
    tabs.append(tab);
  }
  box.append(tabs, text);
  show(stores[0]);
  return box;
}

function statusLines(row) {
  const box = document.createElement("div");
  box.className = "version-status";
  for (const platform of STATUS_PLATFORMS) {
    if (row.notReleased?.includes(platform)) continue;
    const status = row.builds[platform]?.status || "unsure";
    const chip = document.createElement("span");
    chip.className = `version-chip is-${status}`;
    chip.textContent = `${platform}: ${STATUS_NAMES[status]}`;
    box.append(chip);
  }
  for (const [platform, label] of Object.entries(STORE_PLATFORMS)) {
    const build = row.builds[platform];
    if (build?.status !== "found") continue;
    const chip = document.createElement("span");
    chip.className = "version-chip is-found";
    chip.textContent = `${label}: Found`;
    box.append(chip);
    for (const file of build.files || []) {
      const link = document.createElement("a");
      link.href = file.url;
      link.title = file.name;
      link.textContent = `${label} files`;
      box.append(" ", link);
    }
  }
  return box;
}

const MONTH_FMT = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const fmtDate = (iso) => (iso ? MONTH_FMT.format(new Date(`${iso}T00:00:00Z`)) : "");
const mb = (n) => `${(n / 1048576).toFixed(1)} MB`;
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) k === "text" ? (e.textContent = v) : e.setAttribute(k, v);
  e.append(...kids.filter(Boolean));
  return e;
};
// availability dots: the four store platforms plus the stores' own Windows builds
const DOT_NAMES = { Android: "A", iOS: "i", Windows: "W", MacOS: "M", "Steam (Win)": "S", "UbiConnect (Win)": "U" };
function dots(row) {
  const box = el("span", { class: "vc-dots" });
  for (const [platform, letter] of Object.entries(DOT_NAMES)) {
    if (row.notReleased?.includes(platform)) continue;
    const status = row.builds[platform]?.status || "unknown";
    if ((platform === "Steam (Win)" || platform === "UbiConnect (Win)") && status !== "found") continue;
    box.append(el("span", { class: `vc-dot is-${status}`, title: `${platform}: ${STATUS_NAMES[status]}`, text: letter }));
  }
  return box;
}

function story(x) {
  const parts = [];
  if (x.why) parts.push(el("p", { class: "vc-why" }, el("strong", { text: "Why it came out: " }), x.why));
  if (x.came?.length) {
    const chips = el("div", { class: "vc-came" });
    for (const [title, link] of x.came) {
      const href = link && !/^https?:/.test(link) ? `../${link}` : link;
      chips.append(href ? el("a", { class: "vc-chip", href, rel: "noopener", text: title }) : el("span", { class: "vc-chip", text: title }));
    }
    parts.push(chips);
  }
  if (x.added) {
    const names = { sounds: "new sounds", textures: "new textures", other: "other new files" };
    const box = el("details", { class: "vc-added" });
    const counts = Object.entries(x.added).map(([k, list]) => `${list.length} ${names[k]}`);
    box.append(el("summary", { text: `What was added to the ${x.addedFrom || ""} client: ${counts.join(", ")}` }));
    for (const [k, list] of Object.entries(x.added)) {
      box.append(el("p", { class: "vc-added-head", text: names[k][0].toUpperCase() + names[k].slice(1) }), el("p", { class: "vc-files" }, ...list.flatMap((n) => [el("code", { text: n }), " "])));
    }
    box.append(el("p", { class: "vc-muted" }, "File by file: ", el("a", { href: `../docs/clients/?platform=${encodeURIComponent(x.addedFrom || "Android")}`, text: "client changes" }), "."));
    parts.push(box);
  }
  if (x.itemsdat != null) parts.push(el("p", { class: "vc-muted", text: `This client reads a new items.dat format: version ${x.itemsdat}.` }));
  return parts;
}

function downloadBar(row, x) {
  const bar = el("div", { class: "vc-dl" });
  const button = (href, label, sub, kind, title) => bar.append(el("a", { class: `vc-btn is-${kind}`, href, rel: "noopener", title: title || label }, el("span", { text: label }), sub ? el("small", { text: sub }) : null));
  for (const { platform } of DOWNLOADS) {
    const build = row.builds[platform];
    const files = build?.files?.length ? build.files : platform === "Android" && row.details?.androidLink ? [{ url: row.details.androidLink, name: "APK" }] : [];
    files.forEach((f, i) => button(f.url, platform === "Android" ? "Android APK" : platform, files.length > 1 ? `${i + 1} of ${files.length}` : /akamaihd\.net|growtopiagame\.com/.test(f.url) ? "Official CDN" : "archive.org", platform.toLowerCase(), f.name));
  }
  for (const [name, url] of x.apks || []) button(url, "Android APK", /64-bit/.test(name) ? "64-bit" : /32-bit/.test(name) ? "32-bit" : "archive.org", "android", name);
  for (const [name, url, size, mac] of x.official || []) button(url, mac ? "Official Mac installer" : "Official Windows installer", `${name} · ${mb(size)}`, "official", `${name} from Ubisoft's own servers`);
  for (const [platform, label] of Object.entries(STORE_PLATFORMS)) {
    const build = row.builds[platform];
    if (build?.status === "found") for (const f of build.files || []) button(f.url, `${label} files`, "file list", "store", f.name);
  }
  return bar.children.length ? bar : el("p", { class: "vc-muted vc-nodl", text: "No download archived for this version yet." });
}

function card(row) {
  const d = row.details || {};
  const x = extra.versions[row.version] || {};
  const box = el("article", { class: "version-card vc", id: row.version });
  const icon = el("img", { src: d.icon || "../assets/img/favicon_hd.png", alt: "", loading: "lazy", class: "vc-icon" });
  icon.addEventListener("error", () => { icon.src = "../assets/img/favicon_hd.png"; }, { once: true });
  const date = x.date ? fmtDate(x.date) : d.date || "";
  box.append(el("header", { class: "vc-head" }, icon, el("h2", {}, el("span", { class: "vc-v", text: row.version }), date ? el("span", { class: "vc-date", text: date }) : null), dots(row)));
  box.append(...story(x));
  box.append(downloadBar(row, x));
  const more = el("details", { class: "vc-more" }, el("summary", { text: "Platforms, build numbers and notes" }));
  const platforms = el("div", { class: "version-platforms" });
  platforms.append(...platformFields(row));
  more.append(statusLines(row), platforms);
  if (d.systems) more.append(fact("Operating System(s)", d.systems, "systems"));
  if (d.extra) more.append(fact("Extra Info", d.extra));
  box.append(whatsNew(d.notes || {}), more);
  return box;
}

function specialCard(sp) {
  const box = el("article", { class: `version-card vc vc-special is-${sp.kind}` });
  const tag = { console: "Console", beta: "Test build", ubisoft: "Ubisoft Connect" }[sp.kind] || "Build";
  box.append(el("header", { class: "vc-head" }, el("span", { class: "vc-tag", text: tag }), el("h2", {}, el("span", { class: "vc-v", text: sp.title }), el("span", { class: "vc-date", text: fmtDate(sp.date) }))));
  box.append(el("p", { class: "vc-why", text: sp.text }));
  const bar = el("div", { class: "vc-dl" });
  for (const [label, href] of sp.links) bar.append(el("a", { class: `vc-btn ${/download/i.test(label) ? "is-android" : "is-store"}`, href, rel: "noopener" }, el("span", { text: label })));
  box.append(bar);
  return box;
}

function skipSection(entry) {
  const fold = document.createElement("details");
  fold.className = "version-skip";
  fold.dataset.skip = entry.skip;
  const summary = document.createElement("summary");
  summary.textContent = `${entry.skip} (${entry.rows[entry.rows.length - 1].version} - ${entry.rows[0].version})`;
  const inner = document.createElement("div");
  inner.className = "version-cards";
  fold.append(summary, inner);
  // The cards inside are only built the first time it opens
  fold.addEventListener("toggle", () => {
    if (fold.open && !inner.children.length) inner.append(...entry.rows.map(card));
  });
  return fold;
}

function drawMore(until = drawn + BATCH) {
  const next = shown.slice(drawn, until);
  cardsBox.append(...next.map((entry) => (entry.special ? specialCard(entry.special) : entry.row ? card(entry.row) : skipSection(entry))));
  drawn += next.length;
}

function goToSelected() {
  const version = selected();
  const index = shown.findIndex((entry) => entry.row?.version === version || entry.rows?.some((row) => row.version === version));
  if (index < 0) return;
  if (index >= drawn) drawMore(index + 1);
  const entry = shown[index];
  if (entry.skip) {
    const fold = cardsBox.querySelector(`[data-skip="${entry.skip}"]`);
    const inner = fold.querySelector(".version-cards");
    if (!inner.children.length) inner.append(...entry.rows.map(card));
    fold.open = true;
  }
  document.getElementById(version)?.scrollIntoView();
}

// Year chips and a version box above the cards
function tools() {
  const years = new Map();
  for (const entry of shown) {
    const v = entry.row?.version || entry.rows?.[0]?.version;
    const y = extra.versions[v]?.date?.slice(0, 4);
    if (y && !years.has(y)) years.set(y, v);
  }
  const box = document.getElementById("vc_years");
  box.replaceChildren(...[...years].sort((a, b) => b[0] - a[0]).map(([y, v]) => el("a", { class: "vc-year", href: `#${encodeURIComponent(v)}`, text: y })));
  const find = document.getElementById("vc_find");
  const list = document.getElementById("vc_versions");
  list.replaceChildren(...data.rows.map((r) => el("option", { value: r.version })));
  find.addEventListener("change", () => {
    const q = find.value.trim().replace(/^v?/i, "v");
    const row = data.rows.find((r) => r.version === q) || data.rows.find((r) => r.version.startsWith(q));
    if (row) location.hash = encodeURIComponent(row.version);
  });
}

addEventListener("hashchange", () => {
  renderList();
  goToSelected();
});
function drawIfNear() {
  if (!data || drawn >= shown.length) return;
  if (moreMark.getBoundingClientRect().top < innerHeight + 800) {
    drawMore();
    requestAnimationFrame(drawIfNear);
  }
}
document.addEventListener("scroll", drawIfNear, { capture: true, passive: true });
addEventListener("resize", drawIfNear);

(async () => {
  const info = document.getElementById("versions_info");
  try {
    [data, extra] = await Promise.all([
      fetch("../assets/data/gtarchive/clients.json").then((r) => r.json()),
      fetch("../assets/data/gtarchive/clients-extra.json").then((r) => (r.ok ? r.json() : extra)).catch(() => extra),
    ]);
    info.textContent = `${data.rows.length} versions, plus console, test and Ubisoft Connect builds. List by Caferius, last updated ${data.updated}.`;
    shown = withSpecials(buildItems());
    renderList();
    tools();
    drawMore();
    goToSelected();
    drawIfNear();
  } catch (error) {
    info.textContent = `The version list could not be loaded: ${error.message}`;
  }
})();
