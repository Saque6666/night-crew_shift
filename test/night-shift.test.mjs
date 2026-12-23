import { test } from "node:test";
import assert from "node:assert/strict";
import { updateKind } from "../src/agents.mjs";
import { parseConfig } from "../src/config.mjs";

test("updateKind classifies semver bumps", () => {
  assert.equal(updateKind("4.17.20", "4.17.21"), "patch");
  assert.equal(updateKind("^4.17.1", "4.21.0"), "minor");
  assert.equal(updateKind("4.17.1", "5.0.0"), "major");
  assert.equal(updateKind("1.0.0", "1.0.0"), "none");
});

test("default run covers at least 6 hours", () => {
  const c = parseConfig([], {});
  assert.ok(c.durationMs >= 6 * 60 * 60 * 1000);
  assert.equal(c.intervalMs, 600_000);
});
