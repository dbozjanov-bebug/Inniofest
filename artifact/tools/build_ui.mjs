// Builds artifact/data/ui.json: the strings app.js uses, taken from the web app's
// dictionary (web/lib/dict.ts + dict2.ts + dict3.ts) plus artifact-only strings (artifact/ui_extra.json).
// Run from the repo root: node artifact/tools/build_ui.mjs
// Fails if app.js refers to a key that exists in neither source.
import { mkdtempSync, readFileSync, writeFileSync, copyFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const art = join(here, "..");
const web = join(art, "..", "web", "lib");

// Load the TypeScript dictionaries with Node's type stripping (imports need explicit .ts).
const tmp = mkdtempSync(join(tmpdir(), "qorgan-dict-"));
let DICT;
try {
  for (const f of ["dict.ts", "dict2.ts", "dict3.ts", "types.ts"]) copyFileSync(join(web, f), join(tmp, f));
  for (const f of ["dict.ts", "dict2.ts", "dict3.ts"]) {
    const p = join(tmp, f);
    writeFileSync(p, readFileSync(p, "utf8").replace(/from "\.\/(dict2|dict3|types)"/g, 'from "./$1.ts"'));
  }
  ({ DICT } = await import(pathToFileURL(join(tmp, "dict.ts")).href));
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

const extra = JSON.parse(readFileSync(join(art, "ui_extra.json"), "utf8"));
delete extra._note;
const all = { ...DICT, ...extra };
const src = readFileSync(join(art, "app.js"), "utf8");
const academy = JSON.parse(readFileSync(join(art, "data", "academy.json"), "utf8"));
const intel = JSON.parse(readFileSync(join(art, "data", "intel.json"), "utf8"));
const engine = JSON.parse(readFileSync(join(art, "data", "engine.json"), "utf8"));

const need = new Set();
const missing = [];
const want = (k, why) => { need.add(k); if (!all[k]) missing.push(`${k}  (${why})`); };

// 1. every string literal in app.js that names a dictionary namespace
const spaces = new Set(Object.keys(all).map((k) => k.split(".")[0]));
for (const m of src.matchAll(/"([a-z][a-z0-9_]*(?:\.[a-zA-Z0-9_]+)+)"/g)) {
  const k = m[1];
  if (!spaces.has(k.split(".")[0])) continue;
  if (all[k]) need.add(k);
  else if (new RegExp(`t\\("${k.replace(/\./g, "\\.")}"\\s*[,)]`).test(src)) want(k, "t() literal");
}

// 2. keys built at runtime from a prefix
const channels = new Set();
for (const l of academy.lessons) if (l.scenario && l.scenario.channel) channels.add(l.scenario.channel);
for (const x of intel.threats) for (const c of x.channels || []) channels.add(c);
for (const c of channels) want("ch." + c, "channel in data");
for (const d of [1, 2, 3]) want("ac.level" + d, "level name");
for (const r of ["remediation", "weakest", "not_started", "next_level", "refresh"]) want("ac.reason." + r, "recommendation reason");
for (const s of new Set(intel.threats.map((x) => x.verification_status))) want("radar.status." + s, "threat status");
for (const v of ["scam", "legit"]) want("sim." + v, "inbox label");
for (const m of new Set(academy.simulator.scenarios.map((s) => s.mode))) want("sim.mode." + m, "simulator mode");
for (const k of Object.keys(engine.pii_labels)) want("a.pii." + k, "pii kind");
for (const k of ["url", "wifi", "tel", "sms", "email", "vcard", "geo", "payment", "text"]) want("a.qr.kind." + k, "qr kind");
for (const n of [1, 2, 3, 4]) { want(`a.help.s${n}`, "help step"); want(`a.help.s${n}.d`, "help step"); want(`a.help.p${n}`, "privacy point"); }
for (const k of Object.keys(extra)) need.add(k);

// 3. every entry must have all three languages
for (const k of need) for (const l of ["en", "ru", "kk"]) if (all[k] && !all[k][l]) missing.push(`${k}.${l}  (language missing)`);

if (missing.length) {
  console.error("Missing UI strings:\n  " + [...new Set(missing)].join("\n  "));
  process.exit(1);
}
const out = Object.fromEntries([...need].sort().map((k) => [k, { en: all[k].en, ru: all[k].ru, kk: all[k].kk }]));
writeFileSync(join(art, "data", "ui.json"), JSON.stringify(out));
console.log(`ui.json: ${Object.keys(out).length} keys`);
