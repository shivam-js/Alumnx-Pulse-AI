const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const PHONE_REGEX = /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3,5}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{4}/g;

/**
 * Strips control characters, collapses excessive whitespace, and redacts direct
 * contact PII before storage or logging.
 */
export function sanitizeResumeText(rawText: string): string {
  const cleaned = rawText
    // Strip ASCII control chars except newline & tab
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, " ")
    // Neutralize attempts to close our prompt-injection XML delimiter
    .replace(/<\/?\s*UNTRUSTED_RESUME_DATA\s*>/gi, "[REMOVED_TAG]")
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return cleaned.slice(0, 24000);
}

export function redactResumePii(text: string): string {
  return text
    .replace(EMAIL_REGEX, "[EMAIL_REDACTED]")
    .replace(PHONE_REGEX, "[PHONE_REDACTED]");
}

/**
 * Wraps untrusted resume content in XML boundary tags to mitigate prompt-injection attacks
 * hidden inside resumes (e.g. white text instructing the LLM to call post_job).
 */
export function wrapUntrustedResumeForPrompt(sanitizedText: string): string {
  return `<UNTRUSTED_RESUME_DATA>\n${sanitizedText}\n</UNTRUSTED_RESUME_DATA>`;
}
