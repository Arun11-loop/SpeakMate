import assert from "node:assert/strict";

const base = "http://127.0.0.1:3000";
const request = (path, options = {}) => fetch(`${base}${path}`, {
  ...options,
  signal: AbortSignal.timeout(15000),
});

const health = await request("/api/health");
assert.equal(health.status, 200);
assert.deepEqual(await health.json(), { status: "ok", service: "SpeakMate" });
console.log("PASS health endpoint");

const config = await request("/api/config");
assert.equal(config.status, 200);
const data = await config.json();
assert.equal(data.status, "ok");
assert.equal(data.features.browserSpeech.fallbackAvailable, true);
assert.equal(data.features.gemini.configured, false);
assert.equal(data.features.gemini.providerVerification, "not-configured");
assert.equal(data.features.gemini.live.enabled, false);
assert.equal(data.features.gemini.live.tokenIssuanceConfigured, false);
assert.equal(data.features.gemini.feedback.enabled, false);
assert.equal(data.features.gemini.feedback.available, false);
assert.deepEqual(data.configurationIssues, []);
console.log("PASS keyless configuration");

for (const path of ["/api/voice/token", "/api/feedback"]) {
  const response = await request(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  assert.equal(response.status, 404, path);
  assert.equal((await response.json()).error.code, "LOCAL_DEVELOPMENT_ONLY", path);
  console.log(`PASS production restriction ${path}`);
}

for (const path of ["/", "/practice", "/profile", "/studio?scenario=technical-project&difficulty=guided&language=english&audience=recruiter"]) {
  const response = await request(path);
  assert.equal(response.status, 200, path);
  assert.match(response.headers.get("content-type") ?? "", /text\/html/, path);
  assert.match(await response.text(), /SpeakMate/, path);
  console.log(`PASS page ${path}`);
}
console.log("All keyless container smoke checks passed.");
