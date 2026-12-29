// Docs shell: the sidebar (site links and every docs page, grouped) and the numbered "Contents" box.
// Each page is <main class="wk"><nav class="wk-side" id="docs_nav"></nav><article class="wk-content" id="docs_page">.
const DOC_GROUPS = [
  { title: "File formats", pages: [
    { slug: "itemsdat", title: "items.dat", wip: true },
    { slug: "items-editor", title: "items.dat Editor Guide" },
    { slug: "id-items", title: "Items Tied to Their ID" },
    { slug: "item-types", title: "Item types" },
    { slug: "savedat", title: "save.dat" },
    { slug: "player-tributedat", title: "player_tribute.dat" },
    { slug: "packets", title: "Game packets" },
    { slug: "enums", title: "Client enums" },
  ] },
  { title: "Clients", pages: [
    { slug: "clients", title: "Client changes", wip: true },
    { slug: "indev-timeline", title: "Indev Timeline (2012)" },
    { slug: "buildo-v001", title: "Buildo v0.01 (2012)" },
    { slug: "localized-beta", title: "Localized Beta" },
    { slug: "console", title: "Console Versions", wip: true },
    { slug: "epic", title: "Epic Games Store" },
    { slug: "admin-debug", title: "ADMIN & DEBUG Clients" },
  ] },
  { title: "Cut content", pages: [
    { slug: "pve", title: "PvE and Dungeons", wip: true },
    { slug: "tmnt", title: "TMNT Update" },
    { slug: "null-items", title: "Null Items" },
    { slug: "removed-features", title: "Removed Features" },
    { slug: "blank-files", title: "Blank Files" },
  ] },
  { title: "Game", pages: [
    { slug: "special-events", title: "Special Events" },
    { slug: "commands", title: "Commands" },
  ] },
  { title: "Community", pages: [
    { slug: "staff", title: "Staff History" },
    { slug: "growmojis", title: "Growmojis" },
    { slug: "rtfont", title: "RTFONT and Chat" },
  ] },
];
const DOC_TOPICS = [{ slug: "", title: "Main page" }, ...DOC_GROUPS.flatMap((g) => g.pages)];

(() => {
  const html = document.documentElement;
  const root = html.dataset.root || "";
  const base = root + "docs/";
  const here = html.dataset.doc || "";
  document.body.classList.add("wk-body");
  // the docs are kept out of search engines (tools/seo.py also writes this into each page; pages rebuilt by a docs
  // script get it here)
  if (!document.querySelector('meta[name="robots"]')) document.head.insertAdjacentHTML("beforeend", '<meta name="robots" content="noindex">');

  const nav = document.getElementById("docs_nav");
  if (nav) {
    const link = (slug, title, wip) =>
      `<li><a href="${base}${slug ? slug + "/" : ""}"${slug === here ? ' aria-current="page"' : ""}>${title}${wip ? ' <span class="wk-wip-tag" title="Work in progress">WIP</span>' : ""}</a></li>`;
    nav.innerHTML =
      `<a class="wk-logo" href="${base}"><b>GrowKit Docs</b><span>Growtopia's files and clients</span></a>` +
      `<nav aria-label="Docs"><div><ul>${link("", "Main page")}</ul></div>` +
      DOC_GROUPS.map((g) => `<div><h3>${g.title}</h3><ul>${g.pages.map((p) => link(p.slug, p.title, p.wip)).join("")}</ul></div>`).join("") +
      `<div><h3>Elsewhere</h3><ul><li><a href="${root}forums/">Forums Archive</a></li><li><a href="${root}extras">More tools</a></li></ul></div></nav>`;
  }

  // Every page: a warning that the docs are unfinished and unchecked. Pages still being worked on (wip in DOC_GROUPS,
  // or a to-do list on the page) get a striped "Work in progress" banner above it.
  const page0 = document.getElementById("docs_page");
  if (page0) {
    const title = page0.querySelector(".wk-title");
    const notes = [];
    const wip = DOC_TOPICS.find((t) => t.slug === here)?.wip || page0.querySelector(".notice-todo");
    if (wip) {
      const w = document.createElement("div");
      w.className = "wk-wip";
      w.setAttribute("role", "note");
      w.innerHTML = "<b>Work in progress</b><span>This page is not finished: sections are missing and what is here may still change.</span>";
      notes.push(w);
    }
    const d = document.createElement("div");
    d.className = "wk-disclaimer";
    d.setAttribute("role", "note");
    d.innerHTML = "<b>Not a verified source.</b> The information in GrowKit Docs is incomplete and has not been reviewed. Do not use it as a definitive source.";
    notes.push(d);
    if (title) title.after(...notes); else page0.prepend(...notes);
  }

  // Contents: numbered h2/h3 headings, placed before the first h2 (after the intro and the infobox).
  // Pages that add sections from data call it again once they have.
  window.buildDocsToc = () => {
    const page = document.getElementById("docs_page");
    if (!page) return;
    page.querySelector(".wk-toc")?.remove();
    const heads = [...page.querySelectorAll("h2, h3")].filter((h) => !h.closest("[hidden], .infobox, .wk-toc, .notice, .wk-wip, .wk-disclaimer"));
    if (heads.filter((h) => h.tagName === "H2").length < 3) return;
    let i = 0, j = 0, open = false, out = "";
    for (const h of heads) {
      if (!h.id) h.id = h.textContent.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      if (h.tagName === "H2") {
        if (open) { out += "</ol>"; open = false; }
        if (i) out += "</li>";
        i++; j = 0;
        out += `<li><a href="#${h.id}"><span class="n">${i}</span>${h.textContent}</a>`;
      } else if (i) {
        if (!open) { out += "<ol>"; open = true; }
        j++;
        out += `<li><a href="#${h.id}"><span class="n">${i}.${j}</span>${h.textContent}</a></li>`;
      }
    }
    if (open) out += "</ol>";
    out += "</li>";
    const box = document.createElement("div");
    box.className = "wk-toc";
    box.innerHTML = `<p class="wk-toc-title">Contents <button type="button">[hide]</button></p><ol>${out}</ol>`;
    box.querySelector("button").addEventListener("click", (e) => {
      box.classList.toggle("is-hidden");
      e.target.textContent = box.classList.contains("is-hidden") ? "[show]" : "[hide]";
    });
    const first = page.querySelector("h2");
    first.parentNode.insertBefore(box, first);
  };
  window.buildDocsToc();
})();
