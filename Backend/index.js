const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const services = require("./services");

const authRoutes = require("./routes/auth");
const applicationRoutes = require("./routes/applications");

const app = express();

app.post(
  "/internal/outreach/sweep",
  require("./outreach/scheduled").scheduled(),
);
app.use(cors({ origin: process.env.CLIENT_URL || "*" }));
app.use("/outreach", require("./outreach/routes"));
app.use(express.json());

app.get("/health", (_, res) =>
  res
    .status(mongoose.connection.readyState === 1 ? 200 : 503)
    .json({ database: mongoose.connection.readyState === 1 }),
);
app.get("/", (req, res) => res.json({ message: "HireTrack API is running" }));

app.use("/auth", authRoutes);
app.use("/workspace", require("./workspace").router);
app.use("/applications", applicationRoutes);

app.use((req, res) => res.status(404).json({ message: "Route not found" }));

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ message: "Internal server error" });
});

const PORT = process.env.PORT || 3001;
async function start() {
  services.required("JWT_SECRET");
  await services.mongo();
  let running = false;
  setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await require("./outreach/worker").background();
    } catch {
      console.error("Check background delivery configuration");
    } finally {
      running = false;
    }
  }, 15000).unref();
  app
    .listen(PORT, process.env.HIRETRACK_LOCAL === "true" ? "127.0.0.1" : undefined, () =>
      console.log("MongoDB connected. API listening on port " + PORT),
    )
    .on("error", (err) => {
      console.error("API failed on port", PORT, err.code);
      process.exit(1);
    });
}
start().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
