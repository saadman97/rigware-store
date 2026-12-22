const test = require("node:test");
const assert = require("node:assert/strict");
const { load } = require("./google.js");

let id = 0;
const order = (extra) => ({
  action: "order", name: "Rafi Ahmed", phone: "01712345678", area: "dhaka", address: "House 1, Road 2, Dhanmondi, Dhaka", note: "",
  items: [{ id: "nanocore", qty: 2 }], total: 2080, requestId: `request-number-${++id}`, ...extra,
});
const open = () => {
  const app = load();
  const { token } = app.call({ action: "login", password: app.password }).data;
  app.admin = (body) => app.call({ token, ...body });
  app.admin({ action: "adminSettings", price: 1000, deliveryDhaka: 80, deliveryOutside: 150, inStock: true });
  return app;
};

test("takes no orders until the price and delivery charges are set", () => {
  const app = load();
  assert.equal(app.call({ action: "catalog" }).data.open, false);
  assert.equal(app.call(order()).code, "closed");
});

test("saves an order, emails it, and lets the customer track it", () => {
  const app = open();
  const placed = app.call(order({ note: "=HYPERLINK(1)", phone: "+880 1712-345678" }));
  assert.match(placed.data.number, /^RW-[2-9A-Z]{8}$/);
  assert.equal(placed.data.total, 2080);
  const [saved] = app.admin({ action: "adminOrders" }).data.orders;
  assert.equal(saved.phone, "01712345678");
  assert.equal(saved.note, "=HYPERLINK(1)");
  assert.equal(saved.emailSent, "Yes");
  assert.equal(app.state.emails[0].to, "rigwarebd@gmail.com");
  assert.ok(app.state.emails[0].body.includes("01712345678"));
  const tracked = app.call({ action: "track", number: placed.data.number.toLowerCase().replace("-", " ") }).data;
  assert.equal(tracked.status, "New");
  for (const secret of ["name", "phone", "address", "note", "privateNote", "requestId"]) assert.ok(!(secret in tracked), secret);
});

test("works out the total itself", () => {
  const app = open();
  assert.equal(app.call(order({ total: 1 })).code, "price_changed");
  assert.equal(app.call(order({ area: "outside", total: 2150 })).ok, true);
});

test("the same request twice is one order", () => {
  const app = open();
  const body = order();
  assert.equal(app.call(body).data.number, app.call(body).data.number);
  assert.equal(app.state.rows.length, 2);
  assert.equal(app.state.emails.length, 1);
});

test("keeps the order when the email fails", () => {
  const app = open();
  app.state.mailFails = true;
  assert.equal(app.call(order()).ok, true);
  assert.equal(app.admin({ action: "adminOrders" }).data.orders[0].emailSent, "No");
  assert.equal(app.state.locked, false);
});

test("refuses bad orders", () => {
  const app = open();
  const bad = [{ name: "" }, { phone: "0171234567" }, { phone: "01212345678" }, { area: "constructor" }, { address: "Dhaka" }, { items: [] },
    { items: [{ id: "nanocore", qty: 0 }] }, { items: [{ id: "nanocore", qty: 1.5 }] }, { items: [{ id: "nanocore", qty: 11 }] },
    { items: [{ id: "toString", qty: 1 }] }, { website: "spam" }];
  for (const extra of bad) assert.equal(app.call(order(extra)).code, "invalid", JSON.stringify(extra));
  assert.equal(app.call("not json").code, "server");
  assert.equal(app.call({ action: "constructor" }).code, "bad_request");
  assert.equal(app.state.rows.length, 1);
});

test("stops orders when out of stock, and repeat orders from one phone", () => {
  const app = open();
  for (let i = 0; i < 5; i++) assert.equal(app.call(order()).ok, true);
  assert.equal(app.call(order()).code, "too_many");
  app.admin({ action: "adminSettings", price: 1000, deliveryDhaka: 80, deliveryOutside: 150, inStock: false });
  assert.equal(app.call(order({ phone: "01812345678" })).code, "out_of_stock");
});

test("admin actions need a sign-in", () => {
  const app = open();
  assert.equal(app.call({ action: "login", password: "wrong" }).code, "wrong_password");
  for (const action of ["adminOrders", "adminUpdate", "adminSettings"]) {
    assert.equal(app.call({ action }).code, "signed_out");
    assert.equal(app.call({ action, token: "guess" }).code, "signed_out");
  }
  app.state.props.set("ADMIN_PASSWORD", "a-new-long-password");
  assert.equal(app.admin({ action: "adminOrders" }).code, "signed_out");
});

test("admin updates reach the customer, private notes don't", () => {
  const app = open();
  const { number } = app.call(order()).data;
  app.admin({ action: "adminUpdate", number, status: "Shipped", message: "Courier code 123", privateNote: "Called twice" });
  const tracked = app.call({ action: "track", number }).data;
  assert.equal(tracked.message, "Courier code 123");
  assert.deepEqual(tracked.history.map((h) => h.status), ["New", "Shipped"]);
  assert.ok(!JSON.stringify(tracked).includes("Called twice"));
  assert.equal(app.admin({ action: "adminUpdate", number, status: "Lost" }).code, "invalid");
  assert.equal(app.call({ action: "track", number: "RW-AAAAAAAA" }).code, "not_found");
});
