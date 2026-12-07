// Files Archive: pick a file, see every version of it with thumbnails, and view any version full size.
// Versions come from the CDN caches (read from the CDN through the site's relay) and from the recorded iOS apps
// (ClientArchive/build_ipa_files.py; their versions that no cache has are copied into the site). One list per
// file: the same content from either source is one version, told apart by size, in the order it first appeared.
// Beta copies (_beta files, the cachebeta folder, the apps' _beta files) come right after the main version that
// was current when the beta appeared.
const { el } = CDN;
const $ = (id) => document.getElementById(id);
const LIST_LIMIT = 250;
const state = { name: null, k: 0, compare: false, zoom: "fit", hidden: "off", fromCache: null, list: [] };
let names = [];

// ---------------------------------------------------------------- the apps (ClientArchive/build_ipa_files.py)
const APPS = [
  { key: "ios", label: "iOS", file: "ipa-files.json", versions: [], files: {} },
  { key: "mac", label: "macOS", file: "macos-files.json", versions: [], files: {} },
  { key: "android", label: "Android", file: "android-files.json", versions: [], files: {} },
  { key: "switch", label: "Switch", file: "switch-files.json", versions: [], files: {} },
  { key: "ps4", label: "PS4", file: "ps4-files.json", versions: [], files: {} },
  { key: "xbox", label: "Xbox One", file: "xbox-files.json", versions: [], files: {} },
  { key: "steam", label: "Steam", file: "steam-files.json", versions: [], files: {} },
  { key: "ubisoft", label: "Ubisoft Connect", file: "ubisoft-files.json", versions: [], files: {} },
  { key: "buildo", label: "Buildo", file: "buildo-files.json", versions: [], files: {} },
  { key: "localized", label: "Localized Beta", file: "localized-files.json", versions: [], files: {} },
];
const APP = Object.fromEntries(APPS.map((a) => [a.key, a]));
async function loadApps() {
  await Promise.all(APPS.map(async (app) => {
    try {
      const d = await (await fetch(`${GK.root}assets/data/cdn/${app.file}`)).json();
      let lastDate = 0;
      app.versions = d.versions.map(([v, packages, date]) => {
        lastDate = (date && Date.parse(date)) || lastDate;
        return { v, packages, date: lastDate };
      });
      for (const [name, rows] of Object.entries(d.files)) {
        app.files[name] = rows.map(([size, sha, r, hosted]) => ({ size, sha, idx: CDN.unrange(r), hosted: !!hosted }));
      }
    } catch { /* the archive still works without this app */ }
  }));
}
const appVer = (app, i) => APP[app].versions[i].v;
function ipaUrl(name, sha) {
  const ext = name.includes(".") ? "." + name.split(".").pop().toLowerCase() : "";
  return GK.url(`assets/ipa-files/${sha.slice(0, 2)}/${sha}${ext}`);
}

// Indexes -> runs of consecutive ones: [[first, last], ...]
function runs(idx) {
  const out = [];
  for (const i of [...idx].sort((a, b) => a - b)) {
    const last = out.at(-1);
    if (last && last[1] === i - 1) last[1] = i; else out.push([i, i]);
  }
  return out;
}
// An app: "iOS v1.00 – v1.08", "iOS since v1.10" (still in the newest one), "macOS v2.46 only"
function appRun(app, [a, b]) {
  const { label, versions } = APP[app];
  if (b === versions.length - 1 && a !== b) return `${label} since ${appVer(app, a)}`;
  return a === b ? `${label} ${appVer(app, a)} only` : `${label} ${appVer(app, a)} – ${appVer(app, b)}`;
}
// CDN: upload dates of the first and last cache of a run
function cdnRun([a, b]) {
  const A = CDN.caches[a], B = CDN.caches[b];
  if (b === CDN.caches.length - 1 && a !== b) return `CDN since ${CDN.day(A.uploaded)}`;
  return a === b ? `CDN ${CDN.day(A.uploaded)} (${A.id})` : `CDN ${CDN.day(A.uploaded)} – ${CDN.day(B.uploaded)}`;
}

// ---------------------------------------------------------------- one file's versions
// Every place a file can be: [main or beta, source, folder, name]
function places(name) {
  const beta = CDN.betaOf(name);
  return [[false, "cdn", "cache", name], [true, "cdn", "cache", beta], [true, "cdn", "cachebeta", name], [true, "cdn", "cachebeta", beta],
    ...APPS.flatMap((a) => [[false, a.key, null, name], [true, a.key, null, beta]])]
    .filter(([isBeta, source, folder, n]) => !(isBeta && n === name && !(source === "cdn" && folder === "cachebeta")));
}
// -> [{ size, beta, first, cdn: [{ folder, name, idx }], apps: [{ app, name, idx, sha, hosted }] }], in list order
function timeline(name) {
  const groups = new Map();
  const get = (beta, size) => {
    const key = `${beta ? "b" : "m"}${size}`;
    if (!groups.has(key)) groups.set(key, { size, beta, first: Infinity, firstApp: Infinity, cdn: [], apps: [] });
    return groups.get(key);
  };
  for (const [beta, source, folder, n] of places(name)) {
    if (source === "cdn") {
      for (const v of CDN.map[folder][n] || []) {
        const g = get(beta, v.size);
        const at = g.cdn.find((x) => x.folder === folder && x.name === n);
        if (at) at.idx.push(...v.idx); else g.cdn.push({ folder, name: n, idx: [...v.idx] });
        g.first = Math.min(g.first, CDN.caches[v.idx[0]].uploaded);
      }
    } else {
      for (const v of APP[source].files[n] || []) {
        const g = get(beta, v.size);
        const at = g.apps.find((x) => x.app === source && x.name === n);
        if (at) at.idx.push(...v.idx); else g.apps.push({ app: source, name: n, idx: [...v.idx], sha: v.sha, hosted: v.hosted });
        g.first = Math.min(g.first, APP[source].versions[v.idx[0]].date);
        if (source === "ios") g.firstApp = Math.min(g.firstApp, v.idx[0]);
      }
    }
  }
  // app versions sharing a date keep their client order
  const all = [...groups.values()].sort((a, b) => a.first - b.first || a.firstApp - b.firstApp);
  const out = all.filter((g) => !g.beta);
  // each beta after the main version that was current when it appeared (before them all if it is older)
  for (const b of all.filter((g) => g.beta)) {
    let at = -1;
    out.forEach((g, i) => { if (!g.beta && g.first <= b.first) at = i; });
    let i = at + 1;
    while (i < out.length && out[i].beta && out[i].first <= b.first) i++;
    out.splice(i, 0, b);
  }
  out.forEach((g, k) => { g.k = k; });
  return out;
}
const versionCount = (name) => timeline(name).length;

// Where a version's bytes come from: a CDN cache when one has it, else the site's copy of the app's file
function sourceOf(v) {
  if (v.cdn.length) {
    const c = v.cdn[0];
    return { kind: "cdn", id: CDN.caches[Math.max(...c.idx)].id, folder: c.folder, name: c.name };
  }
  const i = v.apps.find((x) => x.hosted) || v.apps[0];
  return { kind: "app", app: i.app, name: i.name, sha: i.sha, hosted: i.hosted, ver: appVer(i.app, Math.max(...i.idx)) };
}
async function bytesOf(v) {
  const s = sourceOf(v);
  if (s.kind === "cdn") return CDN.fetchBytes(s.id, s.folder, s.name);
  if (!s.hosted) throw new Error("no copy of this version");
  const res = await fetch(ipaUrl(s.name, s.sha));
  if (!res.ok) throw new Error(`the site answered ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}
const fromLabel = (s) => (s.kind === "cdn" ? `${s.id}${s.folder === "cachebeta" ? " (cachebeta)" : ""}` : `${APP[s.app].label} ${s.ver}`);
// "where" lines of a version: its runs in the app and on the CDN
function whereText(v) {
  return [...v.apps.flatMap((i) => runs(i.idx).map((r) => appRun(i.app, r))), ...v.cdn.flatMap((c) => runs(c.idx).map(cdnRun))];
}
// Which beta copy a beta version is: "_beta file", "cachebeta", ...
function betaKind(v, name) {
  const kinds = new Set([...v.cdn.map((c) => (c.folder === "cachebeta" ? (c.name === name ? "cachebeta" : "cachebeta _beta") : "_beta")),
    ...v.apps.map((i) => `${APP[i.app].label} _beta`)]);
  return [...kinds].join(", ");
}

// ---------------------------------------------------------------- left: search
// Every file once; a _beta.rttex is listed under its base file when the base exists.
// Not shown even though the CDN has them: fonts that aren't ours to share and the developers' personal photos
const NOT_SHOWN = /(^|\/)(seth|hommel)\.rttex$|\.(ttf|otf)$|(^|\/)ban\.txt$|profanity/i;
function collectNames() {
  const all = new Set([...Object.keys(CDN.map.cache), ...Object.keys(CDN.map.cachebeta), ...APPS.flatMap((a) => Object.keys(a.files))].filter((n) => !NOT_SHOWN.test(n)));
  return [...new Set([...all].map((n) => (all.has(CDN.baseOf(n)) ? CDN.baseOf(n) : n)))].sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
}
const hasBetaOf = (n) => places(n).some(([beta, source, folder, x]) => beta && (source === "cdn" ? CDN.map[folder][x] : APP[source].files[x]));

const openFolders = new Set();
function renderList() {
  const q = $("file_search").value.trim().toLowerCase();
  const top = $("file_folder").value;
  const changed = $("only_changed").checked;
  const sort = $("file_sort").value;
  const hits = names.filter((n) => (!top || n.startsWith(top + "/")) && (!q || n.toLowerCase().includes(q)) && (!changed || versionCount(n) > 1));
  $("file_count").textContent = `${hits.length.toLocaleString("en")} file${hits.length === 1 ? "" : "s"}`;
  const groups = new Map();
  for (const n of hits) { const d = n.includes("/") ? n.slice(0, n.lastIndexOf("/")) : "(top)"; if (!groups.has(d)) groups.set(d, []); groups.get(d).push(n); }
  const row = (n) => {
    const count = versionCount(n);
    return el("li", {}, el("a", { href: `?file=${encodeURIComponent(n)}`, "aria-current": n === state.name ? "page" : null, title: n,
      onclick: (e) => { e.preventDefault(); select(n); } },
    CDN.typeBadge(n), el("span", { class: "cdn-nav-id", text: n.split("/").pop() }),
    hasBetaOf(n) ? el("span", { class: "cdn-nav-marks" }, el("span", { class: "is-beta", text: "β" })) : null,
    count > 1 ? el("small", { class: "cdn-nav-n", text: `${count}`, title: `${count} versions` }) : null));
  };
  const auto = !!q || hits.length < 60;
  $("file_list").replaceChildren(...[...groups].sort((a, b) => a[0].localeCompare(b[0])).map(([dir, files]) => {
    if (sort === "versions") files.sort((a, b) => versionCount(b) - versionCount(a) || a.localeCompare(b));
    const open = auto || openFolders.has(dir) || (state.name && state.name.startsWith(dir + "/"));
    const det = el("details", { class: "cdn-folder" },
      el("summary", {}, el("span", { class: "cdn-folder-name", text: `${dir}/` }), el("small", { text: files.length.toLocaleString("en") })));
    // rows are only built when the folder is opened, so thousands of files stay fast
    const fill = () => { if (!det._filled) { det._filled = true; det.append(el("ul", {}, files.map(row))); } };
    if (open) { det.open = true; fill(); }
    det.addEventListener("toggle", () => { if (det.open) { openFolders.add(dir); fill(); } else openFolders.delete(dir); });
    return det;
  }));
  if (!hits.length) $("file_list").append(el("p", { class: "cdn-muted", text: "No files match." }));
}

// ---------------------------------------------------------------- file card
function fact(label, ...value) {
  return el("p", { class: "version-fact" }, el("strong", { text: `${label}: ` }), ...value);
}

function select(name, fromCache) {
  state.name = name;
  state.list = timeline(name);
  state.fromCache = fromCache || null;
  const hit = fromCache ? state.list.find((v) => v.cdn.some((c) => c.idx.some((i) => CDN.caches[i].id === fromCache))) : null;
  const mains = state.list.filter((v) => !v.beta);
  state.k = hit ? hit.k : (mains.length ? mains.reduce((a, b) => (b.first >= a.first ? b : a)) : state.list.at(-1)).k;
  state.compare = false;
  history.replaceState(null, "", `?file=${encodeURIComponent(name)}`);
  renderList();
  renderCard();
  renderViewer();
}

function thumbOf(v, file) {
  const thumb = el("div", { class: "cdn-version-thumb checker" }, el("small", { text: "..." }));
  const s = sourceOf(v);
  const lastCache = s.kind === "cdn" ? CDN.caches.find((c) => c.id === s.id) : null;
  if (lastCache && file === "interface/large/news_banner.rttex" && s.folder === "cache" && lastCache.banner === v.size) {
    thumb.replaceChildren(el("img", { src: CDN.banner(lastCache, true), alt: "", loading: "lazy" }));
  } else if (CDN.kind(s.name) !== "rttex") thumb.replaceChildren(CDN.typeBadge(file));
  else if (s.kind === "cdn") CDN.thumb(thumb, s.id, s.folder, s.name, 96);
  else {
    bytesOf(v).then((b) => {
      const c = CDN.toCanvas(b);
      if (!c) return thumb.replaceChildren(CDN.typeBadge(file));
      c.style.maxWidth = "96px"; c.style.maxHeight = "96px";
      thumb.replaceChildren(c);
    }).catch(() => thumb.replaceChildren(CDN.typeBadge(file)));
  }
  return thumb;
}

function renderCard() {
  const file = state.name;
  const vs = state.list;
  const tiles = vs.map((v) => {
    const prev = vs[v.k - 1];
    const where = whereText(v);
    return el("button", { type: "button", class: `cdn-version${v.beta ? " is-beta-version" : ""}${state.compare && v.k === state.k - 1 ? " is-compare" : ""}`, "aria-pressed": String(v.k === state.k),
      onclick: () => { state.k = v.k; renderCard(); renderViewer(); } },
    thumbOf(v, file),
    el("strong", { text: `#${v.k + 1} · ${CDN.size(v.size)}` }),
    el("span", {}, v.beta ? CDN.chip(`beta: ${betaKind(v, file)}`, "beta") : null, v.beta ? " " : null,
      prev ? CDN.chip(CDN.delta(v.size - prev.size), "changed") : CDN.chip("first", "new")),
    where[0] ? el("small", { text: where[0], title: where.join("\n") }) : null,
    where.length > 1 ? el("small", { class: "cdn-muted", text: `+${where.length - 1} more`, title: where.join("\n") }) : null);
  });
  // The whole history in time order: each run of app versions or caches and the version it had
  const periods = vs.flatMap((v) => [
    ...v.apps.flatMap((i) => runs(i.idx).map((r) => ({ t: APP[i.app].versions[r[0]].date, i: r[0], text: appRun(i.app, r), v }))),
    ...v.cdn.flatMap((c) => runs(c.idx).map((r) => ({ t: CDN.caches[r[0]].uploaded, text: cdnRun(r) + (c.folder === "cachebeta" ? " (cachebeta)" : ""), v })))])
    .sort((a, b) => a.t - b.t || (a.i ?? 0) - (b.i ?? 0));
  const line = periods.map((p) => el("li", { class: p.v.beta ? "is-beta-line" : null }, el("strong", { text: `${p.text}: ` }),
    `#${p.v.k + 1} (${CDN.size(p.v.size)})${p.v.beta ? " · beta" : ""}`));
  const cdnIdx = vs.flatMap((v) => v.cdn.flatMap((c) => c.idx));
  const dir = file.split("/").slice(0, -1).join("/");
  const sources = [];
  if (cdnIdx.length) {
    const a = CDN.caches[Math.min(...cdnIdx)], b = CDN.caches[Math.max(...cdnIdx)];
    sources.push(fact("CDN", `${CDN.day(a.uploaded)} (`, el("a", { href: `cdn.html#${a.id}/${dir}`, text: a.id }), `) to ${CDN.day(b.uploaded)} (`,
      el("a", { href: `cdn.html#${b.id}/${dir}`, text: b.id }), `), in ${new Set(cdnIdx).size} of ${CDN.caches.length} caches`));
  }
  for (const app of APPS) {
    const idx = vs.flatMap((v) => v.apps.filter((i) => i.app === app.key).flatMap((i) => i.idx));
    if (!idx.length) continue;
    sources.push(fact(`${app.label} app`, `${appVer(app.key, Math.min(...idx))} to ${appVer(app.key, Math.max(...idx))}, in ${new Set(idx).size} of ${app.versions.length} versions`));
  }
  $("file_card").replaceChildren(...[
    el("header", { class: "version-head" }, CDN.typeBadge(file), el("h2", { text: file.split("/").pop() }), CDN.isBeta(file) ? CDN.chip("beta", "beta") : null),
    fact("Path", el("code", { text: `/${file}` })),
    ...sources,
    el("div", { class: "version-status" },
      CDN.chip(`${vs.length} version${vs.length > 1 ? "s" : ""}`),
      vs.some((v) => v.beta) ? CDN.chip(`${vs.filter((v) => v.beta).length} beta`, "beta") : null,
      CDN.chip(`${CDN.size(Math.min(...vs.map((v) => v.size)))}${vs.length > 1 ? " to " + CDN.size(Math.max(...vs.map((v) => v.size))) : ""}`)),
    el("details", { class: "ipa-history" }, el("summary", { text: `History (${periods.length} periods)` }), el("ul", { class: "ipa-line" }, line)),
    el("div", { class: "cdn-versions" }, tiles)].filter(Boolean));
}

// ---------------------------------------------------------------- viewer
async function stage(file, v, label) {
  const s = sourceOf(v);
  const view = el("div", { class: `cdn-stage-view checker${state.zoom === "fit" ? " is-fit" : ""}` }, el("p", { class: "status", text: "Loading..." }));
  const info = el("span", { class: "cdn-stage-label", text: `${label} · #${v.k + 1} · ${CDN.size(v.size)} · from ${fromLabel(s)}` });
  const box = el("div", { class: "cdn-stage" }, info, view);
  const c = s.kind === "cdn" ? CDN.caches.find((x) => x.id === s.id) : null;
  try {
    const bytes = await bytesOf(v);
    const kind = CDN.kind(file);
    const canvas = kind === "rttex" || kind === "other" ? CDN.toCanvas(bytes, state.hidden) : null;
    if (canvas) {
      if (state.zoom !== "fit") { canvas.style.width = `${canvas.width * Number(state.zoom)}px`; }
      const packed = RT.magic(bytes) === "RTPACK";
      info.textContent += ` · ${canvas.width}×${canvas.height} · ${packed ? "RTPACK" : "RTTXTR"}`;
      box.dataset.png = "1";
      box._canvas = canvas;
      view.replaceChildren(canvas);
    } else if (kind === "font") {
      const font = RTFontView.read(bytes);
      view.classList.remove("checker");
      info.textContent += ` · ${font.glyphs.size} glyphs · ${font.colors.length} colour codes`;
      box._text = RTFontView.summary(font);
      view.replaceChildren(RTFontView.view(font, el));
    } else if (kind === "audio") {
      view.classList.remove("checker");
      view.replaceChildren(el("audio", { controls: true, src: URL.createObjectURL(new Blob([bytes], { type: `audio/${CDN.ext(file) === "mp3" ? "mpeg" : CDN.ext(file)}` })) }));
    } else if (kind === "rttex") {
      throw new Error("this is not a texture the converter can read");
    } else if (kind === "text" || bytes.slice(0, 512).every((b) => b === 9 || b === 10 || b === 13 || b >= 32)) {
      view.classList.remove("checker");
      box._text = new TextDecoder().decode(bytes.subarray(0, 300000));
      view.replaceChildren(el("pre", { class: "cdn-text", text: box._text }));
    } else {
      view.classList.remove("checker");
      view.replaceChildren(el("p", { text: "No preview for this file type. Use Download." }));
    }
  } catch (e) {
    // news_banner.rttex has a pre-converted PNG that works without the relay.
    if (c && file === "interface/large/news_banner.rttex" && s.folder === "cache" && c.banner === v.size) {
      view.replaceChildren(el("img", { src: CDN.banner(c), alt: "" }));
      info.textContent += " · 985×256 (pre-converted PNG)";
    } else view.replaceChildren(el("p", { class: "status", text: `Could not load it: ${e.message}` }));
  }
  return box;
}

async function renderViewer() {
  const file = state.name;
  const vs = state.list;
  const v = vs[state.k];
  const prev = vs[state.k - 1];
  const viewer = $("viewer");
  viewer.hidden = false;
  const token = (renderViewer.token = {});
  const isImage = CDN.kind(file) === "rttex";
  const s = sourceOf(v);

  const zooms = isImage ? el("div", { class: "version-tabs", role: "group", "aria-label": "Zoom" }, ["fit", "1", "2", "4"].map((z) =>
    el("button", { type: "button", class: "btn-sm", "aria-pressed": String(state.zoom === z), text: z === "fit" ? "Fit" : `${z}×`, onclick: () => { state.zoom = z; renderViewer(); } }))) : null;
  const hidden = isImage ? el("div", { class: "version-tabs", role: "group", "aria-label": "Hidden pixels",
    title: "Pixels with alpha 0 can still hold colour (leftover PSD pixels). White and black ones are left out, as in the RTTEX tool." },
    [["off", "Normal"], ["reveal", "Reveal hidden"], ["only", "Hidden only"]].map(([m, t]) =>
      el("button", { type: "button", class: "btn-sm", "aria-pressed": String(state.hidden === m), text: t, onclick: () => { state.hidden = m; renderViewer(); } }))) : null;
  const compare = prev ? el("button", { type: "button", class: "btn-sm", "aria-pressed": String(state.compare), text: `Compare with #${prev.k + 1}`,
    onclick: () => { state.compare = !state.compare; renderCard(); renderViewer(); } }) : null;
  const save = isImage ? el("button", { type: "button", class: "btn-sm btn-save", text: "Save PNG",
    onclick: async () => { const st = viewer.querySelector(".cdn-stage:last-child"); if (st?._canvas) GK.download(await RT.canvasToBlob(st._canvas), file.split("/").pop().replace(/\.rttex$/i, `_v${v.k + 1}.png`)); } }) : null;
  const href = s.kind === "cdn" ? CDN.url(s.id, s.folder, s.name) : s.hosted ? ipaUrl(s.name, s.sha) : null;
  const download = href ? el("a", { class: "btn-sm cdn-step-btn", href, download: s.kind === "app" ? s.name.split("/").pop() : null, rel: "noopener", text: "Download original" }) : null;

  viewer.replaceChildren(el("div", { class: "cdn-viewer-bar" }, el("h3", { class: "grow", text: `Version #${v.k + 1}${v.beta ? " (beta)" : ""}` }), zooms, hidden, compare, save, download),
    el("p", { class: "status", text: s.kind === "cdn" ? "Loading from the CDN..." : "Loading..." }));
  const stages = await Promise.all(state.compare && prev ? [stage(file, prev, "Before"), stage(file, v, "After")] : [stage(file, v, v.beta ? "Beta" : "Version")]);
  if (token !== renderViewer.token) return; // a newer pick replaced this one
  const diff = stages.length === 2 ? (stages[0]._text != null && stages[1]._text != null ? textDiff(stages[0]._text, stages[1]._text) : differences(stages[0]._canvas, stages[1]._canvas)) : null;
  viewer.lastChild.replaceWith(...[el("div", { class: `cdn-stages${stages.length > 1 ? " is-split" : ""}` }, stages), diff].filter(Boolean));
}

// Text files: the lines that changed between the two versions, removed in red and added in green, with a few
// unchanged lines around each change for context.
function textDiff(a, b) {
  const A = a.split(/\r?\n/), B = b.split(/\r?\n/);
  let s = 0; while (s < A.length && s < B.length && A[s] === B[s]) s++;
  let ea = A.length, eb = B.length; while (ea > s && eb > s && A[ea - 1] === B[eb - 1]) { ea--; eb--; }
  const x = A.slice(s, ea), y = B.slice(s, eb);
  const ops = [];
  if (x.length * y.length <= 4e6) {
    const n = x.length, m = y.length, L = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = x[i] === y[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    let i = 0, j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && x[i] === y[j]) { ops.push([" ", x[i]]); i++; j++; }
      else if (i < n && (j >= m || L[i + 1][j] >= L[i][j + 1])) ops.push(["-", x[i++]]);
      else ops.push(["+", y[j++]]);
    }
  } else { x.forEach((l) => ops.push(["-", l])); y.forEach((l) => ops.push(["+", l])); }
  const all = [...A.slice(0, s).map((l) => [" ", l]), ...ops, ...A.slice(ea).map((l) => [" ", l])];
  const keep = new Set();
  all.forEach((o, k) => { if (o[0] !== " ") for (let d = -3; d <= 3; d++) keep.add(k + d); });
  const added = ops.filter((o) => o[0] === "+").length, removed = ops.filter((o) => o[0] === "-").length;
  const pre = el("pre", { class: "cdn-text cdn-diff" });
  let last = -1, line = 0, lineB = 0;
  all.forEach((o, k) => {
    if (o[0] !== "+") line++;
    if (o[0] !== "-") lineB++;
    if (!keep.has(k)) return;
    if (last >= 0 && k !== last + 1) pre.append(el("span", { class: "d-gap", text: "⋯\n" }));
    last = k;
    pre.append(el("span", { class: o[0] === "+" ? "d-add" : o[0] === "-" ? "d-del" : "d-same", text: `${o[0] === "-" ? String(line).padStart(5) : String(lineB).padStart(5)} ${o[0]} ${o[1]}\n` }));
  });
  const text = !added && !removed ? "Differences · the text is identical" : `Differences · ${added} line${added === 1 ? "" : "s"} added, ${removed} removed`;
  return el("div", { class: "cdn-stage" }, el("span", { class: "cdn-stage-label", text }),
    el("div", { class: "cdn-stage-view" }, added || removed ? pre : el("p", { text: "No changes." })));
}

// Changed pixels in red over a faded copy of the newer texture, read from the raw file pixels.
// Normal mode compares what the game shows (two alpha 0 pixels are equal whatever colour they hold);
// with hidden pixels on, a change in a hidden colour counts too and is drawn in yellow.
function differences(a, b) {
  if (!a || !b) return null;
  if (a.width !== b.width || a.height !== b.height) {
    return el("p", { class: "cdn-muted", text: `The texture size changed: ${a.width}×${a.height} → ${b.width}×${b.height}.` });
  }
  const w = a.width, h = a.height;
  const pa = a._rgba, pb = b._rgba;
  const out = new ImageData(w, h);
  let visible = 0, hidden = 0;
  for (let i = 0; i < pa.length; i += 4) {
    const exact = pa[i] === pb[i] && pa[i + 1] === pb[i + 1] && pa[i + 2] === pb[i + 2] && pa[i + 3] === pb[i + 3];
    const bothClear = pa[i + 3] === 0 && pb[i + 3] === 0;
    if (exact || bothClear) {
      if (!exact && (CDN.isHidden(pa, i) || CDN.isHidden(pb, i))) {
        hidden++;
        if (state.hidden !== "off") { out.data[i] = 255; out.data[i + 1] = 200; out.data[i + 2] = 0; out.data[i + 3] = 255; continue; }
      }
      const shown = state.hidden !== "off" && CDN.isHidden(pb, i) ? 255 : pb[i + 3];
      const g = (pb[i] + pb[i + 1] + pb[i + 2]) / 3;
      out.data[i] = out.data[i + 1] = out.data[i + 2] = g;
      out.data[i + 3] = shown * 0.25;
    } else {
      visible++;
      out.data[i] = 255; out.data[i + 1] = 40; out.data[i + 2] = 40; out.data[i + 3] = 255;
    }
  }
  const canvas = el("canvas", { width: w, height: h });
  canvas.getContext("2d").putImageData(out, 0, 0);
  if (state.zoom !== "fit") canvas.style.width = `${w * Number(state.zoom)}px`;
  const pct = (n) => `${((n / (w * h)) * 100).toFixed(2)}%`;
  const fmt = (n) => n.toLocaleString("en");
  let text;
  if (!visible && !hidden) text = "Differences · the pixels are identical, hidden ones included";
  else if (!visible) text = `Differences · the visible pixels are identical; only ${fmt(hidden)} hidden pixels changed (${pct(hidden)})` +
    (state.hidden === "off" ? ". Turn on Reveal hidden to see them." : ", in yellow");
  else text = `Differences · ${fmt(visible)} visible pixels changed (${pct(visible)})` +
    (hidden ? `, plus ${fmt(hidden)} hidden${state.hidden === "off" ? "" : " in yellow"}` : "");
  return el("div", { class: "cdn-stage" },
    el("span", { class: "cdn-stage-label", text }),
    el("div", { class: `cdn-stage-view checker${state.zoom === "fit" ? " is-fit" : ""}` }, canvas));
}

// ---------------------------------------------------------------- start
(async () => {
  try {
    await Promise.all([CDN.load(), loadApps()]);
  } catch {
    $("files_info").textContent = "Could not load the CDN map.";
    return;
  }
  names = collectNames();
  const tops = [...new Set(names.filter((n) => n.includes("/")).map((n) => n.split("/")[0]))].sort();
  $("file_folder").append(...tops.map((t) => el("option", { value: t, text: `${t}/` })));
  const multi = names.filter((n) => versionCount(n) > 1).length;
  const apps = APPS.filter((a) => a.versions.length);
  $("files_info").replaceChildren(`${names.length.toLocaleString("en")} files · ${multi.toLocaleString("en")} changed · ${CDN.caches.length} caches · ${apps.length} platforms `,
    el("span", { class: "cdn-muted", title: apps.map((a) => `${a.label}: ${a.versions.length} versions (${a.versions[0].v} to ${a.versions.at(-1).v})`).join("\n"), text: "ⓘ" }));
  let t;
  $("file_search").addEventListener("input", () => { clearTimeout(t); t = setTimeout(renderList, 150); });
  $("file_folder").addEventListener("change", renderList);
  $("only_changed").addEventListener("change", renderList);
  $("file_sort").addEventListener("change", renderList);
  const p = new URLSearchParams(location.search);
  const wanted = p.get("file") && CDN.baseOf(p.get("file"));
  if (wanted) $("file_search").value = wanted.split("/").pop();
  renderList();
  if (wanted && names.includes(wanted)) select(wanted, p.get("cache"));
})();
