// Gazette Archive: every Gazette in assets/data/gazette/ (built by tools/build-gazette.py), drawn with the
// Rules & Gazette Editor's preview (dialog-editor.js) as a window of its own. Banners and pictures come from the CDN cache
// the Gazette was shown with; without one, from the Files Archive's copy closest to its date.
(async () => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const base = `${GK.root}assets/data/gazette/`;
  let list;
  let shown = null;
  try {
    list = await fetch(base + "index.json").then((r) => r.json());
  } catch {
    $("gazette_info").textContent = "The Gazette list hasn't been built yet.";
    return;
  }
  const day = (d, options) => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { timeZone: "UTC", ...options });
  const nice = (d) => day(d, { day: "numeric", month: "long", year: "numeric" });
  const idOf = (g) => g.id || g.date; // two Gazettes can share a day: the beta server had its own, and some days had a second one
  const isBeta = (g) => /-beta$/.test(g.id || "");
  const headline = (g) => (g.title || "").replace(/^[A-Z][a-z]+ \d+[a-z]*\s*[:-]\s*/, "");
  const oldest = list[list.length - 1];
  $("gazette_info").textContent = `${list.length} Gazettes from ${oldest.date.slice(0, 4)} to ${list[0].date.slice(0, 4)}, drawn the way the game shows them.`;

  /* The list: years, newest first */
  const nav = $("gazette_nav");
  const panel = $("gz_list");
  const beta = (g) => (isBeta(g) ? ' <span class="gz-tag">beta</span>' : "");
  const years = new Map();
  for (const g of list) {
    const y = g.date.slice(0, 4);
    if (!years.has(y)) years.set(y, []);
    years.get(y).push(g);
  }
  nav.innerHTML = [...years].map(([y, gs]) => `<section data-year="${y}"><h2>${y} <small>(${gs.length})</small></h2><ul>${gs.map((g) =>
    `<li><a href="#${idOf(g)}" data-id="${idOf(g)}"><b>${day(g.date, { day: "numeric" })} ${day(g.date, { month: "short" }).slice(0, 3)}</b><span>${esc(headline(g) || "Gazette")}${beta(g)}</span></a></li>`).join("")}</ul></section>`).join("");
  $("gz_years").innerHTML = [...years.keys()].map((y) => `<button type="button" data-year="${y}">${y}</button>`).join("");
  const markCurrent = (reveal) => {
    for (const a of nav.querySelectorAll("a")) {
      const on = shown && a.dataset.id === idOf(shown);
      if (on) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
      if (!on || !reveal || !nav.clientHeight) continue;
      // Only the list moves, never the page
      const top = a.getBoundingClientRect().top - nav.getBoundingClientRect().top;
      if (top < 34 || top + a.offsetHeight > nav.clientHeight) nav.scrollTop += top - nav.clientHeight / 3;
    }
  };
  const markYear = () => {
    const sections = [...nav.querySelectorAll("section")];
    const at = sections.findLast((s) => s.offsetTop <= nav.scrollTop + 4) || sections[0];
    for (const b of $("gz_years").children) b.classList.toggle("is-on", b.dataset.year === at?.dataset.year);
  };
  nav.addEventListener("scroll", markYear, { passive: true });
  $("gz_years").addEventListener("click", (event) => {
    const year = event.target.dataset.year;
    if (year) nav.scrollTop = nav.querySelector(`section[data-year="${year}"]`).offsetTop;
  });

  /* Search: the dates, titles and everything the Gazettes say, typing mistakes allowed */
  const search = $("gz_search");
  const results = $("gz_results");
  const wordsOf = (text) => text.toLowerCase().match(/[a-z0-9']+/g) || [];
  const entries = list.map((g) => {
    const [y, m, d] = g.date.split("-");
    return { g, lines: [], words: new Map(), // word -> 3 in the title, 2 in the date, 1 in the text
      add(text, weight) {
        const short = (text.match(/\b(?:[A-Z]\.){2,}/g) || []).map((t) => t.replaceAll(".", "").toLowerCase()); // P.A.W. is also "paw"
        for (const w of [...wordsOf(text), ...short]) if ((this.words.get(w) || 0) < weight) this.words.set(w, weight);
      },
      dates: `${nice(g.date)} ${Number(d)} ${d} ${m} ${y} ${isBeta(g) ? "beta" : ""}` };
  });
  for (const e of entries) {
    e.add(headline(e.g), 3);
    e.add(e.dates, 2);
  }
  // The fewest typing mistakes (wrong, missing, extra or swapped letters) between what was typed and the start of a word
  const mistakes = (typed, word, most) => {
    let before = [], last = Array.from({ length: word.length + 1 }, (_, i) => i);
    for (let i = 1; i <= typed.length; i++) {
      const row = [i];
      for (let k = 1; k <= word.length; k++) {
        row[k] = Math.min(last[k] + 1, row[k - 1] + 1, last[k - 1] + (typed[i - 1] !== word[k - 1]));
        if (i > 1 && k > 1 && typed[i - 1] === word[k - 2] && typed[i - 2] === word[k - 1]) row[k] = Math.min(row[k], before[k - 2] + 1);
      }
      if (Math.min(...row) > most) return most + 1;
      [before, last] = [last, row];
    }
    return Math.min(...last);
  };
  // How well a word fits: 0 for not at all
  const fits = (typed, word) => {
    if (word === typed) return 10;
    if (/^\d+$/.test(typed)) return typed.length > 2 && word.startsWith(typed) ? 7 : 0;
    if (word.startsWith(typed)) return 8;
    if (typed.length > 2 && word.includes(typed)) return 6;
    const most = typed.length > 6 ? 2 : typed.length > 3 ? 1 : 0;
    if (!most || word.length < typed.length - most || word[0] !== typed[0] && typed.length < 5) return 0;
    const wrong = mistakes(typed, word, most);
    return wrong > most ? 0 : 5 - wrong * 1.5 - Math.min(1, Math.abs(word.length - typed.length) / 10);
  };
  const find = (typed) => {
    const terms = wordsOf(typed);
    if (!terms.length) return [];
    const found = [];
    for (const e of entries) {
      let score = 0;
      const hits = [];
      for (const t of terms) {
        let best = 0, hit = "";
        for (const [w, weight] of e.words) {
          const s = fits(t, w) * (weight === 1 ? 1 : weight === 2 ? 1.5 : 2);
          if (s > best) [best, hit] = [s, w];
        }
        if (!best) { score = 0; break; }
        score += best;
        hits.push(hit);
      }
      if (score) found.push({ e, score, hits });
    }
    // Words typed right push the guesses out of the way
    const top = Math.max(0, ...found.map((f) => f.score));
    return found.filter((f) => f.score >= top * 0.3).sort((a, b) => b.score - a.score || (a.e.g.date < b.e.g.date ? 1 : -1));
  };
  const mark = (text, hits) => text.split(/([A-Za-z0-9']+)/).map((part, i) => (i % 2 && hits.includes(part.toLowerCase()) ? `<mark>${esc(part)}</mark>` : esc(part))).join("");
  // The line with the most found words that the title doesn't show, cut around the first of them
  const snippet = (e, hits) => {
    const seen = wordsOf(`${headline(e.g)} ${nice(e.g.date)}`);
    const left = hits.filter((h) => !seen.includes(h));
    if (!left.length) return "";
    const count = (l) => { const ws = wordsOf(l); return left.filter((h) => ws.includes(h)).length; };
    const line = e.lines.reduce((best, l) => (count(l) > count(best) ? l : best), "");
    if (!line) return "";
    const first = Math.min(...left.map((h) => line.toLowerCase().search(new RegExp(`(?<![a-z0-9'])${h}(?![a-z0-9'])`))).filter((i) => i >= 0));
    const from = first > 45 ? line.lastIndexOf(" ", first - 30) + 1 : 0;
    const to = line.length > from + 110 ? line.lastIndexOf(" ", from + 110) : line.length;
    return `<small>${from ? "..." : ""}${mark(line.slice(from, to), hits)}${to < line.length ? "..." : ""}</small>`;
  };
  const closeResults = () => {
    results.hidden = true;
    search.setAttribute("aria-expanded", "false");
    search.removeAttribute("aria-activedescendant");
  };
  const select = (a) => {
    for (const other of results.querySelectorAll("a")) other.setAttribute("aria-selected", String(other === a));
    if (!a) return;
    search.setAttribute("aria-activedescendant", a.id);
  };
  const drawResults = () => {
    if (!wordsOf(search.value).length) return closeResults();
    const found = find(search.value);
    results.innerHTML = found.length
      ? found.map(({ e, hits }, i) => `<a href="#${idOf(e.g)}" role="option" id="gz_result_${i}" tabindex="-1" aria-selected="false"><b>${mark(nice(e.g.date), hits)}</b> ${mark(headline(e.g), hits)}${beta(e.g)}${snippet(e, hits)}</a>`).join("")
      : "<p>No Gazette has that. Try fewer words.</p>";
    results.hidden = false;
    results.scrollTop = 0;
    search.setAttribute("aria-expanded", "true");
    select(results.querySelector("a"));
  };
  let asked = null; // search.json, the Gazettes' text
  const loadTexts = () => asked ||= fetch(base + "search.json").then((r) => r.json()).then((texts) => {
    for (const e of entries) {
      e.lines = (texts[idOf(e.g)] || "").split("\n");
      e.add(texts[idOf(e.g)] || "", 1);
    }
    if (!results.hidden) drawResults();
  }).catch(() => { asked = null; });
  search.addEventListener("focus", () => { loadTexts(); drawResults(); });
  search.addEventListener("input", () => { loadTexts(); drawResults(); });
  search.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      if (results.hidden) search.value = "";
      return closeResults();
    }
    if (results.hidden) return;
    const all = [...results.querySelectorAll("a")];
    const at = all.findIndex((a) => a.getAttribute("aria-selected") === "true");
    if (event.key === "Enter") all[at]?.click();
    else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = all[(at + (event.key === "ArrowDown" ? 1 : -1) + all.length) % all.length];
      select(next);
      next?.scrollIntoView({ block: "nearest" });
    }
  });
  results.addEventListener("pointermove", (event) => { const a = event.target.closest("a"); if (a) select(a); });
  results.addEventListener("click", (event) => { if (event.target.closest("a")) { closeResults(); search.blur(); } });
  addEventListener("pointerdown", (event) => { if (!$("gz_find").contains(event.target)) closeResults(); });
  search.addEventListener("blur", (event) => { if (event.relatedTarget && !$("gz_find").contains(event.relatedTarget)) closeResults(); });

  // The list is as tall as the screen has room for
  const wide = matchMedia("(min-width: 901px)");
  const fit = () => {
    const view = document.querySelector(".gz-view").getBoundingClientRect();
    // At the end of a long Gazette the list gives way to the footer instead of sliding up
    const bottom = view.height > innerHeight ? Math.min(innerHeight - 12, view.bottom) : innerHeight - 12;
    panel.style.setProperty("--gz-h", `${Math.max(320, bottom - Math.max(12, view.top))}px`);
  };
  addEventListener("scroll", fit, { passive: true });
  addEventListener("resize", fit);

  // On small screens it opens over the page
  const openList = (on) => {
    panel.classList.toggle("is-open", on);
    document.body.style.overflow = on ? "hidden" : "";
    if (on) { markCurrent(true); markYear(); $("gz_close").focus(); } else if (!wide.matches) $("gz_open").focus({ preventScroll: true });
  };
  $("gz_open").addEventListener("click", () => openList(true));
  $("gz_close").addEventListener("click", () => openList(false));
  nav.addEventListener("click", (event) => { if (event.target.closest("a") && panel.classList.contains("is-open")) openList(false); });
  wide.addEventListener("change", () => { if (panel.classList.contains("is-open")) openList(false); });

  /* Going from one to the next */
  const go = (g) => { if (g) location.hash = idOf(g); };
  const step = (by) => go(list[list.indexOf(shown) + by]);
  $("gz_older").addEventListener("click", () => step(1));
  $("gz_newer").addEventListener("click", () => step(-1));
  $("gz_random").addEventListener("click", () => {
    const others = list.filter((g) => g !== shown);
    go(others[Math.floor(Math.random() * others.length)]);
  });
  const date = $("gz_date");
  date.min = oldest.date;
  date.max = list[0].date;
  date.addEventListener("change", () => {
    if (!date.value || !date.validity.valid) return; // a year still being typed
    const away = (g) => Math.abs(Date.parse(g.date) - Date.parse(date.value));
    const near = list.reduce((best, g) => (away(g) < away(best) ? g : best));
    if (near.date !== date.value) GK.toast(`No Gazette from ${nice(date.value)}. This is the closest one.`);
    if (near === shown) date.value = near.date; else go(near);
  });
  addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    if (event.key === "Escape" && panel.classList.contains("is-open")) return openList(false);
    if (event.target.closest?.("input, textarea, select")) return;
    if (event.key === "ArrowLeft") step(1);
    else if (event.key === "ArrowRight") step(-1);
    else if (event.key === "/") { event.preventDefault(); search.focus(); }
  });

  // Pictures: the cache the Gazette came with, else the copy in the Files Archive seen closest to its date
  const cdnReady = CDN.load();
  window.DialogImage = async (path) => {
    const g = shown;
    await cdnReady;
    const name = path.replace(/^\/+/, "");
    const own = CDN.caches.find((c) => c.id === g.cache);
    let bytes;
    // A picture the lists can't place: its file beside the Gazette, or the cache it's known to be in
    const fixed = g.images?.[name];
    if (fixed?.from && g === shown) addNote(`${name.split("/").pop()} from ${fixed.from}`);
    if (fixed?.file) {
      const image = new Image();
      image.src = base + fixed.file;
      await image.decode();
      const copy = document.createElement("canvas");
      copy.width = image.width;
      copy.height = image.height;
      copy.getContext("2d").drawImage(image, 0, 0);
      return copy;
    }
    if (fixed?.cache) bytes = await CDN.fetchBytes(fixed.cache, "cache", name);
    else if (own && !fixed?.near && CDN.version("cache", name, own.i)) bytes = await CDN.fetchBytes(own.id, "cache", name);
    else {
      await CDN.loadApps();
      // "near": the day to look for it, when the closest copy isn't the one the Gazette showed
      const near = CDN.nearest(name, Date.parse(`${fixed?.near || g.date}T12:00:00Z`));
      if (!near) throw new Error("not in the Files Archive");
      bytes = await near.bytes();
      if (g === shown && !fixed?.from) note(name, near);
    }
    const canvas = CDN.toCanvas(bytes);
    if (!canvas) throw new Error("not a texture");
    return canvas;
  };
  // Says which pictures are from another day
  const note = (name, near) => {
    const when = near.days ? `${Math.abs(near.days)} day${Math.abs(near.days) === 1 ? "" : "s"} ${near.days < 0 ? "earlier" : "later"}` : "same day";
    addNote(`${name.split("/").pop()} from ${near.label} (${when})`);
  };
  const addNote = (text) => {
    const line = $("gz_pictures");
    $("gz_pictures_label").hidden = false;
    if (!line.textContent.split(", ").includes(text)) line.textContent += `${line.textContent ? ", " : ""}${text}`;
  };

  const show = async () => {
    const id = location.hash.slice(1);
    const g = list.find((x) => idOf(x) === id) || list[0];
    if (!g || g === shown) return;
    const first = !shown;
    shown = g;
    markCurrent(true);
    date.value = g.date;
    $("gz_older").disabled = g === oldest;
    $("gz_newer").disabled = g === list[0];
    const response = await fetch(base + g.file).catch(() => null);
    if (g !== shown) return; // another one was picked meanwhile
    const card = $("gazette_card");
    if (!response?.ok) {
      card.innerHTML = '<p class="box gz-title">This Gazette could not be loaded. Check your connection and pick it again.</p>';
      shown = null;
      return;
    }
    const text = new TextDecoder("latin1").decode(await response.arrayBuffer());
    if (g !== shown) return;
    document.title = `${nice(g.date)} · Gazette Archive · GrowKit`;
    const about = [
      ["Source", esc(g.source || "Unknown")],
      g.credit && [g.ocr ? "Screenshots by" : "Found by", esc(g.credit)],
      g.ocr && ["Text", "Typed from pictures and checked by hand, so small differences are possible."],
      g.wiki && ["Thanks to", `${g.wiki.by.map((u) => `<a href="https://growtopia.fandom.com/wiki/Special:Contributions/${encodeURIComponent(u.replaceAll(" ", "_"))}" rel="noopener">${esc(u)}</a>`).join(", ")} for writing it down on the <a href="https://growtopia.fandom.com/wiki/Template:WPNews?oldid=${g.wiki.rev}" rel="noopener">Growtopia Wiki</a> (<a href="https://creativecommons.org/licenses/by-sa/3.0/" rel="noopener">CC BY-SA</a>)`],
      g.wiki?.pics && ["Pictures by", `${g.wiki.pics.map(esc).join(", ")}, who uploaded them to the Growtopia Wiki`],
      g.wiki && ["Wiki text", "Typed by the wiki's editors, so small differences from the game are possible."],
      g.day && ["Date", esc(g.day)],
      g.year && ["Year", esc(g.year)],
      g.cache && ["CDN cache", `<a href="cdn#${esc(g.cache)}">${esc(g.cache)}</a>`],
    ].filter(Boolean).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("");
    // The page keeps its height while the next one is drawn, so it doesn't jump
    const before = card.querySelector(".gz-canvas")?.offsetHeight || 0;
    card.innerHTML = `<header class="gz-title"><h2>${esc(nice(g.date))}${isBeta(g) ? ' <span class="gz-tag">beta server</span>' : ""}</h2>
      <p>${esc(headline(g))}${g.short ? ` <span class="gz-tag">${esc(g.short)}</span>` : ""}</p></header>
      <div class="gz-canvas"${before ? ` style="min-height:${before}px"` : ""}><canvas id="gz_canvas" width="1152" height="600" role="img" aria-label="The Gazette as the game draws it"></canvas></div>
      <div class="box gz-about">
        <dl>${about}<dt id="gz_pictures_label" hidden>Pictures</dt><dd id="gz_pictures"></dd></dl>
        <div class="actions"><button type="button" class="btn-sm" id="gz_link">Copy link</button><button type="button" class="btn-sm" id="gz_png">Save picture</button><button type="button" class="btn-sm" id="gz_download">Save news.txt</button><button type="button" class="btn-sm" id="gz_source" aria-expanded="false">Show source</button></div>
        <pre class="gazette-source" id="gz_text" hidden></pre>
      </div>`;
    const canvas = $("gz_canvas");
    $("gz_text").textContent = text;
    $("gz_source").addEventListener("click", () => {
      const pre = $("gz_text");
      pre.hidden = !pre.hidden;
      $("gz_source").textContent = pre.hidden ? "Show source" : "Hide source";
      $("gz_source").setAttribute("aria-expanded", String(!pre.hidden));
    });
    $("gz_download").addEventListener("click", () => GK.download(new Uint8Array([...text].map((c) => c.charCodeAt(0) & 255)), `news-${idOf(g)}.txt`));
    $("gz_png").addEventListener("click", () => canvas.toBlob(async (blob) => GK.download(new Uint8Array(await blob.arrayBuffer()), `gazette-${idOf(g)}.png`)));
    $("gz_link").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(`${location.href.split("#")[0]}#${idOf(g)}`);
        GK.toast("Link copied");
      } catch {
        GK.toast("Your browser blocked copying. The link is in the address bar.", "error");
      }
    });
    // Reading further down: the next one starts at its top
    if (!first && $("gz_layout").getBoundingClientRect().top < 0) scrollTo({ top: scrollY + $("gz_layout").getBoundingClientRect().top - 12 });
    await paint(text, canvas);
    if (g === shown) canvas.parentElement.style.minHeight = "";
  };
  // Whole, with nothing to scroll inside it; on phones from a narrower game screen, so the text stays readable
  const small = matchMedia("(max-width: 600px)");
  const paint = (text, canvas) => DialogPreview.draw(text, canvas, { full: true, screen: small.matches ? "900x960" : "1280x960" });
  small.addEventListener("change", () => { if ($("gz_canvas")) paint($("gz_text").textContent, $("gz_canvas")); });
  cdnReady.catch(() => {}); // the text shows without pictures
  addEventListener("hashchange", show);
  fit();
  markYear();
  show();
})();
