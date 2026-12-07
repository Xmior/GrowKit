// Special Events page: draws each spawned item's icon next to its name.
(async () => {
  const spans = document.querySelectorAll(".ev-item[data-id]");
  if (!spans.length) return;
  const response = await fetch(document.documentElement.dataset.root + "assets/data/items.json");
  if (!response.ok) return;
  const byId = new Map();
  for (const row of (await response.json()).items) {
    const [item_id, name, texture, texture_x, texture_y, spread_type, action_type, clothing_type, seed_base, seed_overlay, c1, c2, item_kind, item_category] = row;
    byId.set(item_id, { item_id, name, texture, texture_x, texture_y, spread_type, action_type, clothing_type, seed_base, seed_overlay, item_kind, item_category,
      seed_color: { r: c1[0], g: c1[1], b: c1[2] }, seed_overlay_color: { r: c2[0], g: c2[1], b: c2[2] } });
  }
  ItemIcons.setLookup((id) => byId.get(id));
  for (const span of spans) {
    const item = byId.get(Number(span.dataset.id));
    if (item) ItemIcons.draw(span.querySelector("canvas"), item);
  }
})();
