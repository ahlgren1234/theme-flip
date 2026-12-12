import type { Scheme, SchemeRequest, SchemeResponse } from "./messages.js";

const buttons = document.querySelectorAll<HTMLButtonElement>("[data-scheme]");
const status = document.querySelector<HTMLParagraphElement>("#status")!;

const successText: Record<Scheme, string> = {
  light: "Emulating light.",
  dark: "Emulating dark.",
  system: "Following the system setting.",
};

async function apply(scheme: Scheme): Promise<void> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined) throw new Error("No active tab found.");

  const request: SchemeRequest = { tabId: tab.id, scheme };
  const response: SchemeResponse = await chrome.runtime.sendMessage(request);
  if (!response.ok) throw new Error(response.error);
}

for (const button of buttons) {
  button.addEventListener("click", async () => {
    const scheme = button.dataset.scheme as Scheme;
    buttons.forEach((b) => (b.disabled = true));
    status.textContent = "";

    try {
      await apply(scheme);
      status.textContent = successText[scheme];
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      status.textContent = `Error: ${message}`;
    } finally {
      buttons.forEach((b) => (b.disabled = false));
    }
  });
}
