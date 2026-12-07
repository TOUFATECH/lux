// Comparatif de débit serveur LUX / Next.js (même page).
// Prérequis : npm install dans bench/apps/next (Next.js) — sinon seul LUX est mesuré.
//   npm run bench
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

const here = import.meta.dirname;
const CLI = join(here, "../bin/lux.js");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function load(port) {
  // 3 s d'échauffement puis 10 s de mesure, 50 connexions.
  spawnSync("npx", ["-y", "autocannon@9", "-c", "50", "-d", "3", `http://localhost:${port}/`], { stdio: "ignore" });
  const r = spawnSync("npx", ["-y", "autocannon@9", "-c", "50", "-d", "10", "-j", `http://localhost:${port}/`], { encoding: "utf8" });
  const j = JSON.parse(r.stdout);
  return { reqs: Math.round(j.requests.average), latence: j.latency.average, p99: j.latency.p99 };
}

const results = [];

// LUX
const luxDir = join(here, "apps/lux");
spawnSync(process.execPath, [CLI, "build", luxDir], { stdio: "inherit" });
const lux = spawn(process.execPath, [CLI, "start", luxDir, "--port", "3501"], {
  env: { ...process.env, LUX_RATE_LIMIT: "100000000" }, // la limite anti-abus fausserait la mesure
  stdio: "ignore",
});
await wait(1500);
results.push({ nom: "LUX", ...load(3501) });
lux.kill();

// Next.js (si installé)
const nextDir = join(here, "apps/next");
if (existsSync(join(nextDir, "node_modules/next"))) {
  spawnSync("npx", ["next", "build"], { cwd: nextDir, stdio: "inherit", env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" } });
  const next = spawn("npx", ["next", "start", "-p", "3500"], { cwd: nextDir, stdio: "ignore", env: { ...process.env, NODE_ENV: "production" } });
  await wait(4000);
  results.push({ nom: "Next.js", ...load(3500) });
  next.kill();
  spawnSync("pkill", ["-f", "next-server"]);
} else {
  console.log("\n  (Next.js non installé : cd bench/apps/next && npm install)");
}

console.log("\n  Résultat (50 connexions, 10 s) :");
for (const r of results) console.log(`  ${r.nom.padEnd(8)} ${String(r.reqs).padStart(6)} req/s   latence ${r.latence} ms   p99 ${r.p99} ms`);
