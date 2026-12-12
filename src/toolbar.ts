import type { createEmulator } from "./emulation.js";
import type { Scheme, SchemeRequest, SchemeResponse } from "./messages.js";

export type ActionApi = Pick<typeof chrome.action, "setIcon" | "setTitle">;

const titles: Record<Scheme, string> = {
  light: "Theme Flip: Light",
  dark: "Theme Flip: Dark",
  system: "Theme Flip: System",
};

const nextScheme: Record<Scheme, Scheme> = {
  system: "light",
  light: "dark",
  dark: "system",
};

/** Runs emulation requests and keeps each tab's toolbar icon in step. */
export function createController(
  emulator: ReturnType<typeof createEmulator>,
  action: ActionApi,
) {
  const queues = new Map<number, Promise<unknown>>();

  // One at a time per tab, so attach/detach cannot interleave and an older read
  // cannot overwrite a newer icon. A stuck page does not hold up other tabs.
  function enqueue<T>(tabId: number, task: () => Promise<T>): Promise<T> {
    const result = (queues.get(tabId) ?? Promise.resolve()).then(task);
    const tail: Promise<void> = result
      .then(
        () => {},
        () => {},
      )
      .then(() => {
        if (queues.get(tabId) === tail) queues.delete(tabId);
      });
    queues.set(tabId, tail);
    return result;
  }

  // An unknown mode gets the neutral default rather than a possibly stale one.
  async function show(tabId: number, mode: Scheme | null) {
    const icon = mode ?? "system";
    try {
      await action.setIcon({
        tabId,
        path: {
          16: `icons/${icon}-16.png`,
          32: `icons/${icon}-32.png`,
        },
      });
      await action.setTitle({
        tabId,
        title: mode ? titles[mode] : "Theme Flip",
      });
    } catch {
      // The tab was closed in the meantime.
    }
  }

  async function run(request: SchemeRequest): Promise<SchemeResponse> {
    const response = await emulator.handle(request);
    await show(request.tabId, response.mode);
    return response;
  }

  return {
    handle: (request: SchemeRequest) =>
      enqueue(request.tabId, () => run(request)),

    /** Re-reads the tab's mode from Chrome and updates its icon. */
    refresh: (tabId: number) => enqueue(tabId, () => run({ tabId })),

    /** System → Light → Dark → System. Does nothing if the mode is unknown. */
    cycle: (tabId: number) =>
      enqueue(tabId, async () => {
        const current = await run({ tabId });
        if (current.mode === null) return current;
        return run({ tabId, scheme: nextScheme[current.mode] });
      }),
  };
}
