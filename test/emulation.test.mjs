import assert from "node:assert/strict";
import { test } from "node:test";
import { createEmulator } from "../dist/emulation.js";

const notAttached = () =>
  new Error("Debugger is not attached to the tab with id: 1.");

/** A stand-in for chrome.debugger with one tab, id 1. */
function fakeDebugger({ systemDark = false, failures = {} } = {}) {
  const state = { attached: false, emulated: undefined };
  const fail = (name) => {
    if (failures[name]) throw failures[name];
  };

  return {
    state,
    async attach() {
      fail("attach");
      if (state.attached) throw new Error("Another debugger is already attached");
      state.attached = true;
    },
    async detach() {
      if (!state.attached) throw notAttached();
      state.attached = false;
      state.emulated = undefined;
    },
    async sendCommand(_target, method, params) {
      fail("any");
      if (!state.attached) throw notAttached();
      fail(method);
      if (method === "Emulation.setEmulatedMedia") {
        state.emulated = params.features[0]?.value;
        return {};
      }
      if (method === "Page.getFrameTree") {
        return { frameTree: { frame: { id: "main" } } };
      }
      if (method === "Page.createIsolatedWorld") {
        return { executionContextId: 7 };
      }
      const dark = state.emulated ? state.emulated === "dark" : systemDark;
      return { result: { value: dark } };
    },
  };
}

const request = (api, scheme) =>
  createEmulator(api, 20).handle({ tabId: 1, scheme });

test("reads system when not attached, even on a dark system", async () => {
  const api = fakeDebugger({ systemDark: true });
  assert.deepEqual(await request(api), { mode: "system" });
  assert.equal(api.state.attached, false, "reading must not attach");
});

test("reads back the emulated scheme with a fresh emulator", async () => {
  const api = fakeDebugger();
  for (const scheme of ["dark", "light", "dark"]) {
    assert.deepEqual(await request(api, scheme), { mode: scheme });
    assert.deepEqual(await request(api), { mode: scheme });
  }
});

test("system detaches, and is harmless when repeated", async () => {
  const api = fakeDebugger();
  await request(api, "dark");
  assert.deepEqual(await request(api, "system"), { mode: "system" });
  assert.equal(api.state.attached, false);
  assert.deepEqual(await request(api, "system"), { mode: "system" });
});

test("reads system after debugging is cancelled", async () => {
  const api = fakeDebugger();
  await request(api, "dark");
  await api.detach();
  assert.deepEqual(await request(api), { mode: "system" });
});

test("a failed attach reports its own error and the real mode", async () => {
  const api = fakeDebugger({ failures: { attach: new Error("Nope") } });
  assert.deepEqual(await request(api, "dark"), {
    mode: "system",
    error: "Nope",
  });
});

test("a failed emulation command leaves no session behind", async () => {
  const api = fakeDebugger({
    failures: { "Emulation.setEmulatedMedia": new Error("Nope") },
  });
  assert.deepEqual(await request(api, "dark"), {
    mode: "system",
    error: "Nope",
  });
  assert.equal(api.state.attached, false);
});

test("an inaccessible tab has no known mode", async () => {
  const error = new Error("Cannot access a chrome:// URL");
  const api = fakeDebugger({ failures: { any: error } });
  assert.deepEqual(await request(api), { mode: null, error: error.message });
});

test("an unresponsive page has no known mode", async () => {
  const api = fakeDebugger();
  await request(api, "dark");
  const answer = api.sendCommand;
  api.sendCommand = (target, method, params) =>
    method === "Runtime.evaluate"
      ? new Promise(() => {})
      : answer(target, method, params);
  assert.deepEqual(await request(api), {
    mode: null,
    error: "The page did not respond.",
  });
});
