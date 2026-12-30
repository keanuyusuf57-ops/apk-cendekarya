import {
  HeadObjectCommand,
  DeleteObjectCommand,
  PutObjectCommand,
  GetObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { HttpError } from "@/lib/auth";
import { periksaEnv } from "@/lib/env";

export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
export const PRESIGNED_URL_SECONDS = 10 * 60;

const MIME_BY_EXTENSION: Record<string, string> = {
  ".pdf": "application/pdf",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
};

const metadataMessage = "Format berkas tidak diizinkan. Gunakan PDF, DOCX, JPG/JPEG, atau PNG.";

export const attachmentMetadataSchema = z.object({
  fileName: z.string().trim().min(1, "Nama berkas wajib diisi.").max(255, "Nama berkas terlalu panjang."),
  contentType: z.string().trim().min(1),
  size: z.number().int().positive("Berkas harus berisi data."),
}).superRefine((metadata, context) => {
  if (metadata.size > MAX_ATTACHMENT_BYTES) {
    context.addIssue({
      code: "custom",
      path: ["size"],
      message: "Ukuran berkas maksimal 10 MB.",
    });
  }
  const extension = fileExtension(metadata.fileName);
  const expectedContentType = MIME_BY_EXTENSION[extension];
  if (!expectedContentType || !Object.values(MIME_BY_EXTENSION).includes(metadata.contentType)) {
    context.addIssue({ code: "custom", path: ["fileName"], message: metadataMessage });
  } else if (expectedContentType !== metadata.contentType) {
    context.addIssue({
      code: "custom",
      path: ["contentType"],
      message: "Tipe berkas tidak sesuai dengan ekstensinya.",
    });
  }
});

type AttachmentMetadata = z.infer<typeof attachmentMetadataSchema>;

type StorageConfiguration = {
  endpoint?: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
};

export type AttachmentOwner = {
  tenantId: string;
  assignmentId: string;
  studentId: string;
};

let client: S3Client | undefined;
let clientConfiguration: StorageConfiguration | undefined;

function storageConfiguration(): StorageConfiguration {
  const env = periksaEnv();
  if (!env.S3_REGION || !env.S3_BUCKET || !env.S3_ACCESS_KEY_ID || !env.S3_SECRET_ACCESS_KEY) {
    const missing = [
      !env.S3_REGION ? "S3_REGION" : "",
      !env.S3_BUCKET ? "S3_BUCKET" : "",
      !env.S3_ACCESS_KEY_ID ? "S3_ACCESS_KEY_ID" : "",
      !env.S3_SECRET_ACCESS_KEY ? "S3_SECRET_ACCESS_KEY" : "",
    ].filter(Boolean);
    throw new HttpError(503, `Konfigurasi object storage belum lengkap: ${missing.join(", ")}.`);
  }

  return {
    endpoint: env.S3_ENDPOINT,
    region: env.S3_REGION,
    bucket: env.S3_BUCKET,
    accessKeyId: env.S3_ACCESS_KEY_ID,
    secretAccessKey: env.S3_SECRET_ACCESS_KEY,
  };
}

function s3() {
  const configuration = storageConfiguration();
  if (!client || JSON.stringify(configuration) !== JSON.stringify(clientConfiguration)) {
    client?.destroy();
    clientConfiguration = configuration;
    client = new S3Client({
      region: configuration.region,
      endpoint: configuration.endpoint,
      forcePathStyle: Boolean(configuration.endpoint),
      credentials: {
        accessKeyId: configuration.accessKeyId,
        secretAccessKey: configuration.secretAccessKey,
      },
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
    });
  }
  return { client, bucket: configuration.bucket };
}

function fileExtension(fileName: string): string {
  const leafName = fileName.replace(/\\/g, "/").split("/").pop() ?? "";
  return /\.[^.]+$/.exec(leafName)?.[0].toLowerCase() ?? "";
}

export function sanitizeFileName(fileName: string): string {
  const leafName = fileName.replace(/\\/g, "/").split("/").pop()?.trim() ?? "";
  const extension = fileExtension(leafName);
  const stem = extension ? leafName.slice(0, -extension.length) : leafName;
  const safeStem = stem
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, Math.max(1, 120 - extension.length));
  return `${safeStem || "berkas"}${extension}`;
}

export function createAttachmentObjectKey(
  tenantId: string,
  assignmentId: string,
  studentId: string,
  fileName: string,
  id = randomUUID(),
): string {
  if (!z.string().uuid().safeParse(tenantId).success ||
      !z.string().uuid().safeParse(assignmentId).success ||
      !z.string().uuid().safeParse(studentId).success ||
      !z.string().uuid().safeParse(id).success) {
    throw new HttpError(400, "Identitas tenant, tugas, siswa, atau berkas tidak valid.");
  }
  return `${tenantId}/${assignmentId}/${studentId}/${id}-${sanitizeFileName(fileName)}`;
}

export function objectKeyFileName(objectKey: string): string | null {
  const filename = objectKey.split("/").at(-1);
  if (!filename) return null;
  const match = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}-(.+)$/i.exec(filename);
  return match?.[1] ?? null;
}

function objectKeyParts(objectKey: string) {
  const parts = objectKey.split("/");
  if (parts.length !== 3 && parts.length !== 4) return null;
  const [tenantId, assignmentId] = parts;
  const studentId = parts.length === 4 ? parts[2] : null;
  if (
    !z.string().uuid().safeParse(tenantId).success ||
    !z.string().uuid().safeParse(assignmentId).success ||
    (studentId !== null && !z.string().uuid().safeParse(studentId).success) ||
    objectKeyFileName(objectKey) === null
  ) {
    return null;
  }
  return { tenantId, assignmentId, studentId };
}

export function isAttachmentObjectKeyFor(
  objectKey: string,
  tenantId: string,
  assignmentId: string,
): boolean {
  const parts = objectKeyParts(objectKey);
  return parts?.tenantId === tenantId && parts.assignmentId === assignmentId;
}

export function isAttachmentObjectKeyForStudent(
  objectKey: string,
  tenantId: string,
  assignmentId: string,
  studentId: string,
): boolean {
  const parts = objectKeyParts(objectKey);
  return parts?.tenantId === tenantId &&
    parts.assignmentId === assignmentId &&
    parts.studentId === studentId;
}

export function validateAttachmentMetadata(metadata: unknown): AttachmentMetadata {
  const result = attachmentMetadataSchema.safeParse(metadata);
  if (!result.success) {
    throw new HttpError(400, result.error.issues[0]?.message ?? metadataMessage);
  }
  return result.data;
}

export async function createUploadUrl(
  objectKey: string,
  metadata: AttachmentMetadata,
) {
  const { client: s3Client, bucket } = s3();
  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: objectKey,
    ContentType: metadata.contentType,
  });
  return {
    uploadUrl: await getSignedUrl(s3Client, command, {
      expiresIn: PRESIGNED_URL_SECONDS,
      signableHeaders: new Set(["content-type"]),
    }),
    headers: { "Content-Type": metadata.contentType },
  };
}

export async function createDownloadUrl(objectKey: string, fileName: string) {
  const { client: s3Client, bucket } = s3();
  const command = new GetObjectCommand({
    Bucket: bucket,
    Key: objectKey,
    ResponseContentDisposition: `attachment; filename="${sanitizeFileName(fileName)}"`,
  });
  return getSignedUrl(s3Client, command, { expiresIn: PRESIGNED_URL_SECONDS });
}

async function attachmentHead(objectKey: string) {
  const { client: s3Client, bucket } = s3();
  let head;
  try {
    head = await s3Client.send(new HeadObjectCommand({ Bucket: bucket, Key: objectKey }));
  } catch (error) {
    if (error instanceof Error && (
      error.name === "NotFound" ||
      error.name === "NoSuchKey" ||
      ("$metadata" in error && typeof error.$metadata === "object" &&
        error.$metadata !== null && "httpStatusCode" in error.$metadata &&
        error.$metadata.httpStatusCode === 404)
    )) {
      throw new HttpError(400, "Berkas belum berhasil diunggah atau sudah tidak tersedia.");
    }
    throw error;
  }
  return head;
}

export async function verifyUploadedAttachment(
  objectKey: string,
  owner?: AttachmentOwner,
) {
  const head = await attachmentHead(objectKey);
  const parts = objectKeyParts(objectKey);
  if (!parts || (owner && (
    parts.tenantId !== owner.tenantId ||
    parts.assignmentId !== owner.assignmentId ||
    (parts.studentId !== null && parts.studentId !== owner.studentId)
  ))) {
    throw new HttpError(404, "Lampiran tidak ditemukan.");
  }

  validateAttachmentMetadata({
    fileName: objectKeyFileName(objectKey) ?? "",
    contentType: head.ContentType ?? "",
    size: head.ContentLength ?? 0,
  });
}

export async function deleteStagedAttachment(objectKey: string, owner: AttachmentOwner) {
  await verifyUploadedAttachment(objectKey, owner);
  const { client: s3Client, bucket } = s3();
  await s3Client.send(new DeleteObjectCommand({ Bucket: bucket, Key: objectKey }));
}
