import assert from "node:assert/strict";
import { test } from "node:test";
import { createEmulator } from "../dist/emulation.js";
import { fakeDebugger } from "./fake-debugger.mjs";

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

test("a failed switch reports its own error and keeps the old scheme", async () => {
  const failures = {};
  const api = fakeDebugger({ failures });
  await request(api, "dark");
  failures["Emulation.setEmulatedMedia"] = new Error("Nope");
  assert.deepEqual(await request(api, "light"), {
    mode: "dark",
    error: "Nope",
  });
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
