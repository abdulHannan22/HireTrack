const { z } = require("zod");
const { parse } = require("csv-parse/sync");
const line = z
  .string()
  .trim()
  .max(200)
  .regex(/^[^\r\n\0]*$/);
const contact = z.object({
  company: line.min(1),
  email: z.string().trim().email().max(254).toLowerCase(),
  name: line.default(""),
  location: line.default(""),
  role: line.default(""),
  source: line.default(""),
  note: line.default(""),
});
function records(csv) {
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
  const role = lead.role || settings.role;
  const greeting = "Hi " + (lead.name || lead.company + " Hiring Team") + ",";
  return {
    role,
    subject: role + " opportunities at " + lead.company,
    body: [
      greeting,
      settings.pitch,
      lead.note,
      "Are you considering candidates for " +
        role +
        " positions at " +
        lead.company +
        "? I’ve attached my résumé and would appreciate any guidance on applying.",
      "Thank you,\n" + settings.signature,
    ]
      .filter(Boolean)
      .join("\n\n"),
    follow: settings.remind
      ? greeting +
        "\n\nI wanted to follow up on my " +
        role +
        " enquiry at " +
        lead.company +
        ". Is there a suitable opening or a better contact for this role?\n\nThank you,\n" +
        settings.signature
      : "",
  };
}
function windowAt(now) {
  const local = new Date(+now + 19800000);

  return {
    day: local.toISOString().slice(0, 10),
    open:
      process.env.LOCAL_TEST_MODE === "true" ||
      (local.getUTCDay() % 6 !== 0 &&
        local.getUTCHours() >= 10 &&
        local.getUTCHours() < 16),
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
