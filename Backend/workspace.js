const { Schema, model } = require("mongoose");
const { z } = require("zod");
const Application = require("./schema/Application");
const { Lead } = require("./outreach/models");
const { Job, rank } = require("./outreach/jobs");
const { Account } = require("./outreach/models");
const router = require("express").Router();
router.use(require("./middleware/authMiddleware"));
const key = (s) => s.trim().replace(/\s+/g, " ").toLowerCase();
const company = new Schema(
  {
    owner: Schema.Types.ObjectId,
    key: String,
    name: String,
    site: String,
    research: String,
  },
  { timestamps: true },
);
company.index({ owner: 1, key: 1 }, { unique: true });
const Company = model("TargetCompany", company);
const activity = new Schema(
  {
    owner: Schema.Types.ObjectId,
    company: String,
    kind: String,
    title: String,
    when: Date,
    notes: String,
    status: String,
    application: Schema.Types.ObjectId,
  },
  { timestamps: true },
);
activity.index({ owner: 1, when: 1 });
const Activity = model("SearchActivity", activity);
const name = z.string().trim().min(1).max(180);
const id = z.string().regex(/^[a-f0-9]{24}$/);
const target = z.object({
  name,
  site: z
    .union([z.literal(""), z.url({ protocol: /^https$/ }).max(800)])
    .default(""),
  research: z.string().trim().max(900).default(""),
});
const event = z
  .object({
    company: name,
    kind: z.enum(["Referral", "Interview", "Follow-up"]),
    title: name,
    when: z.iso.datetime(),
    notes: z.string().trim().max(1500).default(""),
    application: id.nullable().default(null),
    status: z.enum([
      "Planned",
      "Requested",
      "Referred",
      "Declined",
      "Completed",
      "Cancelled",
    ]),
  })
  .refine((x) =>
    x.kind === "Referral"
      ? ["Planned", "Requested", "Referred", "Declined", "Cancelled"].includes(
          x.status,
        )
      : ["Planned", "Completed", "Cancelled"].includes(x.status),
  );
router.get("/", async (req, res) => {
  const owner = req.userId;
  const [targets, events, applications, contacts, account] = await Promise.all([
    Company.find({ owner }, "-owner").lean(),
    Activity.find({ owner }, "-owner").sort({ when: 1 }).lean(),
    Application.find(
      { user_id: owner },
      "company role_title status follow_up_date",
    ).lean(),
    Lead.find(
      { owner, company: { $gt: "" } },
      "company name email status",
    ).lean(),
    Account.findOne({ owner }, "search").lean(),
  ]);
  const p = account?.search || {};
  const jobs = await Job.find({
    owner,
    board: { $in: p.boards || [] },
    seen: { $gte: new Date(Date.now() - 86400000) },
    closed: { $ne: true },
    hidden: { $ne: true },
  })
    .sort({ createdAt: -1 })
    .limit(500)
    .lean();
  const matches = [...new Map(jobs.map((j) => [j.url, j])).values()]
    .map((j) => ({
      company: j.company,
      title: j.title,
      location: j.location,
      inboxes: [
        ...new Set(
          (j.description || "").match(
            /\b(?:jobs|careers|recruitment|hiring|hr|talent)@[a-z0-9.-]+\.[a-z]{2,}\b/gi,
          ) || [],
        ),
      ].slice(0, 3),
      ...rank(j, p),
    }))
    .filter((j) => j.eligible)
    .map(({ company, title, score, matched, location, inboxes }) => ({
      company,
      title,
      score,
      matched,
      location,
      inboxes,
    }));
  res.json({ targets, events, applications, contacts, matches });
});
router.post("/companies", async (req, res) => {
  const v = target.safeParse(req.body);
  if (!v.success)
    return res.status(400).json({
      message: "Enter a company and use HTTPS for the optional careers link.",
    });
  await Company.updateOne(
    { owner: req.userId, key: key(v.data.name) },
    { $set: v.data },
    { upsert: true },
  );
  res.sendStatus(204);
});
router.post("/events", async (req, res) => {
  const v = event.safeParse(req.body),
    owner = req.userId;
  if (!v.success)
    return res
      .status(400)
      .json({ message: "Check the title, date, notes and status." });
  const data = v.data;
  if (data.application) {
    const app = await Application.findOne(
      { _id: data.application, user_id: owner },
      "company",
    );
    if (!app || key(app.company) !== key(data.company))
      return res.sendStatus(404);
  }
  if (req.body._id !== undefined) {
    if (!id.safeParse(req.body._id).success) return res.sendStatus(400);
    const r = await Activity.updateOne(
      { _id: req.body._id, owner },
      { $set: data },
    );
    if (!r.matchedCount) return res.sendStatus(404);
  } else await Activity.create({ ...data, owner });
  res.sendStatus(204);
});
for (const [path, M] of [
  ["events", Activity],
  ["companies", Company],
])
  router.delete("/" + path + "/:id", async (req, res) => {
    if (!id.safeParse(req.params.id).success) return res.sendStatus(400);
    const r = await M.deleteOne({ _id: req.params.id, owner: req.userId });
    res.sendStatus(r.deletedCount ? 204 : 404);
  });
async function researchFor(owner, leads) {
  const rows = await Company.find(
    { owner, key: { $in: leads.map((l) => key(l.company || "")) } },
    "key research",
  ).lean();
  return new Map(rows.map((r) => [r.key, r.research]));
}
module.exports = { router, key, researchFor };
