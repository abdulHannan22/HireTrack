const { timingSafeEqual } = require("node:crypto");

function scheduled(
  run = async () => {
    await require("./worker").sweep();
    await require("./jobs").scheduledScan();
  },
  env = process.env,
) {
  let busy = false;
  return async (req, res) => {
    const key = env.OUTREACH_CRON_SECRET;
    if (
      !key ||
      key.length < 32 ||
      env.OUTREACH_ENABLED !== "true" ||
      env.LOCAL_TEST_MODE === "true"
    )
      return res.sendStatus(404);
    const expected = Buffer.from("Bearer " + key);
    const actual = Buffer.from(req.get("authorization") || "");
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected))
      return res.sendStatus(401);
    if (busy) return res.sendStatus(409);
    busy = true;
    try {
      await run();
      res.sendStatus(204);
    } catch {
      console.error(
        "Scheduled outreach check failed. Check database and provider settings.",
      );
      res.sendStatus(503);
    } finally {
      busy = false;
    }
  };
}
module.exports = { scheduled };
