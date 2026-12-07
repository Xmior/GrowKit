// Null items page: fills its tables from assets/data/docs/null-items.json (tools/build-null-items.py).
(async () => {
  const list = document.getElementById("null_groups");
  if (!list) return;
  const res = await fetch(document.documentElement.dataset.root + "assets/data/docs/null-items.json");
  if (!res.ok) return void (list.textContent = "Not available yet.");
  const d = await res.json();
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const code = (s) => (s ? `<code>${esc(s)}</code>` : `<span class="cdn-muted">none</span>`);
  const table = (head, rows) => `<table class="wikitable null-table"><thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table>`;
  const root = document.documentElement.dataset.root;
  document.getElementById("null_snapcount").textContent = `${d.snapshots.length}`;
  document.getElementById("null_enumrange").textContent = `${d.enumFrom} to ${d.enumTo}`;
  const all = d.groups.flatMap((g) => g.rows);
  document.getElementById("null_summary").textContent =
    `${d.nullItems.length} null items (not counting seeds) in the current items.dat, ${d.nullItems.filter((r) => r.enum).length} of them with a name in the client. ` +
    `IDs from ${d.recentFrom} up are left out: those are the newest and most likely items still to come.`;
  const slug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  document.getElementById("null_groups").innerHTML = d.groups.filter((g) => g.rows.length).map((g) =>
    `<h2 id="${slug(g.title)}">${esc(g.title)}</h2><p>${esc(g.intro)}${g.link ? ` <a href="${g.link}">Main article</a>.` : ""}</p>` +
    table(["", "Null item", "Item ID string", "About"], g.rows.map((r) =>
      `<tr><td class="null-sprite">${r.sprite ? `<img src="${root}${r.sprite}" alt="" width="32" height="32">` : ""}</td>` +
      `<td class="nowrap">null_item${r.id}</td><td><code class="wrap">${r.enum ? `ITEM_ID_${esc(r.enum)}` : "none"}</code></td><td>${esc(r.desc || "")}</td></tr>`))).join("");
  window.buildDocsToc?.();
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  document.getElementById("null_swapped").innerHTML = table(["ID", "Client name", "Was", "Became", "Sprite changed"], d.swapped.map((r) =>
    `<tr><td class="num">${r.id}</td><td>${code(r.enum)}</td><td>${esc(r.from)} <span class="cdn-muted">(${esc(r.fromIn)})</span></td><td>${esc(r.to)} <span class="cdn-muted">(${esc(r.toIn)})</span></td><td>${r.sprite ? "yes" : "no"}</td></tr>`));
  document.getElementById("null_enum").innerHTML = table(["Name", "Clients", "What happened"], d.enumChanges.map((r) =>
    `<tr><td><code class="wrap">ITEM_ID_${esc(r.name)}</code>${r.now ? `<br>→ <code class="wrap">ITEM_ID_${esc(r.now)}</code>` : ""}</td>` +
    `<td class="nowrap">${r.from === r.to ? esc(r.from) : `${esc(r.from)} – ${esc(r.to)}`}<br>ID ${r.id ?? "?"}</td><td>${esc(r.note)}</td></tr>`));
  document.getElementById("null_snaps").innerHTML = table(["items.dat", "Format version", "Items"], d.snapshots.map(([f, v, n]) =>
    `<tr><td>${esc(f)}</td><td class="num">${v}</td><td class="num">${n.toLocaleString("en")}</td></tr>`));
})();
