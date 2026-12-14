import assert from "node:assert/strict";
import { test } from "node:test";
import { createController } from "../dist/toolbar.js";
import { collect, missing, unzip, zip } from "../scripts/package.mjs";

const files = collect();
const packaged = unzip(zip(files));

test("the ZIP holds exactly the build output", () => {
  assert.deepEqual([...packaged.keys()].sort(), [...files.keys()].sort());
  for (const [name, data] of files) {
    assert.ok(data.equals(packaged.get(name)), name);
  }
});

test("every referenced file is packaged", () => {
  assert.deepEqual(missing(packaged), []);
});

test("a missing file is reported", () => {
  for (const name of [
    "icons/system.svg", // popup.html
    "icons/system-128.png", // manifest.json
    "popup.css", // popup.html
    "popup.js", // popup.html
    "background.js", // manifest.json
    "toolbar.js", // imported by background.js
  ]) {
    const incomplete = new Map(packaged);
    incomplete.delete(name);
    assert.ok(
      missing(incomplete).some((problem) => problem.includes(name)),
      name,
    );
  }
});

// These paths are built at run time, so missing() cannot see them.
test("every toolbar icon is packaged", async () => {
  const paths = [];
  const action = {
    async setIcon({ path }) {
      paths.push(...Object.values(path));
    },
    async setTitle() {},
  };
  const emulator = { handle: async ({ scheme }) => ({ mode: scheme }) };
  const controller = createController(emulator, action);
  for (const scheme of ["light", "dark", "system"]) {
    await controller.handle({ tabId: 1, scheme });
  }

  assert.equal(paths.length, 6);
  for (const path of paths) assert.ok(packaged.has(path), path);
});

test("the same files give the same bytes", () => {
  const reordered = new Map([...files].reverse());
  assert.ok(zip(files).equals(zip(reordered)));
});
