{
  // One knob for each block in the Nanocore chain.
  const blocks = [
    ["FX1", "Gate and compressor", "Cuts the noise between notes, or evens out loud and quiet ones."],
    ["FX2", "Drive and filter", "Boosts, overdrives, wahs and pitch effects."],
    ["AMP", "30 amp slots", "25 guitar and 5 bass models. Swap any slot for a NAM or RESONA capture of a real amp."],
    ["CAB", "30 cab slots", "25 guitar and 5 bass cabinets. Swap any slot for your own IR."],
    ["DEL", "Delay", "Echoes, from clean digital repeats to reverse and lo-fi."],
    ["MOD", "Modulation", "Chorus, phaser, flanger, tremolo and vibrato."],
    ["REV", "Reverb", "Room, plate, hall, spring, shimmer and more."],
    ["EQ", "EQ", "Three layouts, with 3, 6 or 8 bands."],
  ];
  const angles = [-60, 50, -25, 80, -45, 35, 110, -85];
  const knobs = document.getElementById("knobs");
  const show = (n) => {
    [...knobs.children].forEach((b, i) => b.setAttribute("aria-pressed", i === n));
    document.getElementById("block-name").textContent = blocks[n][1];
    document.getElementById("block-text").textContent = blocks[n][2];
  };
  knobs.innerHTML = blocks.map(([code], i) => `<button type="button" class="knob" style="--a:${angles[i]}deg"><i></i>${code}</button>`).join("");
  [...knobs.children].forEach((b, i) => b.addEventListener("click", () => show(i)));
  show(2);
}
