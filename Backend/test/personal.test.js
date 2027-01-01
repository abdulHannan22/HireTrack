const test = require("node:test"),
  assert = require("node:assert/strict"),
  db = require("mongoose"),
  express = require("express");
const { randomBytes } = require("node:crypto");
test(
  "local registration and login work with hosted signups closed",
  { skip: !process.env.TEST_MONGO_URI },
  async (t) => {
    process.env.JWT_SECRET = randomBytes(32).toString("hex");
    delete process.env.HIRETRACK_SHARED_AI;
    process.env.HIRETRACK_SIGNUPS = "closed";
    process.env.HIRETRACK_LOCAL = "true";
    process.env.GEMINI_API_KEY = "dummy";
    process.env.GEMINI_MODEL = "dummy";
    await db.connect(process.env.TEST_MONGO_URI, {
      dbName: "hiretrack_test_" + randomBytes(10).toString("hex"),
    });
    const server = express()
      .use(express.json())
      .use("/auth", require("../routes/auth"))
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
        },
        status,
      );
    const a = await signup("a@example.org");
    const profile = await require("../schema/User").findById(a.user.id).lean();
    assert.equal(profile.plan, undefined);
    const login = await call("/auth/signin", "", {email:profile.email,password:"test-password"});
    assert.equal(login.user.id, a.user.id);
    const {canUseAI}=require("../outreach/access");
    assert.ok(canUseAI(a.user.id));
    process.env.HIRETRACK_LOCAL = "false";
    process.env.HIRETRACK_OWNER_ID = "another-user";
    assert.equal(canUseAI(a.user.id), false);
    await signup("b@example.org",403);
  },
);
