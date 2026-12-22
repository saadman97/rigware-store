{
  const $ = (id) => document.getElementById(id);
  const form = $("form");
  let requestId = "";
  let sending = false;

  const area = () => form.elements.area.value;
  const amounts = () => {
    const shop = Store.catalog;
    if (!shop?.open) return {};
    const subtotal = Object.values(Store.cart).reduce((a, b) => a + b, 0) * shop.price;
    const delivery = { dhaka: shop.deliveryDhaka, outside: shop.deliveryOutside }[area()];
    return { subtotal, delivery, total: delivery === undefined ? undefined : subtotal + delivery };
  };

  function draw() {
    const cart = Object.entries(Store.cart);
    const shop = Store.catalog;
    $("empty").hidden = cart.length > 0;
    $("checkout").hidden = cart.length === 0;

    const focused = document.activeElement?.dataset?.step;
    $("lines").innerHTML = cart.map(([id, qty]) => {
      const { name, image } = Store.PRODUCTS[id];
      return `<div class="line"><img src="${image}" alt=""><div><h3>${name}</h3>
        <div class="qty"><button type="button" data-id="${id}" data-step="-1" aria-label="One less"${qty === 1 ? " disabled" : ""}>−</button><output>${qty}</output><button type="button" data-id="${id}" data-step="1" aria-label="One more"${qty >= Store.MAX_QTY ? " disabled" : ""}>+</button></div>
        <button type="button" class="plain" data-id="${id}" data-step="remove">Remove</button></div>
        <strong>${shop?.open ? Store.money(qty * shop.price) : ""}</strong></div>`;
    }).join("");
    if (focused) $("lines").querySelector(`[data-step="${focused}"]:not(:disabled)`)?.focus();

    const { subtotal, delivery, total } = amounts();
    const waiting = shop ? "Not set yet" : "Checking…";
    $("subtotal").textContent = subtotal === undefined ? waiting : Store.money(subtotal);
    $("delivery").textContent = delivery === undefined ? (shop?.open ? "Choose an area" : waiting) : Store.money(delivery);
    $("total").textContent = total === undefined ? "–" : Store.money(total);
    document.querySelectorAll("[data-fee]").forEach((e) => { e.textContent = shop?.open ? `${Store.money(shop[e.dataset.fee])} delivery` : ""; });

    const closed = shop && (!shop.open || !shop.inStock);
    $("place").hidden = closed;
    $("ask").hidden = !closed;
    $("place").disabled = sending || !shop;
    if (closed) $("alert").textContent = shop.open ? "Nanocore is out of stock right now. Message us to ask when it’s back." : "Online ordering isn’t open yet. Message us to order.";
  }

  $("lines").addEventListener("click", (e) => {
    const { id, step } = e.target.dataset;
    if (!id || sending) return;
    Store.setQty(id, step === "remove" ? 0 : Store.cart[id] + Number(step));
  });

  const digits = (s) => s.replace(/[০-৯]/g, (d) => d.charCodeAt(0) - 0x09e6).replace(/[\s()+.-]/g, "").replace(/^(00)?88(?=01)/, "");
  const checks = {
    name: (v) => (v.length < 2 ? "Enter your name." : ""),
    phone: (v) => (/^01[3-9]\d{8}$/.test(digits(v)) ? "" : "Enter an 11-digit mobile number, like 01712345678."),
    area: (v) => (v ? "" : "Choose your delivery area."),
    address: (v) => (v.length < 10 ? "Enter your full address, with house, road, area and district." : ""),
  };
  const check = (name) => {
    const wrong = checks[name](form.elements[name].value.trim());
    $(`${name}-wrong`).textContent = wrong;
    if (name !== "area") form.elements[name].setAttribute("aria-invalid", Boolean(wrong));
    return !wrong;
  };
  form.addEventListener("focusout", (e) => { if (checks[e.target.name] && e.target.name !== "area" && e.target.value) check(e.target.name); });
  form.addEventListener("input", (e) => {
    if (checks[e.target.name] && $(`${e.target.name}-wrong`).textContent) check(e.target.name);
    requestId = ""; // different details make a different order
    if (e.target.name === "area") draw();
  });
  document.addEventListener("cart", () => { requestId = ""; draw(); });
  document.addEventListener("catalog", draw);

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (sending) return;
    $("alert").textContent = "";
    const bad = Object.keys(checks).filter((name) => !check(name));
    if (bad.length) {
      const first = form.elements[bad[0]];
      (first.focus ? first : first[0]).focus();
      return;
    }
    // Kept for a retry, so an order that got through on a dropped connection isn't placed twice.
    requestId ||= Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
    const value = (name) => form.elements[name].value.trim();
    const order = {
      requestId, name: value("name"), phone: value("phone"), area: area(), address: value("address"), note: value("note"), website: value("website"),
      items: Object.entries(Store.cart).map(([id, qty]) => ({ id, qty })), total: amounts().total,
    };
    sending = true;
    form.inert = true;
    $("place").textContent = "Placing your order…";
    draw();
    try {
      const { number } = await Store.api("order", order);
      Store.write("rigware-orders", [number, ...Store.read("rigware-orders", [])].slice(0, 20));
      Object.keys(Store.cart).forEach((id) => Store.setQty(id, 0));
      try { sessionStorage.setItem("rigware-placed", number); } catch { /* the order still shows, without the thank-you */ }
      location.href = `track.html#${number}`;
    } catch (error) {
      if (["price_changed", "out_of_stock", "closed"].includes(error.code)) await Store.refresh();
      $("alert").textContent = error.message;
      sending = false;
      form.inert = false;
      $("place").textContent = "Place order";
      draw();
    }
  });
  draw();
}
