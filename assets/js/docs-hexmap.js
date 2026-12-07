// Annotated hex dump for the docs: real bytes, coloured by field, with a field list under them.
// <div class="hexmap" data-src="path/to.json" data-caption="..."></div>
// JSON: { bytes: "hex", fields: [{ name, group, start, len, value, note }], groups?: { group: label } }
// Pointing at a byte highlights its field in the list, and the other way round.
(() => {
  const root = document.documentElement.dataset.root ?? "";
  const GROUPS = {
    id: "Item ID", flags: "Flags", type: "Type and behaviour", text: "Text", texture: "Texture",
    seed: "Seed and tree", other: "Other numbers", later: "Added in later versions",
  };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const show = (f) => {
    if (typeof f.value === "string" && /^[0-9a-f]+$/.test(f.value) && f.value.length === f.len * 2) return f.value.length > 16 ? "(bytes)" : f.value.toUpperCase();
    if (typeof f.value === "string") return f.value ? `"${esc(f.value)}"` : '""';
    return f.value;
  };

  async function build(box) {
    const d = await fetch(root + box.dataset.src).then((r) => r.json());
    const groups = { ...GROUPS, ...(d.groups || {}) };
    const bytes = d.bytes.match(/../g);
    const owner = new Array(bytes.length);
    d.fields.forEach((f, i) => { for (let k = 0; k < f.len; k++) owner[f.start + k] = i; });
    const rowsAt = Number(box.dataset.width || 16);
    let hex = "";
    for (let r = 0; r < bytes.length; r += rowsAt) {
      hex += `<span class="hm-off">${r.toString(16).padStart(4, "0").toUpperCase()}</span>`;
      for (let k = r; k < Math.min(r + rowsAt, bytes.length); k++) {
        const i = owner[k], f = d.fields[i];
        const first = f && k === f.start;
        hex += `<span class="hm-b g-${f ? f.group : "none"}${first ? " hm-first" : ""}" data-f="${i}">${bytes[k].toUpperCase()}</span>`;
      }
      hex += "<br>";
    }
    const used = [...new Set(d.fields.map((f) => f.group))];
    const legend = used.map((g) => `<span class="hm-key"><i class="g-${g}"></i>${esc(groups[g] || g)}</span>`).join("");
    const list = d.fields.map((f, i) =>
      `<tr data-f="${i}"><td><i class="hm-chip g-${f.group}"></i></td><td class="num">${f.start}</td><td class="num">${f.len}</td><td><code>${esc(f.name)}</code></td><td>${show(f)}</td><td>${esc(f.note || "")}</td></tr>`).join("");
    box.innerHTML =
      `<figure class="hm-fig"><div class="hm-hex" role="img" aria-label="${esc(box.dataset.caption || "Annotated bytes")}">${hex}</div>` +
      `<figcaption>${box.dataset.caption || ""}<div class="hm-legend">${legend}</div></figcaption></figure>` +
      `<details class="hm-details"${box.dataset.open != null ? " open" : ""}><summary>Every field in these bytes</summary><div class="table-scroll"><table class="hm-list">` +
      `<thead><tr><th></th><th>Offset</th><th>Bytes</th><th>Field</th><th>Value</th><th>Note</th></tr></thead><tbody>${list}</tbody></table></div></details>`;
    const mark = (i, on) => box.querySelectorAll(`[data-f="${i}"]`).forEach((e) => e.classList.toggle("is-on", on));
    let cur = null;
    box.addEventListener("pointerover", (e) => {
      const t = e.target.closest("[data-f]");
      const i = t ? t.dataset.f : null;
      if (i === cur) return;
      if (cur != null) mark(cur, false);
      cur = i;
      if (i != null && i !== "undefined") {
        mark(i, true);
        const f = d.fields[i];
        box.querySelector(".hm-hex").title = `${f.name} = ${typeof f.value === "string" ? f.value : f.value}`;
      }
    });
  }
  document.querySelectorAll(".hexmap[data-src]").forEach((b) => build(b).catch(() => (b.textContent = "The example could not be loaded.")));
})();
