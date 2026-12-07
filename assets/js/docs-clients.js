// Client changes: one card per release; a release with 32-bit and 64-bit packages shows them side by side.
// Data: assets/data/clients/changes.json, built by ClientArchive/build.py.
(async () => {
  const root = document.documentElement.dataset.root;
  const list = document.getElementById("client_changes");
  const tabs = document.getElementById("client_platforms");
  let data;
  try {
    data = await fetch(root + "assets/data/clients/changes.json").then((r) => r.json());
  } catch {
    list.textContent = "The change list hasn't been built yet.";
    return;
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const mb = (n) => (n / 1048576).toFixed(1) + " MB";
  const platforms = [...new Set(data.packages.map((p) => p.platform))];
  let notes = {};
  try {
    notes = await fetch(root + "assets/data/clients/notes.json").then((r) => r.json());
  } catch {}
  // Steam and Ubisoft Connect: the Windows builds each store shipped, apart from the Windows installer
  const NAMES = { Steam: "Steam (Windows)", Ubisoft: "Ubisoft Connect (Windows)" };
  let platform = new URLSearchParams(location.search).get("platform") || platforms[0];

  const group = (label, paths, cls) =>
    paths && paths.length
      ? `<details class="client-diff ${cls}"><summary>${label} (${paths.length})</summary><ul>${paths.map((p) => `<li><code>${esc(p)}</code></li>`).join("")}</ul></details>`
      : "";

  function render() {
    tabs.innerHTML = platforms
      .map((p) => `<button type="button" class="btn-sm" aria-pressed="${p === platform}" data-p="${esc(p)}">${esc(NAMES[p] || p)}</button>`)
      .join(" ");
    const rows = data.packages.filter((p) => p.platform === platform);
    list.innerHTML = rows.map(card).join("");
    const target = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (target) target.scrollIntoView();
  }

  // One column per variant (32-bit and 64-bit APKs side by side); each is compared with the same variant before it
  function column(v, multi) {
    const head = multi ? `<h4 class="client-variant">${esc(v.variant)}</h4>` : "";
    const where = v.url ? `<a href="${esc(v.url)}" rel="noopener">Download</a>` : `${esc(v.source || "")} build`;
    const facts = `<p class="client-facts"><code>${esc(v.package)}</code><br>${v.shipped ? `Shipped ${v.shipped} · ` : v.date ? `Files dated ${v.date} · ` : ""}${
      v.itemsdat != null ? `Reads items.dat up to v${v.itemsdat} · ` : ""}${v.files} files · ${mb(v.size)} · ${where}</p>`;
    const locked = (v.encrypted || []).length
      ? `<p class="notice">The executable (<code>${v.encrypted.map(esc).join("</code>, <code>")}</code>) is still FairPlay-encrypted, as the App Store serves it, so it is left out of the comparison.</p>`
      : "";
    const code = (v.code || [])
      .map(
        (c) => `<details class="client-diff is-code" data-file="${esc(v.codeFile)}" data-path="${esc(c.path)}"><summary><code>${esc(c.path)}</code> ${
          c.new ? "new program" : "changed"
        }: ${c.added.toLocaleString("en")} strings added, ${c.removed.toLocaleString("en")} removed</summary><div class="code-diff">Loading...</div></details>`
      )
      .join("");
    const diff = v.added
      ? group("Added", v.added, "is-added") + group("Changed", v.changed, "is-changed") + group("Removed", v.removed, "is-removed") ||
        "<p>No file changes from the previous release.</p>"
      : "<p>The first release on this platform.</p>";
    return `<div class="client-col">${head}${facts}${locked}${code}${diff}</div>`;
  }

  function card(p) {
    const multi = p.variants.length > 1;
    const note = p.note || notes[`${p.platform} ${p.version}`];
    const side = p.side
      ? `<p class="notice">A test build off the main line, shown where it belongs in time. It is compared with the release above; the release after it is still compared with that release, not with this build. See <a href="../localized-beta/">Localized Beta</a>.</p>`
      : "";
    const repack = p.repack
      ? `<p class="notice">Same version as the release above, with identical game files: only executables or store packaging differ. If the code changes are empty or only unreadable fragments, this is another copy of the same build; real new text means it was fixed and re-released under the same version.</p>`
      : "";
    const about = p.about ? `<p class="client-facts">${esc(p.about)}</p>` : "";
    return `<section class="client-change" id="${esc(p.variants[0].package)}"><h3>${esc(p.label || p.version)}</h3>${about}${note ? `<p class="client-note">${esc(note)}</p>` : ""}${side}${repack}<div class="client-cols${
      multi ? " is-split" : ""}">${p.variants.map((v) => column(v, multi)).join("")}</div></section>`;
  }

  // Code diffs are loaded only when opened; the files can hold thousands of lines
  const codeFiles = {};
  const LIMIT = 1500;
  const lines = (label, items, cls) => {
    if (!items.length) return "";
    const shown = items.slice(0, LIMIT).map((t) => `<li>${esc(t)}</li>`).join("");
    const more = items.length > LIMIT ? `<li class="code-more">…and ${(items.length - LIMIT).toLocaleString("en")} more</li>` : "";
    return `<h4 class="${cls}">${label} (${items.length.toLocaleString("en")})</h4><ul class="code-lines">${shown}${more}</ul>`;
  };
  list.addEventListener(
    "toggle",
    async (e) => {
      const box = e.target;
      if (!box.open || !box.dataset.file || box.dataset.loaded) return;
      box.dataset.loaded = "1";
      const out = box.querySelector(".code-diff");
      try {
        codeFiles[box.dataset.file] ??= fetch(root + "assets/data/clients/code/" + box.dataset.file).then((r) => r.json());
        const d = (await codeFiles[box.dataset.file])[box.dataset.path];
        out.innerHTML =
          `<p class="client-facts">Text and symbol names found in the program, compared with the previous release.</p>` +
          lines("Added", d.added, "is-added") + lines("Removed", d.removed, "is-removed");
      } catch {
        out.textContent = "Couldn't load this diff.";
      }
    },
    true
  );

  tabs.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-p]");
    if (!b) return;
    platform = b.dataset.p;
    history.replaceState(null, "", "?platform=" + encodeURIComponent(platform));
    render();
  });
  render();
})();
