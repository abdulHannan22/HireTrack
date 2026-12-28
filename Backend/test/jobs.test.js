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
