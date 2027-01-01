// Windows, Linux and macOS. Reuse existing database volumes. Never remove a container.
const { execFileSync, spawn } = require("node:child_process");
const path = require("node:path");
const fs = require("node:fs");
process.chdir(__dirname);
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
for (const dir of ["Backend", "Frontend"]) {
  if (
    !fs.existsSync(
      path.join(
        dir,
        "node_modules",
        dir === "Frontend" ? "pdfjs-dist" : "bullmq",
      ),
    )
  )
    execFileSync(npm, ["ci"], {
      cwd: dir,
      stdio: "inherit",
      shell: process.platform === "win32",
    });
}
// Capture the shell before Backend/services loads Backend/.env into process.env.
const frontendEnv = { ...process.env };
const { localPort, delay, doctor, required } = require("./Backend/services");
function docker(...args) {
  return execFileSync("docker", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}
async function ensure(name, url, internal, image, folder, args = []) {
  const port = localPort(url, internal);
  if (!port) return;
  if (![27018, 6380, internal].includes(port)) return;
  let names;
  try {
    names = docker("ps", "-a", "--format", "{{.Names}}").split(/\r?\n/);
  } catch {
    throw Error("Start Docker Desktop, wait for its engine, then retry.");
  }
  if (names.includes(name)) {
    const info = JSON.parse(
      docker("inspect", "--format", "{{json .HostConfig.PortBindings}}", name),
    );
    if (!info?.[internal + "/tcp"]?.some((b) => Number(b.HostPort) === port))
      throw Error(
        name +
          " port differs from Backend/.env. Run docker port " +
          name +
          " before changing anything.",
      );
    try {
      docker("start", name);
    } catch {
      throw Error(
        "Could not start " +
          name +
          ". Check docker ps and port " +
          port +
          " for conflicts.",
      );
    }
  } else if (port !== internal) {
    const volume = name + "-data";
    if (
      !docker("volume", "ls", "--format", "{{.Name}}")
        .split(/\r?\n/)
        .includes(volume) &&
      !process.argv.includes("--init")
    )
      throw Error(
        name +
          " and its volume are missing. Check your Docker context. Only use --init for a fresh database.",
      );
    docker(
      "run",
      "-d",
      "--name",
      name,
      "-p",
      "127.0.0.1:" + port + ":" + internal,
      "-v",
      volume + ":" + folder,
      image,
      ...args,
    );
  }
}
const children = [];
function stop(code) {
  for (const child of children) if (child.exitCode === null) child.kill();
  process.exitCode = code;
}
async function main() {
  await ensure(
    "hiretrack-mongo",
    required("MONGO_URI"),
    27017,
    "mongo:7",
    "/data/db",
  );
  const worker = !process.argv.includes("--no-worker");
  if (worker)
    await ensure(
      "hiretrack-redis",
      required("REDIS_URL"),
      6379,
      "redis:7-alpine",
      "/data",
      [
        "redis-server",
        "--appendonly",
        "yes",
        "--maxmemory-policy",
        "noeviction",
      ],
    );
  await delay(800);
  await doctor(worker);
  const port = Number(process.env.PORT || 3001);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw Error("Set PORT to a valid local API port.");
  const api = "http://localhost:" + port;
  const origin = "http://localhost:5173";
  // This launcher always starts both services locally. Keep production URLs out.
  for (const key of Object.keys(frontendEnv))
    if (key.toUpperCase() === "VITE_API_URL") delete frontendEnv[key];
  frontendEnv.VITE_API_URL = api;
  console.log("Local API: " + api + " | Browser: " + origin);
  const start = (dir, ...args) => {
    const env = dir === "Frontend"
      ? frontendEnv
      : { ...process.env, CLIENT_URL: origin, HIRETRACK_LOCAL: localPort(required("MONGO_URI"), 27017) ? "true" : "false" };
    const child = spawn(process.execPath, args, { cwd: dir, stdio: "inherit", env });
    children.push(child);
    child.on("exit", (code) => {
      if (code) stop(code);
    });
  };
  start("Backend", "index.js");
  start(
    "Frontend",
    "node_modules/vite/bin/vite.js",
    "--host",
    "127.0.0.1",
    "--port",
    "5173",
    "--strictPort",
  );
  if (worker) start("Backend", "outreach/worker.js");
  console.log(
    "Open http://localhost:5173/outreach · Ctrl+C stops the app. Database containers stay up.",
  );
}
process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
