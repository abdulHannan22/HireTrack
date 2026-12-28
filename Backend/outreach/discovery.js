const { extract, contact } = require("./content");
const { Lead } = require("./models");
const sources = () => {
  try {
    const pages = JSON.parse(process.env.CAREER_SOURCES || "{}");
    if (!pages || Array.isArray(pages) || typeof pages !== "object")
      throw Error();
    return pages;
  } catch {
    console.warn("Invalid CAREER_SOURCES JSON. Discovery disabled.");
    return {};
  }
};
// Only accept administrator-configured HTTPS destinations. Never fetch URLs from a contact.
async function discover(company) {
  const pages = sources();
  if (!Object.hasOwn(pages, company)) throw Error("Unknown source");
  const url = new URL(pages[company]);
  if (url.protocol !== "https:") throw Error("HTTPS required");
  const response = await fetch(url, {
    redirect: "error",
    signal: AbortSignal.timeout(9000),
  });
  if (!response.ok) throw Error("Page unavailable");
  let html = "";
  for await (const part of response.body) {
    html += Buffer.from(part).toString();
    if (html.length > 2000000) throw Error("Page too large");
  }
  return { company, source: url.href, emails: extract(html).slice(0, 20) };
}
async function scan(account) {
  for (const company of account.watch || []) {
    try {
      const { source, emails } = await discover(company);
      for (const email of emails) {
        const lead = contact.parse({ company, email, source });
        await Lead.updateOne(
          { owner: account.owner, email },
          { $setOnInsert: { ...lead, status: "new" } },
          { upsert: true },
        );
      }
    } catch {
      console.warn("Careers page unavailable", company);
    }
  }
}
module.exports = { sources, discover, scan };
