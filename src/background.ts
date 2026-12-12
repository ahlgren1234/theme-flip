import { createEmulator } from "./emulation.js";
import type { SchemeRequest } from "./messages.js";

const emulator = createEmulator(chrome.debugger);

// Requests run one at a time so quick clicks cannot interleave attach/detach.
let queue: Promise<unknown> = Promise.resolve();

chrome.runtime.onMessage.addListener(
  (request: SchemeRequest, _sender, sendResponse) => {
    queue = queue.then(() => emulator.handle(request)).then(sendResponse);
    return true; // Keep the message channel open for the async response.
  },
);

// Chrome removes the emulation itself on detach (tab closed, or the user
// pressed "Cancel" on the debugging banner), so there is nothing to clean up.
chrome.debugger.onDetach.addListener((source, reason) => {
  console.info(`Debugger detached from tab ${source.tabId}: ${reason}`);
});
