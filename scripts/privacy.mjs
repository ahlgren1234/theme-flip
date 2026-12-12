// Generates docs/privacy/index.html from PRIVACY.md, the only source of the
// policy. Run "pnpm privacy" after editing it; "pnpm test" fails if you forget.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const source = new URL("../PRIVACY.md", import.meta.url);
const output = new URL("../docs/privacy/index.html", import.meta.url);
const repo = "https://github.com/ahlgren1234/theme-flip";

const escape = (text) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

/** Bold, code and <https://…> links. */
function inline(text) {
  return escape(text)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/&lt;(https:\/\/[^\s"]+?)&gt;/g, '<a href="$1">$1</a>');
}

// Only what the policy needs. Anything else is an error, not a wrong page.
const unsupported =
  /^([ \t]*([*+>|]|\d+\.|```|#{3,})|[ \t]+- )|\]\(|\]\[|<(?!https:\/\/)/m;

export function render(markdown) {
  const bad = markdown.match(unsupported);
  if (bad) {
    throw new Error(`Unsupported Markdown in PRIVACY.md: ${bad[0].trim()}`);
  }

  return markdown
    .trim()
    .split(/\n{2,}/)
    .map((block) => {
      const heading = block.match(/^(#{1,2}) (.+)$/);
      if (heading) {
        const level = heading[1].length;
        return `<h${level}>${inline(heading[2])}</h${level}>`;
      }
      if (block.startsWith("- ")) {
        const items = block
          .slice(2)
          .split("\n- ")
          .map((item) => `  <li>${inline(item.replace(/\n\s*/g, " "))}</li>`);
        return `<ul>\n${items.join("\n")}\n</ul>`;
      }
      return `<p>${inline(block.replaceAll("\n", " "))}</p>`;
    })
    .join("\n");
}

export function page(markdown) {
  return `<!doctype html>
<!-- Generated from PRIVACY.md by scripts/privacy.mjs. Do not edit. -->
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Privacy Policy — Theme Flip</title>
    <meta name="description" content="What the Theme Flip Chrome extension accesses, and why. It collects no personal data." />
    <meta name="color-scheme" content="only light" />
    <meta name="theme-color" content="#ffffff" />
    <link rel="canonical" href="https://ahlgren1234.github.io/theme-flip/privacy/" />
    <link rel="icon" href="../assets/icon.svg" type="image/svg+xml" />
    <link rel="apple-touch-icon" href="../assets/apple-touch-icon.png" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Theme Flip" />
    <meta property="og:title" content="Theme Flip Privacy Policy" />
    <meta property="og:description" content="What the Theme Flip Chrome extension accesses, and why." />
    <meta property="og:url" content="https://ahlgren1234.github.io/theme-flip/privacy/" />
    <meta property="og:image" content="https://ahlgren1234.github.io/theme-flip/assets/og.png" />
    <meta name="twitter:card" content="summary_large_image" />
    <link rel="stylesheet" href="../styles.css" />
  </head>
  <body>
    <a class="skip" href="#main">Skip to content</a>

    <header class="site-header wrap">
      <a class="brand" href="../">
        <img src="../assets/icon.svg" alt="" width="34" height="34" />
        Theme Flip
      </a>
      <nav aria-label="Main">
        <a href="../#features">Features</a>
        <a href="../#install">Install</a>
        <a href="./" aria-current="page">Privacy</a>
        <a href="${repo}">GitHub</a>
      </nav>
    </header>

    <main id="main" class="wrap">
      <article class="prose">
${render(markdown)}

<aside>
  <p>
    This page is generated from
    <a href="${repo}/blob/main/PRIVACY.md">PRIVACY.md</a>
    (<a href="${repo}/commits/main/PRIVACY.md">history</a>).
  </p>
  <p>
    <strong>About this website:</strong> the policy above covers the extension.
    This website has no analytics, sets no cookies and loads nothing from other
    services. It is hosted on GitHub Pages, and GitHub logs visitors' IP
    addresses.
  </p>
</aside>
      </article>
    </main>
  </body>
</html>
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(new URL(".", output), { recursive: true });
  writeFileSync(output, page(readFileSync(source, "utf8")));
  console.log(
    "Wrote docs/privacy/index.html. Check that the summary in docs/index.html still holds.",
  );
}
