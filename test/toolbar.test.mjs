import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { createEmulator } from "../dist/emulation.js";
import { createController } from "../dist/toolbar.js";
import { fakeDebugger } from "./fake-debugger.mjs";

function setup(options) {
  const api = fakeDebugger(options);
  const toolbar = {};
  const action = {
    async setIcon({ path }) {
      toolbar.icon = path[16];
    },
    async setTitle({ title }) {
      toolbar.title = title;
    },
  };
  const controller = createController(createEmulator(api, 20), action);
  return { api, toolbar, controller };
}

const shows = (toolbar, mode) =>
  assert.equal(toolbar.icon, `icons/${mode}-16.png`);

test("the icon follows the applied scheme", async () => {
  const { toolbar, controller } = setup();
  for (const scheme of ["light", "dark", "system"]) {
    await controller.handle({ tabId: 1, scheme });
    shows(toolbar, scheme);
  }
});

test("cycles system, light, dark, system", async () => {
  const { api, toolbar, controller } = setup();
  for (const mode of ["light", "dark", "system", "light"]) {
    assert.deepEqual(await controller.cycle(1), { mode });
    shows(toolbar, mode);
  }
  assert.equal(api.state.emulated, "light");
});

test("rapid cycles each advance one step", async () => {
  const { controller } = setup();
  const results = await Promise.all([1, 2, 3].map(() => controller.cycle(1)));
  assert.deepEqual(
    results.map((r) => r.mode),
    ["light", "dark", "system"],
  );
});

test("refresh resets the icon after debugging is cancelled", async () => {
  const { api, toolbar, controller } = setup();
  await controller.handle({ tabId: 1, scheme: "dark" });
  await api.detach();
  await controller.refresh(1);
  shows(toolbar, "system");
  assert.equal(api.state.attached, false, "refreshing must not attach");
});

test("an unknown mode shows the neutral icon and is not cycled", async () => {
  const failures = {};
  const { api, toolbar, controller } = setup({ failures });
  await controller.handle({ tabId: 1, scheme: "dark" });
  failures.any = new Error("Cannot access a chrome:// URL");
  assert.equal((await controller.cycle(1)).mode, null);
  shows(toolbar, "system");
  assert.equal(toolbar.title, "Theme Flip");
  assert.equal(api.state.emulated, "dark", "nothing was applied");
});

test("a stuck tab does not delay other tabs", async () => {
  const stuck = new Promise(() => {});
  const emulator = {
    handle: ({ tabId }) =>
      tabId === 1 ? stuck : Promise.resolve({ mode: "system" }),
  };
  const action = { async setIcon() {}, async setTitle() {} };
  const controller = createController(emulator, action);
  void controller.refresh(1);
  assert.deepEqual(await controller.refresh(2), { mode: "system" });
});

test("a closed tab does not fail the request", async () => {
  const action = {
    async setIcon() {
      throw new Error("No tab with id: 1.");
    },
    async setTitle() {},
  };
  const controller = createController(createEmulator(fakeDebugger()), action);
  assert.deepEqual(await controller.refresh(1), { mode: "system" });
});

test("every icon exists at its declared size", () => {
  const dist = new URL("../dist/", import.meta.url);
  const manifest = JSON.parse(readFileSync(new URL("manifest.json", dist)));
  for (const mode of ["light", "dark", "system"]) {
    assert.ok(existsSync(new URL(`icons/${mode}.svg`, dist)));
    for (const size of [16, 32, 48, 128]) {
      const png = readFileSync(new URL(`icons/${mode}-${size}.png`, dist));
      // Width and height are in the PNG header.
      assert.deepEqual(
        [png.readUInt32BE(16), png.readUInt32BE(20)],
        [size, size],
      );
    }
  }
  const declared = [manifest.icons, manifest.action.default_icon];
  for (const path of declared.flatMap(Object.values)) {
    assert.ok(existsSync(new URL(path, dist)), path);
  }
});
