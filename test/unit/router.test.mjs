// Routage par dossiers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { matchRoute, scanApp } from "../../dist/router/router.js";
import { DEMO } from "../helpers.mjs";

test("routeur : priorité fixe > dynamique > attrape-tout, groupes ignorés", () => {
  const { routes } = scanApp(join(DEMO, "app"));
  assert.equal(matchRoute(routes, "/blog/bonjour").params.slug, "bonjour");
  assert.deepEqual(matchRoute(routes, "/docs/a/b").params.path, ["a", "b"]);
  assert.equal(matchRoute(routes, "/a-propos").route.path, "/a-propos");
  assert.equal(matchRoute(routes, "/docs"), null);
  assert.equal(matchRoute(routes, "/%E0%A4%A"), null);
});
