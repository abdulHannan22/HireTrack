const { z } = require("zod");
const { parse } = require("csv-parse/sync");
const line = z
  .string()
  .trim()
  .max(200)
  .regex(/^[^\r\n\0]*$/);
const contact = z.object({
  company: line.default(""),
  email: z.string().trim().email().max(254).toLowerCase(),
  name: line.default(""),
  location: line.default(""),
  role: line.default(""),
  source: line.default(""),
  note: line.default(""),
});
function records(csv) {
  if (/^[^,;\s]+@[^,;\s]+$/u.test(csv.trim().split(/\r?\n/)[0].trim())) {
    return csv
      .trim()
      .split(/\s+/)
      .map((email) => ({ email }));
  }
  return parse(csv, {
    bom: true,
    columns: (keys) => keys.map((k) => k.trim().toLowerCase()),
    skip_empty_lines: true,
    trim: true,
    max_record_size: 4096,
  });
}
function extract(html) {
  return [
    ...new Set(
      html
        .toLowerCase()
        .match(
          /(?<![\w.+-])(?:jobs?|careers?|hr|hiring|recruitment|talent|campus)@[a-z0-9.-]+\.[a-z]{2,}\b/g,
        ) || [],
    ),
  ];
}
function compose(lead, settings) {
  const role = settings.core ? settings.role : lead.role || settings.role;
  const company = settings.core ? "" : (lead.company || "").trim();
  const target = company ? " at " + company : "";
  const greeting = lead.name
    ? "Dear " + lead.name + ","
    : company
      ? "Dear " + company + " Hiring Team,"
      : "Dear Hiring Team,";
  const closing = "Best regards,\n" + settings.signature;
  const subject = settings.subject || role + " opportunities" + target;
  return {
    role,
    subject,
    body: [
      greeting,
      settings.pitch,
      !settings.core && lead.note,
      !settings.core &&
        "I’ve attached my résumé. Are there any current or upcoming openings in " +
          role +
          target +
          "? I’d appreciate your guidance on applying.",
      closing,
    ]
      .filter(Boolean)
      .join("\n\n"),
    follow: settings.remind
      ? [
          greeting,
          "I’m following up on my enquiry about " +
            role +
            " opportunities" +
            target +
            ". If there’s an opening that fits my background, could you point me to the right team or application link?",
          closing,
        ].join("\n\n")
      : "",
  };
}
function windowAt(now, prefs = {}) {
  const local = new Date(+now + 19800000);

  return {
    day: local.toISOString().slice(0, 10),
    open:
      process.env.LOCAL_TEST_MODE === "true" ||
      (local.getUTCDay() % 6 !== 0 &&
        local.getUTCHours() >= (prefs.start ?? 10) &&
        local.getUTCHours() < (prefs.end ?? 16)),
  };
}
module.exports = {
  line,
  contact,
  records,
  extract,
  compose,

  windowAt,
};
