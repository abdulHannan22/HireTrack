const express = require("express");
const { z } = require("zod");
const crypto = require("node:crypto");
const { rateLimit } = require("express-rate-limit");
const { Account, CV, Lead } = require("./models");
const { line, contact, records, extract, compose } = require("./content");
const { generate, GeminiError, draftPitches } = require("./gemini");
const mail = require("./mail");
const router = express.Router();
const id = z.string().regex(/^[a-f\d]{24}$/i);
const ids = z.array(id).min(1).max(100);
const text = z.string().trim().min(1).max(2500);
const { sources, discover } = require("./discovery");
router.use(
  require("../middleware/authMiddleware"),
  rateLimit({
    windowMs: 60000,
    limit: 90,
    keyGenerator: (req) => String(req.userId),
  }),
  express.json({ limit: "4mb" }),
);
router.get("/", async (req, res) => {
  const owner = req.userId;
  const [account, files, leads] = await Promise.all([
    Account.findOne(
      { owner },
      "sender paused watch coreEmail holds prefs templates lastScan lastTick testMode next count day",
    ),
    CV.find({ owner }, "label"),
    Lead.find({ owner }).sort({ createdAt: -1 }).lean(),
  ]);
  res.json({
    account,
    files,
    leads,
    sources: Object.keys(sources()),
    ai: require("../plans").aiEnabled(owner),
  });
});
router.use("/jobs", require("./jobs").router);
router.use(require("./manage"));
router.post("/core-email", async (req, res) => {
  const coreEmail = z
    .object({
      subject: line.min(1),
      role: line.min(1),
      pitch: z.string().trim().min(1).max(1500),
      signature: line.min(1),
    })
    .parse(req.body);
  await Account.updateOne(
    { owner: req.userId },
    { $set: { coreEmail } },
    { upsert: true },
  );
  res.json({ message: "Core email saved for your account." });
});
router.post("/connect", async (req, res) => {
  const state = crypto.randomBytes(32).toString("hex");
  const url = mail.oauth().generateAuthUrl({
    scope: mail.scopes,
    state,
    access_type: "offline",
    prompt: "consent",
  });
  await Account.updateOne(
    { owner: req.userId },
    { $set: { state, expires: new Date(Date.now() + 600000) } },
    { upsert: true },
  );
  res.json({ url, state });
});
router.post("/callback", async (req, res) => {
  const owner = req.userId,
    { state, code } = z
      .object({ state: z.string().length(64), code: text })
      .parse(req.body);
  const account = await Account.findOneAndUpdate(
    { owner, state, expires: { $gt: new Date() } },
    { $unset: { state: 1, expires: 1 } },
  );
  if (!account)
    return res
      .status(400)
      .json({ message: "Expired Google sign-in. Please reconnect." });
  const settings = await mail.exchange(code, owner);
  await Account.updateOne({ owner }, { $set: { ...settings, paused: true } });
  res.sendStatus(204);
});
router.post("/control", async (req, res) => {
  const action = z
    .enum(["pause", "resume", "disconnect"])
    .parse(req.body.action);
  await Account.updateOne(
    { owner: req.userId, token: { $exists: true } },
    {
      $set: { paused: action !== "resume" },
      ...(action === "disconnect"
        ? { $unset: { token: 1, sender: 1, state: 1 } }
        : {}),
    },
  );
  res.sendStatus(204);
});
router.post("/resume", async (req, res) => {
  const { label, data } = z
    .object({ label: line.min(1), data: z.string() })
    .parse(req.body);
  const pdf = Buffer.from(data, "base64");
  if (pdf.length > 2097152 || !pdf.subarray(0, 5).equals(Buffer.from("%PDF-")))
    return res.status(400).json({ message: "Select a PDF up to 2 MiB." });
  await CV.create({ owner: req.userId, label, pdf });
  res.sendStatus(204);
});
router.delete("/resume/:id", async (req, res) => {
  const owner = req.userId,
    cv = id.parse(req.params.id);
  if (
    await Lead.exists({
      owner,
      cv,
      status: { $in: ["queued", "sending", "draft"] },
    })
  )
    return res.status(409).json({ message: "This PDF is in use." });
  await CV.deleteOne({ owner, _id: cv });
  res.sendStatus(204);
});
router.post("/discover", async (req, res) => {
  const company = line.min(1).parse(req.body.company);
  res.json(await discover(company));
});
router.post("/watch", async (req, res) => {
  const company = line.min(1).parse(req.body.company);
  if (!Object.hasOwn(sources(), company)) return res.sendStatus(400);
  const op = req.body.enabled === true ? "$addToSet" : "$pull";
  await Account.updateOne(
    { owner: req.userId },
    { [op]: { watch: company } },
    { upsert: true },
  );
  res.sendStatus(204);
});
router.post("/match", async (req, res) => {
  const data = z.object({ pitch: text, job: text }).parse(req.body);
  const blocked = await require("../plans").reserve(req.userId, "ai");
  if (blocked) return res.status(429).json({ message: blocked });
  const answer = await generate(
    data,
    "Compare the candidate pitch to the job description. Give a short fit assessment, matching skills, gaps and one next step. Never invent facts.",
  );
  res.json({ answer });
});
router.post("/board/:id", async (req, res) => {
  const Application = require("../schema/Application");
  const owner = req.userId,
    _id = id.parse(req.params.id);
  const status = z
    .enum(["wishlist", "screening", "interview", "rejected"])
    .parse(req.body.status);
  const lead = await Lead.findOne({ owner, _id, status: "replied" });
  if (!lead) return res.sendStatus(404);
  // Deterministic ID across retries. Do not overwrite later board edits.
  await Application.updateOne(
    { _id, user_id: owner },
    {
      $setOnInsert: {
        company: lead.company || lead.email,
        role_title: lead.role,
        notes: "Recruiter contact " + lead.email,
        location: lead.location,
        status,
      },
    },
    { upsert: true },
  );
  await Lead.updateOne({ owner, _id }, { $set: { application: _id } });
  res.json({ message: "Added to the board." });
});
router.post("/import", async (req, res) => {
  const owner = req.userId;
  let rows = req.body.rows;
  if (req.body.addresses)
    rows = z
      .string()
      .parse(req.body.addresses)
      .trim()
      .split(/[\s,;]+/)
      .filter(Boolean)
      .map((email) => ({ email }));
  if (req.body.csv) rows = records(z.string().parse(req.body.csv));
  if (req.body.xlsx) {
    const Excel = require("exceljs"),
      book = new Excel.Workbook();
    await book.xlsx.load(
      Buffer.from(z.string().parse(req.body.xlsx), "base64"),
    );
    const sheet = book.worksheets[0];
    if (!sheet || sheet.rowCount > 1001 || sheet.columnCount > 30)
      return res
        .status(400)
        .json({ message: "Use up to 1,000 contacts and 30 columns." });
    const headers = sheet
      .getRow(1)
      .values.map((h) => String(h).trim().toLowerCase());
    const single =
      sheet.columnCount === 1 && sheet.getRow(1).getCell(1).text.includes("@");
    if (single) headers[1] = "email";
    rows = [];
    sheet.eachRow((row, i) => {
      if (i > 1 || single) {
        const values = {};
        row.eachCell((cell, j) => {
          if (Object.hasOwn(contact.shape, headers[j]))
            values[headers[j]] = cell.text;
        });
        rows.push(values);
      }
    });
  }
  rows = z.array(z.unknown()).min(1).max(1000).parse(rows);
  const unique = new Map();
  let invalid = 0;
  for (const row of rows) {
    const result = contact.safeParse(row);
    if (result.success) unique.set(result.data.email, result.data);
    else invalid++;
  }
  const domains = new Map();
  for (const [company, url] of Object.entries(sources())) {
    if (URL.canParse(url))
      domains.set(
        new URL(url).hostname.replace(/^(www|careers|jobs)\./, ""),
        company,
      );
  }
  for (const item of unique.values()) {
    const domain = item.email.split("@")[1];
    if (!item.company && domains.has(domain))
      item.company = domains.get(domain);
  }
  const ops = [...unique.values()].map((item) => ({
    updateOne: {
      filter: { owner, email: item.email },
      update: {
        $setOnInsert: {
          owner,
          ...item,
          originalRole: item.role,
          status: "new",
        },
      },
      upsert: true,
    },
  }));
  const added = ops.length ? (await Lead.bulkWrite(ops)).upsertedCount : 0;
  res.json({
    message:
      added +
      " added · " +
      invalid +
      " invalid · " +
      (rows.length - invalid - added) +
      " duplicates",
  });
});
router.post("/draft", async (req, res) => {
  const owner = req.userId;
  const s = z
    .object({
      ids,
      core: z.boolean().default(false),
      subject: line.optional(),
      role: line.min(1),
      pitch: text,
      signature: line.min(1),
      campaign: line.min(1),
      cv: id,
      aiCV: id.optional(),
      remind: z.boolean(),
      ai: z.boolean(),
      research: z.boolean().optional(),
    })
    .parse(req.body);
  if (s.core) {
    s.ai = false;
    s.aiCV = undefined;
  }
  if (s.ai && s.ids.length > 10)
    return res
      .status(400)
      .json({ message: "Select up to 10 for AI drafting." });
  for (const key of [s.cv, s.aiCV].filter(Boolean))
    if (!(await CV.exists({ owner, _id: key }))) return res.sendStatus(404);
  const leads = await Lead.find({
    owner,
    _id: { $in: s.ids },
    status: { $in: ["new", "draft"] },
  });
  if (s.ai && leads.length) {
    const blocked = await require("../plans").reserve(
      owner,
      "ai",
      leads.length,
    );
    if (blocked)
      return res
        .status(429)
        .json({ message: blocked + " Turn off AI to draft without it." });
  }
  if (s.ai && s.research) {
    const {researchFor,key}=require("../workspace");
    const facts=await researchFor(owner,leads);
    for(const lead of leads) lead.companyFacts=facts.get(key(lead.company||""));
  }
  const pitches = await draftPitches(leads, s);
  let saved = 0,
    fallback = 0;
  for (const [i, lead] of leads.entries()) {
    const role = s.core ? s.role : lead.originalRole || s.role;
    const { pitch, source } = pitches[i];
    const cv =
      s.aiCV && /\b(ai|ml|genai|llm|rag|machine learning)\b/i.test(role)
        ? s.aiCV
        : s.cv;
    const written = await Lead.updateOne(
      {
        owner,
        _id: lead.id,
        updatedAt: lead.updatedAt,
        status: { $in: ["new", "draft"] },
      },
      {
        $set: {
          ...compose({ ...lead.toObject(), role }, { ...s, pitch }),
          cv,
          draftSource: source,
          campaign: s.campaign,
          status: "draft",
        },
      },
    );
    if (written.matchedCount) {
      saved++;
      if (source === "fallback") fallback++;
    }
  }
  const reason =
    pitches.find((x) => x.reason)?.reason || "AI time limit reached.";
  res.json({
    message:
      saved +
      " drafts prepared. " +
      (fallback
        ? fallback + " used your original pitch. " + reason + " "
        : "") +
      (saved < leads.length ? "Changed contacts skipped. " : "") +
      "Review before approving.",
  });
});
router.post("/approve", async (req, res) => {
  const owner = req.userId,
    items = z
      .array(z.object({ id, updatedAt: z.string().datetime() }))
      .min(1)
      .max(100)
      .parse(req.body.items);
  const account = await Account.findOne({ owner, token: { $exists: true } });
  if (!account)
    return res.status(409).json({ message: "Connect Gmail first." });
  const due = req.body.schedule
    ? new Date(z.string().datetime().parse(req.body.schedule))
    : new Date();
  const result = await Lead.updateMany(
    {
      owner,
      status: "draft",
      $or: items.map((x) => ({ _id: x.id, updatedAt: new Date(x.updatedAt) })),
    },
    { $set: { sender: account.sender, status: "queued", due } },
  );
  res.json({
    message:
      result.modifiedCount +
      " queued. Changed or previously approved drafts skipped.",
  });
});
router.patch("/:id", async (req, res) => {
  const filter = {
    owner: req.userId,
    _id: id.parse(req.params.id),
    status: "draft",
  };
  let update;
  switch (req.body.action) {
    case "stop":
      filter.status = { $nin: ["sending", "uncertain"] };
      update = { status: "blocked" };
      break;
    case "cancel":
      filter.status = "queued";
      update = { status: "draft" };
      break;
    case "replied":
      filter.status = { $in: ["sent", "followed", "uncertain", "auto-reply"] };
      update = { status: "replied", replied: new Date() };
      break;
    default:
      update = z
        .object({
          body: text,
          subject: line.min(1),
          follow: z.string().trim().max(1500),
        })
        .parse(req.body);
  }
  const result = await Lead.updateOne(filter, { $set: update });
  if (!result.matchedCount)
    return res
      .status(409)
      .json({ message: "Status changed. Refresh the list." });
  res.sendStatus(204);
});
router.use((error, req, res, next) => {
  if (error instanceof GeminiError)
    return res.status(502).json({ message: error.message });
  if (
    error instanceof z.ZodError ||
    error.code?.startsWith?.("CSV_") ||
    error.status === 413
  )
    return res.status(400).json({
      message: "Check the input format, required fields and file size.",
    });
  if (error.code === 11000)
    return res
      .status(409)
      .json({ message: "That entry already exists. Choose a unique label." });
  res.status(502).json({
    message:
      "Operation failed. Check provider configuration, access and input. Refresh before retrying.",
  });
});
module.exports = router;
