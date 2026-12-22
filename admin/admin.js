{
  const $ = (id) => document.getElementById(id);
  const STATUSES = ["New", "Confirmed", "Shipped", "Delivered", "Cancelled"];
  const KEY = "rigware-admin";
  let token = sessionStorage.getItem(KEY) || "";
  let orders = [];
  let filter = "New";

  const date = (iso) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Dhaka" });
  // Customers type these details, so they are only ever added as text, never as HTML.
  const node = (tag, props = {}, ...children) => {
    const element = Object.assign(document.createElement(tag), props);
    element.append(...children);
    return element;
  };

  const signOut = (message = "") => {
    token = "";
    orders = [];
    sessionStorage.removeItem(KEY);
    $("list").replaceChildren();
    $("login-wrong").textContent = message;
    route();
  };
  const ask = async (action, body) => {
    try { return await Store.api(action, { ...body, token }); }
    catch (error) {
      if (error.code === "signed_out") signOut("You were signed out. Sign in again.");
      throw error;
    }
  };

  function route() {
    const shop = location.hash === "#shop";
    $("login").hidden = Boolean(token);
    $("nav").hidden = !token;
    $("orders-view").hidden = !token || shop;
    $("shop-view").hidden = !token || !shop;
    document.querySelectorAll("#nav a[href^='#']").forEach((a) => {
      if (a.hash === (shop ? "#shop" : "#orders")) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
  }

  function fillShop(settings) {
    for (const id of ["price", "deliveryDhaka", "deliveryOutside"]) $(id).value = settings[id] ?? "";
    $("inStock").checked = settings.inStock;
    $("setup").hidden = ["price", "deliveryDhaka", "deliveryOutside"].every((id) => settings[id] !== null);
  }

  async function load() {
    $("loading").hidden = orders.length > 0;
    $("refresh").disabled = true;
    $("refresh").textContent = "Refreshing…";
    $("orders-wrong").textContent = "";
    try {
      const data = await ask("adminOrders");
      orders = data.orders;
      $("sheet").href = data.sheet;
      fillShop(data.settings);
      draw();
    } catch (error) {
      if (token) $("orders-wrong").textContent = error.message;
    }
    $("loading").hidden = true;
    $("refresh").disabled = false;
    $("refresh").textContent = "Refresh";
  }

  function draw() {
    $("tabs").replaceChildren(...[...STATUSES, "All"].map((status) => {
      const n = status === "All" ? orders.length : orders.filter((o) => o.status === status).length;
      const button = node("button", { type: "button", textContent: `${status} (${n})` });
      button.setAttribute("aria-pressed", status === filter);
      button.addEventListener("click", () => { filter = status; draw(); $("tabs").querySelector("[aria-pressed=true]").focus(); });
      return button;
    }));
    // A search looks through every order, whichever tab is open.
    const words = $("search").value.trim().toLowerCase();
    const shown = orders.filter((o) => (words
      ? [o.number, o.name, o.phone, o.address].some((v) => v.toLowerCase().includes(words))
      : filter === "All" || o.status === filter));
    $("none").hidden = shown.length > 0;
    $("none").textContent = words ? "No orders match that search." : !orders.length ? "No orders yet. New ones show up here and in your email." : `No ${filter === "All" ? "" : `${filter.toLowerCase()} `}orders.`;
    $("list").replaceChildren(...shown.map(card));
  }

  function card(order) {
    const items = order.items.map((i) => `${i.qty} × ${i.name}`).join(", ");
    const summary = node("summary", {},
      node("b", { textContent: order.number }), node("span", { textContent: order.name }),
      node("span", { className: "sum-items", textContent: `${items}, ${date(order.placed)}` }),
      node("span", { className: "sum-total", textContent: Store.money(order.total) }),
      node("span", { className: `status ${order.status}`, textContent: order.status }));
    const box = node("details", {}, summary);
    // Built when opened, so a long list stays quick.
    box.addEventListener("toggle", () => { if (box.open && box.children.length === 1) box.append(details(order)); });
    return node("li", {}, box);
  }

  function details(order) {
    const rows = [
      ["Phone", order.phone], ["Area", order.area], ["Address", order.address], ["Note", order.note || "None"],
      ["Items", order.items.map((i) => `${i.qty} × ${i.name} at ${Store.money(i.price)}`).join("\n")],
      ["Delivery", Store.money(order.delivery)], ["To collect", `${Store.money(order.total)}, ${order.payment.toLowerCase()}`],
      ["History", order.history.map((h) => `${h.status}, ${date(h.at)}`).join("\n")],
    ];
    const left = node("div", {}, node("dl", {}, ...rows.map(([k, v]) => node("div", {}, node("dt", { textContent: k }), node("dd", { textContent: v })))));
    if (order.emailSent !== "Yes") left.append(node("p", { className: "unsent", textContent: "The email for this order wasn’t sent." }));
    left.append(node("div", { className: "contact" },
      node("a", { className: "btn ghost", href: `tel:${order.phone}`, textContent: "Call" }),
      node("a", { className: "btn ghost", href: `https://wa.me/88${order.phone}?text=${encodeURIComponent(`Hi ${order.name}, this is RIGWARE about your order ${order.number}.`)}`, target: "_blank", rel: "noopener", textContent: "WhatsApp" })));

    const field = (label, control, help) => {
      control.id = `${label.split(" ")[0]}-${order.number}`;
      return node("div", { className: "field" }, node("label", { htmlFor: control.id, textContent: label }), control, ...(help ? [node("small", { textContent: help })] : []));
    };
    const status = node("select", {}, ...STATUSES.map((s) => node("option", { value: s, textContent: s, selected: s === order.status })));
    const message = node("textarea", { rows: 2, maxLength: 300, value: order.message });
    const note = node("textarea", { rows: 2, maxLength: 1000, value: order.privateNote });
    const save = node("button", { className: "btn black", textContent: "Save order" });
    const wrong = node("p", { className: "wrong after" });
    wrong.setAttribute("role", "alert");
    const form = node("form", {}, field("Status", status),
      field("Message to customer", message, "Shows on their tracking page. For example, the courier and its tracking code."),
      field("Private note", note, "Only you see this."), save, wrong);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      save.disabled = true;
      save.textContent = "Saving…";
      wrong.textContent = "";
      try {
        const updated = await ask("adminUpdate", { number: order.number, status: status.value, message: message.value, privateNote: note.value });
        orders = orders.map((o) => (o.number === updated.number ? updated : o));
        draw();
        toast(`${updated.number} saved as ${updated.status.toLowerCase()}`);
      } catch (error) {
        wrong.textContent = error.message;
        save.disabled = false;
        save.textContent = "Save order";
      }
    });
    return node("div", { className: "open" }, left, form);
  }

  function toast(text) {
    let box = $("added");
    if (!box) {
      box = node("div", { id: "added", className: "added" });
      box.setAttribute("role", "status");
      document.body.append(box);
    }
    box.style.padding = "16px 20px";
    box.textContent = text;
    box.classList.add("on");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => box.classList.remove("on"), 4000);
  }

  $("login").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("in").disabled = true;
    $("in").textContent = "Signing in…";
    $("login-wrong").textContent = "";
    try {
      ({ token } = await Store.api("login", { password: $("password").value }));
      sessionStorage.setItem(KEY, token);
      $("password").value = "";
      route();
      load();
    } catch (error) {
      $("login-wrong").textContent = error.message;
    }
    $("in").disabled = false;
    $("in").textContent = "Sign in";
  });

  $("shop-view").addEventListener("submit", async (e) => {
    e.preventDefault();
    const amount = (id) => ($(id).value.trim() ? Number($(id).value.replace(/[,৳\s]/g, "")) : NaN);
    const body = { inStock: $("inStock").checked };
    const names = { price: "the price", deliveryDhaka: "delivery inside Dhaka", deliveryOutside: "delivery outside Dhaka" };
    $("shop-note").className = "after wrong";
    for (const [id, name] of Object.entries(names)) {
      body[id] = amount(id);
      const bad = !Number.isInteger(body[id]) || body[id] < (id === "price" ? 1 : 0);
      $(id).setAttribute("aria-invalid", bad);
      if (bad) {
        $("shop-note").textContent = `Enter ${name} as a whole number, like 1500.`;
        $(id).focus();
        return;
      }
    }
    $("save").disabled = true;
    $("save").textContent = "Saving…";
    try {
      fillShop(await ask("adminSettings", body));
      $("shop-note").className = "after";
      $("shop-note").textContent = "Saved. The shop now shows these amounts.";
    } catch (error) {
      $("shop-note").textContent = error.message;
    }
    $("save").disabled = false;
    $("save").textContent = "Save changes";
  });

  $("search").addEventListener("input", draw);
  $("refresh").addEventListener("click", load);
  $("out").addEventListener("click", () => signOut());
  addEventListener("hashchange", route);
  route();
  if (token) load();
}
