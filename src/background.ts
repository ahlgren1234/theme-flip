import { createEmulator } from "./emulation.js";
import type { ModeChanged, SchemeRequest } from "./messages.js";
import { createController } from "./toolbar.js";

const controller = createController(
  createEmulator(chrome.debugger),
  chrome.action,
);

chrome.runtime.onMessage.addListener(
  (request: SchemeRequest, _sender, sendResponse) => {
    void controller.handle(request).then(sendResponse);
    return true; // Keep the message channel open for the async response.
  },
);

// Chrome resets a tab's icon when it navigates, while emulation carries on.
chrome.tabs.onUpdated.addListener((tabId, { status }) => {
  if (status !== undefined) void controller.refresh(tabId);
});

chrome.tabs.onActivated.addListener(({ tabId }) => {
  void controller.refresh(tabId);
});

// Chrome removes the emulation itself on detach (tab closed, or the user
// pressed "Cancel" on the debugging banner), so only the icon needs updating.
chrome.debugger.onDetach.addListener((source, reason) => {
  console.info(`Debugger detached from tab ${source.tabId}: ${reason}`);
  if (source.tabId !== undefined) void controller.refresh(source.tabId);
});

chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command !== "cycle-scheme") return;

  let tabId = tab?.id;
  if (tabId === undefined) {
    const [active] = await chrome.tabs.query({
      active: true,
      lastFocusedWindow: true,
    });
    tabId = active?.id;
  }
  if (tabId === undefined) return;

  await controller.cycle(tabId);

  // An open popup would otherwise keep showing the previous mode. This rejects
  // when no popup is open.
  const message: ModeChanged = { changed: tabId };
  await chrome.runtime.sendMessage(message).catch(() => {});
});
