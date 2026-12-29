// items.dat Editor Guide: item cards from assets/data/docs/items-guide.json (tools/build-items-guide.js), and the
// version picker, which hides what the chosen version doesn't have (data-min, data-max).
(async () => {
  const picker = document.getElementById("ig_version"), note = document.getElementById("ig_note");
  const parts = [...document.querySelectorAll("#docs_page [data-min], #docs_page [data-max]")];
  const NEWEST = 27;
  for (let v = 1; v <= NEWEST; v++) picker.add(new Option(v, v));

  for (const section of document.querySelectorAll("section[data-min]")) {
    const tag = document.createElement("p");
    tag.className = "ig-if";
    tag.textContent = `Only if your file is version ${section.dataset.min} or newer`;
    section.querySelector("h2").after(tag);
  }

  function show() {
    const version = Number(picker.value);
    for (const p of parts) p.hidden = version < Number(p.dataset.min || 1) || version > Number(p.dataset.max || NEWEST);
    const later = parts.filter((p) => p.hidden && p.matches("section[data-min]")).length;
    note.textContent = later ? `${later} section${later === 1 ? "" : "s"} for newer versions ${later === 1 ? "is" : "are"} hidden.` : "Everything is shown.";
    window.buildDocsToc();
  }
  const asked = Number(new URLSearchParams(location.search).get("v"));
  picker.value = asked >= 1 && asked <= NEWEST ? asked : NEWEST;
  picker.addEventListener("change", () => {
    const url = new URL(location);
    url.searchParams.set("v", picker.value);
    history.replaceState(null, "", url);
    show();
  });
  show();

  const res = await fetch(document.documentElement.dataset.root + "assets/data/docs/items-guide.json");
  const { items, cards } = await res.json();
  ItemIcons.setLookup((id) => window.ItemsGuideLookup?.(id) || items[id]);
  for (const box of document.querySelectorAll("[data-item]")) {
    const item = items[box.dataset.item];
    box.classList.add("ig-item");
    const head = document.createElement("p"), icon = document.createElement("canvas"), name = document.createElement("b"), id = document.createElement("span");
    name.textContent = item.name;
    id.textContent = `ID ${item.item_id}`;
    head.append(icon, name, id);
    const list = document.createElement("dl");
    for (const [label, value] of cards[`${box.dataset.item}/${box.dataset.fields}`]) {
      const dt = document.createElement("dt"), dd = document.createElement("dd");
      dt.textContent = label;
      dd.textContent = value;
      list.append(dt, dd);
    }
    box.append(head, list);
    ItemIcons.draw(icon, item, { effects: true });
  }
  if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
})();
