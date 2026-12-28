const { Schema, model } = require("mongoose");
const owner = { type: Schema.Types.ObjectId, required: true };
function scoped(name, fields, unique) {
  const schema = new Schema({ owner, ...fields }, { timestamps: true });
  schema.index({ owner: 1, ...unique }, { unique: true });
  return model(name, schema);
}
const Account = scoped(
  "OutreachAccount",
  {
    search: Object,
    scanAfter: Date,
    scanCursor: Number,
    scanAt: Date,
    scanSummary: String,
    watch: [String],
    holds: [String],
    prefs: { type: Object },
    templates: [Object],
    testAfter: Date,
    coreEmail: { type: Object },
    lastScan: Date,
    lastTick: Date,
    testMode: Boolean,
    sender: String,
    token: String,
    state: String,
    expires: Date,
    paused: { type: Boolean, default: true },
    day: String,
    count: Number,
    next: Date,
  },
  {},
);
const CV = scoped(
  "OutreachResume",
  { label: String, pdf: { type: Buffer, select: false } },
  { label: 1 },
);
const Lead = scoped(
  "OutreachLead",
  {
    direct: Boolean,
    replyLabel: String,
    company: String,
    email: String,
    name: String,
    location: String,
    source: String,
    role: String,
    originalRole: String,
    note: String,
    responseKind: String,
    status: { type: String, default: "new", index: true },
    campaign: String,
    draftSource: String,
    subject: String,
    body: String,
    follow: String,
    cv: Schema.Types.ObjectId,
    sender: String,
    due: Date,
    sent: Date,
    followed: Date,
    replied: Date,
    thread: String,
    messageId: String,
    checked: Date,
    application: Schema.Types.ObjectId,
  },
  { email: 1 },
);
module.exports = { Account, CV, Lead };
