import mammoth from "mammoth";
import { extractText } from "unpdf";
import type { DetectedResumeFormat } from "./validator";

export class ResumeParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ResumeParseError";
  }
}

/**
 * Serverless-safe in-memory resume parser supporting PDF (.pdf) and Word (.docx).
 * Legacy binary .doc files return a clear, actionable message rather than throwing 500.
 */
export async function extractResumeText(
  buffer: Buffer,
  format: DetectedResumeFormat,
): Promise<string> {
  if (format === "pdf") {
    const uint8 = new Uint8Array(buffer);
    const { text } = await extractText(uint8, { mergePages: true });
    const joined = Array.isArray(text) ? text.join("\n") : String(text ?? "");
    if (joined.trim().length < 50) {
      throw new ResumeParseError(
        "I couldn't read selectable text from this PDF (it may be scanned or image-only). Please upload a text-based PDF or DOCX resume.",
      );
    }
    return joined;
  }

  if (format === "docx") {
    const result = await mammoth.extractRawText({ buffer });
    const text = result.value ?? "";
    if (text.trim().length < 50) {
      throw new ResumeParseError(
        "This Word document appears empty or image-only. Please upload a DOCX with readable text.",
      );
    }
    return text;
  }

  throw new ResumeParseError(
    "Legacy binary .doc files cannot be parsed reliably here. Please re-save your resume as .docx or .pdf (File → Save As) and upload again.",
  );
}
