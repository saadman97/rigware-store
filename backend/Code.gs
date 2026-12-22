/**
 * RIGWARE store backend, for Google Apps Script.
 *
 * Orders are rows in a private Google Sheet. New orders are emailed to ORDER_EMAIL.
 * Set it up once with the steps in backend/README.md.
 */
var ORDER_EMAIL = 'rigwarebd@gmail.com';
var ADMIN_URL = 'https://saadman97.github.io/rigware-store/admin/';

var STATUSES = ['New', 'Confirmed', 'Shipped', 'Delivered', 'Cancelled'];
var COLUMNS = ['Order', 'Placed', 'Status', 'Name', 'Phone', 'Area', 'Address', 'Customer note', 'Items',
  'Subtotal', 'Delivery', 'Total', 'Payment', 'Message to customer', 'Private note', 'Email sent', 'History', 'Request', 'Item data'];
var AREAS = { dhaka: 'Inside Dhaka', outside: 'Outside Dhaka' };
var PRODUCTS = { nanocore: 'Nanocore' };
var MAX_QTY = 10;
var SESSION_SECONDS = 21600; // 6 hours, the longest CacheService allows

/** Run this once from the editor. It makes the order sheet and the admin password. */
function setup() {
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('SHEET_ID')) {
    var book = SpreadsheetApp.create('RIGWARE orders');
    var orders = book.getSheets()[0].setName('Orders');
    orders.getRange(1, 1, 1, COLUMNS.length).setValues([COLUMNS]).setFontWeight('bold');
    orders.setFrozenRows(1);
    props.setProperty('SHEET_ID', book.getId());
  }
  if (!props.getProperty('ADMIN_PASSWORD')) {
    props.setProperty('ADMIN_PASSWORD', randomCode_(16));
  }
  MailApp.getRemainingDailyQuota(); // makes Google ask for the email permission now
  console.log('Admin password: ' + props.getProperty('ADMIN_PASSWORD'));
  console.log('Order sheet: https://docs.google.com/spreadsheets/d/' + props.getProperty('SHEET_ID'));
}

function doGet() {
  return reply_({ ok: true, service: 'RIGWARE store' });
}

function doPost(e) {
  try {
    var request = JSON.parse(e.postData.contents);
    var handler = Object.prototype.hasOwnProperty.call(ACTIONS, request.action) && ACTIONS[request.action];
    if (!handler) throw fail_('bad_request', 'Unknown request.');
    return reply_({ ok: true, data: handler(request) });
  } catch (error) {
    if (!error.code) console.error(error);
    return reply_({
      ok: false,
      code: error.code || 'server',
      message: error.code ? error.message : 'Something went wrong on our side. Please try again.',
    });
  }
}

var ACTIONS = {
  catalog: function () { return catalog_(); },
  order: placeOrder_,
  track: trackOrder_,
  login: login_,
  adminOrders: function (r) { requireAdmin_(r); return { orders: readOrders_().reverse(), settings: settings_(), sheet: sheetUrl_() }; },
  adminUpdate: function (r) { requireAdmin_(r); return updateOrder_(r); },
  adminSettings: function (r) { requireAdmin_(r); return saveSettings_(r); },
};

// Shop settings

function settings_() {
  var saved = JSON.parse(PropertiesService.getScriptProperties().getProperty('SETTINGS') || '{}');
  return {
    price: numberOrNull_(saved.price),
    deliveryDhaka: numberOrNull_(saved.deliveryDhaka),
    deliveryOutside: numberOrNull_(saved.deliveryOutside),
    inStock: saved.inStock !== false,
  };
}

function catalog_() {
  var s = settings_();
  // The shop only takes orders once every amount a customer pays has been set.
  s.open = s.price !== null && s.deliveryDhaka !== null && s.deliveryOutside !== null;
  return s;
}

function saveSettings_(r) {
  var next = { inStock: r.inStock === true };
  [['price', 'price', 1], ['deliveryDhaka', 'delivery charge inside Dhaka', 0], ['deliveryOutside', 'delivery charge outside Dhaka', 0]].forEach(function (field) {
    var value = r[field[0]];
    if (typeof value !== 'number' || !isFinite(value) || value < field[2] || value > 1000000 || Math.floor(value) !== value) {
      throw fail_('invalid', 'Enter the ' + field[1] + ' as a whole number of taka.');
    }
    next[field[0]] = value;
  });
  PropertiesService.getScriptProperties().setProperty('SETTINGS', JSON.stringify(next));
  return settings_();
}

// Orders

function placeOrder_(r) {
  if (r.website) throw fail_('invalid', 'The order could not be placed.'); // hidden field that only bots fill in
  var name = text_(r.name, 80);
  var phone = phone_(r.phone);
  var address = text_(r.address, 400);
  var note = text_(r.note, 400);
  var requestId = text_(r.requestId, 64);
  if (name.length < 2) throw fail_('invalid', 'Enter your name.');
  if (!phone) throw fail_('invalid', 'Enter an 11-digit mobile number, like 01712345678.');
  if (!Object.prototype.hasOwnProperty.call(AREAS, r.area)) throw fail_('invalid', 'Choose your delivery area.');
  if (address.length < 10) throw fail_('invalid', 'Enter your full address, with house, road, area and district.');
  if (requestId.length < 16) throw fail_('bad_request', 'Reload the page and try again.');

  var items = readItems_(r.items);
  var order;
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var existing = readOrders_();
    // The same request sent twice, for example after a lost connection, is one order.
    var repeat = existing.filter(function (o) { return o.requestId === requestId; })[0];
    if (repeat) return { number: repeat.number, total: repeat.total };

    var shop = catalog_();
    if (!shop.open) throw fail_('closed', 'Online ordering is not open yet. Please message us instead.');
    if (!shop.inStock) throw fail_('out_of_stock', 'Nanocore is out of stock right now.');
    var dayAgo = Date.now() - 86400000;
    var recent = existing.filter(function (o) { return new Date(o.placed).getTime() > dayAgo; });
    if (recent.filter(function (o) { return o.phone === phone; }).length >= 5) {
      throw fail_('too_many', 'This number has placed several orders today. Please message us to order more.');
    }
    if (recent.length >= 200) throw fail_('too_many', 'We have too many orders right now. Please message us instead.');

    var quantity = items.reduce(function (sum, item) { return sum + item.qty; }, 0);
    var subtotal = quantity * shop.price;
    var delivery = r.area === 'dhaka' ? shop.deliveryDhaka : shop.deliveryOutside;
    if (r.total !== subtotal + delivery) throw fail_('price_changed', 'The price has changed. Check the new total, then place your order again.');

    var number;
    do { number = 'RW-' + randomCode_(8); } while (existing.some(function (o) { return o.number === number; }));
    var now = new Date().toISOString();
    order = {
      number: number, placed: now, status: 'New', name: name, phone: phone, area: AREAS[r.area], address: address, note: note,
      items: items.map(function (item) { return { id: item.id, name: PRODUCTS[item.id], qty: item.qty, price: shop.price }; }),
      subtotal: subtotal, delivery: delivery, total: subtotal + delivery, payment: 'Cash on delivery',
      message: '', privateNote: '', emailSent: 'No', history: [{ status: 'New', at: now }], requestId: requestId,
    };
    var sheet = sheet_();
    sheet.getRange(sheet.getLastRow() + 1, 1, 1, COLUMNS.length).setValues([toRow_(order)]);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }

  // The order is already saved, so an email problem must not lose it. The admin page shows it.
  try {
    emailOrder_(order);
    lock.waitLock(20000);
    try { setCell_(order.number, 'Email sent', 'Yes'); } finally { lock.releaseLock(); }
  } catch (error) {
    console.error('Order email failed for ' + order.number, error);
  }
  return { number: order.number, total: order.total };
}

function readItems_(items) {
  if (!Array.isArray(items) || !items.length || items.length > Object.keys(PRODUCTS).length) throw fail_('invalid', 'Your cart is empty.');
  var seen = {};
  return items.map(function (item) {
    if (!item || !Object.prototype.hasOwnProperty.call(PRODUCTS, item.id) || seen[item.id]) throw fail_('invalid', 'Your cart has something we don’t sell.');
    seen[item.id] = true;
    if (typeof item.qty !== 'number' || Math.floor(item.qty) !== item.qty || item.qty < 1 || item.qty > MAX_QTY) {
      throw fail_('invalid', 'You can order 1 to ' + MAX_QTY + ' at a time.');
    }
    return { id: item.id, qty: item.qty };
  });
}

/** Anyone with the order number can see this, so it leaves out the name, phone and address. */
function trackOrder_(r) {
  var number = orderNumber_(r.number);
  var order = readOrders_().filter(function (o) { return o.number === number; })[0];
  if (!order) throw fail_('not_found', 'We can’t find that order number. Check it and try again.');
  return {
    number: order.number, placed: order.placed, status: order.status, items: order.items, subtotal: order.subtotal,
    delivery: order.delivery, total: order.total, payment: order.payment, message: order.message, history: order.history,
  };
}

function updateOrder_(r) {
  if (STATUSES.indexOf(r.status) < 0) throw fail_('invalid', 'Choose a status.');
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var number = orderNumber_(r.number);
    var order = readOrders_().filter(function (o) { return o.number === number; })[0];
    if (!order) throw fail_('not_found', 'That order is no longer in the sheet.');
    if (order.status !== r.status) order.history.push({ status: r.status, at: new Date().toISOString() });
    order.status = r.status;
    order.message = text_(r.message, 300);
    order.privateNote = text_(r.privateNote, 1000);
    setCell_(number, 'Status', order.status);
    setCell_(number, 'Message to customer', order.message);
    setCell_(number, 'Private note', order.privateNote);
    setCell_(number, 'History', JSON.stringify(order.history));
    SpreadsheetApp.flush();
    return order;
  } finally {
    lock.releaseLock();
  }
}

function emailOrder_(o) {
  var lines = o.items.map(function (i) { return i.qty + ' × ' + i.name + ' at ' + taka_(i.price); });
  var rows = [
    ['Order', o.number], ['Name', o.name], ['Phone', o.phone], ['Area', o.area], ['Address', o.address],
    ['Customer note', o.note || 'None'], ['Items', lines.join('\n')], ['Subtotal', taka_(o.subtotal)],
    ['Delivery', taka_(o.delivery)], ['Total to collect', taka_(o.total)], ['Payment', o.payment],
  ];
  MailApp.sendEmail({
    to: ORDER_EMAIL,
    name: 'RIGWARE store',
    subject: 'New order ' + o.number + ': ' + lines.join(', ') + ', total ' + taka_(o.total),
    body: rows.map(function (row) { return row[0] + ': ' + row[1]; }).join('\n') + '\n\nManage it: ' + ADMIN_URL,
    htmlBody: '<h2 style="font-family:sans-serif">New order ' + html_(o.number) + '</h2><table cellpadding="8" style="font-family:sans-serif;border-collapse:collapse">' +
      rows.map(function (row) {
        return '<tr><td style="border-top:1px solid #ddd;color:#666;vertical-align:top">' + html_(row[0]) + '</td><td style="border-top:1px solid #ddd">' + html_(row[1]).replace(/\n/g, '<br>') + '</td></tr>';
      }).join('') + '</table><p style="font-family:sans-serif"><a href="' + ADMIN_URL + '">Open the admin portal</a></p>',
  });
}

// Admin sign-in

function login_(r) {
  var password = PropertiesService.getScriptProperties().getProperty('ADMIN_PASSWORD') || '';
  if (password.length < 12) throw fail_('setup', 'Set an ADMIN_PASSWORD of at least 12 characters in the script properties.');
  if (typeof r.password !== 'string' || digest_(r.password) !== digest_(password)) {
    Utilities.sleep(1500); // slows down guessing
    throw fail_('wrong_password', 'That password isn’t right.');
  }
  var token = Utilities.getUuid() + Utilities.getUuid();
  // Tied to the current password, so changing it signs everyone out.
  CacheService.getScriptCache().put('session:' + digest_(token), digest_(password), SESSION_SECONDS);
  return { token: token };
}

function requireAdmin_(r) {
  var password = PropertiesService.getScriptProperties().getProperty('ADMIN_PASSWORD') || '';
  var session = typeof r.token === 'string' && r.token && CacheService.getScriptCache().get('session:' + digest_(r.token));
  if (!session || session !== digest_(password)) throw fail_('signed_out', 'Sign in again to continue.');
}

// The sheet

function sheet_() {
  var id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (!id) throw new Error('Run setup() first.');
  return SpreadsheetApp.openById(id).getSheetByName('Orders');
}

function sheetUrl_() {
  return 'https://docs.google.com/spreadsheets/d/' + PropertiesService.getScriptProperties().getProperty('SHEET_ID');
}

function toRow_(o) {
  return [o.number, o.placed, o.status, o.name, o.phone, o.area, o.address, o.note,
    o.items.map(function (i) { return i.qty + ' × ' + i.name; }).join(', '),
    o.subtotal, o.delivery, o.total, o.payment, o.message, o.privateNote, o.emailSent,
    JSON.stringify(o.history), o.requestId, JSON.stringify(o.items)].map(cell_);
}

function readOrders_() {
  var rows = sheet_().getDataRange().getValues().slice(1);
  var at = function (row, name) { return row[COLUMNS.indexOf(name)]; };
  return rows.filter(function (row) { return row[0]; }).map(function (row) {
    return {
      number: String(at(row, 'Order')), placed: String(at(row, 'Placed')), status: String(at(row, 'Status')),
      name: String(at(row, 'Name')), phone: String(at(row, 'Phone')), area: String(at(row, 'Area')),
      address: String(at(row, 'Address')), note: String(at(row, 'Customer note')),
      subtotal: Number(at(row, 'Subtotal')), delivery: Number(at(row, 'Delivery')), total: Number(at(row, 'Total')),
      payment: String(at(row, 'Payment')), message: String(at(row, 'Message to customer')), privateNote: String(at(row, 'Private note')),
      emailSent: String(at(row, 'Email sent')), history: JSON.parse(at(row, 'History') || '[]'),
      requestId: String(at(row, 'Request')), items: JSON.parse(at(row, 'Item data') || '[]'),
    };
  });
}

function setCell_(number, column, value) {
  var sheet = sheet_();
  var rows = sheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (rows[i][0] === number) {
      sheet.getRange(i + 1, COLUMNS.indexOf(column) + 1).setValue(cell_(value));
      return;
    }
  }
}

/** The apostrophe makes Sheets keep text as typed, so 01712… keeps its zero and "=…" is never a formula. */
function cell_(value) {
  return typeof value === 'string' && value ? "'" + value : value;
}

// Small helpers

function reply_(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}

function fail_(code, message) {
  var error = new Error(message);
  error.code = code;
  return error;
}

function text_(value, max) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function phone_(value) {
  var digits = text_(value, 40)
    .replace(/[০-৯]/g, function (d) { return String(d.charCodeAt(0) - 0x09E6); })
    .replace(/[\s()+.-]/g, '')
    .replace(/^(00)?88(?=01)/, '');
  return /^01[3-9]\d{8}$/.test(digits) ? digits : '';
}

function orderNumber_(value) {
  var code = text_(value, 40).toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^RW/, '');
  return 'RW-' + code;
}

function numberOrNull_(value) {
  return typeof value === 'number' && isFinite(value) ? value : null;
}

/** No 0, O, 1, I, L, U or W, so a code is easy to read out and never starts with the RW prefix. */
function randomCode_(length) {
  var letters = '23456789ABCDEFGHJKMNPQRSTVXYZ';
  var code = '';
  while (code.length < length) {
    var hex = Utilities.getUuid().replace(/-/g, '');
    // Skip the UUID's fixed version and variant digits, and values that would favour some letters.
    [0, 2, 4, 6, 8, 10, 18, 20, 22, 24, 26, 28, 30].forEach(function (i) {
      var n = parseInt(hex.substr(i, 2), 16);
      if (code.length < length && n < 232) code += letters.charAt(n % letters.length);
    });
  }
  return code;
}

function digest_(value) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, value, Utilities.Charset.UTF_8));
}

function taka_(amount) {
  return '৳' + String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function html_(value) {
  return String(value).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; });
}
