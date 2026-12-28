const test = require("node:test"),
  assert = require("node:assert/strict"),
  db = require("mongoose"),
  express = require("express");
const { randomBytes } = require("node:crypto");
const { router, day, reserve } = require("../plans");
test("daily allowances switch at midnight IST", () => {
  const t = Date.parse("2026-12-28T18:30:00Z");
  assert.equal(+day("a", t - 1).reset, t);
  assert.notEqual(day("a", t - 1).key, day("a", t).key);
});
test(
  "beta access, approval, AI opt-in, concurrent use and downgrade",
  { skip: !process.env.TEST_MONGO_URI },
  async (t) => {
    process.env.JWT_SECRET = randomBytes(32).toString("hex");
    delete process.env.HIRETRACK_SHARED_AI;
    delete process.env.HIRETRACK_SIGNUPS;
    process.env.GEMINI_API_KEY = "dummy";
    process.env.GEMINI_MODEL = "dummy";
    await db.connect(process.env.TEST_MONGO_URI, {
      dbName: "hiretrack_test_" + randomBytes(10).toString("hex"),
    });
    const server = express()
      .use(express.json())
      .use("/auth", require("../routes/auth"))
      .use("/account", router)
      .listen(0, "127.0.0.1");
    t.after(async () => {
      server.close();
      await db.connection.dropDatabase();
      await db.disconnect();
    });
    await require("node:events").once(server, "listening");
    async function call(path, token, body, status = 200) {
      const r = await fetch(
        "http://127.0.0.1:" + server.address().port + path,
        {
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + token,
          },
          method: body ? "POST" : "GET",
          body: body ? JSON.stringify(body) : undefined,
        },
      );
      assert.equal(r.status, status, path);
      if (status === 200 || status === 201) return r.json();
    }
    const signup = (email, status = 201) =>
      call(
        "/auth/signup",
        "",
        {
          firstname: "Test",
          lastname: "Member",
          email,
          password: "test-password",
          plan: "Premium",
        },
        status,
      );
    const a = await signup("a@example.org"),
      b = await signup("b@example.org");
    process.env.HIRETRACK_OWNER_ID = a.user.id;
    process.env.HIRETRACK_SIGNUPS = "closed";
    await signup("c@example.org", 403);
    const id = b.user.id;
    assert.equal((await call("/account", a.token)).plan, "Premium");
    assert.equal((await call("/account", b.token)).plan, "Free");
    await call("/account/admin", b.token, null, 403);
    await call("/account/admin/" + id, b.token, { plan: "Premium" }, 403);
    assert.ok(await reserve(id, "ai"));
    process.env.HIRETRACK_SHARED_AI = "true";
    const results = await Promise.all(
      Array.from({ length: 10 }, () => reserve(id, "ai")),
    );
    assert.equal(results.filter((x) => x === null).length, 2);
    for (let i = 0; i < 4; i++) assert.equal(await reserve(id, "scans"), null);
    assert.ok(await reserve(id, "scans"));
    await call("/account/request", b.token, { plan: "Pro" }, 204);
    const list = await call("/account/admin", a.token);
    assert.equal(list.users[0].requestedPlan, "Pro");
    assert.ok(!("password_hash" in list.users[0]));
    await call("/account/admin/" + id, a.token, { plan: "Pro" }, 204);
    assert.equal(await reserve(id, "ai", 8), null);
    assert.equal((await call("/account", b.token)).usage.ai, 10);
    await call("/account/admin/" + id, a.token, { plan: "Free" }, 204);
    assert.ok(await reserve(id, "ai"));
    assert.deepEqual((await call("/account", a.token)).usage, {});
  },
);
