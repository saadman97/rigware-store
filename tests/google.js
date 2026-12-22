// Runs backend/Code.gs outside Google, with in-memory stand-ins for the services it uses.
const { createHash, randomUUID } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

exports.load = () => {
  const props = new Map();
  const cache = new Map();
  const emails = [];
  const rows = [];
  const state = { emails, rows, props, cache, mailFails: false, locked: false };

  // Like Sheets: a leading apostrophe means "keep as text" and isn't part of the value.
  const store = (v) => {
    if (typeof v !== "string") return v;
    if (v.startsWith("'")) return v.slice(1);
    if (/^[=+]/.test(v)) return "#FORMULA";
    return v !== "" && !Number.isNaN(Number(v)) ? Number(v) : v;
  };
  const range = (r, c) => ({
    setValues(values) { values.forEach((line, i) => { rows[r - 1 + i] ??= []; line.forEach((v, j) => { rows[r - 1 + i][c - 1 + j] = store(v); }); }); return this; },
    setValue(v) { rows[r - 1][c - 1] = store(v); return this; },
    setFontWeight() { return this; },
  });
  const sheet = {
    setName: () => sheet, setFrozenRows() {}, getRange: range, getLastRow: () => rows.length,
    getDataRange: () => ({ getValues: () => rows.map((r) => [...r]) }),
  };
  const book = { getSheets: () => [sheet], getId: () => "sheet-id", getSheetByName: () => sheet };

  const context = vm.createContext({
    console: { log() {}, error() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props.get(k) ?? null, setProperty: (k, v) => props.set(k, v) }) },
    CacheService: { getScriptCache: () => ({ get: (k) => cache.get(k) ?? null, put: (k, v) => cache.set(k, v) }) },
    LockService: { getScriptLock: () => ({
      waitLock() { if (state.locked) throw new Error("Lock timeout"); state.locked = true; },
      releaseLock() { state.locked = false; },
    }) },
    SpreadsheetApp: { create: () => book, openById: () => book, flush() {} },
    MailApp: { getRemainingDailyQuota: () => 100, sendEmail(mail) { if (state.mailFails) throw new Error("Quota"); emails.push(mail); } },
    ContentService: { MimeType: { JSON: "json" }, createTextOutput: (text) => ({ text, setMimeType() { return this; } }) },
    Utilities: {
      getUuid: randomUUID, sleep() {}, DigestAlgorithm: { SHA_256: "sha256" }, Charset: { UTF_8: "utf8" },
      computeDigest: (algorithm, value) => createHash(algorithm).update(value, "utf8").digest(),
      base64Encode: (bytes) => Buffer.from(bytes).toString("base64"),
    },
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../backend/Code.gs"), "utf8"), context);
  context.setup();
  const call = (body) => JSON.parse(context.doPost({ postData: { contents: typeof body === "string" ? body : JSON.stringify(body) } }).text);
  return { state, call, password: props.get("ADMIN_PASSWORD") };
};
