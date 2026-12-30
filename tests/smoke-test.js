const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");

const store = {};
const elements = {};
function element(id) {
  if (!elements[id]) {
    elements[id] = {
      id, value: "", textContent: "", _html: "",
      addEventListener(type, fn) { this["on" + type] = fn; },
      set innerHTML(value) { this._html = value; },
      get innerHTML() { return this._html; },
      querySelectorAll(selector) {
        if (selector !== "[data-vote]") return [];
        return [...this._html.matchAll(/data-vote="(correct|wrong)" data-id="([^"]+)"/g)]
          .map(match => ({ dataset: { vote: match[1], id: match[2] }, onclick: null }));
      }
    };
  }
  return elements[id];
}
const document = { getElementById: element };
const localStorage = {
  getItem(key) { return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null; },
  setItem(key, value) { store[key] = String(value); },
  removeItem(key) { delete store[key]; }
};
const context = vm.createContext({ document, localStorage, console, Math, Date, Set, Map, Object, Array, String, Number, JSON });
const source = fs.readFileSync("app.js", "utf8");
vm.runInContext(source, context, { filename: "app.js" });

const codes = [
  "2812345670", "2612345671", "2712345672", "2912345673", "2412345674",
  "2512345675", "2812345676", "2612345677", "2712345678", "2912345679",
  "28123456701", "26123456712", "27123456723", "29123456734", "24123456745",
  "25123456756", "28123456767", "26123456778", "27123456789", "29123456790"
];
element("codes").value = codes.join("\n");
vm.runInContext("analyze(); generate();", context);

const state = vm.runInContext("state", context);
const batch = state.predictions.filter(item => item.batchId === state.lastBatch);
assert.equal(state.codes.length, codes.length, "all valid input rows should be retained");
assert.equal(batch.length, 20, "generator should return 20 distinct candidates");
assert.ok(batch.every(item => item.length === item.code.length), "candidate length metadata should match its code");
assert.ok(batch.every(item => [10, 11].includes(item.length)), "both observed code lengths should be supported");
assert.ok(batch.every(item => !codes.includes(item.code)), "known codes must not be suggested again");
assert.equal(new Set(batch.map(item => item.code)).size, 20, "candidates must be unique");

const tested = batch[0];
vm.runInContext(`rate(${JSON.stringify(tested.id)}, "wrong");`, context);
assert.equal(state.feedback[tested.id].result, "wrong", "incorrect feedback should be saved");
vm.runInContext(`rate(${JSON.stringify(tested.id)}, "correct");`, context);
assert.equal(state.feedback[tested.id].result, "correct", "feedback should be editable");
assert.ok(store.smart_code_predictor_v2, "state should persist to localStorage");

const reloadedContext = vm.createContext({ document: { getElementById: element }, localStorage, console, Math, Date, Set, Map, Object, Array, String, Number, JSON });
vm.runInContext(source, reloadedContext, { filename: "app.js" });
const restored = vm.runInContext("state", reloadedContext);
assert.equal(restored.feedback[tested.id].result, "correct", "feedback should survive app reload");
assert.deepEqual(Array.from(restored.codes), codes, "chronological input order should survive app reload");

console.log("Smoke tests passed: variable lengths, 20 unique predictions, feedback editing, persistence, and input order.");
