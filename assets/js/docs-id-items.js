// Items Tied to Their ID: the list from assets/data/docs/id-items.json (tools/build-id-items.py), with names and icons from items.json.
(async () => {
  const KINDS = {
    world: ["World data", "Reads extra data for the block, or for a mannequin wearing the item. With a server that doesn't send it, the world can load wrong."],
    type: ["Item Type check", "Expects one Item Type. With another type, it reports the player to the server for a hacked item."],
    tools: ["Tools and inventory", "Uses the item itself: Fist, Wrench, gems, locks, tools and items with their own tap action."],
    play: ["Movement and touch", "Changes jumping, gravity, punching or what happens when you touch it."],
    own: ["Own drawing code", "Draws the worn item with code made for it, often with its own textures and particles."],
    worn: ["Worn look", "Adds something when worn: position, frames, particles, sounds or a set effect."],
    placed: ["Placed look", "Adds something to the block: frames, joined edges, overlays, light, sound or steam."],
  };
  const STEP = 100;
  const $ = (id) => document.getElementById(id);
  const root = document.documentElement.dataset.root;
  const get = async (file) => (await fetch(root + file)).json();
  const [data, names] = await Promise.all([get("assets/data/docs/id-items.json"), get("assets/data/items.json")]);
  const byId = new Map(names.items.map(([item_id, name, texture, texture_x, texture_y, spread_type, action_type, clothing_type, seed_base, seed_overlay, c1, c2, item_kind, item_category]) =>
    [item_id, { item_id, name, texture, texture_x, texture_y, spread_type, action_type, clothing_type, seed_base, seed_overlay, item_kind, item_category,
      seed_color: { r: c1[0], g: c1[1], b: c1[2] }, seed_overlay_color: { r: c2[0], g: c2[1], b: c2[2] } }]));
  ItemIcons.setLookup((id) => byId.get(id));

  for (const [kind, [title, text]] of Object.entries(KINDS)) {
    const row = $("id_kinds").insertRow();
    const name = document.createElement("b");
    name.textContent = title;
    row.insertCell().append(name);
    row.insertCell().textContent = text;
    row.insertCell().textContent = data.items.filter(([, kinds]) => kinds.includes(kind)).length.toLocaleString("en");
    $("id_kind").add(new Option(title, kind));
  }

  let found = [], shown = 0;
  function more() {
    const body = $("id_table").tBodies[0];
    for (const [id, kinds] of found.slice(shown, shown + STEP)) {
      const row = body.insertRow(), item = byId.get(id), icon = document.createElement("canvas");
      icon.width = icon.height = 32;
      row.insertCell().textContent = id;
      row.insertCell().append(icon, item?.name ?? "");
      row.insertCell().textContent = kinds.map((k) => KINDS[k][0] + (k === "type" ? ` (${data.types[id]})` : "")).join(", ");
      if (item) ItemIcons.draw(icon, item);
    }
    shown = Math.min(shown + STEP, found.length);
    $("id_more").hidden = shown === found.length;
  }

  function search() {
    const text = $("id_find").value.trim().toLowerCase(), kind = $("id_kind").value;
    // "898, 2000-2100" looks IDs up; anything else is part of a name
    const ranges = /^\d+(\s*-\s*\d+)?([\s,]+\d+(\s*-\s*\d+)?)*[\s,]*$/.test(text)
      ? [...text.matchAll(/(\d+)(?:\s*-\s*(\d+))?/g)].map(([, a, b]) => [Number(a), Number(b ?? a)]) : null;
    found = data.items.filter(([id, kinds]) => (!kind || kinds.includes(kind)) &&
      (!text || (ranges ? ranges.some(([a, b]) => id >= a && id <= b) : byId.get(id)?.name.toLowerCase().includes(text))));
    $("id_table").tBodies[0].replaceChildren();
    shown = 0;
    more();
    $("id_table").hidden = !found.length;
    $("id_copy").disabled = !found.length;
    $("id_status").textContent = found.length ? `${found.length.toLocaleString("en")} of ${data.count.toLocaleString("en")} IDs`
      : ranges ? "Not on the list: nothing special was found for it. For a seed, look up the item's ID (seed − 1)." : "No item on the list matches.";
  }
  $("id_find").addEventListener("input", search);
  $("id_kind").addEventListener("change", search);
  $("id_more").addEventListener("click", more);
  $("id_copy").addEventListener("click", async () => {
    await navigator.clipboard.writeText(found.map(([id]) => id).join("\n"));
    $("id_copy").textContent = "Copied";
    setTimeout(() => { $("id_copy").textContent = "Copy these IDs"; }, 1500);
  });
  search();
})();
