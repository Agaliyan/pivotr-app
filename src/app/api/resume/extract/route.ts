import { extractText, getDocumentProxy } from "unpdf";
import { verifyAiAccess } from "@/lib/ai-access";
import {
  RESUME_LIMITS,
  ResumeValidationError,
  assertPdfSignature,
  assertResumeFileMetadata,
  assertResumePageCount,
  validateExtractedResume,
} from "@/lib/resume";

export const runtime = "nodejs";

const MAX_MULTIPART_BYTES = RESUME_LIMITS.maxBytes + 256 * 1024;
const PDF_PROCESSING_TIMEOUT_MS = 20_000;

class PdfProcessingTimeoutError extends Error {
  constructor() {
    super("PDF processing timed out.");
    this.name = "PdfProcessingTimeoutError";
  }
}

type PdfProxy = Awaited<ReturnType<typeof getDocumentProxy>>;
type PdfProxyWithLoadingTask = PdfProxy & {
  loadingTask?: {
    destroy: () => Promise<void>;
  };
};

async function withProcessingTimeout<T>(operation: Promise<T>) {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  try {
    return await Promise.race([
      operation,
      new Promise<never>((_, reject) => {
        timeoutId = setTimeout(
          () => reject(new PdfProcessingTimeoutError()),
          PDF_PROCESSING_TIMEOUT_MS,
        );
      }),
    ]);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

async function disposePdf(pdf: PdfProxy) {
  const loadingTask = (pdf as PdfProxyWithLoadingTask).loadingTask;
  const cleanup = loadingTask ? loadingTask.destroy() : pdf.cleanup();

  await Promise.race([
    cleanup,
    new Promise<void>((resolve) => setTimeout(resolve, 1_000)),
  ]);
}

function jsonError(message: string, status: number, code?: string) {
  return Response.json({ error: message, code }, { status });
}

export async function POST(request: Request) {
  const accessError = await verifyAiAccess();
  if (accessError) return accessError;

  const contentLength = Number(request.headers.get("content-length"));

  if (Number.isFinite(contentLength) && contentLength > MAX_MULTIPART_BYTES) {
    return jsonError(
      "Resume PDFs must be 5 MB or smaller.",
      413,
      "FILE_TOO_LARGE",
    );
  }

  let formData: FormData;

  try {
    formData = await request.formData();
  } catch {
    return jsonError("Request must contain a PDF resume.", 400, "INVALID_FORM_DATA");
  }

  const resume = formData.get("resume");

  if (!(resume instanceof File)) {
    return jsonError("Select a PDF resume to upload.", 400, "MISSING_RESUME");
  }

  let pdf: PdfProxy | undefined;

  try {
    assertResumeFileMetadata(resume);
    const bytes = new Uint8Array(await resume.arrayBuffer());
    assertPdfSignature(bytes);

    const extracted = await withProcessingTimeout(
      (async () => {
        pdf = await getDocumentProxy(bytes);
        assertResumePageCount(pdf.numPages);
        return extractText(pdf, { mergePages: true });
      })(),
    );
    const text = validateExtractedResume(extracted.text, extracted.totalPages);

    return Response.json({
      text,
      totalPages: extracted.totalPages,
      characterCount: text.length,
      fileName: resume.name.slice(0, 160),
    });
  } catch (error) {
    if (error instanceof ResumeValidationError) {
      return jsonError(error.message, error.status, error.code);
    }

    if (error instanceof PdfProcessingTimeoutError) {
      return jsonError(
        "This PDF took too long to read. Export it as a standard text-based PDF and retry.",
        504,
        "PDF_PROCESSING_TIMEOUT",
      );
    }

    const errorName = error instanceof Error ? error.name : "UnknownError";
    console.error(`[resume/extract] PDF extraction failed: ${errorName}`);

    if (errorName === "PasswordException") {
      return jsonError(
        "Password-protected PDFs cannot be processed.",
        422,
        "PASSWORD_PROTECTED_PDF",
      );
    }

    return jsonError(
      "The PDF could not be read. Export the resume as a standard text-based PDF and retry.",
      422,
      "PDF_EXTRACTION_FAILED",
    );
  } finally {
    try {
      if (pdf) await disposePdf(pdf);
    } catch {
      console.warn("[resume/extract] PDF cleanup failed.");
    }
  }
}
