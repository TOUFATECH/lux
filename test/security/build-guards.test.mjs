// Garde-fous du build : secrets, fichiers serveur, variables privées, LUX Check.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { build } from "../../dist/build/build.js";
import { checkProject, findSecrets } from "../../dist/security/check.js";
import { project } from "../helpers.mjs";

test("Build : clé secrète dans un composant client → build refusé", async (t) => {
  const dir = project(t, {
    "components/Pay.tsx": '"use client";\nconst KEY = "sk_live_' + "a".repeat(24) + '";\nexport default () => <p>{KEY}</p>;\n',
  });
  await assert.rejects(build({ root: dir }), /LUX Check/);
});

test("Build : clé Supabase service_role dans le JS public → build refusé", async (t) => {
  const payload = Buffer.from(JSON.stringify({ role: "service_role", iss: "supabase" })).toString("base64url");
  const jwt = `eyJhbGciOiJIUzI1NiJ9.${payload}.c2lnbmF0dXJlc2lnbmF0dXJl`;
  assert.equal(findSecrets(jwt).length, 1);
  const dir = project(t, { "components/Db.tsx": `"use client";\nexport default () => <p>${jwt}</p>;\n` });
  await assert.rejects(build({ root: dir }), /LUX Check|service_role/);
});

test("Build : process.env privé lu dans le navigateur → refusé ; LUX_PUBLIC_ autorisé", async (t) => {
  const bad = project(t, {
    "components/Env.tsx": '"use client";\nexport default () => <p>{process.env.DATABASE_URL}</p>;\n',
    "app/env/page.tsx": 'import E from "../../components/Env";\nexport default () => <E />;\n',
  });
  await assert.rejects(build({ root: bad }), /LUX_PUBLIC_/);

  process.env.LUX_PUBLIC_SITE = "toufatech";
  t.after(() => delete process.env.LUX_PUBLIC_SITE);
  const good = project(t, { "components/Env.tsx": '"use client";\nexport default () => <p>{process.env.LUX_PUBLIC_SITE}</p>;\n' });
  mkdirSync(join(good, "app/env"), { recursive: true });
  writeFileSync(join(good, "app/env/page.tsx"), 'import E from "../../components/Env";\nexport default () => <E />;\n');
  await build({ root: good });
});

test("Build : fichier .server ou server-only importé côté client → refusé", async (t) => {
  const a = project(t, {
    "lib/db.server.ts": 'export const db = "connexion";\n',
    "components/Fuite.tsx": '"use client";\nimport { db } from "../lib/db.server";\nexport default () => <p>{db}</p>;\n',
    "app/fuite/page.tsx": 'import F from "../../components/Fuite";\nexport default () => <F />;\n',
  });
  await assert.rejects(build({ root: a }), /fichier serveur/);
  const b = project(t, {
    "lib/admin.ts": 'import "@toufatech/lux/server-only";\nexport const admin = 1;\n',
    "components/Fuite.tsx": '"use client";\nimport { admin } from "../lib/admin";\nexport default () => <p>{admin}</p>;\n',
    "app/fuite/page.tsx": 'import F from "../../components/Fuite";\nexport default () => <F />;\n',
  });
  await assert.rejects(build({ root: b }), /server-only/);
});

test("Build : fichier .env dans public/ → refusé", async (t) => {
  const dir = project(t, { "public/.env": "SECRET=1\n" });
  await assert.rejects(build({ root: dir }), /LUX Check/);
});

test("LUX Check : injection SQL, commande, eval, innerHTML détectés", (t) => {
  const dir = project(t, {
    "app/api/x/route.ts": [
      "import { exec } from 'node:child_process';",
      "export async function GET(req: Request) {",
      "  const id = new URL(req.url).searchParams.get('id');",
      "  const q = `SELECT * FROM users WHERE id = ${id}`;",
      "  exec(`convert ${id}.png`);",
      "  eval(id!);",
      "  return Response.json({ q });",
      "}",
    ].join("\n"),
  });
  const msgs = checkProject(dir).map((f) => f.message).join("\n");
  assert.match(msgs, /injection SQL/);
  assert.match(msgs, /injection de commande/);
  assert.match(msgs, /eval/);
});
