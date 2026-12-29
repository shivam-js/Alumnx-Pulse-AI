export type DetectedResumeFormat = "pdf" | "docx" | "doc";

export interface ResumeValidationOk {
  ok: true;
  format: DetectedResumeFormat;
  normalizedMime: string;
  sizeBytes: number;
}

export interface ResumeValidationError {
  ok: false;
  code:
    | "EMPTY_FILE"
    | "FILE_TOO_LARGE"
    | "UNSUPPORTED_EXTENSION"
    | "MAGIC_BYTE_MISMATCH";
  message: string;
}

export type ResumeValidationResult = ResumeValidationOk | ResumeValidationError;

const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-
const ZIP_MAGIC = [0x50, 0x4b, 0x03, 0x04]; // PK\x03\x04 (DOCX is OOXML ZIP)
const OLE2_MAGIC = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]; // Legacy .doc

function startsWithBytes(buffer: Buffer, signature: readonly number[]): boolean {
  if (buffer.length < signature.length) return false;
  return signature.every((byte, idx) => buffer[idx] === byte);
}

/**
 * Validates resume uploads by size cap, allowed extension, AND file magic bytes
 * (never trusting client-supplied Content-Type or filename alone).
 */
export function validateResumeBuffer(
  buffer: Buffer,
  filename: string,
  maxSizeMb: number = 5,
): ResumeValidationResult {
  if (buffer.length === 0) {
    return {
      ok: false,
      code: "EMPTY_FILE",
      message: "The uploaded file is empty. Please upload a valid PDF or Word resume.",
    };
  }

  const maxBytes = maxSizeMb * 1024 * 1024;
  if (buffer.length > maxBytes) {
    return {
      ok: false,
      code: "FILE_TOO_LARGE",
      message: `File exceeds the ${maxSizeMb} MB limit. Please upload a smaller resume.`,
    };
  }

  const lower = filename.trim().toLowerCase();
  if (lower.endsWith(".pdf")) {
    if (!startsWithBytes(buffer, PDF_MAGIC)) {
      return {
        ok: false,
        code: "MAGIC_BYTE_MISMATCH",
        message: "File content does not match a valid PDF document.",
      };
    }
    return {
      ok: true,
      format: "pdf",
      normalizedMime: "application/pdf",
      sizeBytes: buffer.length,
    };
  }

  if (lower.endsWith(".docx")) {
    if (!startsWithBytes(buffer, ZIP_MAGIC)) {
      return {
        ok: false,
        code: "MAGIC_BYTE_MISMATCH",
        message: "File content does not match a valid DOCX (Word) document.",
      };
    }
    return {
      ok: true,
      format: "docx",
      normalizedMime:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      sizeBytes: buffer.length,
    };
  }

  if (lower.endsWith(".doc")) {
    if (!startsWithBytes(buffer, OLE2_MAGIC)) {
      return {
        ok: false,
        code: "MAGIC_BYTE_MISMATCH",
        message: "File content does not match a valid legacy .doc Word document.",
      };
    }
    return {
      ok: true,
      format: "doc",
      normalizedMime: "application/msword",
      sizeBytes: buffer.length,
    };
  }

  return {
    ok: false,
    code: "UNSUPPORTED_EXTENSION",
    message: "Only PDF (.pdf) and Word (.docx, .doc) resumes are supported.",
  };
}
