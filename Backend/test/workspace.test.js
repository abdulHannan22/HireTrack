const test = require("node:test"),
  assert = require("node:assert/strict"),
  db = require("mongoose"),
  express = require("express"),
  jwt = require("jsonwebtoken");
const { router, researchFor } = require("../workspace");
test(
  "company research, interview links, referral updates and member isolation",
  { skip: !process.env.TEST_MONGO_URI },
  async (t) => {
    process.env.JWT_SECRET = require("crypto").randomBytes(32).toString("hex");
    await db.connect(process.env.TEST_MONGO_URI, {
      dbName: "hiretrack_test_" + new db.Types.ObjectId(),
    });
    const server = express()
      .use(express.json())
      .use(router)
      .listen(0, "127.0.0.1");
    t.after(async () => {
      server.close();
      await db.connection.dropDatabase();
      await db.disconnect();
    });
    await require("node:events").once(server, "listening");
    const a = new db.Types.ObjectId(),
      b = new db.Types.ObjectId();
    async function call(user, path = "/", body, status = 204) {
      const r = await fetch(
        "http://127.0.0.1:" + server.address().port + path,
        {
          headers: {
            Authorization:
              "Bearer " + jwt.sign({ userId: user }, process.env.JWT_SECRET),
            "Content-Type": "application/json",
          },
          method: body ? "POST" : path === "/" ? "GET" : "DELETE",
          body: body && JSON.stringify(body),
        },
      );
      if (path === "/") {
        assert.equal(r.status, 200);
        return r.json();
      }
      assert.equal(r.status, status);
    }
    await call(
      a,
      "/companies",
      { name: "Example", site: "javascript:void(0)" },
      400,
    );
    await call(a, "/companies", {
      name: "Example",
      site: "https://example.com",
      research: "Public fact",
    });
    assert.equal(
      (await researchFor(a, [{ company: "EXAMPLE" }])).get("example"),
      "Public fact",
    );
    assert.equal((await researchFor(b, [{ company: "EXAMPLE" }])).size, 0);
    const app = await require("../schema/Application").create({
      company: "Example",
      role_title: "Intern",
      user_id: a,
    });
    const event = {
      kind: "Interview",
      when: new Date().toISOString(),
      status: "Planned",
      company: "Example",
      application: app.id,
      title: "Technical",
    };
    await call(b, "/events", event, 404);
    await call(a, "/events", event);
    const record = (await call(a)).events[0];
    assert.equal((await call(b)).events.length, 0);
    await call(b, "/events", { ...record, application: null }, 404);
    await call(a, "/events", {
      ...record,
      kind: "Referral",
      status: "Requested",
    });
    assert.equal((await call(a)).events[0].status, "Requested");
    await call(b, "/events/" + record._id, undefined, 404);
    await call(a, "/events/" + record._id);
    assert.equal((await call(a)).events.length, 0);
  },
);
