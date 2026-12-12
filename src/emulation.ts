import type { Scheme, SchemeRequest, SchemeResponse } from "./messages.js";

const PROTOCOL_VERSION = "1.3";
const READ_TIMEOUT_MS = 1000;

export type DebuggerApi = Pick<
  typeof chrome.debugger,
  "attach" | "detach" | "sendCommand"
>;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isNotAttached(error: unknown): boolean {
  return errorMessage(error).includes("Debugger is not attached");
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("The page did not respond.")), ms);
  });

  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

// No attachment or mode state is kept here: Chrome is the source of truth, so
// nothing goes stale if the service worker restarts or debugging is cancelled.
export function createEmulator(api: DebuggerApi, timeoutMs = READ_TIMEOUT_MS) {
  async function send<T>(tabId: number, method: string, params?: object) {
    const result = await api.sendCommand(
      { tabId },
      method,
      params as Record<string, unknown> | undefined,
    );
    return result as T;
  }

  function setEmulatedFeatures(
    tabId: number,
    features: { name: string; value: string }[],
  ) {
    return send(tabId, "Emulation.setEmulatedMedia", { features });
  }

  async function emulate(tabId: number, scheme: "light" | "dark") {
    const target = { tabId };
    let attachFailure: { error: unknown } | undefined;

    try {
      await api.attach(target, PROTOCOL_VERSION);
    } catch (error) {
      // Attaching also fails if we are already attached. The command below only
      // succeeds in that case, so it tells the two apart.
      attachFailure = { error };
    }

    try {
      await setEmulatedFeatures(tabId, [
        { name: "prefers-color-scheme", value: scheme },
      ]);
    } catch (error) {
      // Attach had failed, so the session is either missing or an earlier one of
      // ours, which keeps emulating what it did.
      if (attachFailure) {
        throw isNotAttached(error) ? attachFailure.error : error;
      }
      // Do not leave a session behind that emulates nothing.
      await api.detach(target).catch(() => {});
      throw error;
    }
  }

  async function reset(tabId: number) {
    const target = { tabId };

    try {
      await setEmulatedFeatures(tabId, []);
      await api.detach(target);
    } catch (error) {
      if (isNotAttached(error)) return; // Already following the system.
      // Detaching drops the emulation even if clearing it failed.
      await api.detach(target).catch(() => {});
      throw error;
    }
  }

  // Reads what the page currently sees. An isolated world is used so that a
  // page which overrides matchMedia() cannot change the answer.
  async function probe(tabId: number): Promise<Scheme> {
    const { frameTree } = await send<{ frameTree: { frame: { id: string } } }>(
      tabId,
      "Page.getFrameTree",
    );
    const { executionContextId } = await send<{ executionContextId: number }>(
      tabId,
      "Page.createIsolatedWorld",
      { frameId: frameTree.frame.id },
    );
    const { result } = await send<{ result: { value?: unknown } }>(
      tabId,
      "Runtime.evaluate",
      {
        contextId: executionContextId,
        expression: 'matchMedia("(prefers-color-scheme: dark)").matches',
        returnByValue: true,
      },
    );
    if (typeof result.value !== "boolean") {
      throw new Error("The page returned no color scheme.");
    }
    return result.value ? "dark" : "light";
  }

  // Theme Flip is only attached while it emulates light or dark, so having no
  // session means "system". Commands fail unless the session is our own.
  async function readMode(tabId: number): Promise<SchemeResponse> {
    try {
      return { mode: await withTimeout(probe(tabId), timeoutMs) };
    } catch (error) {
      if (isNotAttached(error)) return { mode: "system" };
      return { mode: null, error: errorMessage(error) };
    }
  }

  async function handle({
    tabId,
    scheme,
  }: SchemeRequest): Promise<SchemeResponse> {
    if (scheme === undefined) return readMode(tabId);

    try {
      await (scheme === "system" ? reset(tabId) : emulate(tabId, scheme));
      return { mode: scheme };
    } catch (error) {
      console.warn(`Could not apply "${scheme}" to tab ${tabId}:`, error);
      const { mode } = await readMode(tabId);
      return { mode, error: errorMessage(error) };
    }
  }

  return { handle };
}
