const services = require("../services");
const mongoose = require("mongoose");
const { randomUUID } = require("node:crypto");
const { Queue, Worker } = require("bullmq");

const Application = require("../schema/Application");
const { Account, CV, Lead } = require("./models");
const mail = require("./mail");
const { windowAt } = require("./content");
function spacing() {
  const value = Number(process.env.OUTREACH_INTERVAL_SECONDS);
  return Number.isInteger(value) && value >= 30 && value <= 86400
    ? value * 1000
    : 1800000;
}
const week = 7 * 86400000;
async function check(lead, users, now) {
  const received = await mail.activity(users, lead);
  await Lead.updateOne(
    { _id: lead._id, status: lead.status },
    {
      $set: {
        checked: now,
        ...(received
          ? {
              status:
                received === "unsubscribe"
                  ? "blocked"
                  : received === "bounce"
                    ? "bounced"
                    : received === "auto"
                      ? "auto-reply"
                      : "replied",
              responseKind: received,
              replyLabel: received,
              ...(!["auto", "bounce", "unsubscribe"].includes(received)
                ? { replied: now }
                : {}),
            }
          : {}),
      },
    },
  );
  if (received === "interview" && lead.application)
    await Application.updateOne(
      {
        _id: lead.application,
        user_id: lead.owner,
        status: { $in: ["applied", "screening"] },
      },
      { $set: { status: "interview" } },
    );
  return received;
}
async function tick(account, now = new Date()) {
  const { owner, sender } = account;
  const users = mail.client(account);
  const match = { owner, sender };
  const recent = await Lead.find({
    ...match,
    status: { $in: ["sent", "followed", "auto-reply"] },
    sent: { $gte: new Date(+now - 4 * week) },
    $or: [{ checked: null }, { checked: { $lt: new Date(+now - 900000) } }],
  })
    .sort({ checked: 1 })
    .limit(5);
  for (const lead of recent) {
    try {
      await check(lead, users, now);
    } catch (err) {
      if (Number(err.code) !== 404) throw err;
      await Lead.updateOne(
        { _id: lead.id, status: lead.status },
        { $set: { status: "thread-missing", follow: "" } },
      );
    }
  }
  const { day, open } = windowAt(now, account.prefs);
  if (!open) return;
  if (account.next && account.next > now) return;
  return deliver(account, users, now, day);
}
async function deliver(account, users, now, day, item) {
  const { owner, sender } = account;
  const match = { owner, sender };
  const active = { ...match, paused: false, token: account.token };
  await Account.updateOne(
    { ...active, day: { $ne: day } },
    { $set: { day, count: 0 } },
  );
  const lead = await Lead.findOne({
    ...match,
    campaign: { $nin: account.holds || [] },
    due: { $lte: now },
    ...(item
      ? {
          _id: item.id,
          updatedAt: item.updatedAt,
          status: "queued",
          sent: null,
        }
      : {
          direct: { $ne: true },
          $or: [{ status: "queued" }, { status: "sent", follow: { $gt: "" } }],
        }),
  }).sort({ due: 1 });
  if (!lead) return;
  if (lead.sent && (await check(lead, users, now))) return;
  const file = lead.sent
    ? null
    : await CV.findOne({ _id: lead.cv, owner }).select("+pdf");
  if (!lead.sent && !file) {
    await Lead.updateOne(
      { _id: lead.id, status: "queued" },
      { $set: { status: "draft" } },
    );
    return;
  }
  const messageId = "<" + randomUUID() + "@" + sender.split("@")[1] + ">";
  const raw = await mail.raw(lead, file?.pdf, messageId);
  // Reserve the daily slot and approved version before making an irreversible request.
  const slot = await Account.findOneAndUpdate(
    {
      ...active,
      day,
      holds: { $ne: lead.campaign },
      count: { $lt: account.prefs?.daily ?? 10 },
      ...(item ? {} : { $or: [{ next: null }, { next: { $lte: now } }] }),
    },
    {
      $inc: { count: 1 },
      $set: {
        next: new Date(+now + (account.prefs?.interval * 1000 || spacing())),
      },
    },
  );
  if (!slot) return "limit";
  const claimed = await Lead.findOneAndUpdate(
    {
      ...match,
      _id: lead.id,
      ...(item ? { updatedAt: item.updatedAt } : {}),
      status: lead.status,
      due: lead.due,
      body: lead.body,
      follow: lead.follow,
      subject: lead.subject,
      cv: lead.cv,
    },
    { $set: { status: "sending" } },
  );
  if (!claimed) return;
  try {
    const { data } = await users.messages.send(
      {
        userId: "me",
        requestBody: { raw, ...(lead.sent ? { threadId: lead.thread } : {}) },
      },
      { retry: false, timeout: 30000 },
    );
    if (!data.threadId) throw Error("Missing thread");
    const result = lead.sent
      ? { status: "followed", followed: now }
      : {
          status: "sent",
          sent: now,
          messageId,
          thread: data.threadId,
          due: new Date(+now + (account.prefs?.days || 7) * 86400000),
        };
    await Lead.updateOne({ _id: lead.id, status: "sending" }, { $set: result });
    if (lead.direct && lead.application) {
      await Application.updateOne(
        {
          _id: lead.application,
          user_id: owner,
          status: { $in: ["wishlist", "applied"] },
        },
        {
          $setOnInsert: {
            company: lead.company,
            role_title: lead.role,
            job_url: lead.source,
            location: lead.location,
            work_mode: /remote/i.test(lead.location) ? "remote" : null,
          },
          $set: { status: "applied", applied_at: now },
        },
        { upsert: true },
      ).catch(() => console.error("Email sent. Check board synchronization."));
    }
    return "sent";
  } catch {
    await Lead.updateOne(
      { _id: lead.id, status: "sending" },
      { $set: { status: "uncertain" } },
    );
    await Account.updateOne(active, { $set: { paused: true } });
    return "uncertain";
  }
}
async function sweep() {
  const stale = {
    lastScan: { $not: { $gte: new Date(Date.now() - 86400000) } },
    "watch.0": { $exists: true },
  };
  for await (const entry of Account.find(stale).cursor()) {
    const claimed = await Account.findOneAndUpdate(
      { _id: entry.id, ...stale },
      { $set: { lastScan: new Date() } },
    );
    if (claimed) await require("./discovery").scan(claimed);
  }
  await Lead.updateMany(
    {
      direct: true,
      status: "queued",
      updatedAt: { $lt: new Date(Date.now() - 600000) },
    },
    { $set: { status: "draft", direct: false } },
  );
  await Lead.updateMany(
    { status: "sending", updatedAt: { $lt: new Date(Date.now() - 600000) } },
    { $set: { status: "uncertain" } },
  );
  for await (const account of Account.find({
    paused: false,
    token: { $exists: true },
  }).cursor()) {
    try {
      await Account.updateOne(
        { _id: account.id },
        {
          $set: {
            lastTick: new Date(),
            testMode: process.env.LOCAL_TEST_MODE === "true",
          },
        },
      );
      await tick(account);
    } catch {
      await Account.updateOne(
        { _id: account.id, token: account.token },
        { $set: { paused: true } },
      );
      console.error(
        "Outreach paused after provider or database error",
        account.id,
      );
    }
  }
}
async function background() {
  if (
    process.env.OUTREACH_ENABLED !== "true" ||
    process.env.LOCAL_TEST_MODE === "true"
  )
    return;
  const now = new Date();
  for await (const a of Account.find({
    "prefs.background": true,
    paused: false,
    token: { $exists: true },
    $or: [{ next: null }, { next: { $lte: now } }],
  }).cursor()) {
    const { open, day } = windowAt(new Date(), a.prefs);
    if (!open || (a.day === day && a.count >= a.prefs.daily)) continue;
    if (
      await Lead.exists({
        owner: a.owner,
        sender: a.sender,
        status: "queued",
        direct: { $ne: true },
        due: { $lte: now },
        campaign: { $nin: a.holds || [] },
      })
    ) {
      await deliver(a, mail.client(a), new Date(), day).catch(() =>
        console.error("Background delivery interrupted"),
      );
    }
  }
}
async function start() {
  services.enabled();
  await services.mongo();
  console.log("Worker MongoDB connected");
  await Promise.all([Account.init(), CV.init(), Lead.init()]);
  const connection = await services.redis();
  console.log("Worker Redis connected");
  const queue = new Queue("hiretrack-outreach", { connection });
  queue.on("error", () => console.error("Redis queue connection interrupted"));
  await queue.upsertJobScheduler(
    "minute",
    { every: 5000 },
    { name: "sweep", opts: { removeOnComplete: 20, removeOnFail: 20 } },
  );
  const worker = new Worker(queue.name, sweep, { connection });
  worker.on("error", () => console.error("Worker connection error"));
  console.log("Outreach worker ready");
}
if (require.main === module)
  start().catch((err) => {
    console.error(
      /^(Set |MongoDB |Redis |Worker disabled)/.test(err.message)
        ? err.message
        : "Worker startup failed. Check indexes and Redis compatibility. " +
            err.name,
    );
    process.exit(1);
  });
async function sendNow(account, item) {
  const now = new Date();
  return deliver(account, mail.client(account), now, windowAt(now).day, item);
}
module.exports = { tick, sweep, spacing, background, sendNow };
