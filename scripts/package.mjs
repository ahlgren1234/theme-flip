// Packs dist/ into release/theme-flip-v<version>.zip. The same files always give
// the same bytes: entries are sorted, stored uncompressed and undated.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { posix } from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, inflateRawSync } from "node:zlib";

const root = new URL("..", import.meta.url);
const dist = new URL("dist/", root);

/** The ZIP the current manifest version is packed into. */
export function zipUrl() {
  const { version } = JSON.parse(
    readFileSync(new URL("public/manifest.json", root), "utf8"),
  );
  return new URL(`release/theme-flip-v${version}.zip`, root);
}

/** Every file below a directory, keyed by its path inside it. */
export function collect(directory = dist) {
  const files = new Map();
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      const inner = collect(new URL(`${entry.name}/`, directory));
      for (const [name, data] of inner) files.set(`${entry.name}/${name}`, data);
    } else {
      files.set(entry.name, readFileSync(new URL(entry.name, directory)));
    }
  }
  return files;
}

// Which strings in each kind of file name another packaged file. Paths built at
// run time, like the toolbar icons, are checked in test/package.test.mjs.
const patterns = {
  ".html": [/\s(?:src|href)="([^"]*)"/g],
  ".css": [/url\(\s*["']?([^"')]+)/g, /@import\s+["']([^"']+)/g],
  ".js": [/(?:\bfrom|\bimport)\s*\(?\s*["'](\.[^"']*)["']/g],
};

function manifestPaths(value) {
  if (typeof value === "string") {
    return /\.(?:css|html|js|json|png|svg)$/.test(value) ? [value] : [];
  }
  return Object.values(value ?? {}).flatMap(manifestPaths);
}

/** References to files that are not among the given ones. */
export function missing(files) {
  const problems = [];
  if (!files.has("manifest.json")) return ["manifest.json is missing"];

  for (const [name, data] of files) {
    const text = data.toString("utf8");
    const links =
      name === "manifest.json"
        ? manifestPaths(JSON.parse(text))
        : (patterns[posix.extname(name)] ?? []).flatMap((pattern) =>
            [...text.matchAll(pattern)].map(([, link]) => link),
          );

    for (const link of links) {
      if (/^(?:[a-z][a-z+.-]*:|\/\/|#)/i.test(link)) continue; // Not a file.
      const path = link.split(/[?#]/)[0];
      const target = path.startsWith("/")
        ? path.slice(1)
        : posix.join(posix.dirname(name), path);
      if (!files.has(target)) problems.push(`${name}: ${link} is missing`);
    }
  }
  return problems;
}

export function zip(files) {
  const local = [];
  const central = [];
  let offset = 0;

  for (const name of [...files.keys()].sort()) {
    const data = files.get(name);
    const path = Buffer.from(name);

    // The fields that both headers share, from "version needed" onwards.
    const fields = Buffer.alloc(26);
    fields.writeUInt16LE(20, 0); // Version needed to extract.
    fields.writeUInt16LE(0x0800, 2); // Names are UTF-8.
    fields.writeUInt16LE(0x21, 8); // 1980-01-01, the earliest ZIP date.
    fields.writeUInt32LE(crc32(data), 10);
    fields.writeUInt32LE(data.length, 14); // Compressed size.
    fields.writeUInt32LE(data.length, 18); // Original size.
    fields.writeUInt16LE(path.length, 22);

    const header = Buffer.alloc(4);
    header.writeUInt32LE(0x04034b50);
    local.push(header, fields, path, data);

    const entry = Buffer.alloc(6);
    entry.writeUInt32LE(0x02014b50);
    entry.writeUInt16LE(20, 4); // Version made by.
    const rest = Buffer.alloc(14); // No comment or attributes, then the offset.
    rest.writeUInt32LE(offset, 10);
    central.push(entry, fields, rest, path);

    offset += 30 + path.length + data.length;
  }

  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(files.size, 8);
  end.writeUInt16LE(files.size, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, directory, end]);
}

/** Reads a ZIP without a comment, stored or deflated. Directories are skipped. */
export function unzip(buffer) {
  const files = new Map();
  const end = buffer.length - 22;
  if (buffer.readUInt32LE(end) !== 0x06054b50) throw new Error("Not a ZIP.");

  let entry = buffer.readUInt32LE(end + 16);
  for (let i = 0; i < buffer.readUInt16LE(end + 10); i++) {
    const method = buffer.readUInt16LE(entry + 10);
    const size = buffer.readUInt32LE(entry + 20);
    const nameLength = buffer.readUInt16LE(entry + 28);
    const header = buffer.readUInt32LE(entry + 42);
    const name = buffer.toString("utf8", entry + 46, entry + 46 + nameLength);

    const start =
      header +
      30 +
      buffer.readUInt16LE(header + 26) +
      buffer.readUInt16LE(header + 28);
    const data = buffer.subarray(start, start + size);
    if (!name.endsWith("/")) {
      files.set(name, method === 0 ? data : inflateRawSync(data));
    }

    entry +=
      46 +
      nameLength +
      buffer.readUInt16LE(entry + 30) +
      buffer.readUInt16LE(entry + 32);
  }
  return files;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = collect();
  const problems = missing(files);
  if (problems.length > 0) {
    console.error(problems.join("\n"));
    process.exit(1);
  }
  const output = zipUrl();
  mkdirSync(new URL(".", output), { recursive: true });
  writeFileSync(output, zip(files));
  console.log(`Wrote ${fileURLToPath(output)} (${files.size} files).`);
}
