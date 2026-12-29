// Item edit form. The inputs named by field id are what items-codec.js reads and writes;
// lists, checkboxes and colour bars only sync with them. ENUMS and FLAGS live in item-enums.js.
const FIELD_LABELS = {
  name: "Name", action_type: "Item Type", rarity: "Rarity", max_amount: "Max Stack",
  editable_type: "Item Flags", item_category: "Category Flags",
  texture: "Texture", texture_x: "Texture X", texture_y: "Texture Y", spread_type: "Tile Storage", item_kind: "Visual Effect",
  extra_file: "Extra File", audio_volume: "Animation (ms)",
  hit_sound_type: "Material", collision_type: "Collision", break_hits: "HP", drop_chance: "Healing Time (seconds)",
  clothing_type: "Body Part", val1: "Cook Time (seconds)",
  seed_base: "Seed Base Frame", seed_overlay: "Seed Overlay Frame", seed_color: "Seed Color", seed_overlay_color: "Pattern Color",
  tree_base: "Tree Base Frame", tree_leaves: "Tree Overlay Frame", grow_time: "Seconds To Bloom", ingredient1: "Ingredient 1", ingredient2: "Ingredient 2",
  pet_name: "Pet Name", pet_prefix: "Pet Prefix", pet_suffix: "Pet Suffix", pet_ability: "Pet Ability",
  item_id: "Item ID", texture_hash: "Texture Hash", is_stripey_wallpaper: "Layer", extra_file_hash: "Extra File Hash",
  val2: "Render Flags", is_rayman: "Render Flags 2", extra_options: "Animation Frames", texture2: "Secondary Texture", extra_options2: "Animation Frames 2",
  pos_80_data: "Layer 2, Flags, Client Data (raw)", punch_options: "Custom Punch Info", data_version_12: "Extra Slots (raw)", int_version_13: "Light Range", int_version_14: "Original Item ID",
  data_version_15: "Chair Info (raw)", str_version_15: "Chair Arm Sprite", str_version_16: "Config File", int_version_17: "Player Hit Effect", int_version_18: "Config File Hash",
  int_version_19: "Random Sprite (raw)", int_version_21: "Hide Parts / Transform", str_version_22: "Description", int_version_24: "Slippery", str_version_25: "Player Hit Effect File",
  int_version_25: "Player Hit Effect Time (ms)", int_version_26: "Can Climb", str_version_27: "Name Color",
};
// eItemInfoFlags2: a little-endian u32 at byte 8 of the 80-byte block
const SPECIAL_FLAGS = ["Robot Deadly", "Robot Shoot Left", "Robot Shoot Right", "Robot Shoot Down", "Robot Shoot Up", "Robot Can Shoot", "Robot Lava", "Robot Pointy", "Robot Shoot Deadly", "Guild Item", "Guild Flag", "Starship Helm", "Starship Reactor", "Starship Viewscreen", "Super Mod", "Deadly If On", "Long Hand Item", "Gemless", "Clothes Transmutable", "Illegal", "Illegal Inventory Float", "Illegal World", "Unused", "One In World", "Only For World Owner", "No Upgrade", "Extinguish Fire", "Extinguish Fire No Damage", "Need Reception Desk", "Use Paint"];
const DATA_KEYS = { pos_80_data: "data_position_80" };
const PREVIEW_FIELDS = ["action_type", "texture", "texture_x", "texture_y", "spread_type", "item_kind", "audio_volume", "val2", "clothing_type", "seed_base", "seed_overlay", "seed_color", "seed_overlay_color", "item_category", "name"];

const ItemForm = (() => {
  const root = document.getElementById("edit_fields");
  const controls = {};
  const wrappers = {};
  let current = null;

  const SECTIONS = ["Basics", "Flags", "Clothing", "Seed", "Food", "Pet", "Block", "Chair", "Texture", "Render"];
  const groups = {};
  for (const title of SECTIONS) {
    const section = document.createElement("section");
    section.className = "edit-section";
    section.innerHTML = `<h3>${title}</h3><div class="field-grid"></div>`;
    root.appendChild(section);
    groups[title] = section;
  }
  const advanced = document.createElement("details");
  advanced.className = "edit-section edit-advanced";
  advanced.innerHTML = '<summary><h3>Advanced</h3></summary><div class="field-grid"></div>';
  root.appendChild(advanced);

  const syncers = {};

  function enumField(id, input, wrapper) {
    const select = document.createElement("select");
    select.setAttribute("aria-label", FIELD_LABELS[id]);
    wrapper.appendChild(select);
    select.addEventListener("change", () => { input.value = select.value; changed(id); });
    syncers[id] = () => {
      const options = { ...ENUMS[id] };
      if (input.value !== "" && !(input.value in options)) options[input.value] = `Unknown (${input.value})`;
      select.replaceChildren(...Object.entries(options).map(([value, label]) => new Option(id === "action_type" ? `${label} (${value})` : label, value)));
      select.value = input.value;
    };
  }

  function flagsField(id, input, wrapper) {
    const grid = document.createElement("div");
    grid.className = "flag-grid";
    const boxes = FLAGS[id].map((label, bit) => {
      const check = document.createElement("label");
      check.className = "flag-check";
      const box = document.createElement("input");
      box.type = "checkbox";
      box.addEventListener("change", () => {
        const value = Number(input.value) || 0;
        input.value = box.checked ? value | (1 << bit) : value & ~(1 << bit);
        changed(id);
      });
      check.append(box, label);
      grid.appendChild(check);
      return box;
    });
    wrapper.appendChild(grid);
    syncers[id] = () => boxes.forEach((box, bit) => { box.checked = Boolean((Number(input.value) >> bit) & 1); });
  }

  function colorField(id, input, wrapper) {
    const picker = document.createElement("input");
    picker.type = "color";
    picker.className = "color-bar";
    picker.setAttribute("aria-label", FIELD_LABELS[id]);
    wrapper.appendChild(picker);
    picker.addEventListener("input", () => {
      const alpha = input.value.split(",")[0] || 255;
      const rgb = [1, 3, 5].map((i) => parseInt(picker.value.slice(i, i + 2), 16));
      input.value = [alpha, ...rgb].join(",");
      changed(id);
    });
    syncers[id] = () => {
      const [, ...rgb] = input.value.split(",").map(Number);
      picker.value = "#" + rgb.map((v) => (v || 0).toString(16).padStart(2, "0")).join("");
    };
  }

  for (const [id, label] of Object.entries(FIELD_LABELS)) {
    const wrapper = document.createElement("div");
    wrapper.className = "field";
    const title = document.createElement("label");
    title.textContent = label;
    title.htmlFor = id;
    const input = document.createElement("input");
    input.id = id;
    input.autocomplete = "off";
    input.spellcheck = false;
    wrapper.append(title, input);
    const friendly = ENUMS[id] || FLAGS[id] || id === "seed_color" || id === "seed_overlay_color";
    if (friendly) input.type = "hidden";
    if (ENUMS[id]) enumField(id, input, wrapper);
    if (FLAGS[id]) {
      flagsField(id, input, wrapper);
      wrapper.classList.add("field-wide");
    }
    if (id === "seed_color" || id === "seed_overlay_color") colorField(id, input, wrapper);
    if (!friendly) input.addEventListener("input", () => changed(id));
    if (id === "break_hits") input.title = "Add r for a raw value, for example 184r";
    controls[id] = input;
    wrappers[id] = wrapper;
  }

  const specialWrapper = document.createElement("div");
  specialWrapper.className = "field field-wide";
  specialWrapper.innerHTML = "<label>Special Flags</label>";
  const specialGrid = document.createElement("div");
  specialGrid.className = "flag-grid";
  specialWrapper.appendChild(specialGrid);
  const FLAG_BYTES = 8;
  const hexBytes = () => controls.pos_80_data.value.trim().split(/\s+/);
  const specialBoxes = SPECIAL_FLAGS.map((label, bit) => {
    const check = document.createElement("label");
    check.className = "flag-check";
    const box = document.createElement("input");
    box.type = "checkbox";
    box.addEventListener("change", () => {
      const bytes = hexBytes();
      const index = FLAG_BYTES + (bit >> 3);
      const mask = 1 << (bit & 7);
      const old = parseInt(bytes[index], 16) || 0;
      bytes[index] = (box.checked ? old | mask : old & ~mask).toString(16).toUpperCase().padStart(2, "0");
      controls.pos_80_data.value = bytes.join(" ");
    });
    check.append(box, label);
    specialGrid.appendChild(check);
    return box;
  });
  syncers.special_flags = () => {
    const bytes = hexBytes();
    const usable = bytes.length >= FLAG_BYTES + 4;
    specialWrapper.hidden = !usable;
    specialBoxes.forEach((box, bit) => {
      box.checked = usable && Boolean((parseInt(bytes[FLAG_BYTES + (bit >> 3)], 16) >> (bit & 7)) & 1);
    });
  };
  wrappers.special_flags = specialWrapper;

  // Chair Info: a switch, six numbers and a picture of a player sitting on the block, which can be dragged
  const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const chairWrapper = make("div", { className: "field field-wide" });
  const chairOn = make("input", { type: "checkbox" }), chairLeft = make("input", { type: "checkbox" });
  const chairInputs = ChairView.FIELDS.map((label) => make("input", { type: "number", step: 1, ariaLabel: label }));
  const chairCanvas = make("canvas", { className: "chair-canvas", title: "Drag to move" }), chairNote = make("small");
  const chairMove = make("select", { ariaLabel: "What dragging moves" }, new Option("Dragging moves the player", 0), new Option("Dragging moves the armrest", 4));
  const chairMore = make("div", { className: "chair-edit" }, chairCanvas, make("div", { className: "chair-side" }, chairMove,
    make("label", { className: "flag-check" }, chairLeft, "Show facing left"),
    make("div", { className: "chair-numbers" }, ...chairInputs.map((input, i) => make("label", {}, ChairView.FIELDS[i], input))), chairNote));
  chairWrapper.append(make("label", { className: "flag-check" }, chairOn, "Players can sit on it"), chairMore);
  const chairState = () => ({ on: chairOn.checked, values: chairInputs.map((input) => Math.trunc(Number(input.value)) || 0) });
  async function drawChair() {
    chairMore.hidden = !chairOn.checked;
    if (!chairOn.checked || !current) return;
    const block = document.createElement("canvas");
    await ItemIcons.draw(block, { ...formItem(), action_type: 17 });
    const found = await ChairView.draw(chairCanvas, block, chairState(), controls.str_version_15.value, chairLeft.checked);
    chairNote.textContent = found ? "" : "The armrest's texture isn't on this site. Add it under My textures to see it.";
  }
  const saveChair = () => { controls.data_version_15.value = ChairView.bytes(chairState()); drawChair(); };
  for (const input of [chairOn, ...chairInputs]) input.addEventListener("input", saveChair);
  chairLeft.addEventListener("input", drawChair);
  chairCanvas.addEventListener("pointerdown", (e) => {
    const from = chairState().values, at = Number(chairMove.value), scale = ChairView.SIZE / chairCanvas.getBoundingClientRect().width;
    const move = (m) => {
      chairInputs[at].value = from[at] + Math.round((m.clientX - e.clientX) * scale) * (chairLeft.checked ? -1 : 1);
      chairInputs[at + 1].value = from[at + 1] + Math.round((m.clientY - e.clientY) * scale);
      saveChair();
    };
    const stop = () => { chairCanvas.removeEventListener("pointermove", move); };
    e.preventDefault();
    chairCanvas.setPointerCapture(e.pointerId);
    chairCanvas.addEventListener("pointermove", move);
    chairCanvas.addEventListener("pointerup", stop, { once: true });
    chairCanvas.addEventListener("pointercancel", stop, { once: true });
  });
  syncers.data_version_15 = () => {
    const { on, values } = ChairView.parse(controls.data_version_15.value);
    chairOn.checked = on;
    chairInputs.forEach((input, i) => { input.value = values[i]; });
    drawChair();
  };
  wrappers.chair = chairWrapper;

  // items-codec.js fills the inputs by id before open(), so they must always be in the document
  advanced.querySelector(".field-grid").append(...Object.values(wrappers));

  const pickButton = document.createElement("button");
  pickButton.type = "button";
  pickButton.className = "btn-sm";
  pickButton.textContent = "Pick from the texture";
  pickButton.addEventListener("click", () => ItemMaker.pick());

  for (const id of ["extra_options", "extra_options2"]) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn-sm";
    button.textContent = "Pick the frames";
    button.addEventListener("click", () => ItemMaker.pickFrames(id));
    wrappers[id].append(button);
  }

  const recolorButton = document.createElement("button");
  recolorButton.type = "button";
  recolorButton.className = "btn-sm";
  recolorButton.textContent = "Recolor the seed to match its item's texture";
  recolorButton.addEventListener("click", () => ItemMaker.recolorForm());

  const value = (id) => controls[id].value;

  function placement() {
    const action = Number(value("action_type"));
    const place = {
      Basics: ["name", "action_type", "rarity", "max_amount", "str_version_22"],
      Flags: ["editable_type", "item_category", "special_flags"],
      Render: ["val2", "is_rayman", "extra_options", "extra_options2", "texture2"],
      Texture: ["texture", "texture_x", "texture_y", "spread_type", "item_kind", "extra_file", "audio_volume"],
    };
    if (action === 20) place.Clothing = ["clothing_type"];
    else if (action === 19) place.Seed = ["seed_base", "seed_overlay", "seed_color", "seed_overlay_color", "tree_base", "tree_leaves", "grow_time", "ingredient1", "ingredient2"];
    if (action !== 20) place.Block = ["hit_sound_type", "collision_type", "break_hits", "drop_chance"];
    if (![8, 19, 20].includes(action) && current?.data_version_15 !== undefined) place.Chair = ["chair", "str_version_15"];
    if (action === 8 || Number(value("val1")) > 0) place.Food = ["val1"];
    if (value("pet_name") || value("pet_ability")) place.Pet = ["pet_name", "pet_prefix", "pet_suffix", "pet_ability"];
    return place;
  }

  function layout() {
    const place = placement();
    const used = new Set();
    for (const title of SECTIONS) {
      const fields = place[title] || [];
      groups[title].hidden = fields.length === 0;
      const grid = groups[title].querySelector(".field-grid");
      grid.replaceChildren(...fields.map((id) => wrappers[id]));
      fields.forEach((id) => used.add(id));
    }
    groups.Texture.append(pickButton);
    groups.Seed.append(recolorButton);
    // Everything else stays reachable; fields this file version doesn't have are hidden
    const rest = Object.keys(FIELD_LABELS).filter((id) => !used.has(id));
    advanced.querySelector(".field-grid").replaceChildren(...rest.map((id) => wrappers[id]));
    for (const id of Object.keys(FIELD_LABELS)) {
      if (id in FLAGS && current && current[id] === undefined) groups.Render.hidden = true;
      wrappers[id].hidden = current && current[DATA_KEYS[id] || id] === undefined;
    }
  }

  function formItem() {
    const color = (id) => {
      const [a, r, g, b] = value(id).split(",");
      return { a, r, g, b };
    };
    return { ...current, name: value("name"), action_type: value("action_type"), texture: value("texture"), texture_x: value("texture_x"), texture_y: value("texture_y"),
      spread_type: value("spread_type"), item_kind: value("item_kind"), audio_volume: value("audio_volume"), val2: value("val2"), clothing_type: value("clothing_type"), item_category: value("item_category"),
      seed_base: value("seed_base"), seed_overlay: value("seed_overlay"), seed_color: color("seed_color"), seed_overlay_color: color("seed_overlay_color") };
  }

  function header() {
    document.getElementById("edit_name").textContent = value("name") || "Unnamed item";
    const type = ENUMS.action_type[value("action_type")] || `Unknown (${value("action_type")})`;
    document.getElementById("edit_meta").textContent = `ID ${value("item_id")} · ${type}`;
    ItemIcons.draw(document.getElementById("edit_icon"), formItem(), { effects: true });
  }

  function changed(id) {
    if (id === "action_type") layout();
    if (id === "data_version_15") syncers.data_version_15();
    if (id === "str_version_15" || (PREVIEW_FIELDS.includes(id) && id !== "name")) drawChair();
    if (id === "item_id" || PREVIEW_FIELDS.includes(id)) header();
  }

  return {
    value,
    item: formItem,
    set(values) {
      for (const [id, v] of Object.entries(values)) { controls[id].value = v; syncers[id]?.(); }
      drawChair();
      header();
    },
    open(index) {
      current = data_json.items[index];
      Object.values(syncers).forEach((sync) => sync());
      layout();
      advanced.open = false;
      header();
      root.scrollTop = 0;
    },
  };
})();

window.onItemEditOpened = (index) => ItemForm.open(index);
