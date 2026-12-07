// Cookies sécurisés.
import { test } from "node:test";
import assert from "node:assert/strict";

test("Cookies : sécurisés par défaut, injection d'en-tête impossible", async () => {
  const { setCookie, getCookies } = await import("../../dist/server/cookies.js");
  assert.equal(setCookie("session", "a b"), "session=a%20b; Path=/; HttpOnly; Secure; SameSite=Lax");
  assert.match(setCookie("x", "v\r\nSet-Cookie: admin=1"), /^x=v%0D%0ASet-Cookie%3A%20admin%3D1;/);
  assert.throws(() => setCookie("a\r\nb", "v"));
  const c = getCookies(new Request("http://x", { headers: { cookie: "__proto__=1; s=%C3%A9t%C3%A9" } }));
  assert.equal(c.s, "été");
  assert.equal(Object.getPrototypeOf(c), null);
});
