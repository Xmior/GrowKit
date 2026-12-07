// Docs › Commands: assets/data/gtarchive/commands.json (built by tools/build-archive.py from Caferius's spreadsheet).
(() => {
  const root = document.documentElement.dataset.root || "../../";
  const list = document.getElementById("commands_list");
  const find = document.getElementById("commands_search");
  const chips = document.getElementById("commands_groups");
  const info = document.getElementById("commands_info");
  let groups = [], only = "";
  const short = (n) => n.replace(/ Commands$/, "");
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  // "Usage: /x <a>" inside the description becomes its own line
  function split(c) {
    let what = c.info || "", usage = c.usage || "";
    const m = /\s*Usage(?: is)?:\s*(.+)$/i.exec(what);
    if (m && !usage) { usage = m[1]; what = what.slice(0, m.index); }
    const notes = (c.extra || "").split(" | ").map((s) => s.trim()).filter(Boolean).map((s) => {
      const k = /^([A-Z][\w ]{2,24}?):\s*/.exec(s);
      return k ? [k[1], s.slice(k[0].length)] : ["Note", s];
    });
    return { what, usage, notes };
  }

  function card(c) {
    const { what, usage, notes } = split(c);
    const box = el("article", "cmd");
    const head = el("div", "cmd-head");
    head.append(el("code", "cmd-name", c.name));
    if (!what) head.append(el("span", "cmd-none", "no description yet"));
    box.append(head);
    if (what) box.append(el("p", "cmd-what", what));
    if (usage) { const u = el("p", "cmd-usage"); u.append(el("b", null, "Usage "), el("code", null, usage)); box.append(u); }
    if (notes.length) {
      const d = el("details", "cmd-notes");
      d.append(el("summary", null, notes.length === 1 ? notes[0][0] : `${notes.length} notes`));
      for (const [k, v] of notes) { const p = el("p"); p.append(el("b", null, k + ": "), document.createTextNode(v)); d.append(p); }
      box.append(d);
    }
    return box;
  }

  function render() {
    const q = find.value.trim().toLowerCase();
    let total = 0;
    const out = groups.filter((g) => !only || g.name === only).map((g) => {
      const cs = g.commands.filter((c) => !q || `${c.name} ${c.info} ${c.usage} ${c.extra}`.toLowerCase().includes(q));
      if (!cs.length) return null;
      total += cs.length;
      const s = el("section", "cmd-group");
      s.append(el("h2", null, `${short(g.name)} `), el("div", "cmd-grid"));
      s.firstChild.append(el("small", "cmd-count", `${cs.length}`));
      s.lastChild.append(...cs.map(card));
      return s;
    }).filter(Boolean);
    list.replaceChildren(...out);
    if (!out.length) list.append(el("p", "cmd-none", "No commands match."));
    for (const b of chips.children) b.setAttribute("aria-pressed", String(b.dataset.g === only));
  }

  find.addEventListener("input", render);
  (async () => {
    try {
      groups = await fetch(`${root}assets/data/gtarchive/commands.json`).then((r) => r.json());
      const all = el("button", "cmd-chip", "All"); all.dataset.g = ""; chips.append(all);
      for (const g of groups) { const b = el("button", "cmd-chip", `${short(g.name)} · ${g.commands.length}`); b.dataset.g = g.name; chips.append(b); }
      chips.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { only = b.dataset.g; render(); } });
      info.textContent = `${groups.reduce((n, g) => n + g.commands.length, 0)} commands in ${groups.length} groups, from the list by Caferius. Click a group to show only it.`;
      render();
    } catch (e) { info.textContent = `The commands could not be loaded: ${e.message}`; }
  })();
})();
