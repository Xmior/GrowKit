// Music panel of the world viewer: play the open world's sheet music and save it as MIDI.
(() => {
  const $ = (id) => document.getElementById(id);
  const root = document.documentElement.dataset.root ?? "";
  const play = WorldMusic.player(root);
  let current = null, world = null, at = -1;

  play.onStep = (i, st) => {
    if (!current || !st) return;
    at = i;
    if ($("wv_follow").checked) WorldView.keepInView(st.x * 32, st.band * 32, 32, 14 * 32);
    else WorldView.redraw();
  };
  WorldView.addOverlay((ctx, TILE, cam) => {
    if (!current || at < 0 || !play.playing()) return;
    const st = current.steps[at]; if (!st) return;
    const h = Math.min(14, world.height - st.band);
    ctx.fillStyle = "rgb(255 255 102 / .28)"; ctx.fillRect(st.x * TILE, st.band * TILE, TILE, h * TILE);
    ctx.strokeStyle = "#ff6"; ctx.lineWidth = 2 / cam.z; ctx.strokeRect(st.x * TILE, st.band * TILE, TILE, h * TILE);
    ctx.fillStyle = "rgb(255 255 255 / .5)";
    for (const n of st.notes) ctx.fillRect(n.x * TILE, n.y * TILE, TILE, TILE);
  });

  function stop() { play.stop(); at = -1; $("wv_play").textContent = "Play"; WorldView.redraw(); }

  document.addEventListener("worldview:open", (e) => {
    stop();
    world = e.detail.world;
    const items = e.detail.items;
    current = WorldMusic.song(world, (id) => items[id]);
    const notes = current.steps.reduce((a, s) => a + s.notes.length, 0);
    $("wv_music").hidden = !notes;
    if (!notes) return;
    const insts = [...new Set(current.steps.flatMap((s) => s.notes.map((n) => n.inst)))].map((i) => WorldMusic.INSTRUMENTS[i].name);
    const secs = current.steps.length * current.step;
    $("wv_music_info").textContent = `${notes} notes over ${current.steps.length} steps · ${current.bpm} BPM · ${Math.floor(secs / 60)}:${String(Math.round(secs % 60)).padStart(2, "0")} · ${insts.join(", ")}`;
  });

  $("wv_play").onclick = async () => {
    if (!current) return;
    if (play.playing()) return stop();
    $("wv_play").textContent = "Loading...";
    await play.play(current);
    $("wv_play").textContent = "Stop";
  };
  const vol = $("wv_volume");
  vol.value = localStorage.getItem("wv_music_volume") ?? 80;
  play.setVolume(vol.value / 100);
  vol.oninput = () => { play.setVolume(vol.value / 100); localStorage.setItem("wv_music_volume", vol.value); };
  $("wv_midi").onclick = () => {
    if (!current) return;
    const bytes = WorldMusic.toMidi(current, world.name);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([bytes], { type: "audio/midi" }));
    a.download = `${world.name}.mid`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
})();
