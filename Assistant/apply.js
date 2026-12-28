const $ = (s) => document.querySelector(s);
const tell = (text) => ($("#status").textContent = text);
async function setup() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = new URL(tab.url);
  const allowed =
    url.protocol === "https:" &&
    [
      "job-boards.greenhouse.io",
      "boards.greenhouse.io",
      "jobs.lever.co",
      "jobs.ashbyhq.com",
      "hiredoor.in",
      "rezifi.com",
    ].includes(url.hostname);
  $("#destination").textContent = allowed
    ? tab.title + " · " + url.hostname
    : "Open a supported employer application form.";
  let { candidate } = await chrome.storage.local.get("candidate");
  const show = () => {
    $("#summary").textContent = candidate
      ? candidate.first +
        " " +
        candidate.last +
        " · " +
        candidate.email +
        " · " +
        candidate.file
      : "Save a profile and PDF first.";
    $("#fill").disabled = $("#apply").disabled = !allowed || !candidate;
    if (candidate)
      for (const el of $("#profile").elements)
        if (el.name) el.value = candidate[el.name] || "";
    $("details").open = !candidate;
  };
  show();
  $("#clear").onclick = async () => {
    await chrome.storage.local.clear();
    candidate = null;
    $("#profile").reset();
    show();
    tell("Cleared.");
  };
  $("#profile").onsubmit = async (e) => {
    e.preventDefault();
    const file = $("#pdf").files[0];
    if (!file && !candidate) return tell("Choose a résumé PDF.");
    if (
      file &&
      (file.size > 2097152 || (await file.slice(0, 5).text()) !== "%PDF-")
    )
      return tell("Choose a valid PDF of at most 2 MiB.");
    const pdf = file
      ? await new Promise((resolve) => {
          const r = new FileReader();
          r.onload = () => resolve(r.result.split(",")[1]);
          r.readAsDataURL(file);
        })
      : candidate.pdf;
    const next = {
      ...Object.fromEntries(new FormData(e.target)),
      file: file?.name || candidate.file,
      pdf,
    };
    await chrome.storage.local.set({ candidate: next });
    candidate = next;
    show();
    tell("Saved locally.");
  };
  for (const mode of ["fill", "apply"])
    $("#" + mode).onclick = async () => {
      $("#fill").disabled = $("#apply").disabled = true;
      try {
        const [{ result }] = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: populate,
          args: [candidate, tab.url, mode === "apply"],
        });
        tell(result || "Verify the result on the employer page.");
      } catch {
        tell("Check the form and any confirmation before retrying.");
      }
    };
}
async function populate(c, expected, submit) {
  if (location.href !== expected) return "Page changed. Reopen the helper.";
  const visible = (e) =>
    e.getClientRects().length && getComputedStyle(e).visibility !== "hidden";
  const label = (e) =>
    (
      e.labels?.[0]?.innerText ||
      e.getAttribute("aria-label") ||
      e.placeholder ||
      e.name ||
      e.id ||
      ""
    )
      .toLowerCase()
      .replace(/[_*:-]/g, " ")
      .trim()
      .replace(/\s+/g, " ");
  const forms = [...document.forms].filter((f) =>
    [...f.elements].some(
      (e) => visible(e) && /^(email|email address|e mail)$/.test(label(e)),
    ),
  );
  if (forms.length !== 1)
    return "Open the application form first. Embedded forms require manual entry.";
  const form = forms[0];
  if (
    ![...form.elements].some(
      (e) => e.type === "file" && /resume|résumé|cv/i.test(label(e)),
    )
  )
    return "Open a résumé application form first. No details shared.";
  if (new URL(form.action).origin !== location.origin)
    return "Review this external form manually.";
  if (form.dataset.hiretrackAttempt)
    return "Submission already attempted. Check for confirmation.";
  const fields = {
    "first name": c.first,
    "last name": c.last,
    "full name": c.first + " " + c.last,
    name: c.first + " " + c.last,
    email: c.email,
    "email address": c.email,
    "e mail": c.email,
    phone: c.phone,
    "phone number": c.phone,
    linkedin: c.linkedin,
    "linkedin url": c.linkedin,
    "linkedin profile": c.linkedin,
    github: c.github,
    "github url": c.github,
  };
  let review = false,
    hasPDF = false,
    hasEmail = false,
    hasName = false;
  for (const e of form.elements) {
    if (
      e.disabled ||
      e.type === "hidden" ||
      e.type === "submit" ||
      e.type === "button"
    )
      continue;
    const key = label(e);
    if (
      e.type === "file" &&
      /^(resume|résumé|resume cv|resume\/cv|cv|resume file|resume upload|attach resume)$/.test(
        key,
      )
    ) {
      if (e.files.length || hasPDF) {
        review = true;
        continue;
      }
      const dt = new DataTransfer();
      dt.items.add(
        new File(
          [Uint8Array.from(atob(c.pdf), (x) => x.charCodeAt(0))],
          c.file,
          { type: "application/pdf" },
        ),
      );
      e.files = dt.files;
      hasPDF = true;
    } else if (
      visible(e) &&
      e instanceof HTMLInputElement &&
      ["text", "email", "url", "tel"].includes(e.type) &&
      Object.hasOwn(fields, key) &&
      fields[key]
    ) {
      if (e.value && e.value !== fields[key]) {
        review = true;
        continue;
      }
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      ).set.call(e, fields[key]);
      if (["email", "email address", "e mail"].includes(key)) hasEmail = true;
      if (["name", "full name", "first name"].includes(key)) hasName = true;
    } else {
      if (visible(e) || e.required) review = true;
      continue;
    }
    e.dispatchEvent(new Event("input", { bubbles: true }));
    e.dispatchEvent(new Event("change", { bubbles: true }));
  }
  await new Promise((resolve) => setTimeout(resolve, 400));
  const buttons = [
    ...form.querySelectorAll('button[type="submit"],input[type="submit"]'),
  ].filter(
    (b) =>
      visible(b) &&
      !b.disabled &&
      /^submit( application)?$/i.test(
        (b.innerText || b.textContent || b.value).trim(),
      ),
  );
  const manual =
    "Review the fields, confirm your résumé and finish on the employer site.";
  if (
    form.method.toLowerCase() !== "post" ||
    new URL(form.action).origin !== location.origin ||
    !submit ||
    review ||
    !hasName ||
    !hasEmail ||
    !hasPDF ||
    buttons.length !== 1 ||
    !form.checkValidity() ||
    location.href !== expected ||
    document.querySelector('iframe,[class*="captcha"],[id*="captcha"]') ||
    /consent|agree|privacy|certify|acknowledge|terms of/i.test(
      form.innerText || form.textContent,
    )
  )
    return manual;
  form.dataset.hiretrackAttempt = "yes";
  form.requestSubmit(buttons[0]);
  return "Submission attempted. Verify the employer confirmation before marking applied.";
}
setup().catch(() => tell("Open a supported job form and try again."));
