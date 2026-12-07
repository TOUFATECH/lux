// Réactivité : signal, computed, effect, batch.
import { test } from "node:test";
import assert from "node:assert/strict";
import { signal, computed, effect, batch } from "../../dist/core/signals.js";

test("signaux : effet, computed, batch", () => {
  const a = signal(1);
  const double = computed(() => a.value * 2);
  let runs = 0;
  effect(() => { a.value; runs++; });
  a.value = 5;
  assert.equal(double.value, 10);
  batch(() => { a.value = 6; a.value = 7; });
  assert.equal(runs, 3); // initial + 5 + une seule fois pour le batch
});
