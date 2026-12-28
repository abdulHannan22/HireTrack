const { test } = require("node:test");
const assert = require("node:assert/strict");
const { load, rank } = require("../outreach/jobs");
const mail = require("../outreach/mail");
test("normalize three ATS formats and reject unsafe URLs", async () => {
  const url = "https://example.org/apply";
  for (const [board, data] of [
    [
      "greenhouse:abc",
      {
        jobs: [
          {
            id: 1,
            title: "Intern",
            absolute_url: url,
            content: "&lt;p&gt;React&lt;/p&gt;",
          },
          { id: 2, absolute_url: "javascript:x" },
        ],
      },
    ],
    [
      "lever:abc",
      [{ id: "id", text: "Intern", applyUrl: url, descriptionPlain: "React" }],
    ],
    [
      "ashby:abc",
      {
        jobs: [
          {
            title: "Intern",
            jobUrl: url,
            applyUrl: url,
            descriptionPlainText: "React",
          },
        ],
      },
    ],
  ]) {
    const rows = await load(board, async () => Response.json(data));
    assert.equal(rows.length, 1);
    assert.equal(rows[0].description, "React");
    assert.equal(rows[0].url, url);
  }
});
test("junior, skill, location and résumé matching", () => {
  const p = {
    early: true,
    roles: "Engineer,Intern",
    skills: "Python, Java",
    places: "India",
    ai: "ai",
    core: "dev",
  };
  const r = rank(
    { title: "AI Intern", location: "India", description: "Python" },
    p,
  );
  assert.equal(r.cv, "ai");
  assert.equal(r.score, 50);
  assert.equal(r.eligible, true);
  assert.equal(
    rank({ title: "Senior Engineer", location: "India" }, p).eligible,
    false,
  );
});
test("subject signals for opt-out, assessment and interview", () => {
  for (const [value, label] of [
    ["Unsubscribe", "unsubscribe"],
    ["Online assessment", "assessment"],
    ["Interview invitation", "interview"],
  ])
    assert.equal(
      mail.classify([{ payload: { headers: [{ name: "Subject", value }] } }]),
      label,
    );
});
const { board, imports, website, extract } = require("../outreach/sources");
test("Notion export, pasted names, board links and XLSX hyperlinks", async () => {
  const csv =
    'Company Name,Career Link\n"ABC, Inc",https://jobs.lever.co/abc\nABC,https://jobs.lever.co/abc/one\nDemo,https://example.org/jobs?utm_source=mail';
  assert.deepEqual((await imports({ text: csv })).boards, [
    "lever:abc",
    "https://example.org/jobs",
  ]);
  const pasted = await imports({ text: "HireDoor\nRezifi\nUnknown Co" });
  assert.equal(pasted.boards.length, 2);
  assert.deepEqual(pasted.unresolved, ["Unknown Co"]);
  const book = new (require("exceljs").Workbook)();
  const sheet = book.addWorksheet("Companies");
  sheet.addRow(["Company", "Career URL"]);
  sheet.addRow([
    "ABC",
    { text: "Jobs", hyperlink: "https://job-boards.greenhouse.io/demo" },
  ]);
  assert.deepEqual(
    (
      await imports({
        xlsx: Buffer.from(await book.xlsx.writeBuffer()).toString("base64"),
      })
    ).boards,
    ["greenhouse:demo"],
  );
  for (const bad of [
    "http://example.org",
    "https://localhost",
    "https://127.0.0.1",
    "https://user:pass@example.org",
    "https://example.org:444",
    "file:///tmp/list",
  ])
    assert.throws(() => board(bad));
});
test("public job feeds extract descriptions, omit expired posts and never submit", async () => {
  const url = "https://example.org/jobs";
  const job = {
    "@type": "JobPosting",
    title: "Developer",
    description: "Freshers welcome. JavaScript, Node.js",
    hiringOrganization: { name: "Example" },
  };
  const html =
    '<script type="application/ld+json">' +
    JSON.stringify({
      "@graph": [job, { ...job, title: "Expired", validThrough: "2020-01-01" }],
    }) +
    "</script>";
  const jobs = await website(
    url,
    { roles: "developer" },
    null,
    async (link) => ({
      url: link,
      html: link === url ? '<a href="/jobs/dev">Developer</a>' : html,
    }),
  );
  assert.equal(jobs.length, 1);
  const prefs = { early: true, skills: "Java, Node.js", minSkills: 1 };
  assert.deepEqual(rank(jobs[0], prefs).matched, ["node.js"]);
  assert.ok(rank(jobs[0], prefs).eligible);
  assert.equal(rank(jobs[0], { ...prefs, minSkills: 2 }).eligible, false);
  assert.equal(
    rank(
      {
        ...jobs[0],
        description: "New graduate with 3+ years of experience with Node.js",
      },
      prefs,
    ).eligible,
    false,
  );
  assert.deepEqual(
    extract(
      { url, html: '<a href="https://jobs.ashbyhq.com/foo">Jobs</a>' },
      url,
    ).vendors,
    ["ashby:foo"],
  );
});
