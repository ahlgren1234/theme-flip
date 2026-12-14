// End-to-end check of the packaged extension in headless Chrome, driven over the
// DevTools protocol. It loads what the release ZIP holds, not dist/. Set CHROME
// to use a different browser binary.
import { spawn } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { unzip, zipUrl } from "../scripts/package.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const screenshots = process.env.SCREENSHOTS; // Optional output directory.
const page = readFileSync(join(root, "test/index.html"));
const server = createServer((_, res) =>
  res.writeHead(200, { "content-type": "text/html" }).end(page),
);
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const url = `http://127.0.0.1:${server.address().port}/`;
const profile = mkdtempSync(join(tmpdir(), "theme-flip-"));
const extension = mkdtempSync(join(tmpdir(), "theme-flip-zip-"));
for (const [name, data] of unzip(readFileSync(zipUrl()))) {
  mkdirSync(join(extension, dirname(name)), { recursive: true });
  writeFileSync(join(extension, name), data);
}

const chrome = spawn(
  process.env.CHROME ?? "google-chrome-stable",
  [
    "--headless=new",
    "--no-first-run",
    "--lang=en-US", // Shortcut names are translated.
    "--remote-debugging-pipe",
    "--enable-unsafe-extension-debugging",
    `--user-data-dir=${profile}`,
    "about:blank",
  ],
  { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] },
);

let lastId = 0;
let buffer = "";
const pending = new Map();
chrome.stdio[4].on("data", (chunk) => {
  buffer += chunk;
  const parts = buffer.split("\0");
  buffer = parts.pop();
  for (const part of parts) {
    const message = JSON.parse(part);
    pending.get(message.id)?.(message);
  }
});

function send(method, params = {}, sessionId) {
  const id = ++lastId;
  return new Promise((resolve, reject) => {
    pending.set(id, ({ error, result }) =>
      error ? reject(new Error(`${method}: ${error.message}`)) : resolve(result),
    );
    chrome.stdio[3].write(
      JSON.stringify({ id, method, params, sessionId }) + "\0",
    );
  });
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function open(address) {
  const { targetId } = await send("Target.createTarget", { url: address });
  const { sessionId } = await send("Target.attachToTarget", {
    targetId,
    flatten: true,
  });
  await sleep(700);
  return { targetId, sessionId };
}

async function evaluate(target, expression) {
  const { result, exceptionDetails } = await send(
    "Runtime.evaluate",
    { expression, awaitPromise: true, returnByValue: true },
    target.sessionId,
  );
  if (exceptionDetails) throw new Error(exceptionDetails.text);
  return result.value;
}

let failures = 0;
function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${JSON.stringify(actual)}`);
}

try {
  const { id } = await send("Extensions.loadUnpacked", {
    path: extension,
  });
  const test = await open(url);
  const popup = await open(`chrome-extension://${id}/popup.html`);

  // The popup runs in a tab here, so point its "active tab" at the test page.
  const tabIdFor = (address) =>
    evaluate(
      popup,
      `chrome.debugger.getTargets().then(all => all.find(t => t.url === ${JSON.stringify(address)}).tabId)`,
    );
  const testTab = await tabIdFor(url);
  await send("Page.enable", {}, popup.sessionId);
  let script;
  async function openPopupFor(tabId) {
    if (script) {
      await send(
        "Page.removeScriptToEvaluateOnNewDocument",
        { identifier: script },
        popup.sessionId,
      );
    }
    ({ identifier: script } = await send(
      "Page.addScriptToEvaluateOnNewDocument",
      { source: `chrome.tabs.query = async () => [{ id: ${tabId} }];` },
      popup.sessionId,
    ));
    await send("Page.reload", {}, popup.sessionId);
    await send("Target.activateTarget", { targetId: popup.targetId });
    await sleep(700);
  }

  const view = () =>
    evaluate(
      popup,
      `[document.querySelector('[name=scheme]:checked')?.value ?? null,
        document.querySelector('#status').textContent]`,
    );
  const click = async (scheme) => {
    await evaluate(popup, `document.querySelector('[value=${scheme}]').click()`);
    await sleep(500);
    return view();
  };
  const pageDark = () =>
    evaluate(test, "getComputedStyle(document.body).backgroundColor") //
      .then((color) => color === "rgb(17, 17, 17)");
  const height = () => evaluate(popup, "document.body.offsetHeight");

  const system = ["system", "Following your system setting."];
  const dark = ["dark", "Emulating dark on this tab."];
  const light = ["light", "Emulating light on this tab."];

  // "System" follows the machine's own setting, which may be dark.
  const systemDark = await pageDark();

  await openPopupFor(testTab);
  check("initially system", await view(), system);
  check(
    "popup images load",
    await evaluate(
      popup,
      `[...document.images].map(i => [i.getAttribute("src"), i.complete && i.naturalWidth > 0])`,
    ),
    [["icons/system.svg", true]],
  );
  const initialHeight = await height();
  check("width", await evaluate(popup, "document.body.offsetWidth"), 300);

  check("dark", await click("dark"), dark);
  check("page is dark", await pageDark(), true);
  await openPopupFor(testTab);
  check("reopened popup shows dark", await view(), dark);
  check("light", await click("light"), light);
  check("page is light", await pageDark(), false);
  await openPopupFor(testTab);
  check("reopened popup shows light", await view(), light);

  await click("dark");
  await send("Page.reload", {}, test.sessionId);
  await sleep(700);
  await openPopupFor(testTab);
  check("still dark after page reload", await view(), dark);

  await evaluate(test, "window.matchMedia = () => ({ matches: false })");
  await openPopupFor(testTab);
  check("page cannot spoof the reading", await view(), dark);

  // Detach behind the background's back, as cancelling the banner would.
  await evaluate(popup, `chrome.debugger.detach({ tabId: ${testTab} })`);
  await openPopupFor(testTab);
  check("system after detachment", await view(), system);

  const press = async (key, code, keyCode) => {
    const event = { key, code, windowsVirtualKeyCode: keyCode };
    const down = { ...event, type: "keyDown" };
    if (key === " ") down.text = " ";
    await send("Input.dispatchKeyEvent", down, popup.sessionId);
    await send("Input.dispatchKeyEvent", { ...event, type: "keyUp" }, popup.sessionId);
    await sleep(500);
  };
  await press("Tab", "Tab", 9);
  check("Tab focuses the selection", await evaluate(popup, "document.activeElement.value"), "system");
  await press("ArrowLeft", "ArrowLeft", 37);
  check("arrow key selects dark", await view(), dark);
  await press("ArrowLeft", "ArrowLeft", 37);
  check("arrow key selects light", await view(), light);
  check("focus is kept", await evaluate(popup, "document.activeElement.value"), "light");

  const links = await evaluate(
    popup,
    `[...document.querySelectorAll('footer a')].map(a => [a.href, a.target, a.rel, a.ariaLabel])`,
  );
  check("footer links", links, [
    [
      "https://anyawantana.se/",
      "_blank",
      "noopener noreferrer",
      "Peter Anyawantana's website (opens in a new tab)",
    ],
    [
      "https://github.com/ahlgren1234/theme-flip",
      "_blank",
      "noopener noreferrer",
      "Theme Flip on GitHub (opens in a new tab)",
    ],
  ]);
  for (const [name, href] of [
    ["name", "https://anyawantana.se/"],
    ["GitHub", "https://github.com/ahlgren1234/theme-flip"],
  ]) {
    await press("Tab", "Tab", 9);
    check(`Tab reaches the ${name} link`, await evaluate(popup, "document.activeElement.href"), href);
  }

  if (screenshots) {
    // No focus ring: one of these images is the website's product preview.
    await evaluate(popup, "document.activeElement.blur()");
    for (const scheme of ["light", "dark"]) {
      await send(
        "Emulation.setEmulatedMedia",
        { features: [{ name: "prefers-color-scheme", value: scheme }] },
        popup.sessionId,
      );
      await sleep(300);
      const { data } = await send(
        "Page.captureScreenshot",
        { clip: { x: 0, y: 0, width: 300, height: await height(), scale: 2 } },
        popup.sessionId,
      );
      writeFileSync(join(screenshots, `popup-${scheme}.png`), data, "base64");
    }
  }

  // Toolbar state. Chrome has no getIcon(), but the title is set with the icon.
  const title = (tabId) =>
    evaluate(popup, `chrome.action.getTitle({ tabId: ${tabId} })`);
  const activate = async (target) => {
    await send("Target.activateTarget", { targetId: target.targetId });
    await sleep(500);
  };
  await openPopupFor(testTab);
  await click("dark");
  check("toolbar shows dark", await title(testTab), "Theme Flip: Dark");

  const otherUrl = `${url}other`;
  const other = await open(otherUrl);
  const otherTab = await tabIdFor(otherUrl);
  check("other tab shows system", await title(otherTab), "Theme Flip: System");
  await activate(test);
  check("still dark after switching tabs", await title(testTab), "Theme Flip: Dark");

  await send("Page.reload", {}, test.sessionId);
  await sleep(1000);
  check("toolbar dark after reload", await title(testTab), "Theme Flip: Dark");
  await send("Page.navigate", { url: url.replace("127.0.0.1", "localhost") }, test.sessionId);
  await sleep(1000);
  check("toolbar dark after navigation", await title(testTab), "Theme Flip: Dark");
  await send("Page.navigate", { url }, test.sessionId);
  await sleep(1000);

  const commands = await evaluate(popup, "chrome.commands.getAll()");
  check(
    "shortcut is assigned",
    commands.find((c) => c.name === "cycle-scheme")?.shortcut,
    "Alt+Shift+L",
  );

  // Chrome's shortcut handling cannot be driven from here, so fire the event
  // in the service worker itself.
  const { targetInfos } = await send("Target.getTargets", {
    filter: [{ type: "service_worker" }],
  });
  const { sessionId } = await send("Target.attachToTarget", {
    targetId: targetInfos.find((t) => t.url.includes(id)).targetId,
    flatten: true,
  });
  const shortcut = async () => {
    await evaluate(
      { sessionId },
      `chrome.commands.onCommand.dispatch("cycle-scheme", { id: ${testTab} })`,
    );
    await sleep(700);
    return [(await view())[0], await title(testTab), await pageDark()];
  };
  await openPopupFor(testTab);
  await click("system");
  check("shortcut: system to light", await shortcut(), ["light", "Theme Flip: Light", false]);
  check("shortcut: light to dark", await shortcut(), ["dark", "Theme Flip: Dark", true]);
  check("shortcut: dark to system", await shortcut(), ["system", "Theme Flip: System", systemDark]);
  await click("dark");
  await send("Target.closeTarget", { targetId: other.targetId });

  // A navigation Chrome cannot debug ends the session while the popup is open.
  await send("Page.navigate", { url: "chrome://version" }, test.sessionId);
  await sleep(1500);
  const [mode, message] = await view();
  console.log(`     popup after restricted navigation: ${mode}, "${message}"`);
  check("open popup drops the stale selection", mode !== "dark", true);
  check("toolbar drops the stale mode", await title(testTab), "Theme Flip");

  const restricted = await open("chrome://gpu");
  await openPopupFor(await tabIdFor("chrome://gpu/"));
  check("restricted page has no selection", await view(), [
    null,
    "Can't read this tab: Cannot access a chrome:// URL",
  ]);
  check("error on apply", await click("dark"), [
    null,
    "Error: Cannot access a chrome:// URL",
  ]);
  check("messages do not move the layout", await height(), initialHeight);
  await send("Target.closeTarget", { targetId: restricted.targetId });
} finally {
  chrome.kill();
  await new Promise((resolve) => chrome.once("exit", resolve));
  server.close();
  for (const directory of [profile, extension]) {
    rmSync(directory, { recursive: true, force: true, maxRetries: 5 });
  }
  console.log(`failures: ${failures}`);
  process.exitCode = failures ? 1 : 0;
}
