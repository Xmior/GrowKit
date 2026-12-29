// Growtopia Forums Archive: draws the forum home, a board's thread list and a thread from the archived data
// (tools/build-forums.py) in the forum's own vBulletin 4 markup, so the forum's own stylesheets (theme/) apply.
//   #                    forum home: categories and boards, as on the May 2020 front page
//   #f/<board>           a board's archived threads, newest first, 20 a page (#f/<board>/2 for page 2)
//   #vb4-<id>, #vb5-<id> a thread
//   #latest, #s/<words>  every archived thread, or the ones whose title has the words
//   #about               what this is and how it was made
(() => {
  const DATA = GK.url("assets/data/forums/");
  const view = document.getElementById("view");
  // two page shells: index.html (vBulletin 4 markup, three looks) and v5.html (vBulletin 5 markup and stylesheets)
  const V5 = !!document.getElementById("breadcrumbs");
  const crumbsEl = document.getElementById(V5 ? "breadcrumbs" : "crumbs");
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const num = (n) => Number(n).toLocaleString("en-US");
  let index = null;

  // vBulletin 4 (to 2020) and vBulletin 5 (2020 to 2026) looked different; each thread is shown in its own era's look
  // The forum's looks over the years. "auto" shows each page in the look it had on the day it was saved.
  // RTsoft's look stayed the same after the move to growtopiagame.com in 2016, so pages saved there ("classic") use it too.
  // Every look also has a dark mode (the "Dark mode" button), made for this archive. vBulletin 5's and Ubisoft's are "Night"
  // (theme5/dark/night.css, theme/dark.css), on Growtopia's Night weather; RTsoft's is theme-classic/dark.css.
  const THEMES = {
    rtsoft: { icon: "favicon/rtsoft.ico", name: "RTsoft Forums (2012–2018)", css: "classic", dir: "theme-classic/images/", status: "statusicon/", logo: "theme-classic/images/misc/vbulletin4_logo_rtsoft.png", title: "Growtopia Forums" },
    grow: { icon: "favicon/grow.ico", name: "Ubisoft (2018–2020)", css: "grow", dir: "theme/images/", status: "grow/statusicon/", logo: "theme/images/grow/bg/grow_logo.png", title: "Growtopia Forums" },
    vb5: { icon: "favicon/vb5.png", name: "Growtopia Forums (2020–2026)", css: "vb5", dir: "theme/images/", status: "grow/statusicon/", logo: "", title: "Growtopia Forums" },
  };
  const SAVED_AS = { classic: "rtsoft" };
  // the old "Dark theme" choice is now the vBulletin 5 look with dark mode on
  if (localStorage.getItem("forumTheme") === "dark") { localStorage.setItem("forumTheme", "vb5"); localStorage.setItem("forumDark", "1"); }
  const picked = () => localStorage.getItem("forumTheme") || "auto";
  const isDark = () => localStorage.getItem("forumDark") === "1";
  const applyDark = () => {
    const dark = isDark();
    document.querySelectorAll("link.thd").forEach((l) => (l.disabled = !(dark && l.classList.contains("thd-" + theme.css))));
    document.body.classList.toggle("forum-dark", dark);
    document.querySelectorAll(".dark_toggle").forEach((b) => { b.textContent = dark ? "Light mode" : "Dark mode"; b.setAttribute("aria-pressed", dark); });
  };
  let theme = THEMES.grow;
  const img = (path) => theme.dir + path;          // a theme image, e.g. img("misc/navbit-home.png")
  const statusImg = (name) => theme.dir + theme.status + name;
  // Ubisoft's look (2018-2020) gave each board its own icon: its home page swapped them in by board number.
  // Boards missing here have no saved icon yet and keep the plain one.
  const BOARD_ICONS = { 45: "guidebook", 46: "buy_selling", 49: "collab", 35: "world_case", 50: "bugs", 51: "banned",
    33: "everything_else", 42: "beta_server", 41: "korea", 4: "tavern" };
  const boardIcon = (id, hasThreads) => statusImg(theme.css !== "grow" ? `forum_${hasThreads ? "new" : "old"}-48.png` :
    BOARD_ICONS[id] ? `${BOARD_ICONS[id]}.png` : "forum_old-48.png");
  // which look a saved page had: the archive records it per page (t.theme); older data falls back to its vBulletin version
  // saved: the look the page had (null for pages the archive made, like the home page). Returns false when the other
  // shell has to show it; the page then moves there.
  const setStyle = (saved) => {
    saved = SAVED_AS[saved] || saved;
    const choice = THEMES[picked()] ? picked() : "auto";
    const key = choice !== "auto" ? choice : THEMES[saved] ? saved : V5 ? "vb5" : (theme.css !== "vb5" ? Object.keys(THEMES).find((k) => THEMES[k] === theme) : "grow");
    if ((THEMES[key].css === "vb5") !== V5) {
      location.replace((V5 ? "./" : "v5") + location.hash);
      return false;
    }
    theme = THEMES[key];
    document.body.classList.toggle("vb5", theme.css === "vb5");
    document.querySelectorAll("link.th").forEach((l) => (l.disabled = !l.classList.contains("th-" + theme.css)));
    applyDark();
    const icon = document.getElementById("favicon");  // each era's own favicon
    if (icon && icon.getAttribute("href") !== theme.icon) icon.href = theme.icon;
    const logo = document.getElementById("forum_logo");
    if (logo && theme.logo) logo.src = theme.logo;
    document.querySelectorAll(".theme_select").forEach((s) => (s.value = choice));
    return true;
  };
  document.querySelectorAll(".theme_select").forEach((sel) => {
    sel.innerHTML = `<option value="auto">As it was when saved</option>` +
      Object.entries(THEMES).map(([k, t]) => `<option value="${k}">${t.name}</option>`).join("");
    sel.value = THEMES[picked()] ? picked() : "auto";
    sel.addEventListener("change", () => { localStorage.setItem("forumTheme", sel.value); route(); });
  });
  document.querySelectorAll(".dark_toggle").forEach((b) => b.addEventListener("click", () => {
    localStorage.setItem("forumDark", isDark() ? "0" : "1");
    applyDark();
  }));
  view.addEventListener("error", (e) => {
    const img = e.target;
    if (img.tagName !== "IMG" || !img.closest(".postcontent, .signature")) return;
    const note = document.createElement("span");
    note.className = "archive_missing_img";
    note.textContent = "[image not saved]";
    note.title = img.alt || img.src;
    img.replaceWith(note);
  }, true);
  view.addEventListener("click", (e) => {
    const b = e.target.closest(".spoiler_button");
    if (!b) return;
    const box = b.closest(".pre-spoiler")?.nextElementSibling?.firstElementChild;
    if (!box) return;
    box.classList.toggle("open");
    b.textContent = box.classList.contains("open") ? "Hide spoiler" : "Click to show spoiler";
  });

  // "07-25-2002, 06:26 PM" -> sortable number
  const when = (d) => {
    const m = /(\d\d)-(\d\d)-(\d{4}),?\s*(\d\d):(\d\d)\s*(AM|PM)/.exec(d || "");
    if (!m) return 0;
    const h = (+m[4] % 12) + (m[6] === "PM" ? 12 : 0);
    return Date.UTC(+m[3], +m[1] - 1, +m[2], h, +m[5]);
  };
  const captured = (ts) => ts ? `${ts.slice(0, 4)}-${ts.slice(4, 6)}-${ts.slice(6, 8)}` : "";
  const boardOf = (t) => t[2].split(" › ").pop();
  const boardLink = (name) => `#f/${encodeURIComponent(name)}`;

  const crumbs = (items) => {
    if (V5) {
      crumbsEl.innerHTML = `<li class="crumb"><a class="crumb-link h-flex-valign-center" href="#"><span class="b-icon b-icon__home" title="Home"></span></a></li>` +
        items.map((c, i) => `<li class="crumb"><span class="b-icon b-icon__chevron-right--gray separator"></span>` +
          (i === items.length - 1 && !c[1] ? `<span>${esc(c[0])}</span>` : `<a class="crumb-link" href="${c[1] || "#"}">${esc(c[0])}</a>`) + `</li>`).join("");
      return;
    }
    crumbsEl.innerHTML = `<li class="navbithome"><a href="#"><img src="${img("misc/navbit-home.png")}" alt="Home" /></a></li>` +
      items.map((c, i) => i === items.length - 1
        ? `<li class="navbit lastnavbit"><span>${esc(c[0])}</span></li>`
        : `<li class="navbit"><a href="${c[1]}">${esc(c[0])}</a></li>`).join("");
  };

  const boardCount = () => {
    const n = {};
    for (const t of index.threads) n[boardOf(t)] = (n[boardOf(t)] || 0) + 1;
    return n;
  };

  function home() {
    if (V5) return home5();
    crumbs([["Forum"]]);
    const have = boardCount();
    const known = new Set(index.categories.flatMap((c) => c[3].map((b) => b[1])));
    // boards that were gone by 2020 but have archived threads go at the end
    // the Growtopia section of rtsoft.com/forums (2012-2016), with the boards it later renamed or removed
    const rts = index.rtsoft?.boards || [];
    const month = (ts) => new Date(Date.UTC(+ts.slice(0, 4), +ts.slice(4, 6) - 1)).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
    const rtsCat = rts.length ? [-2, "RTsoft Forums: Growtopia (2012–2016)",
      "The Growtopia section of rtsoft.com/forums, before the forum moved to growtopiagame.com, as its saved pages show it. Counts are the highest they reached there.",
      rts.map((b) => [b[0], b[1], `${b[2]}${b[2] ? "<br />" : ""}<span class="archive_note_inline">Seen ${month(b[5])} – ${month(b[6])}${
        b[6] < index.rtsoft.last ? " (then removed or merged)" : ""}${b[7].length ? `; also called ${b[7].map(esc).join(", ")}` : ""}</span>`, b[3], b[4]])] : null;
    rts.forEach((b) => [b[1], ...b[7]].forEach((n) => known.add(n)));
    const extra = Object.keys(have).filter((b) => !known.has(b)).sort();
    const cats = [...index.categories];
    if (rtsCat) theme.css === "classic" ? cats.unshift(rtsCat) : cats.push(rtsCat);
    if (extra.length) cats.push([-1, "Other boards", "Boards not on the forum home page in May 2020: older ones that had closed, and ones opened later.", extra.map((b) => [0, b, "", 0, 0])]);
    const board = (b) => {
      const n = have[b[1]] || 0;
      return `<li class="forumbit_post ${n ? "new" : "old"} L2"><div class="forumrow table">
        <div class="foruminfo td"><img src="${boardIcon(b[0], n)}" class="forumicon" alt="" />
          <div class="forumdata"><div class="datacontainer"><div class="titleline">
            <h2 class="forumtitle"><a href="${boardLink(b[1])}">${esc(b[1])}</a></h2></div>
            <p class="forumdescription">${b[2] || ""}</p></div></div></div>
        <ul class="forumstats td"><li>Threads: ${b[3] ? num(b[3]) : "–"}</li><li>Posts: ${b[4] ? num(b[4]) : "–"}</li></ul>
        <div class="forumlastpost td"><p class="lastpostdate"><strong>${num(n)}</strong> archived</p></div>
      </div></li>`;
    };
    view.innerHTML = `<div id="pagetitle"><h1>${theme.title}</h1>
      <p id="welcomemessage" class="description">Welcome to the Growtopia Forums archive: ${num(index.threads.length)} threads saved by the Wayback Machine.
      Thread and post counts are the forum's own, from its home page in May 2020.</p></div>
      <ol id="forums" class="floatcontainer">` +
      cats.map((c) => `<li class="forumbit_nopost new L1"><div class="forumhead foruminfo L1 collapse"><h2>
          <span class="forumtitle">${c[1] ? esc(c[1]) : "&nbsp;"}</span>
          <span class="forumthreadpost">Threads / Posts&nbsp;</span><span class="forumlastpost">Archive</span></h2>
          ${c[2] ? `<div class="forumrowdata"><p class="subforumdescription">${c[2]}</p></div>` : ""}</div>
          <ol class="childforum">${c[3].map(board).join("")}</ol></li>`).join("") + `</ol>`;
  }

  const QUEUED = "Not downloaded yet: saved by the Wayback Machine on";
  const QUEUED_URL = (q) => `https://web.archive.org/web/${q[7]}/${q[10]}`;

  function threadbit(t, withSnippet) {
    const [key, title, , author, date, posts, pages, ts] = t;
    return `<li class="threadbit"><div class="rating0 nonsticky">
      <div class="threadinfo"><a class="threadstatus"></a><div class="inner">
        <h3 class="threadtitle"><a class="title" href="#${key}">${esc(title) || "(untitled)"}</a></h3>
        <div class="threadmeta"><div class="author"><span class="label">${t[9] ? `${QUEUED} ${captured(ts).replace(/^saved /i, "")}` : `Started by&nbsp;${who(author, t[8], "username understate")},&nbsp;${esc(date)}`}</span>
        ${pages > 1 ? `<dl class="pagination"><dt class="label">${pages} Pages</dt></dl>` : ""}
        </div>${withSnippet ? `<div class="archive_snippet" data-snippet="${esc(key)}"></div>` : ""}</div></div></div>
      <ul class="threadstats td alt"><li>Posts: ${t[9] ? "–" : posts}</li><li>${captured(ts)}</li></ul>
      <dl class="threadlastpost td"><dd>${esc(boardOf(t))}</dd></dl>
    </div></li>`;
  }

  function pagenav(base, page, total) {
    if (total <= 1) return "";
    const pages = [...new Set([1, page - 2, page - 1, page, page + 1, page + 2, total])].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
    return `<div class="threadpagenav"><div class="pagination"><span><a>Page ${page} of ${total}</a></span>` +
      (page > 1 ? `<span class="prev_next"><a href="${base}/${page - 1}">&lt;</a></span>` : "") +
      pages.map((p) => p === page ? `<span class="selected"><a>${p}</a></span>` : `<span><a href="${base}/${p}">${p}</a></span>`).join("") +
      (page < total ? `<span class="prev_next"><a href="${base}/${page + 1}">&gt;</a></span>` : "") + `</div></div>`;
  }

  function list(title, threads, base, page, crumbItems, description, withSnippets) {
    if (V5) return list5(title, threads, base, page, crumbItems, description, withSnippets);
    crumbs(crumbItems);
    const total = Math.max(1, Math.ceil(threads.length / 20));
    page = Math.min(Math.max(1, page || 1), total);
    view.innerHTML = `<div id="pagetitle" class="pagetitle"><h1>Forum: <span class="forumtitle">${esc(title)}</span></h1>
        ${description ? `<p class="description">${description}</p>` : ""}</div>
      <div id="above_threadlist" class="above_threadlist">${pagenav(base, page, total)}</div>
      <div id="threadlist" class="threadlist"><div>
        <div class="threadlisthead table"><div><span class="threadinfo"><span class="threadtitle">Title / Thread Starter</span></span>
          <span class="threadstats td">Posts / Saved</span><span class="threadlastpost td">Board</span></div></div>
        <ol id="threads" class="threads">${threads.slice((page - 1) * 20, page * 20).map((t) => threadbit(t, withSnippets)).join("") ||
          `<li class="threadbit"><div class="nonsticky"><div class="threadinfo"><div class="inner">No archived threads.</div></div></div></li>`}</ol>
      </div></div>
      <div id="below_threadlist" class="below_threadlist">${pagenav(base, page, total)}</div>`;
  }

  function board(name, page) {
    const threads = index.threads.filter((t) => boardOf(t) === name).sort((a, b) => when(b[4]) - when(a[4]));
    const b = index.categories.flatMap((c) => c[3].map((x) => [c[1], x])).find(([, x]) => x[1] === name);
    const cat = b?.[0] || (threads[0]?.[2].split(" › ").slice(0, -1).join(" › ") ?? "");
    list(name, threads, boardLink(name), page, [["Forum", "#"], ...(cat ? [[cat, "#"]] : []), [name]], b?.[1][2]);
  }

  // ---- search: every thread's title, posts and the names of who posted, forgiving typos --------------------------------
  // The index (tools/build-forums.py, search/) lists each word with the threads using it, split over files by a hash of the
  // word, so a search loads the word list once and then only the files of the words it needs.
  const SEARCH = { meta: null, shards: {} };
  const norm = (s) => String(s).toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "");
  const tokens = (s) => norm(s).match(/[\p{L}\p{N}]{2,24}/gu) || [];
  const fnv = (w) => {
    let h = 0x811c9dc5;
    for (const c of w) h = Math.imul(h ^ c.codePointAt(0), 0x01000193) >>> 0;
    return h;
  };
  // edit distance (with swapped letters counting once), or max + 1 once it is clearly more than max
  function distance(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev2 = null, prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      let best = i;
      for (let j = 1; j <= b.length; j++) {
        let d = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, prev2[j - 2] + 1);
        cur.push(d);
        best = Math.min(best, d);
      }
      if (best > max) return max + 1;
      prev2 = prev;
      prev = cur;
    }
    return prev[b.length];
  }
  // the index's words close to one searched word: [word, how close (1 exact ... 0.4)]
  const seen = new Map();
  function variants(q, last) {
    const k = q + (last ? "*" : "");
    if (!seen.has(k)) seen.set(k, closeWords(q, last));
    return seen.get(k);
  }
  function closeWords(q, last) {
    const { words, df } = SEARCH.meta;
    const max = q.length <= 3 ? 0 : q.length <= 6 ? 1 : 2;
    const found = new Map();
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      let s = 0;
      if (w === q) s = 1;
      else if (last && q.length >= 3 && w.startsWith(q)) s = 0.75;  // still typing
      else if (max) {
        const d = distance(q, w, max);
        if (d <= max) s = 1 - 0.3 * d;
      }
      if (s) found.set(w, [s, df[i]]);
    }
    return [...found].sort((a, b) => b[1][0] - a[1][0] || b[1][1] - a[1][1]).slice(0, 24).map(([w, [s]]) => [w, s]);
  }
  async function postings(w) {
    const n = fnv(w) % SEARCH.meta.shards;
    SEARCH.shards[n] ||= fetch(`${DATA}search/${n}.json`).then((r) => r.json());
    return ((await SEARCH.shards[n])[w] || "").split(" ").filter(Boolean).map((x) => x.split(",").map(Number));
  }
  // threads for the words, best first: every word must match (any close variant) unless none does
  async function find(query) {
    SEARCH.meta ||= await fetch(`${DATA}search/words.json`).then((r) => r.json());
    const stop = new Set(SEARCH.meta.stop);
    const terms = [...new Set(tokens(query))].filter((w) => !stop.has(w));
    const N = SEARCH.meta.threads;
    const per = await Promise.all(terms.map(async (q, i) => {
      const score = new Map();
      for (const [w, closeness] of variants(q, i === terms.length - 1)) {
        const list = await postings(w);
        const idf = Math.log(1 + N / Math.max(1, list.length));
        for (const [t, c] of list) score.set(t, Math.max(score.get(t) || 0, closeness * idf * (1 + Math.log(c))));
      }
      return score;
    }));
    const total = new Map(), hits = new Map();
    per.forEach((score) => score.forEach((v, t) => { total.set(t, (total.get(t) || 0) + v); hits.set(t, (hits.get(t) || 0) + 1); }));
    // a thread whose title has the words is what is looked for more often than one that only mentions them a lot
    const near = new Set((await Promise.all(terms.map((q, i) => variants(q, i === terms.length - 1)))).flat().map(([w]) => w));
    total.forEach((v, t) => {
      const inTitle = tokens(index.threads[t]?.[1] || "").filter((w) => near.has(w)).length;
      if (inTitle) total.set(t, v * (1 + inTitle));
    });
    let ids = [...total.keys()].filter((t) => hits.get(t) === terms.length);
    const all = ids.length > 0;
    if (!all) ids = [...total.keys()];
    ids.sort((a, b) => hits.get(b) - hits.get(a) || total.get(b) - total.get(a));
    return { threads: ids.map((t) => index.threads[t]).filter(Boolean), all, terms, near };
  }
  // a line of the post that matched, with the matching words marked
  async function snippets(found) {
    const marked = (txt) => {
      const parts = txt.split(/([\p{L}\p{N}]+)/u);
      return parts.map((p) => found.near.has(norm(p)) ? `<mark>${esc(p)}</mark>` : esc(p)).join("");
    };
    for (const el of view.querySelectorAll("[data-snippet]")) {
      const r = await fetch(`${DATA}t/${el.dataset.snippet}.json`).catch(() => null);
      if (!r?.ok) continue;
      const t = await r.json();
      for (const p of t.posts) {
        const txt = new DOMParser().parseFromString(p[7], "text/html").body.textContent.replace(/\s+/g, " ").trim();
        const ws = txt.split(/([\p{L}\p{N}]+)/u);
        let at = -1, pos = 0;
        for (const w of ws) { if (found.near.has(norm(w))) { at = pos; break; } pos += w.length; }
        if (at < 0) continue;
        const from = Math.max(0, at - 70);
        el.innerHTML = `<b>${esc(p[2])}</b>: ${from ? "…" : ""}${marked(txt.slice(from, at + 160))}${at + 160 < txt.length ? "…" : ""}`;
        break;
      }
    }
  }
  // members whose name matches the search: exact, starting with it, containing it, or a close spelling
  function findMembers(words) {
    const q = norm(words).replace(/^@/, "").replace(/\s+/g, " ").trim();
    if (q.length < 2) return [];
    const flat = q.replace(/[^\p{L}\p{N}]/gu, "");
    const out = [];
    for (const m of index.names || []) {
      const n = norm(m[1]), f = n.replace(/[^\p{L}\p{N}]/gu, "");
      const score = n === q || f === flat ? 0 : f.startsWith(flat) ? 1 : f.includes(flat) && flat.length >= 3 ? 2
        : flat.length >= 4 && distance(flat, f, flat.length > 7 ? 2 : 1) <= (flat.length > 7 ? 2 : 1) ? 3 : -1;
      if (score >= 0) out.push([score, m]);
    }
    return out.sort((a, b) => a[0] - b[0] || (parseInt(String(b[1][2]).replace(/,/g, "")) || 0) - (parseInt(String(a[1][2]).replace(/,/g, "")) || 0)).map((x) => x[1]);
  }
  async function members(words) {
    const found = findMembers(words);
    if (!found.length) return;
    const shown = found.slice(0, 12);
    const box = document.createElement("div");
    box.className = "archive_members";
    box.innerHTML = `<h3>Members (${num(found.length)})</h3><div class="archive_member_list">${shown.map((m) => `<a class="archive_member" href="#u/${m[0]}">
        <span class="archive_member_av" data-uid="${m[0]}"></span><span><b>${esc(m[1])}</b><br /><small>${m[2] ? `${esc(m[2])} posts` : ""}${
        m[3] > 1 ? `${m[2] ? " · " : ""}${m[3]} avatars` : ""}</small></span></a>`).join("")}</div>
      ${found.length > shown.length ? `<p class="archive_note">${num(found.length - shown.length)} more: type more of the name.</p>` : ""}`;
    const at = view.querySelector("#pagetitle, .widget-header, h1")?.closest("#pagetitle") || view.firstElementChild;
    at ? at.after(box) : view.prepend(box);
    for (const el of box.querySelectorAll(".archive_member_av")) {  // their newest avatar, from their member page
      fetch(`${DATA}u/${el.dataset.uid}.json`).then((r) => r.json()).then((u) => {
        const src = u.avatar || u.avatars?.at(-1)?.[1];
        if (src) el.innerHTML = `<img src="${esc(src)}" alt="" loading="lazy" onerror="this.remove()" />`;
      }).catch(() => {});
    }
  }

  async function search(words, page) {
    document.querySelectorAll(".archive_search_input").forEach((i) => (i.value = words));
    if (!tokens(words).length) {
      const threads = [...index.threads].sort((a, b) => when(b[4]) - when(a[4]));
      return list("Every archived thread", threads, "#latest", page, [["Forum", "#"], ["Archived Threads"]], `${num(threads.length)} threads`);
    }
    view.innerHTML = `<p class="archive_loading">Searching…</p>`;
    const found = await find(words);
    const desc = found.threads.length
      ? `${num(found.threads.length)} threads${found.all ? "" : " with some of the words"}. Titles, posts and the names of who posted are searched; close spellings count too.`
      : "Nothing matched. Try fewer or other words.";
    list(`Search: ${words}`, found.threads, `#s/${encodeURIComponent(words)}`, page, [["Forum", "#"], ["Search"]], desc, true);
    if ((page || 1) === 1) members(words);
    snippets(found);
  }

  // a member's name: a link to their archived profile when they have one (index.members lists them)
  const who = (name, uid, cls = "username") => uid && index.members?.includes(uid)
    ? `<a class="${cls}" href="#u/${uid}">${esc(name)}</a>` : `<span class="${cls}">${esc(name)}</span>`;
  const avatarImg = (src, name, cls = "") => src
    ? `<img src="${esc(src)}" alt="${esc(name)}'s Avatar" title="${esc(name)}'s Avatar" class="${cls}" loading="lazy" onerror="this.closest('a,span')?.remove?.()" />` : "";

  // forum icons inside posts (quotes, smilies) point at theme/images/; another style has its own copy of them
  const ownIcons = (h) => theme.dir === "theme/images/" ? h : h.replaceAll('src="theme/images/', `src="${theme.dir}`);
  function postbit(p, t) {
    const [id, number, author, utitle, join, count, date, html, sig, uid, avatar, online, ptitle] = p;
    const status = online ? "online" : "offline";
    const avatarHtml = avatar ? `<span class="postuseravatar">${avatarImg(avatar, author)}</span>` : "";
    return `<li class="postbitlegacy postbitim postcontainer old" id="post_${id}">
      <div class="posthead"><span class="postdate old"><span class="date">${esc(date)}</span></span>
        <span class="nodecontrols"><a href="#${t.key}/${id}" class="postcounter">${number ? `#${number}` : "post"}</a></span></div>
      <div class="postdetails">
        <div class="userinfo"><div class="username_container">${who(author, uid, `username ${status}`)}
          ${theme.css === "vb5" ? "" : `<img class="inlineimg onlinestatus" src="${statusImg(`user-${status}.png`)}" alt="${esc(author)} is ${status}" />`}</div>
          <span class="usertitle">${esc(utitle)}</span>
          ${avatarHtml}
          ${join || count ? `<hr /><dl class="userinfo_extra">${join ? `<dt>Join Date</dt> <dd>${esc(join)}</dd>` : ""}${count ? `<dt>Posts</dt> <dd>${esc(count)}</dd>` : ""}</dl>` : ""}
        </div>
        <div class="postbody"><div class="postrow">${theme.css === "vb5" && number === 1 ? `<h2 class="vb5_post_title">${esc(t.title)}</h2>` : ""}
          ${ptitle && theme.css !== "vb5" ? `<h2 class="title icon">${ptitle}</h2>` : ""}<div class="content"><div id="post_message_${id}">
          <blockquote class="postcontent restore">${ownIcons(html)}</blockquote></div></div>
          ${sig ? `<div class="after_content"><blockquote class="signature restore">${ownIcons(sig)}</blockquote></div>` : ""}
          <div class="cleardiv"></div></div></div>
      </div><hr /></li>`;
  }

  // every avatar the member had, oldest first, dated by when they uploaded it (the forum put that time in the address)
  const day = (unix) => new Date(unix * 1000).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
  const avatarHistory = (m, head) => !m.avatars?.length ? "" : `${head(`Avatar history (${m.avatars.length})`)}
    <div class="archive_avatars">${[...m.avatars].reverse().map(([d, src, first], i) => `<figure class="archive_avatar${i === 0 ? " current" : ""}">
      <a href="https://web.archive.org/web/${first}/${src.replace(/^https:\/\/web\.archive\.org\/web\/\d+im_\//, "")}" target="_blank" rel="noopener">
        <img src="${esc(src)}" alt="" loading="lazy" onerror="this.closest('figure').classList.add('lost')" /></a>
      <figcaption>${day(d)}${i === 0 ? "<br /><b>newest</b>" : ""}</figcaption></figure>`).join("")}</div>
    <p class="archive_note">Dates are when the avatar was uploaded. Pictures load from the Wayback Machine; ones it did not keep are greyed out.</p>`;
  const basicNote = (m) => m.basic ? `<p class="archive_note">This member's profile page was not saved: name, title, join date, post count and
    signature come from their newest archived post (${captured(m.ts)}).</p>` : "";

  async function profile(uid) {
    view.innerHTML = `<p class="archive_loading">Loading…</p>`;
    const r = await fetch(`${DATA}u/${uid}.json`);
    if (!r.ok) { view.innerHTML = `<p class="archive_loading">This member's profile was not saved.</p>`; return; }
    const m = await r.json();
    if (!setStyle(m.theme || m.style)) return;
    if (V5) return profile5(m);
    crumbs([["Forum", "#"], ["Member List"], [m.name]]);
    document.title = `View Profile: ${m.name} – Growtopia Forums Archive`;
    const threads = index.threads.filter((t) => t[8] === m.id).sort((a, b) => when(b[4]) - when(a[4]));
    const status = m.online ? "online" : "offline";
    view.innerHTML = `<div class="member_content userprof fullwidth" id="member_content">
      <div class="profile_widgets member_summary sidebarleft" id="sidebar_container">
        <div class="block mainblock"><h1 class="blocksubhead prof_blocksubhead"><span id="userinfo">
          <span class="member_username">${esc(m.name)}</span>
          <span class="member_status"><img class="inlineimg onlinestatus" src="${statusImg(`user-${status}.png`)}" alt="${esc(m.name)} is ${status}" /></span><br />
          <span class="usertitle">${esc(m.title)}</span></span></h1></div>
        <div class="subsection block"><div class="mini_stats blockbody"><div class="userinfo">
          <h5 class="blocksubhead smaller">Mini Statistics</h5><div class="blockrow member_blockrow">
          ${m.stats.map(([k, v]) => `<dl class="stats"><dt>${esc(k)}</dt><dd>${esc(v)}</dd></dl>`).join("")}
          ${m.avatar ? `<dl class="stats"><dt>Avatar</dt><dd class="avatar">${avatarImg(m.avatar, m.name)}</dd></dl>` : ""}
        </div></div></div></div>
      </div>
      <div class="member_tabs contentright" id="userprof_content_container"><div class="profile_content userprof">
        <div class="blocksubhead subsectionhead"><span class="subsectiontitle">About ${esc(m.name)}</span></div>
        <div class="subsection"><div class="blockbody">
          ${basicNote(m)}${m.about.map(([h, rows]) => `<h5 class="subblocksubhead">${esc(h)}</h5><dl>${rows.map(([k, v]) => `<dt>${esc(k)}:</dt><dd>${v}</dd>`).join("")}</dl>`).join("") ||
            (m.basic ? "" : `<p class="archive_note">Nothing else was saved, or only details this archive leaves out (where they live, age, contact details).</p>`)}
          ${avatarHistory(m, (h) => `<h5 class="subblocksubhead">${h}</h5>`)}
          ${m.signature ? `<h5 class="subblocksubhead">Signature</h5><blockquote class="signature restore">${m.signature}</blockquote>` : ""}
        </div></div>
        <div class="blocksubhead subsectionhead"><span class="subsectiontitle">Archived threads started by ${esc(m.name)}</span></div>
        <div class="subsection"><div class="blockbody"><ul class="archive_threadlist">${threads.map((t) => `<li><a href="#${t[0]}">${esc(t[1]) || "(untitled)"}</a> <span class="shade">${esc(boardOf(t))}, ${esc(t[4])}</span></li>`).join("") || "<li>None archived.</li>"}</ul></div></div>
        <p class="archive_source">Profile saved by the Wayback Machine on ${captured(m.ts)}.</p>
      </div></div></div>`;
  }

  async function thread(key, postId) {
    view.innerHTML = `<p class="archive_loading">Loading…</p>`;
    const r = await fetch(`${DATA}t/${key}.json`);
    if (!r.ok) {
      const q = index.threads.find((x) => x[0] === key && x[9]);
      const url = q && QUEUED_URL(q);
      view.innerHTML = q ? `<div class="archive_loading"><h2>${esc(q[1])}</h2><p>The Wayback Machine saved this thread on ${captured(q[7]).replace(/^saved /i, "")},
        but this archive has not downloaded it yet: it is in the queue and will appear here once it is fetched.</p>
        <p><a href="${url}" target="_blank" rel="noopener">Open the saved copy at the Wayback Machine</a></p></div>`
        : `<p class="archive_loading">This thread is not in the archive.</p>`;
      return;
    }
    const t = await r.json();
    if (!setStyle(t.theme || t.style)) return;
    if (V5) return thread5(t, postId);
    const path = t.crumbs.filter((c) => !["Forum", "Forums", "Home"].includes(c));
    crumbs([["Forum", "#"], ...path.map((c, i) => [c, i === path.length - 1 ? boardLink(c) : "#"]), [t.title]]);
    view.innerHTML = archivedBy(t) + `
      <div id="pagetitle" class="pagetitle"><h1>${theme.css === "vb5" ? "" : "Thread: "}<span class="threadtitle"><a href="#${key}">${esc(t.title)}</a></span></h1></div>
      ${source(t).slice(archivedBy(t).length)}
      <div id="above_postlist" class="above_postlist archive_flow"><div id="pagination_top" class="pagination_top">
        <div class="postpagestats">${t.pages > 1 ? `${t.saved_pages?.length > 1 ? `${t.saved_pages.length} pages` : `Page ${t.saved_pages?.[0] || t.page || 1}`} of ${t.pages} saved` : `Results 1 to ${t.posts.length} of ${t.posts.length}`}</div></div></div>
      <div id="postlist" class="postlist restrain"><ol id="posts" class="posts">${t.posts.map((p) => postbit(p, t)).join("")}</ol></div>`;
    document.title = `${t.title} – Growtopia Forums Archive`;
    if (postId) document.getElementById(`post_${postId}`)?.scrollIntoView();
  }

  // where a thread's posts came from: "Archived by:" names whoever archived them, then the saved page and how much of it is here
  const pagesNote = (t) => t.saved_pages?.length > 1
    ? `pages ${t.saved_pages.join(", ")}${t.pages > Math.max(...t.saved_pages) ? "" : ` of ${t.pages}`} are in the archive`
    : t.pages > 1 ? `only page ${t.saved_pages?.[0] || t.page || 1} of ${t.pages} is in the archive` : "";
  const archivedBy = () => "";  // threads merged from several saved copies carry no separate credit
  const source = (t, tag = "div") => {
    const wb = `https://web.archive.org/web/${t.ts}/${t.url}`;
    const note = pagesNote(t);
    return archivedBy(t) + `<${tag} class="archive_source">${t.archived_by ? "From Wayback Machine copies saved up to" : "Saved by the Wayback Machine on"} ${captured(t.ts)} ·
        <a href="${esc(wb)}" target="_blank" rel="noopener">see the saved page</a>${note ? ` · ${note}` : ""}</${tag}>`;
  };

  function about() {
    crumbs([["Forum", "#"], ["About this archive"]]);
    view.innerHTML = (V5 ? widgetTitle("About this archive") + `<div class="b-module canvas-widget default-widget"><div class="widget-content archive_about">`
      : `<div id="pagetitle" class="pagetitle"><h1>About this archive</h1></div><div class="archive_about blockbody">`) + `
      <p>The Growtopia forums ran at <b>growtopiagame.com/forums</b> on vBulletin. The forum began as Robinson Technologies' own board
        (its oldest threads are from 2002, about Dink Smallwood and other RTsoft games) and became Growtopia's in 2012.
        It ran vBulletin 4 until about 2020, then vBulletin 5, and closed in 2026; every address now shows the same closing notice.</p>
      <p>Everything here comes from the <a href="https://web.archive.org/" target="_blank" rel="noopener">Wayback Machine</a>.
        For each thread it saved, this archive takes the newest saved copy of its first page, keeps the posts and the forum's own
        formatting, and shows them in the forum's own style (its stylesheets and images were saved too). Pictures inside posts load
        from the Wayback Machine, so some are missing.</p>
      <p>Members who wrote archived posts have their saved profile and avatar. Left out of profiles: where someone lives, their age,
        contact details and who visited them. Private messages, and pages the Wayback Machine never saved, are not here. Each thread
        says which of its pages are here.</p>
      <p>The forum's look changed over the years: RTsoft's forum (2012–2018, kept after the move to growtopiagame.com in 2016),
        Ubisoft's Growtopia theme (2018–2020) and vBulletin 5 (2020–2026). Each page opens in the look it had when saved; "Forum style"
        shows any page in any of them, and "Dark mode" turns any of them dark. The dark modes were made for this archive; the two newer looks use Growtopia's Night weather.</p>
      <p>Search looks through thread titles, every archived post and the names of who posted, and finds close spellings too.</p>
      <p>${num(index.threads.length)} threads so far. The archive is still being filled in.</p></div>${V5 ? "</div>" : ""}`;
  }

  // ---- vBulletin 5 (v5.html) -------------------------------------------------------------------------------------------
  const widgetTitle = (title, desc) => `<div class="b-module canvas-widget default-widget page-title-widget widget-no-header-buttons widget-no-border">
      <div class="widget-header h-clearfix"><div class="module-title h-left"><h1 class="main-title js-main-title">${esc(title)}</h1></div></div></div>` +
    (desc ? `<div class="b-module b-module--flush-vertical canvas-widget channel-description-widget default-widget widget-no-header-buttons widget-no-border"><p class="channel-desc">${desc}</p></div>` : "");
  const avatar5 = (src, name, size = "thumb") => `<img src="${esc(src || `theme5/v2/Assets/Avatar/default_avatar_${size}.png`)}" alt="${esc(name)}" title="${esc(name)}" loading="lazy" onerror="this.onerror=null;this.src='theme5/v2/Assets/Avatar/default_avatar_${size}.png'" />`;
  const who5 = (name, uid) => uid && index.members?.includes(uid) ? `<a href="#u/${uid}">${esc(name)}</a>` : esc(name);

  function pagenav5(base, page, total) {
    if (total <= 1) return "";
    const pages = [...new Set([1, page - 2, page - 1, page, page + 1, page + 2, total])].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
    const btn = (p, label, cls = "") => `<a class="js-pagenav-button b-button ${cls}" href="${base}/${p}">${label}</a>`;
    return `<div class="pagenav-container h-clearfix noselect"><div class="js-pagenav pagenav h-right">` +
      (page > 1 ? btn(page - 1, "Previous", "b-button--secondary") : "") +
      pages.map((p) => btn(p, p, `b-button--narrow ${p === page ? "b-button--primary page" : "b-button--secondary"}`)).join("") +
      (page < total ? btn(page + 1, "Next", "b-button--secondary") : "") + `</div></div>`;
  }

  function home5() {
    crumbs([["Forum"]]);
    const have = boardCount();
    const cats = index.categories5.map((c) => [c[0], c[1], c[2]]);
    const known = new Set(cats.flatMap((c) => c[2].map((b) => b[5] || b[1])));
    const extra = Object.keys(have).filter((b) => !known.has(b)).sort();
    if (extra.length) cats.push([0, "Older boards", extra.map((b) => [0, b, "", 0, 0])]);
    const row = (b, key = b[5] || b[1]) => `<tr class="forum-item main ${have[key] ? "new" : "old"}" id="forum${b[0]}">
        <td class="cell-forum"><div class="forum-wrapper"><div class="forum-info">
          <span class="icon b-icon b-icon__speech-double-large--${have[key] ? "blue" : "gray"} h-left"></span>
          <a href="${boardLink(key)}" class="forum-title">${esc(b[1])}</a>
          <div class="forum-desc">${b[2] || ""}</div></div></div></td>
        <td class="topics-count">${b[3] ? num(b[3]) : "–"}</td><td class="posts-count">${b[4] ? num(b[4]) : "–"}</td>
        <td class="lastpost"><div class="lastpost-wrapper"><div class="lastpost-info"><div class="lastpost-by">${num(have[key] || 0)} archived</div></div></div></td></tr>`;
    view.innerHTML = `<div class="b-module canvas-widget default-widget activity-stream-widget forum-activity-stream-widget widget-tabs ui-tabs widget-no-header-buttons widget-no-border">
      <div class="widget-header widget-tabs-nav h-clearfix"><div class="module-title h-left"><ul class="ui-tabs-nav h-clearfix b-comp-menu-horizontal">
        <li class="ui-tabs-active"><a href="#">Forums</a></li><li><a href="#latest">Latest Activity</a></li></ul></div></div>
      <div class="widget-content widget-tabs-panel"><div id="forum-tab">
      <table class="forum-list-container stretch"><tr class="forum-list-header"><th class="header-forum"><span>Directory</span></th>
        <th class="header-topics"><span>Topics</span></th><th class="header-posts"><span>Posts</span></th><th class="header-lastpost"><span>Archive</span></th></tr>` +
      cats.map((c) => `<tr class="category-header" id="forum${c[0]}"><td colspan="4"><span class="category">${esc(c[1])}</span></td></tr>` + c[2].map((b) => row(b)).join("")).join("") +
      `</table><p class="archive_note">${num(index.threads.length)} archived threads. Topic and post counts are the forum's own, from its last saved home page (July 2026).</p></div></div></div>`;
  }

  function list5(title, threads, base, page, crumbItems, description, withSnippets) {
    crumbs(crumbItems);
    const total = Math.max(1, Math.ceil(threads.length / 20));
    page = Math.min(Math.max(1, page || 1), total);
    const item = (t) => `<tr class="topic-item js-topic-item">
        <td class="cell-topic-image"><span class="vb-icon vb-icon-topic-status"></span></td>
        <td class="cell-topic"><div class="topic-wrapper h-wordwrap"><a href="#${t[0]}" class="topic-title">${esc(t[1]) || "(untitled)"}</a></div>
          <div class="topic-info h-clear">${t[9] ? `${QUEUED} ${captured(t[7]).replace(/^saved /i, "")}` : `Started by ${who5(t[3], t[8])}, <span class="date">${esc(t[4])}</span>`}</div>
          ${withSnippets ? `<div class="archive_snippet" data-snippet="${esc(t[0])}"></div>` : ""}</td>
        <td class="cell-icons"></td>
        <td class="cell-count"><div class="posts-count">${t[9] ? "in the download queue" : `${t[5]} ${t[5] === 1 ? "post" : "posts"} saved`}</div><div class="views-count">${t[9] ? "" : t[6] > 1 ? `${t[6]} pages` : "1 page"}</div></td>
        <td class="cell-lastpost"><div class="lastpost-by">${esc(boardOf(t))}</div><span class="post-date">saved ${captured(t[7])}</span></td></tr>`;
    view.innerHTML = widgetTitle(title, description && esc(description)) + `<div class="b-module canvas-widget channel-content-widget forum-channel-content-widget default-widget widget-no-header-buttons widget-no-border">
      <div class="widget-content"><div class="channel-conversation-list-wrapper block widget-tabs h-clear">
        <div class="blockhead widget-tabs-nav"><ul class="ui-tabs-nav b-comp-menu-horizontal"><li class="ui-tabs-active"><a>Topics</a></li></ul></div>
        <div class="blockbody widget-tabs-panel h-clearfix"><div id="topic-tab">
          <div class="conversation-toolbar-wrapper top h-clear"><div class="conversation-toolbar"><ul class="toolset-right">
            <li class="toolbar-pagenav">${pagenav5(base, page, total)}</li></ul></div></div>
          <table class="topic-list-container conversation-list"><thead class="topic-list-header"><tr><th class="header-topic-image"></th>
            <th class="header-topic"><span>Topics</span></th><th class="header-icons"></th><th class="header-stats"><span>Statistics</span></th>
            <th class="header-lastpost"><span>Board</span></th></tr></thead>
            <tbody class="topic-list h-clear">${threads.slice((page - 1) * 20, page * 20).map(item).join("")}</tbody></table>
          ${threads.length ? "" : `<div class="conversation-empty">There are no archived conversations here.</div>`}
          ${pagenav5(base, page, total)}
        </div></div></div></div></div>`;
  }

  function post5(p, t) {
    const [id, number, author, utitle, join, count, date, html, sig, uid, avatar] = p;
    return `<li data-node-id="${id}" id="post_${id}" class="b-post js-post b-post--text ${number === 1 ? "b-post--first js-conversation-starter" : "js-conversation-reply"} h-left h-clear">
      <a id="post${id}" class="anchor"></a>
      <div class="l-row l-row__fixed--left">
        <div class="l-col__fixed-3 l-col--userinfo l-col__small--full h-padding-right-l">
          <div class="userinfo b-userinfo">
            <span class="b-avatar b-avatar--m b-avatar--thread h-margin-bottom-l">${avatar5(avatar, author, "medium")}</span>
            <div class="b-userinfo__details">
              <div class="author h-text-size--14"><strong>${who5(author, uid)}</strong></div>
              <div class="usertitle">${esc(utitle)}</div>
              <ul class="b-userinfo__additional-info-block h-margin-top-xl">
                ${join ? `<li class="b-userinfo__additional-info"><label>Join Date:</label> <span>${esc(join)}</span></li>` : ""}
                ${count ? `<li class="b-userinfo__additional-info"><label>Posts:</label> <span>${esc(count)}</span></li>` : ""}
              </ul>
            </div>
          </div>
        </div>
        <div class="js-post__content-wrapper l-col__flex-3 l-col--post__body l-col__small--full">
          <div class="b-post__body h-padding-horiz-xxl h-padding-top-xl h-padding-bottom-m h-clearfix">
            <div class="b-post__arrow"></div>
            <div class="b-post__content js-post__content">
              ${number === 1 ? `<h2 class="b-post__title js-post-title OLD__post-title">${esc(t.title)}</h2>` : `<hr class="b-divider--section" />`}
              <div class="b-media"><div class="b-media__img--rev"><a class="b-post__count" href="#${t.key}/${id}">${number ? `#${number}` : "post"}</a></div>
                <div class="b-media__body"><div class="b-post__timestamp"><time>${esc(date)}</time></div></div></div>
              <div class="b-post__hide-when-deleted"><div class="OLD__post-content h-padding-vert-xl">
                <div class="js-post__content-text restore h-wordwrap">${html}</div>
                ${sig ? `<div class="post-signature restore">${sig}</div>` : ""}
              </div></div>
            </div>
            <div class="b-post__footer h-clear h-padding-bottom-m h-margin-horiz-xl"><div class="h-clearfix"><hr class="b-divider b-divider--post-controls" /></div></div>
          </div>
        </div>
      </div>
    </li>`;
  }

  function thread5(t, postId) {
    const path = t.crumbs.filter((c) => !["Forum", "Forums", "Home"].includes(c));
    crumbs([["Forum", "#"], ...path.map((c, i) => [c, i === path.length - 1 ? boardLink(c) : "#"])]);
    view.innerHTML = archivedBy(t) + widgetTitle(t.title) + `<div class="b-module canvas-widget default-widget conversation-content-widget forum-conversation-content-widget widget-tabs widget-no-border widget-no-header-buttons">
      <div class="widget-header h-clearfix"><div class="widget-tabs-nav h-clear"><ul class="ui-tabs-nav h-left b-comp-menu-horizontal">
        <li class="ui-tabs-active"><a>Posts</a></li></ul></div></div>
      <div class="widget-content tab widget-tabs-panel"><div id="thread-view-tab" class="conversation-view conversation-thread-view">
        <div class="conversation-toolbar-wrapper top h-clear"><div class="conversation-toolbar"><ul class="toolset-right">
          <li class="toolbar-pagenav"><div class="toolbar-pagenav-wrapper"><div class="pagenav-controls">
            Page <span class="pagenum">${t.saved_pages?.length > 1 ? t.saved_pages.join(", ") : t.saved_pages?.[0] || t.page || 1}</span> of <span class="pagetotal">${t.pages}</span></div></div></li></ul></div></div>
        ${source(t, "p").slice(archivedBy(t).length)}
        <div class="conversation-content"><ul class="conversation-list list-container h-clearfix thread-view">${t.posts.map((p) => post5(p, t)).join("")}</ul></div>
      </div></div></div>`;
    document.title = `${t.title} - Growtopia Forums Archive`;
    if (postId) document.getElementById(`post_${postId}`)?.scrollIntoView();
  }

  function profile5(m) {
    crumbs([["Forum", "#"], [m.name]]);
    document.title = `${m.name} - Growtopia Forums Archive`;
    const threads = index.threads.filter((t) => t[8] === m.id).sort((a, b) => when(b[4]) - when(a[4]));
    view.innerHTML = `<div class="canvas-layout-row l-row h-clearfix archive_profile5">
      <div class="canvas-widget-list l-narrow-column"><div class="b-module canvas-widget default-widget profile-sidebar-widget widget-no-border widget-no-header profileSidebar">
        <div class="widget-content profile_sidebar_content"><div class="profileContainer h-padding-l">
          <div class="profile-photo-wrapper h-align-center">${avatar5(m.avatar, m.name, "large").replace("<img ", '<img class="profile-photo" ')}</div>
          <div class="profile-acct"><div class="username">${esc(m.name)}</div><div class="usertitle">${esc(m.title)}</div></div>
          <div class="profile-info">${m.stats.map(([k, v]) => `<div class="profile-info-item">${esc(k)}: ${esc(v)}</div>`).join("")}</div>
        </div></div></div></div>
      <div class="canvas-widget-list l-wide-column"><div class="b-module canvas-widget default-widget profile-widget widget-no-border widget-no-header">
        <div class="widget-content"><div class="profile-container h-clearfix"><div class="tabs profileTabs widget-tabs">
          <ul class="widget-tabs-nav profile-tabs-nav ui-tabs-nav b-comp-menu-horizontal"><li class="ui-tabs-active"><a>About</a></li></ul>
          <div class="tab about-tab widget-tabs-panel h-clearfix h-padding-l">
            ${basicNote(m)}${avatarHistory(m, (h) => `<h3>${h}</h3>`)}
            ${m.about.map(([h, rows]) => `<h3>${esc(h)}</h3><dl>${rows.map(([k, v]) => `<dt>${esc(k)}:</dt><dd>${v}</dd>`).join("")}</dl>`).join("")}
            ${m.signature ? `<h3>Signature</h3><div class="post-signature restore">${m.signature}</div>` : ""}
            <h3>Archived topics started by ${esc(m.name)}</h3>
            <ul class="archive_threadlist">${threads.map((t) => `<li><a href="#${t[0]}">${esc(t[1]) || "(untitled)"}</a> <span class="h-text-size--11">${esc(boardOf(t))}, ${esc(t[4])}</span></li>`).join("") || "<li>None archived.</li>"}</ul>
            ${m.basic ? "" : `<p class="archive_source">Profile saved by the Wayback Machine on ${captured(m.ts)}. Location, age and contact details are left out.</p>`}
          </div></div></div></div></div></div>
    </div>`;
  }

  async function route() {
    if (!index) index = await (await fetch(DATA + "index.json")).json();
    const h = decodeURIComponent(location.hash.slice(1));
    document.title = "Growtopia Forums Archive!";
    let m;
    if (!/^(vb|rts|u\/)/.test(h) && !setStyle(null)) return;
    if ((m = /^((?:vb[45]|rts)-\d+)(?:\/(\d+))?$/.exec(h))) await thread(m[1], m[2]);
    else if ((m = /^f\/(.+?)(?:\/(\d+))?$/.exec(h))) board(m[1], +m[2]);
    else if ((m = /^s\/(.*?)(?:\/(\d+))?$/.exec(h))) search(m[1], +m[2]);
    else if ((m = /^latest(?:\/(\d+))?$/.exec(h))) search("", +m[1]);
    else if ((m = /^u\/(\d+)$/.exec(h))) await profile(+m[1]);
    else if (h === "about") about();
    else home();
    if (!/^(vb|rts)/.test(h)) window.scrollTo(0, 0);
  }

  document.querySelectorAll(".archive_search").forEach((f) => f.addEventListener("submit", (e) => {
    e.preventDefault();
    const q = f.querySelector(".archive_search_input").value.trim();
    location.hash = q ? `#s/${encodeURIComponent(q)}` : "#latest";
  }));
  addEventListener("hashchange", route);
  route();
})();
