// Build de production.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { build } from "../../dist/build/build.js";
import { project } from "../helpers.mjs";

test("build atomique : une erreur garde l'ancienne version", async (t) => {
  const dir = project(t);
  const first = await build({ root: dir });
  writeFileSync(join(dir, "app/page.tsx"), "export default function () { return <p>oups</ }");
  await assert.rejects(build({ root: dir }));
  const kept = JSON.parse(readFileSync(join(dir, ".lux/manifest.json"), "utf8"));
  assert.equal(kept.buildId, first.buildId);
  assert.ok(!existsSync(join(dir, ".lux-next")));
});
