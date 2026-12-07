// "Which client reads which version": Android clients grouped into runs that read the same highest items.dat version.
// Data: assets/data/clients/changes.json (ClientArchive/build.py, from ClientArchive/itemsdat_version.py).
(async () => {
  const out = document.getElementById("itemsdat_clients");
  let data;
  try {
    data = await fetch(document.documentElement.dataset.root + "assets/data/clients/changes.json").then((r) => r.json());
  } catch {
    out.textContent = "The client list hasn't been built yet.";
    return;
  }
  const rows = [];
  for (const p of data.packages) {
    const v = (p.variants || []).find((x) => x.itemsdat != null);
    if (p.platform !== "Android" || !v) continue;
    p.itemsdat = Math.max(...p.variants.filter((x) => x.itemsdat != null).map((x) => x.itemsdat));
    p.date = v.date;
    const last = rows[rows.length - 1];
    if (last && last.max === p.itemsdat) {
      last.to = p.version;
      last.toDate = p.date;
    } else rows.push({ max: p.itemsdat, from: p.version, to: p.version, fromDate: p.date, toDate: p.date });
  }
  if (!rows.length) {
    out.textContent = "No clients have been checked yet.";
    return;
  }
  const span = (a, b) => (a === b ? a : `${a} – ${b}`);
  out.innerHTML =
    "<table><thead><tr><th>Android clients</th><th>File dates</th><th>Reads items.dat up to</th></tr></thead><tbody>" +
    rows
      .map((r) => `<tr><td>${span(r.from, r.to)}</td><td>${span(r.fromDate || "?", r.toDate || "?")}</td><td>${r.max <= 2 ? "version 2 or lower (no version checks)" : "version " + r.max}</td></tr>`)
      .join("") +
    "</tbody></table>";
})();
