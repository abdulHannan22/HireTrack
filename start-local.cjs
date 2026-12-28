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
  const start = (dir, ...args) => {
    const child = spawn(process.execPath, args, { cwd: dir, stdio: "inherit" });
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
