import { describe, expect, it } from "vitest";
import {
  attachmentMetadataSchema,
  createUploadUrl,
  createAttachmentObjectKey,
  isAttachmentObjectKeyFor,
  isAttachmentObjectKeyForStudent,
  objectKeyFileName,
  sanitizeFileName,
  MAX_ATTACHMENT_BYTES,
} from "../src/server/storage";

const tenantId = "11111111-1111-4111-8111-111111111111";
const assignmentId = "22222222-2222-4222-8222-222222222222";
const uploadId = "33333333-3333-4333-8333-333333333333";

describe("lampiran tugas S3", () => {
  it("menerima PDF, DOCX, JPG/JPEG, dan PNG dengan MIME yang cocok", () => {
    const accepted = [
      ["jawaban.pdf", "application/pdf"],
      ["jawaban.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
      ["foto.jpg", "image/jpeg"],
      ["foto.jpeg", "image/jpeg"],
      ["diagram.png", "image/png"],
    ];

    for (const [fileName, contentType] of accepted) {
      expect(attachmentMetadataSchema.safeParse({ fileName, contentType, size: 1 }).success).toBe(true);
    }
  });

  it("menolak berkas di atas 10 MB, ekstensi lain, dan pasangan ekstensi/MIME yang keliru", () => {
    expect(attachmentMetadataSchema.safeParse({
      fileName: "jawaban.pdf",
      contentType: "application/pdf",
      size: MAX_ATTACHMENT_BYTES + 1,
    }).error?.issues[0]?.message).toBe("Ukuran berkas maksimal 10 MB.");
    expect(attachmentMetadataSchema.safeParse({
      fileName: "program.exe",
      contentType: "application/octet-stream",
      size: 1,
    }).success).toBe(false);
    expect(attachmentMetadataSchema.safeParse({
      fileName: "jawaban.pdf",
      contentType: "image/png",
      size: 1,
    }).success).toBe(false);
  });

  it("membersihkan nama file dan menghasilkan object key per tenant dan tugas", () => {
    const key = createAttachmentObjectKey(
      tenantId,
      assignmentId,
      "44444444-4444-4444-8444-444444444444",
      "../../Rangkuman budaya!!.PDF",
      uploadId,
    );

    expect(sanitizeFileName("../../Rangkuman budaya!!.PDF")).toBe("Rangkuman-budaya.pdf");
    expect(key).toBe(`${tenantId}/${assignmentId}/44444444-4444-4444-8444-444444444444/${uploadId}-Rangkuman-budaya.pdf`);
    expect(objectKeyFileName(key)).toBe("Rangkuman-budaya.pdf");
    expect(isAttachmentObjectKeyFor(key, tenantId, assignmentId)).toBe(true);
    expect(isAttachmentObjectKeyForStudent(key, tenantId, assignmentId, "44444444-4444-4444-8444-444444444444")).toBe(true);
    expect(isAttachmentObjectKeyForStudent(key, tenantId, assignmentId, "55555555-5555-4555-8555-555555555555")).toBe(false);
    expect(isAttachmentObjectKeyFor(`${key}/lain.pdf`, tenantId, assignmentId)).toBe(false);
    expect(isAttachmentObjectKeyFor(key, tenantId, "44444444-4444-4444-8444-444444444444")).toBe(false);
  });

  it("membuat URL PUT singkat hanya dengan Content-Type yang ditandatangani", async () => {
    const names = [
      "S3_REGION",
      "S3_BUCKET",
      "S3_ACCESS_KEY_ID",
      "S3_SECRET_ACCESS_KEY",
      "S3_ENDPOINT",
    ] as const;
    const previous = Object.fromEntries(names.map((name) => [name, process.env[name]]));
    Object.assign(process.env, {
      S3_REGION: "us-east-1",
      S3_BUCKET: "cendekarya-tests",
      S3_ACCESS_KEY_ID: "test-access-key",
      S3_SECRET_ACCESS_KEY: "test-secret-key",
      S3_ENDPOINT: "http://localhost:9000",
    });

    try {
      const objectKey = createAttachmentObjectKey(
        tenantId,
        assignmentId,
        "44444444-4444-4444-8444-444444444444",
        "jawaban.pdf",
        uploadId,
      );
      const signed = await createUploadUrl(
        objectKey,
        { fileName: "jawaban.pdf", contentType: "application/pdf", size: 12 },
      );
      const url = new URL(signed.uploadUrl);
      expect(url.searchParams.get("X-Amz-Expires")).toBe("600");
      const signedHeaders = url.searchParams.get("X-Amz-SignedHeaders")?.split(";") ?? [];
      expect(signedHeaders).toEqual(["content-type", "host"]);
      expect(url.searchParams.has("x-amz-checksum-crc32")).toBe(false);
      expect(url.searchParams.has("x-amz-sdk-checksum-algorithm")).toBe(false);
      expect(signed.headers).toEqual({ "Content-Type": "application/pdf" });
      expect(signed.headers["Content-Type"]).toBe("application/pdf");
    } finally {
      for (const name of names) {
        const value = previous[name];
        if (typeof value === "string") process.env[name] = value;
        else delete process.env[name];
      }
    }
  });
});
