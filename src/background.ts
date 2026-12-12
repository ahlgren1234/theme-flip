import type { SchemeRequest, SchemeResponse } from "./messages.js";

const PROTOCOL_VERSION = "1.3";

// No attachment state is kept here: Chrome is the source of truth, so nothing
// goes stale if the service worker restarts or the user cancels debugging.

function setEmulatedFeatures(
  target: chrome.debugger.Debuggee,
  features: { name: string; value: string }[],
) {
  return chrome.debugger.sendCommand(target, "Emulation.setEmulatedMedia", {
    features,
  });
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isNotAttached(error: unknown): boolean {
  return errorMessage(error).includes("Debugger is not attached");
}

async function emulate(tabId: number, scheme: "light" | "dark"): Promise<void> {
  const target = { tabId };
  let attachFailure: { error: unknown } | undefined;

  try {
    await chrome.debugger.attach(target, PROTOCOL_VERSION);
  } catch (error) {
    // Attaching also fails if we are already attached. The command below only
    // succeeds in that case, so it tells the two apart.
    attachFailure = { error };
  }

  try {
    await setEmulatedFeatures(target, [
      { name: "prefers-color-scheme", value: scheme },
    ]);
  } catch (error) {
    if (attachFailure) throw attachFailure.error;
    // Do not leave a session behind that emulates nothing.
    await chrome.debugger.detach(target).catch(() => {});
    throw error;
  }
}

async function reset(tabId: number): Promise<void> {
  const target = { tabId };

  try {
    await setEmulatedFeatures(target, []);
    await chrome.debugger.detach(target);
  } catch (error) {
    if (isNotAttached(error)) return; // Already following the system.
    // Detaching drops the emulation even if clearing it failed.
    await chrome.debugger.detach(target).catch(() => {});
    throw error;
  }
}

async function handle({ tabId, scheme }: SchemeRequest): Promise<SchemeResponse> {
  try {
    await (scheme === "system" ? reset(tabId) : emulate(tabId, scheme));
    return { ok: true };
  } catch (error) {
    console.warn(`Could not apply "${scheme}" to tab ${tabId}:`, error);
    return { ok: false, error: errorMessage(error) };
  }
}

// Requests run one at a time so quick clicks cannot interleave attach/detach.
let queue: Promise<unknown> = Promise.resolve();

chrome.runtime.onMessage.addListener(
  (request: SchemeRequest, _sender, sendResponse) => {
    queue = queue.then(() => handle(request)).then(sendResponse);
    return true; // Keep the message channel open for the async response.
  },
);

// Chrome removes the emulation itself on detach (tab closed, or the user
// pressed "Cancel" on the debugging banner), so there is nothing to clean up.
chrome.debugger.onDetach.addListener((source, reason) => {
  console.info(`Debugger detached from tab ${source.tabId}: ${reason}`);
});
