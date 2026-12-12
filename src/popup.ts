import type {
  ModeChanged,
  Scheme,
  SchemeRequest,
  SchemeResponse,
} from "./messages.js";

const inputs = document.querySelectorAll<HTMLInputElement>('[name="scheme"]');
const status = document.querySelector<HTMLParagraphElement>("#status")!;

const modeText: Record<Scheme, string> = {
  light: "Emulating light on this tab.",
  dark: "Emulating dark on this tab.",
  system: "Following your system setting.",
};

let tabId: number | undefined;
let latestRequest = 0;

function select(mode: Scheme | null): void {
  for (const input of inputs) input.checked = input.value === mode;
}

function showStatus(text: string, isError = false): void {
  status.textContent = text;
  status.title = text; // Long messages are clipped to two lines.
  status.classList.toggle("error", isError);
}

/** Applies a scheme, or only reads the current one, and shows the outcome. */
async function request(scheme?: Scheme): Promise<void> {
  const id = ++latestRequest;

  try {
    if (tabId === undefined) {
      const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      if (tab?.id === undefined) throw new Error("No active tab found.");
      tabId = tab.id;
    }

    const message: SchemeRequest = { tabId, scheme };
    const { mode, error }: SchemeResponse =
      await chrome.runtime.sendMessage(message);
    if (id !== latestRequest) return; // A newer request will report instead.

    select(mode);
    if (error !== undefined) {
      const prefix = scheme ? "Error" : "Can't read this tab";
      showStatus(`${prefix}: ${error}`, true);
    } else if (mode !== null) {
      showStatus(modeText[mode]);
    }
  } catch (error) {
    if (id !== latestRequest) return;
    select(null);
    const message = error instanceof Error ? error.message : String(error);
    showStatus(`Error: ${message}`, true);
  }
}

// "click" also fires for arrow-key selection, and unlike "change" it lets the
// already selected card be applied again.
for (const input of inputs) {
  input.addEventListener("click", () => void request(input.value as Scheme));
}

// Debugging can end while the popup is open, e.g. on a restricted navigation.
chrome.debugger.onDetach.addListener((source) => {
  if (source.tabId === tabId) void request();
});

// The keyboard shortcut can change the mode while the popup is open.
chrome.runtime.onMessage.addListener(({ changed }: ModeChanged) => {
  if (changed === tabId) void request();
});

void request();
