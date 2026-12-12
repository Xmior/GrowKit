// Shared page shell, toasts, drop zones and download helpers.
const GK = {
  tools: [
    { href: "rttex", label: "RTTEX" },
    { href: "rtfont", label: "RTFONT" },
    { href: "items", label: "items.dat" },
    { href: "search", label: "Item Search" },
    { href: "timeline", label: "Timeline" },
    { href: "docs/", label: "Docs" },
    { href: "extras", label: "Extras" },
  ],

  // Pages in archive/ sit one folder down from the rest of the site; deeper pages set <html data-root>
  weatherEnabled: false, // backgrounds are switched off for now; set to true to bring the picker back
  root: document.documentElement.dataset.root ?? (location.pathname.includes("/archive/") ? "../" : ""),

  // The biggest folders are published as their own GitHub Pages sites, as one site may hold only 1 GB. On github.io
  // their files are read from there; anywhere else (localhost) from the folders here: [path in the data, local folder,
  // site on github.io]. Each local folder is its own git repository, left out of this one (.gitignore).
  split: [
    ["assets/ipa-files/", "assets/ipa-files/", "GrowKit-files/"],
    ["assets/data/forums/", "assets/data/forums/", "GrowKit-forums/"],
    ["assets/timeline/discord/", "media/discord/", "GrowKit-media/discord/"],
    ["assets/timeline/facebook/", "media/facebook/", "GrowKit-media/facebook/"],
    ["assets/timeline/instagram/", "media/instagram/", "GrowKit-media/instagram/"],
  ],
  // Where the Files Archive reads Growtopia's CDN on github.io, which can't run api/cdn.php: the Cloudflare Worker in
  // cloudflare/cdn-relay. Its address goes here once it is deployed ("https://growkit-cdn.<account>.workers.dev/").
  cdnRelay: "https://growkit-cdn.cafyu.workers.dev/",
  // A site path ("assets/...") as a URL for this page; other URLs come back unchanged
  url(path) {
    if (!path || /^[a-z]+:|^\/\//i.test(path)) return path;
    const hit = this.split.find(([p]) => path.startsWith(p));
    if (!hit) return this.root + path;
    const rest = path.slice(hit[0].length);
    return location.hostname.endsWith(".github.io") ? `${location.origin}/${hit[2]}${rest}` : this.root + hit[1] + rest;
  },

  // <html data-shell="bar">: pages with their own look (docs, forums) get only the top bar, styled by topbar.css.
  // data-dark="off" leaves out the dark mode switch on pages that have no dark look.
  renderBar() {
    const html = document.documentElement;
    const css = document.createElement("link");
    css.rel = "stylesheet"; css.href = `${this.root}assets/css/topbar.css`;
    document.head.append(css);
    const here = (href) => location.pathname.includes("/" + href.replace(/\.html$/, "")) || (html.dataset.section === href);
    const links = this.tools.map((t) => `<a href="${this.root}${t.href}"${here(t.href) ? ' aria-current="page"' : ""}>${t.label}</a>`).join('<span aria-hidden="true"> - </span>');
    const dark = html.dataset.dark !== "off";
    document.body.insertAdjacentHTML("afterbegin",
      `<header class="gk-bar"><div class="gk-left"><a class="gk-home" href="${this.root || "./"}"><img src="${this.root}assets/img/favicon_hd.png" alt="">GrowKit</a>` +
      (dark ? `<button class="gk-dark" type="button" aria-label="Toggle dark mode"></button>` : "") +
      `</div><nav aria-label="Tools">${links}</nav></header><div class="toasts" id="toasts" role="status" aria-live="polite"></div>`);
    document.body.insertAdjacentHTML("beforeend",
      `<footer class="gk-foot">Part of <a href="${this.root || "./"}">GrowKit</a>, an unofficial community site, not affiliated with Growtopia. Made by <a href="https://github.com/Xmior/" rel="noopener">Xmior aka Caferius</a>.</footer>`);
    if (dark) {
      document.body.classList.toggle("dark-mode", this.recall("growkit-dark") === "1");
      document.querySelector(".gk-dark").addEventListener("click", () => {
        const on = document.body.classList.toggle("dark-mode");
        this.remember("growkit-dark", on ? "1" : "0");
      });
    }
  },

  renderShell() {
    if (document.documentElement.dataset.shell === "bar") return this.renderBar();
    const page = (location.pathname.split("/").pop() || "").replace(/\.html$/, "").replace(/^(index)?$/, "./");
    const inArchive = Boolean(this.root);
    const section = document.documentElement.dataset.section;
    const current = (t) => (section ? t.href === section : inArchive ? t.href === "extras" : t.href === page);
    const links = this.tools
      .map((t) => `<a href="${this.root}${t.href}"${current(t) ? ' aria-current="page"' : ""}>${t.label.replace("&", "&amp;")}</a>`)
      .join("<span aria-hidden=\"true\"> - </span>");
    document.body.insertAdjacentHTML(
      "afterbegin",
      `<a class="skip" href="#main">Skip to content</a>
      <div class="sun" aria-hidden="true"></div>
      <div class="cloud" aria-hidden="true"></div><div class="cloud" aria-hidden="true"></div><div class="cloud" aria-hidden="true"></div>
      <header class="topbar">
        <div class="topbar-tools">
          <button class="dark-mode-button" id="dark_toggle" aria-label="Toggle dark mode"></button>
          <label class="topbar-weather"><span>Weather</span><select id="weather_pick"><option value="">Default</option></select></label>
          <label class="check check-left topbar-antilag"><input type="checkbox" id="anti_lag"> <span>Anti-lag</span></label>
        </div>
        <nav class="info-bar" aria-label="Tools"><a href="${this.root || "./"}"${!inArchive && page === "./" ? ' aria-current="page"' : ""}>GrowKit</a><span aria-hidden="true"> - </span>${links}</nav>
      </header>`
    );
    document.body.insertAdjacentHTML(
      "beforeend",
      `<footer class="footer wrap">
        <p>Your files are processed in your browser and never uploaded.</p>
        <p>Unofficial community tool, not affiliated with Growtopia. Made by 
        <a href="https://github.com/Xmior/" rel="noopener">Xmior aka Caferius</a></p>
      </footer>
      <div class="toasts" id="toasts" role="status" aria-live="polite"></div>`
    );
    let dark = false;
    try {
      dark = localStorage.getItem("growkit-dark") === "1";
    } catch {}
    document.body.classList.toggle("dark-mode", dark);
    document.getElementById("dark_toggle").addEventListener("click", () => {
      const on = document.body.classList.toggle("dark-mode");
      try {
        localStorage.setItem("growkit-dark", on ? "1" : "0");
      } catch {}
    });
    this.setupLook();
  },

  // Saved looks may be blocked by the browser, in which case they just last for this page
  remember(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {}
  },

  recall(key) {
    try {
      return localStorage.getItem(key) || "";
    } catch {
      return "";
    }
  },

  applyLook() {
    const weather = document.getElementById("weather_pick").value;
    const antiLag = document.getElementById("anti_lag").checked;
    document.body.classList.toggle("anti-lag", antiLag);
    document.body.classList.toggle("has-weather", Boolean(weather) && !antiLag);
    document.body.style.backgroundImage = weather && !antiLag ? `url("${this.root}assets/weather/${weather}")` : "";
    document.dispatchEvent(new Event("growkit-look"));
  },

  setupLook() {
    const picker = document.getElementById("weather_pick");
    const antiLag = document.getElementById("anti_lag");
    picker.closest("label").hidden = !this.weatherEnabled;
    if (this.weatherEnabled) for (const { name, file } of GK_WEATHERS) picker.add(new Option(name, file));
    picker.value = this.weatherEnabled ? this.recall("growkit-weather") : "";
    if (picker.selectedIndex < 0) picker.value = "";
    antiLag.checked = this.recall("growkit-anti-lag") === "1";
    picker.addEventListener("change", () => {
      this.remember("growkit-weather", picker.value);
      this.applyLook();
    });
    antiLag.addEventListener("change", () => {
      this.remember("growkit-anti-lag", antiLag.checked ? "1" : "0");
      this.applyLook();
    });
    this.applyLook();
  },

  toast(message, type = "ok") {
    const el = document.createElement("div");
    el.className = `toast toast-${type}`;
    el.textContent = message;
    document.getElementById("toasts").appendChild(el);
    setTimeout(() => el.remove(), type === "error" ? 7000 : 3500);
  },

  // Click and drag-and-drop file area: <label class="drop"><input type="file"></label>
  bindDrop(label, onFiles) {
    const input = label.querySelector("input[type=file]");
    input.addEventListener("change", () => {
      if (input.files.length) onFiles([...input.files]);
      input.value = "";
    });
    ["dragenter", "dragover"].forEach((n) =>
      label.addEventListener(n, (e) => {
        e.preventDefault();
        label.classList.add("is-over");
      })
    );
    ["dragleave", "drop"].forEach((n) =>
      label.addEventListener(n, (e) => {
        e.preventDefault();
        label.classList.remove("is-over");
      })
    );
    label.addEventListener("drop", (e) => {
      const files = [...e.dataTransfer.files];
      if (files.length) onFiles(input.multiple ? files : files.slice(0, 1));
    });
    label.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        input.click();
      }
    });
  },

  download(data, name) {
    const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: "application/octet-stream" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  baseName(name) {
    const i = name.lastIndexOf(".");
    return i > 0 ? name.slice(0, i) : name;
  },

  formatSize(n) {
    if (n < 1024) return `${n} B`;
    if (n < 1048576) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / 1048576).toFixed(2)} MB`;
  },

  // Proton hash: same loop as GrowTools, with the result fixed to 32 bits.
  protonHash(buffer) {
    const bytes = new Uint8Array(buffer);
    let hash = 0x55555555;
    for (let i = 0; i < bytes.length; i++) hash = ((hash >>> 27) + (hash << 5) + bytes[i]) | 0;
    return hash;
  },
};

GK.renderShell();
