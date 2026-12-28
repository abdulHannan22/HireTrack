const test = require("node:test");
const assert = require("node:assert/strict");
const { scheduled } = require("../outreach/scheduled");

test("scheduled delivery requires opt-in, production mode and a secret, with no overlap", async () => {
  const env = {};
  let calls = 0, release;
  const handler = scheduled(async () => {
    calls++;
    await new Promise(resolve => { release = resolve; });
  }, env);
  const key = "a".repeat(48);
  async function request(token = key) {
    let code;
    await handler({get: () => "Bearer " + token}, {sendStatus: n => { code = n; }});
    return code;
  }
  assert.equal(await request(), 404);
  env.OUTREACH_ENABLED = "true";
  assert.equal(await request(), 404);
  env.OUTREACH_CRON_SECRET = key;
  env.LOCAL_TEST_MODE = "true";
  assert.equal(await request(), 404);
  env.LOCAL_TEST_MODE = "false";
  assert.equal(await request("b".repeat(48)), 401);
  assert.equal(calls, 0);
  const first = request();
  assert.equal(await request(), 409);
  release();
  assert.equal(await first, 204);
  assert.equal(calls, 1);
});
