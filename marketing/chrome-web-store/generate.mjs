// Generates the Chrome Web Store graphics. Loads the built extension in headless
// Chrome, captures it at work on sample.html, then renders compose.html.
// Run `pnpm build` first. Needs Chrome and ImageMagick; set CHROME to override.
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const root = join(here, "../..");
const captures = join(here, "captures");
const assets = join(here, "assets");
mkdirSync(captures, { recursive: true });
mkdirSync(assets, { recursive: true });

const sample = readFileSync(join(here, "sample.html"));
const server = createServer((_, res) =>
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(sample),
);
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const url = `http://127.0.0.1:${server.address().port}/`;
const profile = mkdtempSync(join(tmpdir(), "theme-flip-store-"));

const chrome = spawn(
  process.env.CHROME ?? "google-chrome-stable",
  [
    "--headless=new",
    "--no-first-run",
    "--hide-scrollbars",
    "--force-color-profile=srgb",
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
chrome.stdio[4].setEncoding("utf8");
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
    chrome.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + "\0");
  });
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function open(address) {
  const { targetId } = await send("Target.createTarget", { url: address });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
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

const viewport = (target, width, height, scale) =>
  send(
    "Emulation.setDeviceMetricsOverride",
    { width, height, deviceScaleFactor: scale, mobile: false },
    target.sessionId,
  );

async function capture(target, file) {
  await send("Target.activateTarget", { targetId: target.targetId });
  await sleep(400);
  const { data } = await send("Page.captureScreenshot", {}, target.sessionId);
  writeFileSync(file, data, "base64");
}

try {
  const { id } = await send("Extensions.loadUnpacked", { path: join(root, "dist") });
  const page = await open(url);
  const popup = await open(`chrome-extension://${id}/popup.html`);
  const tabId = await evaluate(
    popup,
    `chrome.debugger.getTargets().then(all => all.find(t => t.url === ${JSON.stringify(url)}).tabId)`,
  );
  // The popup runs in a tab here, so point its "active tab" at the sample page.
  await send("Page.enable", {}, popup.sessionId);
  await send(
    "Page.addScriptToEvaluateOnNewDocument",
    { source: `chrome.tabs.query = async () => [{ id: ${tabId} }];` },
    popup.sessionId,
  );
  await send("Page.reload", {}, popup.sessionId);
  await sleep(700);

  // The "OS setting" is light, whatever this machine uses. Only the popup gets
  // this override: the sample page is switched by the extension alone.
  await send(
    "Emulation.setEmulatedMedia",
    { features: [{ name: "prefers-color-scheme", value: "light" }] },
    popup.sessionId,
  );

  // Fail rather than publish a picture of the wrong scheme.
  async function expectDark(dark) {
    const color = await evaluate(page, "getComputedStyle(document.body).backgroundColor");
    if ((color === "rgb(21, 23, 28)") !== dark) {
      throw new Error(`Sample page should be ${dark ? "dark" : "light"}, is ${color}`);
    }
  }
  async function choose(scheme) {
    await send("Target.activateTarget", { targetId: popup.targetId });
    await evaluate(popup, `document.querySelector('[value=${scheme}]').click()`);
    await sleep(600);
    await expectDark(scheme === "dark");
  }

  for (const scheme of ["light", "dark"]) {
    await choose(scheme);
    await viewport(page, 1118, 436, 2);
    await capture(page, join(captures, `page-wide-${scheme}.png`));
    await viewport(page, 542, 420, 2);
    await capture(page, join(captures, `page-tall-${scheme}.png`));
  }

  // The dark popup shot, as the popup looks on a light OS.
  await evaluate(popup, "document.activeElement.blur()");
  const height = await evaluate(popup, "document.body.offsetHeight");
  await viewport(popup, 300, height, 3);
  await capture(popup, join(captures, "popup-dark.png"));

  // The shortcut cycle. Headless Chrome cannot press it, so fire the command
  // event in the service worker, as test/browser.mjs does.
  await choose("system");
  const { targetInfos } = await send("Target.getTargets", {
    filter: [{ type: "service_worker" }],
  });
  const worker = await send("Target.attachToTarget", {
    targetId: targetInfos.find((t) => t.url.includes(id)).targetId,
    flatten: true,
  });
  // A 744px-wide page shown at a third of its size.
  await viewport(page, 744, 510, 1);
  for (const [step, dark] of [false, false, true, false].entries()) {
    if (step > 0) {
      await evaluate(worker, `chrome.commands.onCommand.dispatch("cycle-scheme", { id: ${tabId} })`);
      await sleep(700);
      const title = await evaluate(popup, `chrome.action.getTitle({ tabId: ${tabId} })`);
      const expected = `Theme Flip: ${["Light", "Dark", "System"][step - 1]}`;
      if (title !== expected) throw new Error(`Expected "${expected}", got "${title}"`);
    }
    await expectDark(dark);
    await capture(page, join(captures, `step-${step}.png`));
  }

  // Compose.
  const template = pathToFileURL(join(here, "compose.html")).href;
  for (const [name, width, height, file] of [
    ["popup", 1280, 800, "screenshot-1-popup.png"],
    ["compare", 1280, 800, "screenshot-2-light-dark.png"],
    ["shortcut", 1280, 800, "screenshot-3-shortcut.png"],
    ["promo", 440, 280, "promo-small-440x280.png"],
    ["icon", 128, 128, "store-icon-128.png"],
  ]) {
    // A fresh tab each time: resizing a used one can capture stale tiles.
    const sheet = await open("about:blank");
    await viewport(sheet, width, height, 1);
    await send(
      "Emulation.setDefaultBackgroundColorOverride",
      { color: { r: 0, g: 0, b: 0, a: name === "icon" ? 0 : 1 } },
      sheet.sessionId,
    );
    await send("Page.navigate", { url: `${template}#${name}` }, sheet.sessionId);
    await sleep(500);
    const broken = await evaluate(
      sheet,
      `Promise.all([document.fonts.ready, ...[...document.images].map(i => i.decode().catch(() => i.src))])
        .then(r => r.slice(1).filter(Boolean))`,
    );
    if (broken.length) throw new Error(`Missing images: ${broken.join(", ")}`);
    const output = join(assets, file);
    await capture(sheet, output);
    // The store wants no alpha channel except on the icon. -strip drops
    // timestamps, so unchanged inputs give unchanged files.
    const format = name === "icon" ? [`PNG32:${output}`] : ["-alpha", "off", `PNG24:${output}`];
    execFileSync("magick", [output, "-strip", ...format]);
    await send("Target.closeTarget", { targetId: sheet.targetId });
    console.log(execFileSync("magick", ["identify", "-format", "%f %wx%h %[channels]", output]).toString());
  }
} finally {
  chrome.kill();
  await new Promise((resolve) => chrome.once("exit", resolve));
  server.close();
  rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
}
