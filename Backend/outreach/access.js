// A hosted API key stays private unless sharing was explicitly enabled.
function canUseAI(owner) {
  const env = process.env;
  return Boolean(
    env.GEMINI_API_KEY?.trim() &&
    env.GEMINI_MODEL?.trim() &&
    (env.HIRETRACK_LOCAL === "true" ||
      env.HIRETRACK_SHARED_AI === "true" ||
      (owner && String(owner) === env.HIRETRACK_OWNER_ID))
  );
}
module.exports = { canUseAI };
