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
  for (const status of [400, 403, 404, 429]) {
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
test("recover after a temporary 503", async (t) => {
  let calls = 0;
  t.mock.method(global, "fetch", async () => {
    if (++calls === 1) return Response.json({}, { status: 503 });
    return Response.json({
      candidates: [{ content: { parts: [{ text: "OK" }] } }],
    });
  });
  assert.equal(await generate({}), "OK");
  assert.equal(calls, 2);
});
test("limit repeated 503s to three total attempts", async (t) => {
  const mock = t.mock.method(global, "fetch", async () =>
    Response.json({}, { status: 503 }),
  );
  await assert.rejects(generate({}), /503/);
  assert.equal(mock.mock.callCount(), 3);
});
test("slow batch shares deadline and preserves successful drafts", async (t) => {
  const { draftPitches } = require("../outreach/gemini");
  const controller = new AbortController();
  let calls = 0;
  t.mock.method(global, "fetch", async (url, { signal }) => {
    assert.equal(signal, controller.signal);
    if (++calls === 1)
      return Response.json({
        candidates: [{ content: { parts: [{ text: "Ready" }] } }],
      });
    return new Promise((resolve, reject) =>
      signal.addEventListener("abort", () => reject(signal.reason)),
    );
  });
  setTimeout(() => controller.abort(), 50);
  const drafts = await draftPitches(
    Array(10).fill({ company: "Test" }),
    { ai: true, pitch: "Original" },
    controller.signal,
  );
  assert.equal(calls, 3);
  assert.equal(drafts[0].pitch, "Ready");
  assert.ok(
    drafts
      .slice(1)
      .every((d) => d.pitch === "Original" && d.source === "fallback"),
  );
});
