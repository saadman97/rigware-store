{
  const $ = (id) => document.getElementById(id);
  const date = (iso) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Dhaka" });
  const stops = [["New", "Order placed"], ["Confirmed", "Confirmed"], ["Shipped", "On the way"], ["Delivered", "Delivered"]];
  const titles = { New: "We have your order", Confirmed: "Your order is confirmed", Shipped: "Your order is on the way", Delivered: "Your order was delivered", Cancelled: "This order was cancelled" };
  const node = (tag, text, className = "") => Object.assign(document.createElement(tag), { textContent: text, className });

  function show(order) {
    $("result-title").textContent = titles[order.status] || order.status;
    const when = (status) => order.history.findLast((h) => h.status === status)?.at;
    const reached = stops.findIndex(([status]) => status === order.status);
    const list = order.status === "Cancelled" ? [stops[0], ["Cancelled", "Cancelled"]] : stops;
    $("stops").replaceChildren(...list.map(([status, label], i) => {
      const done = order.status === "Cancelled" || i <= reached;
      const item = node("li", "", done ? "done" : "");
      item.append(node("b", label), done && when(status) ? date(when(status)) : "");
      if (done) item.append(node("span", " (done)", "sr"));
      return item;
    }));
    $("message").hidden = !order.message;
    $("message").replaceChildren(node("b", "Message from RIGWARE"), order.message);
    const rows = [
      ["Order number", order.number], ["Ordered", date(order.placed)],
      ...order.items.map((i) => [`${i.qty} × ${i.name}`, Store.money(i.qty * i.price)]),
      ["Delivery", Store.money(order.delivery)], ["Payment", order.payment], ["Total", Store.money(order.total)],
    ];
    $("totals").replaceChildren(...rows.map(([name, value], i) => {
      const row = node("div", "", i === rows.length - 1 ? "total" : "");
      row.append(node("dt", name), node("dd", value));
      return row;
    }));
    $("result").hidden = false;
  }

  let latest = 0;
  async function track(number) {
    const ask = ++latest;
    $("wrong").textContent = "";
    $("result").hidden = true;
    $("number").value = number;
    $("go").disabled = true;
    $("go").textContent = "Checking…";
    try {
      const order = await Store.api("track", { number });
      if (ask === latest) show(order);
    } catch (error) {
      if (ask === latest) $("wrong").textContent = error.message;
    }
    if (ask !== latest) return;
    $("go").disabled = false;
    $("go").textContent = "Track order";
  }

  function open() {
    const number = decodeURIComponent(location.hash.slice(1));
    let placed = "";
    try { placed = sessionStorage.getItem("rigware-placed"); sessionStorage.removeItem("rigware-placed"); } catch { /* no thank-you */ }
    const justPlaced = Boolean(number) && placed === number;
    $("placed").hidden = !justPlaced;
    $("intro").hidden = $("find").hidden = justPlaced;
    if (justPlaced) {
      $("placed-number").textContent = number;
      $("placed").focus();
    }
    if (number) track(number);
  }

  $("find").addEventListener("submit", (e) => {
    e.preventDefault();
    const number = $("number").value.trim();
    if (!number || /^rw-?$/i.test(number)) {
      $("wrong").textContent = "Enter your order number. It looks like RW-7K2MXPQ4.";
      $("number").focus();
    } else if (`#${encodeURIComponent(number)}` === location.hash) track(number);
    else location.hash = encodeURIComponent(number);
  });
  $("copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText($("placed-number").textContent);
      $("copy").textContent = "Copied";
    } catch {
      getSelection().selectAllChildren($("placed-number"));
      $("copy").textContent = "Selected. Copy it now";
    }
  });

  const mine = Store.read("rigware-orders", []);
  $("mine").hidden = !mine.length;
  $("mine-list").replaceChildren(...mine.map((number) => {
    const item = node("li", "");
    const button = node("button", number, "plain");
    button.type = "button";
    button.addEventListener("click", () => { if (location.hash === `#${number}`) track(number); else location.hash = number; scrollTo({ top: 0 }); });
    item.append(button);
    return item;
  }));
  addEventListener("hashchange", open);
  open();
}
