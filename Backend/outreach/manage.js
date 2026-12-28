const express = require("express");
const { z } = require("zod");
const { Account, Lead, CV } = require("./models");
const { contact, line } = require("./content");
const mail = require("./mail");
const { resolveMx } = require("node:dns").promises;
const router = express.Router();
const id = z.string().regex(/^[a-f\d]{24}$/i);
const ids = z.array(id).min(1).max(100);
const key = line.min(1);
const num = (min, max) => z.coerce.number().int().min(min).max(max);
const settings = z
  .object({
    background: z.boolean().default(false),
    daily: num(1, 100),
    interval: num(30, 86400),
    start: num(0, 23),
    end: num(1, 24),
    days: num(1, 28),
  })
  .refine((s) => s.end > s.start);
router.post("/send-now", async (req, res) => {
  const item = z
    .object({ id, updatedAt: z.string().datetime() })
    .parse(req.body);
  if (process.env.OUTREACH_ENABLED !== "true")
    return res.json({ status: "disabled" });
  const account = await Account.findOne({ owner: req.userId, paused: false });
  if (!account?.token) return res.json({ status: "paused" });
  const status = await require("./worker").sendNow(account, item);
  res.json({ status: status || "skipped" });
});
router.post("/settings", async (req, res) => {
  const prefs = settings.parse(req.body);
  await Account.updateOne(
    { owner: req.userId },
    { $set: { prefs } },
    { upsert: true },
  );
  res.json({
    message:
      "Delivery preferences saved. Existing reservations remain in place.",
  });
});
router.post("/campaign", async (req, res) => {
  const owner = req.userId;
  const { campaign, action } = z
    .object({ campaign: key, action: z.enum(["pause", "resume", "cancel"]) })
    .parse(req.body);
  if (action === "cancel") {
    const result = await Lead.updateMany(
      { owner, campaign, status: "queued" },
      { $set: { status: "draft" }, $unset: { due: 1 } },
    );
    await Lead.updateMany(
      { owner, campaign, status: "sent" },
      { $set: { follow: "" } },
    );
    return res.json({
      message:
        result.modifiedCount +
        " returned to drafts. Pending reminders cancelled. In-flight messages may finish.",
    });
  }
  await Account.updateOne(
    { owner },
    { [action === "pause" ? "$addToSet" : "$pull"]: { holds: campaign } },
    { upsert: true },
  );
  res.json({
    message:
      action === "pause"
        ? "Campaign paused. In-flight mail can finish."
        : "Campaign released. Account settings still apply.",
  });
});
router.post("/templates", async (req, res) => {
  const owner = req.userId,
    name = key.max(70).parse(req.body.name);
  if (req.body.remove === true) {
    await Account.updateOne({ owner }, { $pull: { templates: { name } } });
    return res.json({ message: "Template removed." });
  }
  const value = z
    .object({
      name: key,
      subject: key,
      role: key,
      signature: key,
      pitch: z.string().trim().min(1).max(1500),
    })
    .parse(req.body);
  const result = await Account.updateOne(
    { owner, "templates.name": name },
    { $set: { "templates.$": value } },
  );
  if (!result.matchedCount) {
    await Account.updateOne(
      { owner },
      { $setOnInsert: { owner } },
      { upsert: true },
    );
    const added = await Account.updateOne(
      {
        owner,
        "templates.name": { $ne: name },
        "templates.25": { $exists: false },
      },
      { $push: { templates: value } },
    );
    if (!added.modifiedCount)
      return res
        .status(409)
        .json({ message: "Template limit reached. Remove one first." });
  }
  res.json({ message: "Saved " + name });
});
router.post("/edit-contact", async (req, res) => {
  const row = contact.parse(req.body);
  const updated = await Lead.updateOne(
    {
      _id: id.parse(req.body.id),
      owner: req.userId,
      status: { $in: ["new", "draft"] },
    },
    {
      $set: { ...row, originalRole: row.role, status: "new" },
      $unset: {
        subject: 1,
        body: 1,
        follow: 1,
        campaign: 1,
        draftSource: 1,
        cv: 1,
      },
    },
  );
  if (!updated.matchedCount)
    return res
      .status(409)
      .json({ message: "Only new and draft contacts can be edited." });
  res.json({ message: "Contact saved. Generate a fresh draft." });
});
router.post("/remove", async (req, res) => {
  const r = await Lead.deleteMany({
    owner: req.userId,
    _id: { $in: ids.parse(req.body.ids) },
    status: { $in: ["new", "draft"] },
  });
  res.json({
    message:
      r.deletedCount +
      " unsent contacts removed. Sent and blocked addresses are protected.",
  });
});
router.post("/mx", async (req, res) => {
  const lead = await Lead.findOne({
    owner: req.userId,
    _id: id.parse(req.body.id),
  });
  if (!lead) return res.sendStatus(404);
  const domain = lead.email.split("@")[1];
  try {
    const records = await resolveMx(domain);
    res.json({
      message: records.some((r) => r.exchange && r.exchange !== ".")
        ? "Mail servers found for " +
          domain +
          ". Individual mailbox unverified."
        : "No usable MX record. Check the address.",
    });
  } catch {
    res.json({
      message:
        "Could not confirm mail servers for " +
        domain +
        ". Check DNS and address.",
    });
  }
});
router.post("/boards", async (req, res) => {
  const token = z
    .string()
    .regex(/^[a-zA-Z0-9_-]{1,80}$/)
    .parse(req.body.token);
  const url = "https://boards-api.greenhouse.io/v1/boards/" + token + "/jobs";
  const r = await fetch(url, {
    signal: AbortSignal.timeout(12000),
    redirect: "error",
  });
  if (!r.ok)
    return res
      .status(400)
      .json({ message: "Check the public Greenhouse board token." });
  const { jobs } = await r.json();
  res.json({
    jobs: jobs
      .filter((j) => /^https:\/\//i.test(j.absolute_url))
      .map((j) => ({
        title: j.title,
        location: j.location?.name || "",
        url: j.absolute_url,
      })),
  });
});
router.post("/test-email", async (req, res) => {
  const owner = req.userId;
  const lead = await Lead.findOne({
    owner,
    _id: id.parse(req.body.id),
    status: "draft",
  });
  const account = await Account.findOne({ owner, token: { $exists: true } });
  if (!lead || !account)
    return res
      .status(409)
      .json({ message: "Connect Gmail and choose a draft." });
  const file = await CV.findOne({ owner, _id: lead.cv }).select("+pdf");
  if (!file) return res.status(404).json({ message: "Missing résumé." });
  const lock = await Account.updateOne(
    {
      owner,
      token: account.token,
      $or: [{ testAfter: null }, { testAfter: { $lte: new Date() } }],
    },
    { $set: { testAfter: new Date(Date.now() + 60000) } },
  );
  if (!lock.modifiedCount)
    return res
      .status(429)
      .json({ message: "Wait one minute before another self-test." });
  const raw = await mail.raw(
    {
      sender: account.sender,
      email: account.sender,
      subject: "[Preview] " + lead.subject,
      body: lead.body,
    },
    file.pdf,
    "<" +
      require("node:crypto").randomUUID() +
      "@" +
      account.sender.split("@")[1] +
      ">",
  );
  await mail
    .client(account)
    .messages.send(
      { userId: "me", requestBody: { raw } },
      { timeout: 30000, retry: false },
    );
  res.json({
    message:
      "Preview sent to your connected Gmail only. Draft remains unapproved.",
  });
});
module.exports = router;
