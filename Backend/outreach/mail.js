const crypto = require("node:crypto");
const { google } = require("googleapis");
const MailComposer = require("nodemailer/lib/mail-composer");
const scopes = ["gmail.send", "gmail.metadata"].map(
  (s) => "https://www.googleapis.com/auth/" + s,
);
function key() {
  const k = Buffer.from(process.env.OUTREACH_KEY || "", "base64");
  if (k.length !== 32) throw Error("Configure OUTREACH_KEY");
  return k;
}
function seal(token, owner) {
  const iv = crypto.randomBytes(12),
    c = crypto.createCipheriv("aes-256-gcm", key(), iv);
  c.setAAD(Buffer.from(String(owner)));
  const data = Buffer.concat([c.update(token, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), data]).toString("base64");
}
function unseal(value, owner) {
  const b = Buffer.from(value, "base64"),
    c = crypto.createDecipheriv("aes-256-gcm", key(), b.subarray(0, 12));
  c.setAAD(Buffer.from(String(owner)));
  c.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([c.update(b.subarray(28)), c.final()]).toString();
}
function oauth() {
  const {
    GOOGLE_CLIENT_ID: id,
    GOOGLE_CLIENT_SECRET: secret,
    GOOGLE_REDIRECT_URI: uri,
  } = process.env;
  key();
  if (!id || !secret || !uri) throw Error("Missing Google settings");
  return new google.auth.OAuth2(id, secret, uri);
}
async function exchange(code, owner) {
  const auth = oauth();
  const { tokens } = await auth.getToken(code);
  if (
    !tokens.refresh_token ||
    !scopes.every((s) => tokens.scope?.split(" ").includes(s))
  )
    throw Error("Consent incomplete");
  auth.setCredentials(tokens);
  const { data } = await google
    .gmail({ version: "v1", auth })
    .users.getProfile({ userId: "me" });
  return {
    sender: data.emailAddress,
    token: seal(tokens.refresh_token, owner),
  };
}
function client(account) {
  const auth = oauth();
  auth.setCredentials({ refresh_token: unseal(account.token, account.owner) });
  return google.gmail({ version: "v1", auth }).users;
}
async function activity(users, lead) {
  const { data } = await users.threads.get(
    {
      userId: "me",
      id: lead.thread,
      format: "metadata",
      metadataHeaders: ["From", "Message-ID"],
    },
    { timeout: 15000 },
  );
  const messages = data.messages || [];
  if (!messages.length) throw Error("Missing thread");
  return messages.some(
    (m) => !m.labelIds?.includes("SENT") && !m.labelIds?.includes("DRAFT"),
  );
}
async function raw(lead, pdf, id) {
  const follow = !!lead.sent;
  const mail = new MailComposer({
    from: lead.sender,
    to: lead.email,
    subject: lead.subject,
    text: follow ? lead.follow : lead.body,
    messageId: id,
    ...(follow
      ? { inReplyTo: lead.messageId, references: lead.messageId }
      : {
          attachments: [
            {
              filename: "Resume.pdf",
              content: pdf,
              contentType: "application/pdf",
            },
          ],
        }),
  });
  return (await mail.compile().build()).toString("base64url");
}
module.exports = {
  oauth,
  scopes,
  exchange,
  client,
  raw,
  activity,
  seal,
  unseal,
};
