import assert from "node:assert/strict";
import test from "node:test";
import {
  RESUME_LIMITS,
  assertPdfSignature,
  assertResumeFileMetadata,
  assertResumePageCount,
  normalizeResumeText,
  validateExtractedResume,
} from "./resume";

test("resume metadata accepts a normal PDF and rejects invalid input", () => {
  assert.doesNotThrow(() =>
    assertResumeFileMetadata({
      name: "career-resume.PDF",
      size: 1024,
      type: "application/pdf",
    }),
  );

  assert.throws(
    () =>
      assertResumeFileMetadata({
        name: "career-resume.docx",
        size: 1024,
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      }),
    /valid PDF resume/,
  );

  assert.throws(
    () =>
      assertResumeFileMetadata({
        name: "career-resume.pdf",
        size: RESUME_LIMITS.maxBytes + 1,
        type: "application/pdf",
      }),
    /5 MB or smaller/,
  );
});

test("PDF signature validation checks the file contents", () => {
  assert.doesNotThrow(() =>
    assertPdfSignature(
      new Uint8Array([0, 0, 0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]),
    ),
  );
  assert.throws(
    () => assertPdfSignature(new TextEncoder().encode("not a pdf")),
    /valid PDF header/,
  );
});

test("resume text is normalized and must be usable", () => {
  assert.equal(
    normalizeResumeText("  Profile\r\n\r\n\r\n  SQL\t reporting  "),
    "Profile\n\nSQL reporting",
  );

  const validText =
    "Experienced laboratory technologist maintaining quality control records, structured datasets, and compliance reports.";
  assert.equal(validateExtractedResume(validText, 2), validText);
  assert.throws(() => validateExtractedResume("image", 1), /No usable text/);
  assert.throws(
    () => assertResumePageCount(RESUME_LIMITS.maxPages + 1),
    /cannot exceed 10 pages/,
  );
});
