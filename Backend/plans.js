const mongoose = require("mongoose");
const User = require("./schema/User");
const router = require("express").Router();
const plans = {
  Free: { scans: 4, ai: 2 },
  Pro: { scans: 16, ai: 10 },
  Premium: { scans: 48, ai: 25 },
};
const Usage = mongoose.model(
  "DailyUsage",
  new mongoose.Schema({
    _id: String,
    scans: Number,
    ai: Number,
    expires: { type: Date, expires: 0 },
  }),
);
const isOwner = (id) => !!id && String(id) === process.env.HIRETRACK_OWNER_ID;
const tier = (u) => (isOwner(u?._id) ? "Premium" : u?.plan || "Free");
function day(id, now = Date.now()) {
  const midnight =
    Math.floor((now + 19800000) / 86400000) * 86400000 - 19800000;
  return { key: id + ":" + midnight, reset: new Date(midnight + 86400000) };
}
function aiEnabled(id) {
  return !!(
    process.env.GEMINI_API_KEY?.trim() &&
    process.env.GEMINI_MODEL?.trim() &&
    (isOwner(id) || process.env.HIRETRACK_SHARED_AI === "true")
  );
}
async function reserve(id, field, n = 1) {
  if (field === "ai" && !aiEnabled(id))
    return "AI is disabled for this account. Use a template or saved introduction.";
  const u = await User.findById(id, "plan").lean();
  const limit = plans[tier(u)][field];
  const message =
    "Daily " +
    field +
    " allowance exceeded. Check Plans or try after midnight IST.";
  if (n > limit) return message;
  const { key, reset } = day(id);
  // Initialize once, then claim units atomically even during simultaneous first requests.
  await Usage.updateOne(
    { _id: key },
    { $setOnInsert: { expires: reset, ai: 0, scans: 0 } },
    { upsert: true },
  );
  const result = await Usage.updateOne(
    { _id: key, [field]: { $lte: limit - n } },
    { $inc: { [field]: n } },
  );
  return result.matchedCount ? null : message;
}
router.use(require("./middleware/authMiddleware"));
router.use(
  require("express-rate-limit").rateLimit({
    windowMs: 60000,
    limit: 60,
    keyGenerator: (req) => String(req.userId),
  }),
);
router.get("/", async (req, res) => {
  const id = req.userId,
    u = await User.findById(id, "plan requestedPlan").lean();
  if (!u) return res.sendStatus(401);
  const { key, reset } = day(id),
    usage = await Usage.findById(key, "scans ai -_id").lean();
  res.json({
    id,
    owner: isOwner(id),
    plan: tier(u),
    requested: u.requestedPlan,
    plans,
    reset,
    usage: usage || {},
    ai: aiEnabled(id),
  });
});
router.post("/request", async (req, res) => {
  const plan = req.body?.plan;
  const allowed = plan === "Premium" ? ["Free", "Pro"] : ["Free"];
  if (isOwner(req.userId) || ![null, "Pro", "Premium"].includes(plan))
    return res.sendStatus(400);
  const result = await User.updateOne(
    {
      _id: req.userId,
      ...(plan
        ? { $or: [{ plan: { $in: allowed } }, { plan: { $exists: false } }] }
        : {}),
    },
    plan
      ? { $set: { requestedPlan: plan, requestedAt: new Date() } }
      : { $unset: { requestedPlan: 1, requestedAt: 1 } },
  );
  res.sendStatus(result.matchedCount ? 204 : 409);
});
router.use("/admin", (req, res, next) =>
  isOwner(req.userId) ? next() : res.sendStatus(403),
);
router.get("/admin", async (req, res) => {
  const page = Number(req.query.page || 1);
  if (!Number.isInteger(page) || page < 1 || page > 100000)
    return res.sendStatus(400);
  const filter = { _id: { $ne: req.userId } };
  const users = await User.find(
    filter,
    "email plan requestedPlan requestedAt planChangedAt",
  )
    .sort({ requestedAt: -1, _id: -1 })
    .skip((page - 1) * 20)
    .limit(20);
  res.json({ users, total: await User.countDocuments(filter) });
});
router.post("/admin/:id", async (req, res) => {
  const id = req.params.id,
    plan = req.body?.plan;
  if (
    !mongoose.isObjectIdOrHexString(id) ||
    isOwner(id.toLowerCase()) ||
    ![null, ...Object.keys(plans)].includes(plan)
  )
    return res.sendStatus(400);
  const result = await User.updateOne(
    { _id: id },
    {
      $unset: { requestedPlan: 1, requestedAt: 1 },
      ...(plan ? { $set: { plan, planChangedAt: new Date() } } : {}),
    },
  );
  res.sendStatus(result.matchedCount ? 204 : 404);
});
module.exports = { router, reserve, day, aiEnabled };
