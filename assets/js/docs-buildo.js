// Buildo v0.01 docs page: the item list, the texture comparisons with v0.92 and the file gallery,
// from assets/data/docs/buildo-v001.json (built by tools/build-v001.py).
(function () {
  const root = document.documentElement.dataset.root || "../../";
  const img = root + "assets/docs/buildo-v001/";
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const short = (s) => String(s || "").replace(/^TILE_(MATERIAL|COLLISION|STORAGE)_/, "").toLowerCase().replace(/_/g, " ");

  function icon(it) {
    if (it.seed) return `<span class="bv-seed" style="--bg:rgba(${esc(it.bg)});--fg:rgba(${esc(it.fg)})"></span>`;
    const sheet = it.file.replace(/\.rttex$/, ".png");
    return `<span class="bv-ico" style="background-image:url('${img}game/${esc(sheet)}');background-position:-${it.frame[0] * 32}px -${it.frame[1] * 32}px"></span>`;
  }

  function items(data) {
    const box = document.getElementById("bv_items");
    if (!box) return;
    const rows = data.items.filter((it) => !it.seed || it.seed1 || it.seed2 || it.bg !== "0,0,0,0").map((it) => {
      if (it.seed) {
        return `<tr><td class="num">${it.id}</td><td>${icon(it)}</td><td><i>seed of ${it.id - 1}</i></td><td>${esc(it.today || "")}</td><td>seed: ${it.seed1 || "–"} + ${it.seed2 || "–"}, colours ${esc(it.bg)} / ${esc(it.fg)}</td></tr>`;
      }
      const renamed = it.today && it.today !== it.name;
      const what = it.kind === "add_clothes"
        ? `clothes (${esc(it.part.toLowerCase())})`
        : `${esc(short(it.material))}, ${esc(short(it.collision))}, ${it.hp} hits, heals in ${it.heal} s`;
      return `<tr><td class="num">${it.id}</td><td>${icon(it)}</td><td>${esc(it.name)}</td><td>${renamed ? `<b>${esc(it.today)}</b>` : esc(it.today || "")}</td><td>${what}</td></tr>`;
    });
    box.innerHTML = `<table class="wikitable"><thead><tr><th>ID</th><th></th><th>Name in v0.01</th><th>Name today</th><th>Definition</th></tr></thead><tbody>${rows.join("")}</tbody></table>`;
  }

  // One comparison table per changed texture: v0.01 next to v0.92
  function changed(data) {
    const box = document.getElementById("bv_changed");
    if (!box || !data.v092) return;
    const width = (w) => Math.min(Math.max(w, 64) * (w <= 128 ? 2 : 1), 300);
    box.innerHTML = data.v092.changed.filter((c) => c.png).map((c) => {
      const old = data.files.find((f) => f.path === c.path) || {};
      return `<h4>${esc(c.path.split("/").pop())}</h4><table class="cmp"><tr><th>v0.01 (11 November 2012)</th><th>v0.92 (1 December 2012)</th></tr>`
        + `<tr><td><img src="${img}${esc(c.png)}" width="${width(old.w || c.w)}" alt="v0.01"></td>`
        + `<td><img src="${img}v092/${esc(c.png)}" width="${width(c.w)}" alt="v0.92"></td></tr></table>`;
    }).join("");
  }

  function files(data) {
    const box = document.getElementById("bv_files");
    if (!box) return;
    const groups = {};
    for (const f of data.files) {
      if (!f.path.endsWith(".rttex") || f.path.startsWith("interface/flags/")) continue;
      const dir = f.path.slice(0, f.path.lastIndexOf("/"));
      (groups[dir] = groups[dir] || []).push(f);
    }
    box.innerHTML = Object.entries(groups).map(([dir, list]) => `<h3>${esc(dir)}/</h3><div class="gallery">` + list.map((f) => {
      const name = f.path.split("/").pop();
      const pic = f.png ? `<img loading="lazy" class="px" src="${img}${esc(f.png)}" alt="" width="${Math.min(f.w, 160)}">` : `<p class="muted">Developer photo, not shown.</p>`;
      const only = f.later ? "" : "<br><i>not in any later client</i>";
      return `<figure class="thumb">${pic}<figcaption><code>${esc(name)}</code><br>${f.w ? `${f.w}×${f.h}, ` : ""}${esc(f.date || "")}${only}</figcaption></figure>`;
    }).join("") + "</div>").join("");
  }

  fetch(root + "assets/data/docs/buildo-v001.json").then((r) => r.json()).then((data) => {
    items(data);
    changed(data);
    files(data);
    if (window.buildDocsToc) window.buildDocsToc();
  });
})();
