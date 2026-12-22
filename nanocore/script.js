{
  const $ = (id) => document.getElementById(id);

  // Product breakdown. The last two values place each number, in pixels of the 903 x 757
  // photo. They sit on blank casing beside the part, so nothing is covered.
  const parts = [
    ["Headphones", "3.5mm stereo, drives 16Ω headphones", 106, 190],
    ["Output", "6.35mm TS mono, 100Ω", 178, 151],
    ["Input", "6.35mm TS mono, 1MΩ, with its own gain", 332, 116],
    ["Display", "320×240, with themes you can swap", 152, 470],
    ["USB-C", "Charging, data and driverless recording", 637, 99],
    ["Power", "1300mAh battery, about 9-10 hours", 738, 58],
    ["Master", "Upper knob", 732, 164],
    ["Selector", "Lower knob", 714, 425],
  ];
  const color = (i) => `--c:var(--${i < 4 ? "pink" : "green"})`;
  const item = ([name, text], i) =>
    `<li><button type="button" class="part" data-part="${i}" style="${color(i)}"><b><i>${i + 1}</i> ${name}</b><span>${text}</span></button></li>`;
  $("parts-left").innerHTML = parts.slice(0, 4).map(item).join("");
  $("parts-right").innerHTML = parts.slice(4).map((p, i) => item(p, i + 4)).join("");
  $("pins").innerHTML = parts
    .map(([name, , x, y], i) =>
      `<button type="button" class="pin" data-part="${i}" aria-label="${name}" style="${color(i)};left:${(x / 903) * 100}%;top:${(y / 757) * 100}%"><i>${i + 1}</i></button>`)
    .join("");
  const partButtons = document.querySelectorAll("[data-part]");
  const showPart = (n) => partButtons.forEach((b) => b.classList.toggle("on", b.dataset.part === n));
  partButtons.forEach((b) => {
    for (const type of ["pointerenter", "focus", "click"]) b.addEventListener(type, () => showPart(b.dataset.part));
  });

  // Effects
  const effects = [
    ["FX1", "Dynamics", "Stabilizes input dynamics and controls stage noise.", "Noise Gate, Auto Gate, Compressor + Gate, Compressor"],
    ["FX2", "Drive & Filter", "Everything from boost to character-heavy front-end shaping.", "Classic stomp, Exciter, Pitch shift, Dynamic wah, Auto-filter wah"],
    ["AMP", "Amp Models", "30 slots, and each one can load a RESONA tone capture file.", "25 guitar amps, 5 bass amps"],
    ["CAB", "Cab Models", "30 slots with built-in cabinets, plus third-party IR import.", "Guitar cabinets, Bass cabinets, Your own IRs"],
    ["DEL", "Delay", "Rhythmic space and experimental atmosphere.", "BBD, Digital, Duck, Ice, Reverse, Lofi, Smear, Mod"],
    ["MOD", "Modulation", "Movement for clean parts, leads and background textures.", "Chorus, Phaser, Flanger, Tremolo, Vibrato"],
    ["REV", "Reverb", "From natural spaces to atmospheric layers.", "Room, Plate, Hall, Concert, Spring, Shimmer, Cloud"],
    ["EQ", "EQ", "Three band layouts for fast tone shaping and finer live correction.", "EQ3, EQ6, EQ8"],
  ];
  $("sprites").innerHTML = effects
    .map(([code, name]) => `<button type="button"><img src="img/fx-${code.toLowerCase()}.webp" width="416" height="332" alt="${code}, ${name}"></button>`)
    .join("");
  const press = (box, n) => [...box.children].forEach((b, i) => b.setAttribute("aria-pressed", i === n));
  const showEffect = (n) => {
    const [code, name, text, types] = effects[n];
    press($("sprites"), n);
    $("fx-code").textContent = code;
    $("fx-name").textContent = name;
    $("fx-text").textContent = text;
    $("fx-types").innerHTML = types.split(", ").map((t) => `<li>${t}</li>`).join("");
  };
  [...$("sprites").children].forEach((b, i) => b.addEventListener("click", () => showEffect(i)));
  showEffect(2);

  // Screen themes
  const themes = [["Candy UI", "candy"], ["Studio Wood", "wood"], ["Desert Sky", "desert"], ["Neon Night", "neon"]];
  $("picks").innerHTML = themes.map(([name]) => `<button type="button">${name}</button>`).join("");
  const showTheme = (n) => {
    press($("picks"), n);
    $("screen").src = `img/screen-${themes[n][1]}.webp`;
  };
  [...$("picks").children].forEach((b, i) => b.addEventListener("click", () => showTheme(i)));
  showTheme(3);

  // 25 guitar + 5 bass models
  document.querySelectorAll("[data-bits]").forEach((box) => {
    box.innerHTML = Array.from({ length: 30 }, (_, i) => `<i${i > 24 ? ' class="bass"' : ""}></i>`).join("");
  });

  // Gallery: photos first, then the 3D model takes over once it has loaded.
  let model = null;
  const slides = $("slides");
  const photos = [...slides.children];
  const go = (n) => slides.scrollTo({ left: n * slides.clientWidth });
  const current = () => Math.round(slides.scrollLeft / slides.clientWidth);
  $("thumbs").innerHTML = photos.map((p) => `<button type="button"><img src="${p.getAttribute("src")}" alt="${p.alt}"></button>`).join("");
  [...$("thumbs").children].forEach((b, i) => b.addEventListener("click", () => (model ? model.show(i) : go(i))));
  slides.addEventListener("scroll", () => press($("thumbs"), current()));
  slides.addEventListener("keydown", (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    go(Math.min(photos.length - 1, Math.max(0, current() + step)));
  });
  press($("thumbs"), 0);
  const stage = $("model");
  new IntersectionObserver(async ([entry], watcher) => {
    if (!entry.isIntersecting) return;
    watcher.disconnect();
    try {
      const { start } = await import("./model.js");
      model = await start(stage, (n) => {
        press($("thumbs"), n);
        if (n < 0) stage.classList.add("turned");
      });
      model.show(current()); // keep the picture chosen while the model was loading
      slides.hidden = true;
      stage.hidden = false;
    } catch (error) {
      console.warn("The 3D view could not start, so the photos stay.", error);
    }
  }, { rootMargin: "600px" }).observe($("gallery"));
}
