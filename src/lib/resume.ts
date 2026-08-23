export const RESUME_LIMITS = {
  maxBytes: 5 * 1024 * 1024,
  maxPages: 10,
  maxCharacters: 20_000,
  minCharacters: 80,
} as const;

export type ResumeValidationCode =
  | "EMPTY_FILE"
  | "FILE_TOO_LARGE"
  | "INVALID_FILE_TYPE"
  | "INVALID_PDF_SIGNATURE"
  | "PAGE_LIMIT_EXCEEDED"
  | "NO_EXTRACTABLE_TEXT"
  | "TEXT_TOO_LONG";

export class ResumeValidationError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: ResumeValidationCode,
  ) {
    super(message);
    this.name = "ResumeValidationError";
  }
}

type ResumeFileMetadata = {
  name: string;
  size: number;
  type: string;
};

export function assertResumeFileMetadata(file: ResumeFileMetadata) {
  if (file.size <= 0) {
    throw new ResumeValidationError(
      "The selected PDF is empty.",
      400,
      "EMPTY_FILE",
    );
  }

  if (file.size > RESUME_LIMITS.maxBytes) {
    throw new ResumeValidationError(
      "Resume PDFs must be 5 MB or smaller.",
      413,
      "FILE_TOO_LARGE",
    );
  }

  const hasPdfExtension = file.name.toLowerCase().endsWith(".pdf");
  const hasAllowedMimeType =
    file.type === "" ||
    file.type.toLowerCase() === "application/pdf" ||
    file.type.toLowerCase() === "application/x-pdf";

  if (!hasPdfExtension || !hasAllowedMimeType) {
    throw new ResumeValidationError(
      "Select a valid PDF resume.",
      415,
      "INVALID_FILE_TYPE",
    );
  }
}

export function assertPdfSignature(bytes: Uint8Array) {
  const signature = [0x25, 0x50, 0x44, 0x46, 0x2d];
  const scanLength = Math.min(bytes.length, 1024);

  for (let index = 0; index <= scanLength - signature.length; index += 1) {
    if (signature.every((byte, offset) => bytes[index + offset] === byte)) {
      return;
    }
  }

  throw new ResumeValidationError(
    "The selected file does not contain a valid PDF header.",
    415,
    "INVALID_PDF_SIGNATURE",
  );
}

export function normalizeResumeText(text: string) {
  return text
    .replace(/\u0000/g, "")
    .replace(/\u00ad/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[\t\f\v ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function assertResumePageCount(totalPages: number) {
  if (!Number.isInteger(totalPages) || totalPages < 1) {
    throw new ResumeValidationError(
      "The PDF could not be read as a resume.",
      422,
      "NO_EXTRACTABLE_TEXT",
    );
  }

  if (totalPages > RESUME_LIMITS.maxPages) {
    throw new ResumeValidationError(
      `Resume PDFs cannot exceed ${RESUME_LIMITS.maxPages} pages.`,
      413,
      "PAGE_LIMIT_EXCEEDED",
    );
  }
}

export function validateExtractedResume(text: string, totalPages: number) {
  assertResumePageCount(totalPages);

  const normalizedText = normalizeResumeText(text);

  if (normalizedText.length < RESUME_LIMITS.minCharacters) {
    throw new ResumeValidationError(
      "No usable text was found. Scanned image-only PDFs are not supported yet.",
      422,
      "NO_EXTRACTABLE_TEXT",
    );
  }

  if (normalizedText.length > RESUME_LIMITS.maxCharacters) {
    throw new ResumeValidationError(
      "The extracted resume text exceeds 20,000 characters.",
      413,
      "TEXT_TOO_LONG",
    );
  }

  return normalizedText;
}
