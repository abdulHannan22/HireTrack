const path = require("node:path");
require("dotenv").config({ path: path.join(__dirname, ".env"), quiet: true });
const mongoose = require("mongoose");
const delay = require("node:timers/promises").setTimeout;
function required(name) {
  if (!process.env[name]?.trim())
    throw Error("Set " + name + " in Backend/.env");
  return process.env[name];
}
function localPort(uri, defaultPort) {
  try {
    const url = new URL(uri);
    if (["127.0.0.1", "localhost"].includes(url.hostname))
      return Number(url.port || defaultPort);
  } catch {}
}
async function mongo() {
  const uri = required("MONGO_URI");
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
    await mongoose.connection.db.admin().ping();
  } catch (err) {
    const port = localPort(uri, 27017);
    throw Error(
      "MongoDB unavailable" +
        (port
          ? " on localhost port " +
            port +
            ". Start Docker Desktop and run docker start hiretrack-mongo. Check docker port hiretrack-mongo."
          : ". Check MONGO_URI, network access and credentials.") +
        " (" +
        (err.name || "connection failed") +
        ")",
    );
  }
}
async function redis() {
  const uri = required("REDIS_URL");
  const Redis = require("ioredis");
  const client = new Redis(uri, {
    lazyConnect: true,
    connectTimeout: 4000,
    maxRetriesPerRequest: null,
    retryStrategy: (attempt) => Math.min(500 * attempt, 5000),
  });
  client.on("error", () => {});
  let timer;
  try {
    await Promise.race([
      client.connect().then(() => client.ping()),
      new Promise((_, reject) => {
        timer = setTimeout(reject, 8000);
      }),
    ]);
    return client;
  } catch {
    client.disconnect();
    const port = localPort(uri, 6379);
    throw Error(
      "Redis unavailable" +
        (port
          ? " on localhost port " +
            port +
            ". Check docker start hiretrack-redis and docker port hiretrack-redis."
          : ". Check REDIS_URL and credentials."),
    );
  } finally {
    clearTimeout(timer);
  }
}
function enabled() {
  if (process.env.OUTREACH_ENABLED !== "true")
    throw Error(
      "Worker disabled. Set OUTREACH_ENABLED=true in Backend/.env to process approved mail.",
    );
}
async function doctor(worker = true) {
  required("JWT_SECRET");
  await mongo();
  console.log("MongoDB ping OK");
  await mongoose.disconnect();
  if (!worker) return;
  const c = await redis();
  c.disconnect();
  console.log("Redis ping OK");
  enabled();
  console.log(
    "Worker enabled. Local test mode:",
    process.env.LOCAL_TEST_MODE === "true",
  );
}
module.exports = { mongo, redis, enabled, required, localPort, delay, doctor };
if (require.main === module)
  doctor().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
