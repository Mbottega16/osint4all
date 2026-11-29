// Look up links from the command line, so any project can use the board as a knowledge base.
// Usage: node scripts/find.mjs <word> [more words]   (add --json for JSON)
//   Prints: GROUP > PANEL | name | address
// Ranking is Atlas's searchCore.js when that repo is beside this one (or ATLAS_DIR points
// at it): synonyms, typos, best first. Otherwise every word must match, in board order.
// It reads data/board.js, data/almanac.js and data/groups.js. It makes no network calls.

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const win = {};
for (const f of ["board", "almanac", "groups"]) new Function("window", fs.readFileSync(path.join(ROOT, "data", f + ".js"), "utf8"))(win);

const json = process.argv.includes("--json");
const words = process.argv.slice(2).filter((a) => a !== "--json").map((w) => w.toLowerCase());
if (!words.length) {
  console.error("Usage: node scripts/find.mjs <word> [more words] [--json]");
  process.exit(1);
}

const groupOf = new Map(win.GROUPS.flatMap((g) => g.panels.map((p) => [p, g.title])));
const panels = win.BOARD.columns.flat().concat(win.ALMANAC.panels);
const all = [];
for (const p of panels) {
  const group = groupOf.get(p.title) || "MORE";
  for (const l of p.links) all.push({ group, panel: p.title, title: l.title, url: l.url });
}
const core = [
  process.env.ATLAS_DIR,
  path.join(ROOT, "..", "..", "atlas", "app"),
  path.join(ROOT, "..", "Atlas"),
  path.join(os.homedir(), "OneDrive", "Desktop", "Atlas"),
].filter(Boolean).map((d) => path.join(d, "frontend", "src", "lib", "searchCore.js")).find((f) => fs.existsSync(f));
let hits;
if (core) {
  const { indexEntry, rank } = await import(pathToFileURL(core).href);
  const pool = all.map((h, i) => indexEntry({ id: i + 1, title: h.title, link: h.url, tags: [h.panel], category: h.group, description: "", hit: h }));
  // The trailing space says the last word is finished, so it isn't matched as a prefix.
  const found = rank(pool, words.join(" ") + " ");
  if (found.relaxed) console.error("nothing matched every word, so these are the closest");
  hits = found.items.slice(0, 40).map((e) => e.hit);
} else {
  hits = all.filter((h) => words.every((w) => `${h.title} ${h.url} ${h.panel} ${h.group}`.toLowerCase().includes(w)));
}
if (json) console.log(JSON.stringify(hits, null, 2));
else {
  for (const h of hits) console.log(`${h.group} > ${h.panel} | ${h.title} | ${h.url}`);
  console.error(`${hits.length} links`);
}
