import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { page, render } from "../scripts/privacy.mjs";

const root = new URL("..", import.meta.url);
const docs = new URL("docs/", root);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const pages = ["docs/index.html", "docs/privacy/index.html"];

test("the privacy page matches PRIVACY.md (run `pnpm privacy`)", () => {
  assert.equal(read("docs/privacy/index.html"), page(read("PRIVACY.md")));
});

test("the privacy summary quotes PRIVACY.md word for word", () => {
  const flat = (text) => text.replace(/\s+/g, " ").trim();
  const policy = flat(read("PRIVACY.md").replace(/^- /gm, ""));
  const quotes = [...read("docs/index.html").matchAll(/<li data-policy>(.*?)<\/li>/gs)];
  assert.ok(quotes.length > 0);
  for (const [, quote] of quotes) {
    assert.ok(policy.includes(flat(quote)), `Not in PRIVACY.md: ${quote}`);
  }
});

test("unsupported Markdown is refused", () => {
  for (const markdown of [
    "[link](https://example.com)",
    "1. one",
    "### Deeper",
    "- one\n  - nested",
    "<b>raw</b>",
    "| a |",
  ]) {
    assert.throws(() => render(markdown), /Unsupported/, markdown);
  }
});

test("site icons are copies of the extension's", () => {
  for (const [copy, original] of [
    ["icon", "system"],
    ["light", "light"],
    ["dark", "dark"],
  ]) {
    assert.equal(
      read(`docs/assets/${copy}.svg`),
      read(`public/icons/${original}.svg`),
    );
  }
});

// The site is served from /theme-flip/, so local links must be relative.
test("local links and resources resolve", () => {
  for (const path of pages) {
    const base = new URL(path, root);
    for (const [, link] of read(path).matchAll(/\s(?:href|src)="([^"]*)"/g)) {
      if (link.startsWith("https://")) continue;
      assert.ok(!link.startsWith("/"), `${path}: ${link} is root-relative`);

      const target = new URL(link, base);
      const hash = target.hash.slice(1);
      target.hash = "";
      let file = fileURLToPath(target);
      assert.ok(file.startsWith(fileURLToPath(docs)), `${path}: ${link}`);
      if (existsSync(file) && statSync(file).isDirectory()) file += "index.html";
      assert.ok(existsSync(file), `${path}: ${link} is missing`);
      if (hash) {
        assert.ok(readFileSync(file, "utf8").includes(`id="${hash}"`), link);
      }
    }
  }
});

test("nothing is loaded from other hosts", () => {
  for (const path of pages) {
    const loads = read(path).matchAll(
      /<(?:script|img|iframe)\b[^>]*\ssrc="https?:|<link rel="(?:stylesheet|icon|preload|preconnect)"[^>]*href="https?:/g,
    );
    assert.deepEqual([...loads], [], path);
  }
  assert.doesNotMatch(read("docs/styles.css"), /@import|url\(/);
  assert.doesNotMatch(read("docs/demo.js"), /fetch\(|https?:|import /);
});
