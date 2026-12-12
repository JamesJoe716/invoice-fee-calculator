import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import test from "node:test";

// Exercise the same early script a visitor runs, before the calculator modules load.
const html = readFileSync(new URL("../docs/index.html", import.meta.url), "utf8");
const script = html.match(/<script id="opening-script">([\s\S]*?)<\/script>/)?.[1];

function visit({ saved = new Map(), hash = "", reduce = false, blocked = [] } = {}) {
  const brand = Object.assign(new EventTarget(), {
    setAttribute(name, value) { this[name] = value; },
    style: { setProperty() {} },
    getBoundingClientRect: () => ({ left: 20, top: 10, width: 110, height: 36 })
  });
  const skip = new EventTarget();
  const root = { dataset: {} };
  const motion = Object.assign(new EventTarget(), { matches: reduce });
  const window = new EventTarget();
  for (const name of ["localStorage", "sessionStorage"]) {
    Object.defineProperty(window, name, { get() {
      if (blocked.includes(name)) throw new Error("Storage denied");
      return { getItem: key => saved.get(key), setItem: (key, value) => saved.set(key, value) };
    } });
  }
  let timeout;
  const context = {
    window, location: { hash }, innerWidth: 390, innerHeight: 844, scrollY: 0,
    document: {
      documentElement: root, getElementById: id => ({ "replay-opening": brand, "site-opening": skip })[id]
    },
    matchMedia: () => motion,
    setTimeout(callback) { timeout = callback; return 1; },
    clearTimeout() { timeout = undefined; }
  };
  assert.ok(script, "missing opening script");
  runInNewContext(script, context);
  return { active: () => "opening" in root.dataset, brand, skip, window, motion, expire: () => timeout?.() };
}

test("the first visit plays the intro once, including after a visitor skips it", () => {
  const saved = new Map();
  const first = visit({ saved });
  assert.equal(first.active(), true);
  first.skip.dispatchEvent(new Event("click"));
  assert.equal(first.active(), false);
  assert.equal(visit({ saved }).active(), false);
  assert.deepEqual([...saved.values()], ["1"]);
});

test("direct links to a form or quote bypass the intro without using up a first visit", () => {
  const saved = new Map();
  for (const hash of ["#billing-title", "#billing-source", "#estimate"]) {
    assert.equal(visit({ saved, hash }).active(), false);
  }
  assert.equal(visit({ saved }).active(), true);
});

test("a visitor may replay from the brand and dismiss with Escape or normal completion", () => {
  const saved = new Map();
  visit({ saved });
  const page = visit({ saved });
  page.brand.dispatchEvent(new Event("click"));
  assert.equal(page.active(), true);
  page.window.dispatchEvent(Object.assign(new Event("keydown"), { key: "Escape" }));
  assert.equal(page.active(), false);
  page.brand.dispatchEvent(new Event("click"));
  page.skip.dispatchEvent(new Event("animationend"));
  assert.equal(page.active(), false);
});

test("reduced motion suppresses autoplay and replay, including a mid-animation change", () => {
  const saved = new Map();
  const quiet = visit({ saved, reduce: true });
  assert.equal(quiet.active(), false);
  quiet.brand.dispatchEvent(new Event("click"));
  assert.equal(quiet.active(), false);
  const page = visit({ saved });
  assert.equal(page.active(), true);
  page.motion.matches = true;
  page.motion.dispatchEvent(new Event("change"));
  assert.equal(page.active(), false);
  assert.equal(page.brand.disabled, true);
});

test("restricted storage falls back to once per tab or manual playback", () => {
  const options = { saved: new Map(), blocked: ["localStorage"] };
  assert.equal(visit(options).active(), true);
  assert.equal(visit(options).active(), false);
  const blocked = visit({ blocked: ["localStorage", "sessionStorage"] });
  assert.equal(blocked.active(), false);
  blocked.brand.dispatchEvent(new Event("click"));
  assert.equal(blocked.active(), true);
});

test("leaving, scrolling, changing routes or resizing releases the form even without animationend", () => {
  const page = visit();
  for (const event of ["scroll", "pagehide", "hashchange", "resize"]) {
    assert.equal(page.active(), true);
    page.window.dispatchEvent(new Event(event));
    assert.equal(page.active(), false);
    page.brand.dispatchEvent(new Event("click"));
  }
  assert.equal(page.active(), true);
  page.expire();
  assert.equal(page.active(), false);
});
