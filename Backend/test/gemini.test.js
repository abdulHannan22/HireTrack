const { test } = require("node:test");
const assert = require("node:assert/strict");
const { generate, GeminiError } = require("../outreach/gemini");
process.env.GEMINI_API_KEY = "private-test";
process.env.GEMINI_MODEL = "models/test-model";
test("accept model prefix and combine visible text", async (t) => {
  t.mock.method(global, "fetch", async (url) => {
    assert.ok(url.endsWith("/models/test-model:generateContent"));
    return Response.json({
      candidates: [
        {
          content: {
            parts: [
              { thought: true, text: "hidden" },
              { text: "Hi" },
              { text: " there" },
            ],
          },
        },
      ],
    });
  });
  assert.equal(await generate({}), "Hi there");
});
test("provider errors are actionable without leaking raw messages", async (t) => {
  for (const status of [400, 403, 404, 429, 503]) {
    const mock = t.mock.method(global, "fetch", async () =>
      Response.json({ error: { message: "private-test" } }, { status }),
    );
    await assert.rejects(
      generate({}),
      (e) =>
        e instanceof GeminiError &&
        e.message.includes(String(status)) &&
        !e.message.includes("private-test"),
    );
    mock.mock.restore();
  }
});
test("empty response is reported", async (t) => {
  t.mock.method(global, "fetch", async () => Response.json({ candidates: [] }));
  await assert.rejects(generate({}), /no text/);
});
test("distinguish a generation timeout from a rejected key", async (t) => {
  t.mock.method(global, "fetch", async () => {
    throw new DOMException("private-test", "TimeoutError");
  });
  await assert.rejects(generate({}), /generation timed out after 90 seconds/);
});
