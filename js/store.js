// Shared by every page: the cart, live prices, and calls to the order backend.
window.Store = (() => {
  const MAX_QTY = 10;
  const PRODUCTS = { nanocore: { name: "Nanocore", image: "nanocore/img/front.webp" } };
  const root = new URL("..", document.currentScript.src);

  const read = (key, fallback) => {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
  };
  const write = (key, value) => {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private browsing: nothing is remembered */ }
  };

  async function api(action, body = {}) {
    if (!window.RIGWARE.api) throw Object.assign(new Error("Online ordering isn’t open yet. Message us to order."), { code: "closed" });
    let answer;
    try {
      // Sent as plain text because Google Apps Script can't answer the browser's check for JSON requests.
      const response = await fetch(window.RIGWARE.api, { method: "POST", body: JSON.stringify({ ...body, action }), signal: AbortSignal.timeout(45000) });
      answer = await response.json();
    } catch {
      throw Object.assign(new Error("We couldn’t reach the shop. Check your connection and try again."), { code: "offline" });
    }
    if (!answer.ok) throw Object.assign(new Error(answer.message), { code: answer.code });
    return answer.data;
  }

  // Cart: { nanocore: 2 }
  let cart = {};
  const loadCart = () => {
    const saved = read("rigware-cart", {});
    cart = Object.fromEntries(Object.keys(PRODUCTS)
      .map((id) => [id, Math.min(MAX_QTY, Math.floor(Number(saved?.[id])))])
      .filter(([, qty]) => qty > 0));
  };
  loadCart();
  const count = () => Object.values(cart).reduce((a, b) => a + b, 0);
  const setQty = (id, qty) => {
    if (qty > 0) cart[id] = Math.min(MAX_QTY, qty);
    else delete cart[id];
    write("rigware-cart", cart);
    showCount();
    document.dispatchEvent(new Event("cart"));
  };

  const money = (n) => `৳${n.toLocaleString("en-US")}`;
  const showCount = () => document.querySelectorAll("[data-cart-count]").forEach((e) => {
    e.textContent = count() || "";
    e.closest("a").setAttribute("aria-label", `Cart, ${count()} ${count() === 1 ? "item" : "items"}`);
  });

  // The last price seen shows at once, then the live one replaces it.
  let catalog = window.RIGWARE.api ? read("rigware-catalog", null) : { open: false };
  const showCatalog = () => {
    const state = !catalog ? "loading" : !catalog.open ? "closed" : !catalog.inStock ? "out" : "open";
    document.documentElement.dataset.shop = state;
    const price = { loading: "Checking the price…", closed: "Price coming soon" }[state] || money(catalog.price);
    document.querySelectorAll("[data-price]").forEach((e) => { e.textContent = price; });
    document.querySelectorAll("[data-add]").forEach((b) => {
      b.hidden = state === "closed";
      b.disabled = state !== "open";
      b.textContent = state === "out" ? "Out of stock" : "Add to cart";
    });
    document.querySelectorAll("[data-ask]").forEach((a) => { a.hidden = state !== "closed" && state !== "out"; });
    document.dispatchEvent(new Event("catalog"));
  };
  const setCatalog = (next) => {
    catalog = next;
    write("rigware-catalog", next);
    showCatalog();
  };
  const refresh = async () => {
    try { setCatalog(await api("catalog")); } catch { if (!catalog) { catalog = { open: false }; showCatalog(); } }
  };

  const added = (button) => {
    let note = document.getElementById("added");
    if (!note) {
      note = Object.assign(document.createElement("div"), { id: "added", className: "added" });
      note.setAttribute("role", "status");
      document.body.append(note);
    }
    note.innerHTML = `<span></span><a href="${new URL("cart.html", root)}">Go to cart</a>`;
    note.firstChild.textContent = `${count()} × ${PRODUCTS[button.dataset.add].name} in your cart`;
    note.classList.add("on");
    clearTimeout(added.timer);
    added.timer = setTimeout(() => note.classList.remove("on"), 6000);
  };

  const start = () => {
    showCount();
    showCatalog();
    document.querySelectorAll("[data-add]").forEach((b) => b.addEventListener("click", () => {
      setQty(b.dataset.add, (cart[b.dataset.add] || 0) + 1);
      added(b);
    }));
    if (window.RIGWARE.api) refresh();
  };
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", start) : start();
  addEventListener("storage", (e) => {
    if (e.key !== "rigware-cart") return;
    loadCart();
    showCount();
    document.dispatchEvent(new Event("cart"));
  });

  return { MAX_QTY, PRODUCTS, api, money, read, write, setQty, refresh, get cart() { return { ...cart }; }, get catalog() { return catalog; } };
})();
