const { parse } = require("csv-parse/sync");
const { parseFragment } = require("parse5");
function* nodes(root) {
  const stack = [root];
  while (stack.length) {
    const n = stack.pop();
    yield n;
    const children = n.childNodes || [];
    for (let i = children.length - 1; i >= 0; i--) stack.push(children[i]);
  }
}
function content(root) {
  let result = "";
  for (const n of nodes(root))
    if (n.nodeName === "#text") result += n.value + " ";
  return result.replace(/\s+/g, " ").trim();
}
const attr = (node, k) => node.attrs?.find((a) => a.name === k)?.value;

const https = require("node:https");
const dns = require("node:dns").promises;
const ip = require("ipaddr.js");
const { createHash } = require("node:crypto");
const known = {
  razorpay: "greenhouse:razorpaysoftwareprivatelimited",
  notion: "ashby:notion",
  weloglobal: "lever:weloglobal",
  hiredoor: "https://hiredoor.in/jobs/freshers",
  rezifi: "https://rezifi.com/careers",
  google:
    "https://www.google.com/about/careers/applications/jobs/results/?location=India",
  amazon: "https://www.amazon.jobs/en/search?country=IND",
  microsoft: "https://careers.microsoft.com/",
  atlassian: "https://www.atlassian.com/company/careers",
  stripe: "https://stripe.com/jobs/search",
  uber: "https://www.uber.com/in/en/careers/list/",
  netflix: "https://jobs.netflix.com/",
  swiggy: "https://careers.swiggy.com/",
};
const token = /^(greenhouse|lever|ashby):[a-zA-Z0-9_-]{1,90}$/;
function publicURL(value, base) {
  const u = new URL(value, base);
  if (
    u.protocol !== "https:" ||
    u.port ||
    u.username ||
    u.password ||
    !/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(u.hostname) ||
    u.href.length > 800 ||
    /\.(local|internal|localhost|invalid)$/i.test(u.hostname)
  )
    throw Error("Public HTTPS URLs only");
  u.hash = "";
  for (const k of [...u.searchParams.keys()])
    if (/^(utm_|ref$|source$|gh_src)/i.test(k)) u.searchParams.delete(k);
  return u;
}
function board(value) {
  if (token.test(value)) return value;
  const u = publicURL(value);
  const vendor = {
    "boards.greenhouse.io": "greenhouse",
    "job-boards.greenhouse.io": "greenhouse",
    "jobs.lever.co": "lever",
    "jobs.ashbyhq.com": "ashby",
  }[u.hostname];
  const id = vendor + ":" + u.pathname.split("/")[1];
  return vendor && token.test(id) ? id : u.href;
}
const norm = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
async function imports({ xlsx, text }) {
  let rows;
  if (xlsx) {
    const book = new (require("exceljs").Workbook)();
    const buf = Buffer.from(xlsx, "base64");
    if (buf.length > 2097152) throw Error();
    await book.xlsx.load(buf);
    const sheet = book.worksheets[0];
    if (!sheet || sheet.rowCount > 1001 || sheet.columnCount > 50)
      throw Error();
    rows = [];
    sheet.eachRow((row) => {
      const values = [];
      row.eachCell((cell, i) => {
        values[i - 1] = cell.hyperlink || cell.text;
      });
      rows.push(values);
    });
  } else {
    if (typeof text !== "string" || text.length > 2097152) throw Error();
    rows = parse(text, {
      delimiter: text.includes("\t") ? "\t" : ",",
      bom: true,
      trim: true,
      skip_empty_lines: true,
      relax_column_count: true,
      max_record_size: 32768,
    });
  }
  if (!rows.length || rows.length > 1001) throw Error();
  const headers = rows[0].map(norm);
  let name = headers.findIndex((h) =>
    ["company", "companyname", "employer", "name", "organization"].includes(h),
  );
  const idx = headers.findIndex((h) =>
    [
      "careerlink",
      "careerslink",
      "careerurl",
      "careersurl",
      "careerspage",
      "careers",
      "joburl",
      "jobsurl",
      "jobboard",
      "board",
      "website",
      "url",
      "link",
      "site",
    ].includes(h),
  );
  if (name >= 0 || idx >= 0) rows.shift();
  else name = 0;
  if(rows.length>1000)throw Error("Too many rows");
  const boards = new Set(),
    unresolved = [];
  for (const r of rows) {
    const n = String(r[name] || "").trim();
    let src = String(
      r[idx] ||
        r.find((x) => /^https:\/\//i.test(x) || token.test(x)) ||
        (Object.hasOwn(known,norm(n))?known[norm(n)]:null) ||
        "",
    ).trim();
    if (!src && !n) continue;
    try {
      if (!src) throw Error();
      if (/^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(src)) src = "https://" + src;
      const u = board(src);
      if (
        /^https:\/\/(www\.)?(notion\.so|notion\.site|app\.notion\.com)\//.test(
          u,
        )
      )
        throw Error();
      boards.add(u);
    } catch {
      unresolved.push((n || src).slice(0, 120));
    }
  }
  return { boards: [...boards], unresolved };
}
async function page(value, signal, depth = 0) {
  const u = publicURL(value);
  if (["hiredoor.in", "rezifi.com"].includes(u.hostname)) {
    const res = await fetch(u, { signal, redirect: "manual" });
    if (
      res.status >= 300 &&
      res.status < 400 &&
      depth < 3 &&
      res.headers.get("location")
    )
      return page(publicURL(res.headers.get("location"), u), signal, depth + 1);
    if (!res.ok) throw Error("Site unavailable");
    let bytes = 0,
      body = [];
    for await (const chunk of res.body) {
      if ((bytes += chunk.length) > 3000000) throw Error("Page too large");
      body.push(chunk);
    }
    return { html: Buffer.concat(body).toString(), url: u.href };
  }
  const addresses = await dns.lookup(u.hostname, { all: true, family: 4 });
  if (
    !addresses.length ||
    addresses.some((a) => ip.process(a.address).range() !== "unicast")
  )
    throw Error("Private address");
  const response = await new Promise((resolve, reject) => {
    const req = https.get(
      u,
      {
        signal,
        agent: false,
        family: 4,
        lookup: (_, options, cb) => cb(null, addresses[0].address, 4),
        headers: {
          "User-Agent": "HireTrack/1.0 public careers reader",
          Accept: "text/html,application/xhtml+xml",
          "Accept-Encoding": "identity",
        },
      },
      resolve,
    );
    req.on("error", reject);
  });
  if (
    [301, 302, 303, 307, 308].includes(response.statusCode) &&
    response.headers.location &&
    depth < 3
  ) {
    response.destroy();
    return page(publicURL(response.headers.location, u), signal, depth + 1);
  }
  if (
    response.statusCode !== 200 ||
    !/(text\/html|application\/xhtml)/i.test(
      response.headers["content-type"] || "",
    )
  ) {
    response.destroy();
    throw Error("Unsupported page");
  }
  const parts = [];
  let size = 0;
  for await (const chunk of response) {
    size += chunk.length;
    if (size > 3000000) throw Error("Large page");
    parts.push(chunk);
  }
  return { html: Buffer.concat(parts).toString(), url: u.href };
}
function extract({ html, url }, source) {
  const doc = parseFragment(html);
  const jobs = [],
    links = new Map(),
    vendors = new Set();
  const plain = (v) =>
    content(parseFragment(String(v || "")))
      .replace(/\s+/g, " ")
      .trim();
  function visit(o, depth = 0) {
    if (!o || typeof o !== "object" || depth > 8) return;
    if (Array.isArray(o)) {
      o.forEach((x) => visit(x, depth + 1));
      return;
    }
    for (const k of ["@graph", "itemListElement", "item", "mainEntity"])
      visit(o[k], depth + 1);
    if (![o["@type"]].flat().includes("JobPosting") || !o.title) return;
    let target;
    try {
      target = publicURL(o.url || url, url).href;
    } catch {
      return;
    }
    if (o.validThrough && Date.parse(o.validThrough) < Date.now() - 86400000)
      return;
    const location = [o.jobLocation]
      .flat()
      .map((l) =>
        [
          l?.address?.addressLocality,
          l?.address?.addressRegion,
          l?.address?.addressCountry === "IN"
            ? "India"
            : l?.address?.addressCountry,
        ]
          .filter((x) => typeof x === "string")
          .join(", "),
      )
      .join(" ");
    const description = [
      plain(o.description),
      plain(o.skills),
      typeof o.experienceRequirements === "string"
        ? o.experienceRequirements
        : "",
    ]
      .join(" ")
      .trim()
      .slice(0, 6000);
    jobs.push({
      board: source,
      key: "web:" + createHash("sha256").update(target).digest("hex"),
      title: plain(o.title).slice(0, 200),
      company: plain(o.hiringOrganization?.name || new URL(url).hostname).slice(
        0,
        150,
      ),
      url: target,
      description,
      location: (
        location + (o.jobLocationType === "TELECOMMUTE" ? " Remote" : "")
      )
        .trim()
        .slice(0, 200),
      posted: String(o.datePosted || ""),
    });
  }
  for (const el of nodes(doc)) {
    if (
      el.tagName === "script" &&
      attr(el, "type")?.toLowerCase() === "application/ld+json"
    ) {
      try {
        visit(JSON.parse(el.childNodes[0].value));
      } catch {}
    }
    if (!["a", "iframe"].includes(el.tagName)) continue;
    try {
      const target = attr(el, "href") || attr(el, "src");
      if (!target) continue;
      const u = publicURL(target, url);
      const b = board(u.href);
      if (token.test(b)) {
        vendors.add(b);
        continue;
      }
      if (u.origin !== new URL(url).origin || u.href === url) continue;
      if (
        !/\/(jobs?|careers?|positions?|openings?|vacancies|opportunities)\/.+/i.test(
          u.pathname,
        )
      )
        continue;
      if (
        u.hostname === "hiredoor.in" &&
        !/\/jobs\/[^/]+-[0-9a-f]{6}$/i.test(u.pathname)
      )
        continue;
      if (
        u.hostname === "rezifi.com" &&
        url.includes("/careers") &&
        !u.pathname.startsWith("/careers/")
      )
        continue;
      const heading = Array.from(nodes(el)).find((n) =>
        /^h[1-4]$/.test(n.tagName),
      );
      const title = heading ? content(heading) : content(el) || u.pathname;
      if (title.length > 3 && title.length < 500)
        links.has(u.href) || links.set(u.href, title);
    } catch {}
  }
  return { jobs, links: [...links], vendors: [...vendors] };
}
async function website(source, profile, load, read = page) {
  const signal = AbortSignal.timeout(15000);
  const root = await read(source, signal);
  const direct = board(root.url);
  const data = extract(root, source);
  const jobs = data.jobs;
  if (token.test(direct)) data.vendors.unshift(direct);
  for (const vendor of data.vendors.slice(0, 2)) {
    try {
      jobs.push(...(await load(vendor)).map((j) => ({ ...j, board: source })));
    } catch {}
  }
  if (!jobs.length) {
    const roles = (profile.roles || "")
      .toLowerCase()
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
    const candidates = data.links
      .filter(
        ([, t]) =>
          !roles.length ||
          roles.some((w) => t.toLowerCase().includes(w)) ||
          /details|apply|view job/i.test(t),
      )
      .slice(0, 12);
    for (let i = 0; i < candidates.length && !signal.aborted; i += 3)
      await Promise.all(
        candidates.slice(i, i + 3).map(async ([url]) => {
          try {
            jobs.push(...extract(await read(url, signal), source).jobs);
          } catch {}
        }),
      );
  }
  if (!jobs.length) throw Error("No supported postings");
  return [...new Map(jobs.map((j) => [j.url, j])).values()];
}
module.exports = { board, imports, website, extract, publicURL };
