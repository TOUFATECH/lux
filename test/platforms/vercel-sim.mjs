// Simulateur local de Vercel pour tester « lux build --target vercel » sans compte.
// Applique .vercel/output/config.json comme Vercel : en-têtes (continue), phase
// « filesystem » (fichiers statiques), puis réécriture vers la fonction Node.
//   node test/platforms/vercel-sim.mjs <dossier du projet> [port]
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { pathToFileURL } from "node:url";

const root = process.argv[2];
const port = Number(process.argv[3] ?? 3700);
const out = join(root, ".vercel/output");
const config = JSON.parse(readFileSync(join(out, "config.json"), "utf8"));
const fnDir = join(out, "functions/index.func");
const vc = JSON.parse(readFileSync(join(fnDir, ".vc-config.json"), "utf8"));
const handler = (await import(pathToFileURL(join(fnDir, vc.handler)).href)).default;
const TYPES = { ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };

createServer(async (req, res) => {
  // En-têtes ajoutés par le proxy de Vercel
  req.headers["x-forwarded-for"] = "203.0.113.7";
  req.headers["x-forwarded-proto"] = "http";
  req.headers["x-forwarded-host"] = req.headers.host;
  const url = new URL(req.url, "http://x");
  const path = decodeURIComponent(url.pathname);
  let phaseFs = false;
  for (const r of config.routes) {
    if (r.handle === "filesystem") {
      phaseFs = true;
      // Optimiseur d'images de Vercel (simulé : image d'origine)
      if (path === "/_vercel/image") {
        const f = join(out, "static", normalize(url.searchParams.get("url") ?? ""));
        if (existsSync(f)) return createReadStream(f).pipe(res.writeHead(200, { "Content-Type": TYPES[extname(f)] ?? "application/octet-stream" }));
      }
      const file = join(out, "static", normalize(path));
      if (file.startsWith(join(out, "static")) && existsSync(file) && statSync(file).isFile()) {
        res.setHeader("Content-Type", TYPES[extname(file)] ?? "application/octet-stream");
        return createReadStream(file).pipe(res.writeHead(200));
      }
      continue;
    }
    const m = new RegExp(r.src).exec(path);
    if (!m) continue;
    if (r.headers) for (const [k, v] of Object.entries(r.headers)) res.setHeader(k, v);
    if (r.dest && phaseFs) {
      // Réécriture : la requête d'origine part vers la fonction (paramètres d'URL conservés)
      const dest = new URL(r.dest.replace(/\$(\d)/g, (_, i) => m[+i] ?? ""), "http://x");
      for (const [k, v] of url.searchParams) dest.searchParams.append(k, v);
      req.url = dest.pathname + dest.search;
      return handler(req, res);
    }
    if (!r.continue) break;
  }
  res.writeHead(404).end("Not found");
}).listen(port, () => console.log(`Simulateur Vercel prêt sur http://localhost:${port}`));
