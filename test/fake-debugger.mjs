const notAttached = () =>
  new Error("Debugger is not attached to the tab with id: 1.");

/** A stand-in for chrome.debugger with one tab, id 1. */
export function fakeDebugger({ systemDark = false, failures = {} } = {}) {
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
