const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const {
  windowAt,
  compose,
  extract,
  records,
  contact,
} = require("../outreach/content");
const mail = require("../outreach/mail");
test("weekday and IST boundaries", () => {
  for (const [time, open] of [
    ["22T04:29", false],
    ["22T04:30", true],
    ["22T10:30", false],
    ["26T06:00", false],
    ["27T06:00", false],
  ])
    assert.equal(windowAt(new Date("2026-12-" + time + ":00Z")).open, open);
});
test("quoted CSV, address validation and role inbox discovery", () => {
  const lead = contact.parse(
    records('Company,Email\n"Acme, India",HR@EXAMPLE.COM')[0],
  );
  assert.equal(lead.email, "hr@example.com");
  assert.equal(lead.company, "Acme, India");
  assert.equal(
    contact.safeParse({ ...lead, email: "a@example.com\nb@example.com" })
      .success,
    false,
  );
  assert.deepEqual(
    extract(
      "support@company.org HR@EXAMPLE.COM hr@example.com myhr@example.com",
    ),
    ["hr@example.com"],
  );
  assert.equal(
    compose(lead, { pitch: "hello", role: "Dev", signature: "Me" }).follow,
    "",
  );
});
test("tokens are bound to their owner", () => {
  process.env.OUTREACH_KEY = randomBytes(32).toString("base64");
  const value = mail.seal("test", "a");
  assert.equal(mail.unseal(value, "a"), "test");
  assert.throws(() => mail.unseal(value, "b"));
});
test("MIME has one recipient and attachment only on first message", async () => {
  const lead = {
    sender: "me@example.org",
    email: "you@example.org",
    body: "Hi",
    subject: "Role",
    follow: "Hello",
    messageId: "<one@example.org>",
  };
  const pdf = Buffer.from("%PDF-1.4");
  const render = async () =>
    Buffer.from(
      await mail.raw(lead, pdf, "<two@example.org>"),
      "base64url",
    ).toString();
  assert.match(await render(), /filename=.?Resume.pdf/);
  lead.sent = new Date();
  const second = await render();
  assert.match(second, /In-Reply-To: <one@example.org>/);
  assert.doesNotMatch(second, /Resume.pdf/);
});
test(
  "authenticated import, isolation, approval, atomic claims, reply suppression and one reminder",
  { skip: !process.env.TEST_MONGO_URI },
  async (t) => {
    const db = require("mongoose");
    const app = require("express")();
    const jwt = require("jsonwebtoken");
    const { Account, Lead, CV } = require("../outreach/models");
    const { tick } = require("../outreach/worker");
    await db.connect(process.env.TEST_MONGO_URI, {
      dbName: "hiretrack_test_" + randomBytes(8).toString("hex"),
      serverSelectionTimeoutMS: 4000,
    });
    t.after(async () => {
      await db.connection.dropDatabase();
      await db.disconnect();
    });
    await Promise.all([Account.init(), Lead.init(), CV.init()]);
    process.env.JWT_SECRET = randomBytes(32).toString("hex");
    const owner = new db.Types.ObjectId();
    const sender = "owner@example.org";
    const server = app
      .use("/outreach", require("../outreach/routes"))
      .listen(0, "127.0.0.1");
    await require("node:events").once(server, "listening");
    t.after(() => server.close());
    async function request(path, body, who = owner) {
      const r = await fetch(
        "http://127.0.0.1:" + server.address().port + "/outreach" + path,
        {
          method: body ? "POST" : "GET",
          headers: {
            "Content-Type": "application/json",
            Authorization:
              "Bearer " + jwt.sign({ userId: who }, process.env.JWT_SECRET),
          },
          body: body ? JSON.stringify(body) : undefined,
        },
      );
      assert.ok(
        r.ok,
        path + " " + r.status + " " + (!r.ok ? await r.text() : ""),
      );
      return r.status === 204 ? null : r.json();
    }
    const coreEmail = {
      subject: "Graduate roles",
      role: "Engineering",
      signature: "Candidate",
      pitch: "My experience",
    };
    await request("/core-email", coreEmail);
    assert.equal((await request("")).account.coreEmail.pitch, coreEmail.pitch);
    assert.equal(
      (await request("", null, new db.Types.ObjectId())).account,
      null,
    );
    await request("/settings", {
      daily: 10,
      interval: 1800,
      start: 10,
      end: 16,
      days: 7,
    });
    assert.equal((await request("")).account.prefs.start, 10);
    await request("/templates", { ...coreEmail, name: "Sample" });
    await request("/templates", {
      ...coreEmail,
      name: "Sample",
      subject: "New subject",
    });
    assert.equal(
      (await request("")).account.templates[0].subject,
      "New subject",
    );
    await request("/templates", { name: "Sample", remove: true });
    assert.equal((await request("")).account.templates.length, 0);
    await request("/import", { addresses: "edit@example.org" });
    const edit = (await request("")).leads[0]._id;
    await request("/edit-contact", { id: edit, email: "edited@example.org" });
    assert.equal((await request("")).leads[0].email, "edited@example.org");
    await request("/remove", { ids: [edit] });
    const rows = ["aa", "bb", "cc", "aa"].map((name) => ({
      name,
      company: "Test",
      email: name + "@example.org",
    }));
    assert.match(
      (
        await request("/import", {
          addresses: rows.map((x) => x.email).join("; "),
        })
      ).message,
      /3 added/,
    );
    assert.equal(
      (await request("", null, new db.Types.ObjectId())).leads.length,
      0,
    );
    const book = new (require("exceljs").Workbook)();
    const sheet = book.addWorksheet("Addresses");
    sheet.addRow(["email"]);
    rows.forEach((r) => sheet.addRow([r.email]));
    const xlsx = (await book.xlsx.writeBuffer()).toString("base64");
    assert.match(
      (await request("/import", { xlsx })).message,
      /0 added · 0 invalid · 4 duplicates/,
    );
    await request("/resume", {
      label: "test",
      data: Buffer.from("%PDF-test").toString("base64"),
    });
    const { files, leads } = await request("");
    assert.equal(files[0].pdf, undefined);
    await request("/draft", {
      ids: leads.map((l) => l._id),
      cv: files[0]._id,
      role: "Developer",
      campaign: "Demo",
      core: true,
      subject: "Graduate opportunities",
      signature: "Candidate",
      pitch: "My experience",
      remind: true,
      ai: false,
    });
    assert.equal(
      (await request("")).leads[0].subject,
      "Graduate opportunities",
    );
    process.env.GOOGLE_CLIENT_ID = "test";
    process.env.GOOGLE_CLIENT_SECRET = "test";
    process.env.GOOGLE_REDIRECT_URI = "http://localhost:5173/outreach";
    process.env.OUTREACH_KEY = randomBytes(32).toString("base64");
    t.mock.method(mail, "exchange", async () => ({
      sender,
      token: "placeholder",
    }));
    const { state } = await request("/connect", {});
    await request("/callback", { state, code: "test" });
    assert.equal((await request("")).account.paused, true);
    await request("/control", { action: "resume" });
    const account = await Account.findOne({ owner });
    assert.equal(account.paused, false);
    let preview;
    const stub = t.mock.method(mail, "client", () => ({
      messages: {
        send: async (args) => {
          preview = Buffer.from(args.requestBody.raw, "base64url").toString();
        },
      },
    }));
    await request("/test-email", { id: leads[0]._id });
    assert.ok(preview.includes("To: " + sender));
    assert.equal(await Lead.countDocuments({ status: "draft" }), 3);
    stub.mock.restore();
    const future = "2031-01-01T12:00:00.000Z";
    const first = (await request("")).leads[0];
    await request("/approve", {
      items: [{ id: first._id, updatedAt: first.updatedAt }],
      schedule: future,
    });
    assert.equal((await Lead.findById(first._id)).due.toISOString(), future);
    await request("/campaign", { campaign: "Demo", action: "cancel" });
    assert.equal(await Lead.countDocuments({ status: "draft" }), 3);
    const items = (await request("")).leads.map((l) => ({
      id: l._id,
      updatedAt: l.updatedAt,
    }));
    assert.match((await request("/approve", { items })).message, /3 queued/);
    assert.match((await request("/approve", { items })).message, /0 queued/);
    let sends = 0;
    const users = {
      messages: { send: async () => ({ data: { threadId: "t" + ++sends } }) },
      threads: {
        get: async ({ id }) => ({
          data: { messages: [{ labelIds: [id === "t1" ? "INBOX" : "SENT"] }] },
        }),
      },
    };
    t.mock.method(mail, "client", () => users);
    const at = (i) => new Date(Date.UTC(2030, 0, 7, 5, i * 31));
    await request("/campaign", { campaign: "Demo", action: "pause" });
    await tick(await Account.findOne({ owner }), at(0));
    assert.equal(sends, 0);
    await request("/campaign", { campaign: "Demo", action: "resume" });
    await Promise.all([tick(account, at(0)), tick(account, at(0))]);
    assert.equal(sends, 1);
    await tick(account, at(1));
    await tick(account, at(2));
    assert.equal(sends, 3);
    assert.equal(await Lead.countDocuments({ status: "replied" }), 1);
    const reply = await Lead.findOne({ status: "replied" });
    await request("/board/" + reply.id, { status: "interview" });
    await request("/board/" + reply.id, { status: "interview" });
    assert.equal(
      await require("../schema/Application").countDocuments({ user_id: owner }),
      1,
    );
    const later = (i) => new Date(+at(i) + 7 * 86400000);
    await tick(account, later(2));
    assert.equal(sends, 4);
    users.messages.send = async () => {
      throw Error("timeout");
    };
    await tick(account, later(3));
    assert.equal(await Lead.countDocuments({ status: "uncertain" }), 1);
    assert.equal((await Account.findOne({ owner })).paused, true);
    // Direct delivery uses the same claims and daily quota without waiting for cron.
    t.after(() => {
      delete process.env.OUTREACH_ENABLED;
    });
    process.env.OUTREACH_ENABLED = "true";
    const template = {
      owner,
      sender,
      campaign: "Fast",
      status: "queued",
      due: new Date(0),
      subject: "Test",
      body: "Hello",
      cv: reply.cv,
    };
    const immediate = await Lead.create(
      [0, 1, 2].map((n) => ({
        ...template,
        email: "test" + n + "@example.org",
        ...(n === 2 ? { due: new Date(Date.now() + 86400000) } : {}),
      })),
    );
    const send = async (n) =>
      (
        await request("/send-now", {
          id: immediate[n].id,
          updatedAt: immediate[n].updatedAt,
        })
      ).status;
    users.messages.send = async () => ({
      data: { threadId: "fast" + ++sends },
    });
    assert.equal(await send(0), "paused");
    await request("/control", { action: "resume" });
    const prefs = { daily: 1, interval: 1800, start: 1, end: 2, days: 7 };
    await request("/settings", prefs);
    await request("/campaign", { campaign: "Fast", action: "pause" });
    assert.equal(await send(0), "skipped");
    await request("/campaign", { campaign: "Fast", action: "resume" });
    assert.equal(await send(2), "skipped");
    assert.equal(await send(0), "sent");
    assert.equal(await send(0), "skipped");
    assert.equal(await send(1), "limit");
    await request("/settings", { ...prefs, daily: 50 });
    assert.equal(await send(1), "sent");
    assert.equal(sends, 6);
    const { scan, Job } = require("../outreach/jobs");
    const settings = {
      boards: ["ashby:demo"],
      early: false,
      skills: "Node",
      places: "",
      roles: "",
      year: "",
      automatic: true,
      pitch: "Built APIs",
      signature: "Test",
      core: String(reply.cv),
      ai: "",
    };
    await request("/jobs/settings", settings);
    const sample = async () =>
      ["one", "two"].map((key) => ({
        key,
        board: "ashby:demo",
        title: "Backend Intern",
        company: "Demo",
        location: "India",
        url: "https://example.org/" + key,
        description: "Node",
      }));
    await scan(owner, true, sample);
    await Account.updateOne({ owner }, { $unset: { scanAfter: 1 } });
    await scan(owner, true, sample);
    assert.equal(await Job.countDocuments({ owner }), 2);
    const jobs = (await request("/jobs")).jobs;
    assert.equal(jobs.length, 2);
    assert.equal(
      (await request("/jobs", null, new db.Types.ObjectId())).jobs.length,
      0,
    );
    await request("/jobs/" + jobs[0]._id, { action: "save" });
    await request("/jobs/" + jobs[0]._id, { action: "applied" });
    const apply = {
      action: "email",
      confirmed: true,
      sender,
      email: "hr@demo.example",
      subject: "Backend Intern",
      body: "Please consider my application.",
      cv: String(reply.cv),
    };
    await request("/jobs/" + jobs[1]._id, apply);
    assert.equal(sends, 7);
    assert.equal(
      await require("../schema/Application").countDocuments({
        user_id: owner,
        status: "applied",
      }),
      2,
    );
    await assert.rejects(request("/jobs/" + jobs[1]._id, apply));
    assert.equal(sends, 7);
  },
);
test("worker interval is configurable with a safe default", () => {
  const { spacing } = require("../outreach/worker");
  const old = process.env.OUTREACH_INTERVAL_SECONDS;
  try {
    for (const [input, expected] of [
      ["", 1800000],
      ["0", 1800000],
      ["30", 30000],
      ["60", 60000],
      ["bad", 1800000],
    ]) {
      process.env.OUTREACH_INTERVAL_SECONDS = input;
      assert.equal(spacing(), expected);
    }
  } finally {
    if (old === undefined) delete process.env.OUTREACH_INTERVAL_SECONDS;
    else process.env.OUTREACH_INTERVAL_SECONDS = old;
  }
});
test("email-only contacts omit missing companies from mail and reminders", () => {
  for (const csv of ["email\nhr@example.org", "hr@example.org"]) {
    const lead = contact.parse(records(csv)[0]);
    const draft = compose(lead, {
      role: "Engineering",
      pitch: "My background",
      signature: "Candidate",
      remind: true,
    });
    assert.equal(draft.subject, "Engineering opportunities");
    assert.match(draft.body, /^Dear Hiring Team,/);
    assert.doesNotMatch(draft.body + draft.follow, /undefined| at [?.]/);
  }
});
test("core mail omits imported company, notes and role even for enriched rows", () => {
  const draft = compose(
    { company: "Acme", role: "Analyst", note: "Secret" },
    {
      core: true,
      subject: "Graduate roles",
      role: "engineering",
      pitch: "First paragraph.\n\nSecond paragraph.",
      signature: "Candidate",
      remind: true,
    },
  );
  assert.equal(
    draft.body,
    "Dear Hiring Team,\n\nFirst paragraph.\n\nSecond paragraph.\n\nBest regards,\nCandidate",
  );
  assert.doesNotMatch(JSON.stringify(draft), /Acme|Analyst|Secret/);
});
test("metadata suppresses reminders on auto-replies and possible bounces", () => {
  const m = (name, value) => ({ payload: { headers: [{ name, value }] } });
  assert.equal(mail.classify([m("Auto-Submitted", "auto-replied")]), "auto");
  assert.equal(
    mail.classify([m("From", "Mailer-Daemon@example.org")]),
    "bounce",
  );
  assert.equal(
    mail.classify([m("Subject", "Out of office"), m("From", "hr@example.org")]),
    "reply",
  );
  assert.equal(mail.classify([{ labelIds: ["SENT"] }]), false);
  assert.ok(!mail.asHtml("<img src=x>").includes("<img"));
});
test("configured IST window respects start and end", () => {
  const prefs = { start: 13, end: 15 };
  assert.equal(windowAt(new Date("2026-12-23T07:29Z"), prefs).open, false);
  assert.equal(windowAt(new Date("2026-12-23T07:30Z"), prefs).open, true);
  assert.equal(windowAt(new Date("2026-12-23T09:30Z"), prefs).open, false);
});
