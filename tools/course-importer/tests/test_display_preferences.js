"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "../../..");
const colors = fs.readFileSync(path.join(root, "js/color-themes.js"), "utf8");
const source = fs.readFileSync(path.join(root, "js/display-preferences.js"), "utf8");

// The document is still parsing. Restoration must work before there is a header.
function boot(stored, systemDark) {
  const dataset = {};
  const media = {
    matches: systemDark,
    addEventListener(type, fn) { assert.equal(type, "change"); this.notify = fn; },
  };
  const properties = new Map();
  const style = { setProperty: (k, v) => properties.set(k, v), removeProperty: (k) => properties.delete(k) };
  vm.runInNewContext(colors + "\n" + source, {
    document: { documentElement: { dataset, style }, addEventListener() {} },
    window: { matchMedia: () => media },
    localStorage: {
      getItem(key) {
        assert.equal(key, "classview.displayPreferences");
        if (stored instanceof Error) throw stored;
        return stored;
      },
    },
  });
  return { dataset, media, properties };
}

for (const stored of [null, "{", "null", "[]", new Error("access denied"),
  '{"theme":"__proto__","density":"constructor","textSize":42}']) {
  const { dataset, media } = boot(stored, true);
  assert.deepEqual(dataset, { theme: "dark", density: "standard", textSize: "standard" });
  media.matches = false;
  media.notify();
  assert.equal(dataset.theme, "dark");
}
const system = boot('{"theme":"system","density":"compact","textSize":"small"}', false);
assert.deepEqual(system.dataset, { theme: "light", density: "compact", textSize: "small" });
system.media.matches = true;
system.media.notify();
assert.equal(system.dataset.theme, "dark");
const { dataset, media } = boot('{"theme":"dark","density":"bad","textSize":"large"}', false);
media.notify();
assert.deepEqual(dataset, { theme: "dark", density: "standard", textSize: "large" });

for (const page of ["index.html", "timetable.html", "courses.html", "course.html"]) {
  const html = fs.readFileSync(path.join(root, page), "utf8");
  const bootstrap = html.indexOf('<script src="js/display-preferences.js?v=3"></script>');
  const palette = html.indexOf('<script src="js/color-themes.js?v=1"></script>');
  assert.ok(palette >= 0 && palette < bootstrap);
  assert.match(html, /href="css\/color-preferences\.css\?v=1"/);
  assert.ok(bootstrap >= 0 && bootstrap < html.indexOf('rel="stylesheet"'));
  assert.match(html, /id="display-preferences-button"/);
}
const themed = boot(JSON.stringify({
  theme: "system", colors: { light: { preset: "Sage" }, dark: { preset: "Midnight" } },
}), true);
assert.equal(themed.dataset.palette, "Midnight");
assert.equal(themed.properties.get("--cv-shell"), "#1b2434");
themed.media.matches = false;
themed.media.notify();
assert.equal(themed.dataset.palette, "Sage");
assert.equal(themed.properties.get("--cv-shell"), "#f6f8f2");
const mixed = boot('{"theme":"system","colors":{"dark":{"preset":"Forest"},"light":{"preset":"__proto__"}}}', true);
mixed.media.matches = false;
mixed.media.notify();
assert.equal(mixed.dataset.palette, undefined);
assert.equal(mixed.properties.size, 0);

const context = { window: {} };
vm.runInNewContext(colors, context);
const api = context.window.ClassViewColors;
const palettes = Object.values(api.palettes).flatMap(Object.values);
assert.equal(new Set(Object.values(api.palettes).flatMap(Object.keys)).size, 15);
const bad = { ...api.palettes.dark.Forest, main: "url(https://example.invalid/)" };
assert.equal(api.normalize({ dark: { preset: "Forest", custom: bad } }).dark.custom, undefined);
for (const page of ["#000000", "#ffffff", "#808080", "#ff0000", "#114422"]) {
  for (const main of ["#111111", "#777777", "#cccccc"]) {
    palettes.push({ page, main, sidebar: "#000000", card: "#ffffff", accent: main, text: page });
  }
}
for (const palette of palettes) {
  const { vars } = api.derive(palette);
  const surfaces = Object.keys(vars).filter((k) => k.startsWith("--cv-card-")).concat([
    "--color-panel", "--color-surface", "--color-canvas", "--cv-shell", "--cv-sidebar",
    "--cv-selected", "--cv-hover", "--cv-primary-hover", "--cv-picked", "--cv-required",
    "--cv-mini-picked", "--cv-mini-required", "--color-error-soft", "--color-warning-soft",
  ]);
  for (const bg of surfaces) {
    for (const fg of ["--color-text", "--color-subtle", "--cv-muted-text", "--color-accent", "--color-error", "--color-warning"]) {
      assert.ok(api.contrast(vars[bg], vars[fg]) >= 4.5, bg + " / " + fg);
    }
    assert.ok(api.contrast(vars[bg], vars["--cv-blue"]) >= 3);
  }
  assert.ok(api.contrast(vars["--color-accent"], vars["--color-on-accent"]) >= 4.5);
  assert.ok(api.contrast(vars["--cv-blue"], vars["--cv-on-blue"]) >= 4.5);
}
console.log("Display preference bootstrap and storage fallback tests passed.");
