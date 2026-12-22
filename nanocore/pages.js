{
  const $ = (id) => document.getElementById(id);
  // One pressed button at a time in a row of buttons.
  const choose = (box, onChange) => {
    const buttons = [...box.children];
    buttons.forEach((b) => b.addEventListener("click", () => {
      buttons.forEach((x) => x.setAttribute("aria-pressed", x === b));
      onChange(b);
    }));
  };

  // Tones: filter by type, instrument and words
  if ($("tones")) {
    const cards = [...$("tones").children];
    let type = "All";
    let plays = "All";
    const update = () => {
      const words = $("find").value.trim().toLowerCase();
      let shown = 0;
      cards.forEach((card) => {
        const ok = (type === "All" || card.dataset.type === type)
          && (plays === "All" || card.dataset.for === plays)
          && card.textContent.toLowerCase().includes(words);
        card.hidden = !ok;
        shown += ok;
      });
      $("count").textContent = shown ? `${shown} ${shown === 1 ? "tone" : "tones"}` : "No tones match. Try another filter or word.";
    };
    choose($("types"), (b) => { type = b.textContent; update(); });
    choose($("plays"), (b) => { plays = b.textContent; update(); });
    $("find").addEventListener("input", update);
  }

  // Downloads: show the files for one goal
  if ($("files")) {
    choose($("goals"), (b) => {
      [...$("files").children].forEach((row) => {
        row.hidden = !!b.dataset.goal && !row.dataset.goal.split(" ").includes(b.dataset.goal);
      });
    });
  }

  // Support: copy an address
  document.querySelectorAll("[data-copy]").forEach((b) => b.addEventListener("click", async () => {
    const address = $(b.dataset.copy);
    try {
      await navigator.clipboard.writeText(address.textContent);
      b.textContent = "Copied";
    } catch {
      getSelection().selectAllChildren(address);
      b.textContent = "Selected, now copy it";
    }
    setTimeout(() => { b.textContent = "Copy address"; }, 2000);
  }));
}
