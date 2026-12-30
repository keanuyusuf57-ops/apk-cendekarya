import { and, eq } from "drizzle-orm";
import { assignments, classes, enrollments, submissions } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { bad, handle, notFound, ok } from "@/lib/http";
import { withTenant } from "@/db/tenant";
import {
  createAttachmentObjectKey,
  createDownloadUrl,
  createUploadUrl,
  deleteStagedAttachment,
  isAttachmentObjectKeyFor,
  isAttachmentObjectKeyForStudent,
  objectKeyFileName,
  PRESIGNED_URL_SECONDS,
  validateAttachmentMetadata,
  verifyUploadedAttachment,
} from "@/server/storage";
import { z } from "zod";

const uploadRequestSchema = z.object({
  assignmentId: z.string().uuid(),
  fileName: z.string(),
  contentType: z.string(),
  size: z.number(),
});

export async function POST(request: Request) {
  return handle(async () => {
    const session = await requireRole("siswa");
    const body = uploadRequestSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) bad("Data unggahan tidak valid.");
    const metadata = validateAttachmentMetadata(body.data);

    const task = await withTenant(session.tenantId, async (tx) => {
      const row = (await tx
        .select({
          id: assignments.id,
          classId: assignments.classId,
          dueAt: assignments.dueAt,
        })
        .from(assignments)
        .innerJoin(classes, eq(classes.id, assignments.classId))
        .where(and(
          eq(assignments.id, body.data.assignmentId),
          eq(assignments.tenantId, session.tenantId),
          eq(classes.tenantId, session.tenantId),
        ))
        .limit(1))[0];
      if (!row) notFound("Tugas tidak ditemukan.");
      const enrollment = await tx
        .select({ id: enrollments.id })
        .from(enrollments)
        .where(and(
          eq(enrollments.classId, row.classId),
          eq(enrollments.studentId, session.id),
          eq(enrollments.tenantId, session.tenantId),
        ))
        .limit(1);
      if (!enrollment.length) notFound("Tugas tidak ditemukan.");
      return row;
    });

    if (new Date(task.dueAt).getTime() < Date.now()) {
      bad("Tenggat sudah lewat, lampiran tidak bisa diunggah.");
    }

    const objectKey = createAttachmentObjectKey(
      session.tenantId,
      task.id,
      session.id,
      metadata.fileName,
    );
    const upload = await createUploadUrl(objectKey, metadata);
    return ok({ ...upload, objectKey, expiresIn: PRESIGNED_URL_SECONDS });
  });
}

export async function GET(request: Request) {
  return handle(async () => {
    const session = await requireRole("siswa", "guru", "tenant", "admin");
    const submissionId = new URL(request.url).searchParams.get("submissionId") ?? "";
    if (!z.string().uuid().safeParse(submissionId).success) bad("ID pengumpulan tidak valid.");

    const submission = await withTenant(session.tenantId, async (tx) =>
      (await tx
        .select({
          studentId: submissions.studentId,
          objectKey: submissions.fileName,
          assignmentId: assignments.id,
          teacherId: classes.teacherId,
        })
        .from(submissions)
        .innerJoin(assignments, eq(assignments.id, submissions.assignmentId))
        .innerJoin(classes, eq(classes.id, assignments.classId))
        .where(and(
          eq(submissions.id, submissionId),
          eq(submissions.tenantId, session.tenantId),
          eq(assignments.tenantId, session.tenantId),
          eq(classes.tenantId, session.tenantId),
        ))
        .limit(1))[0],
    );
    if (!submission?.objectKey || !objectKeyFileName(submission.objectKey)) {
      notFound("Lampiran tidak ditemukan.");
    }
    if (session.role === "siswa" && submission.studentId !== session.id) {
      notFound("Lampiran tidak ditemukan.");
    }
    if (session.role === "guru" && submission.teacherId !== session.id) {
      notFound("Lampiran tidak ditemukan.");
    }
    if (!isAttachmentObjectKeyFor(submission.objectKey, session.tenantId, submission.assignmentId)) {
      notFound("Lampiran tidak ditemukan.");
    }

    await verifyUploadedAttachment(submission.objectKey, {
      tenantId: session.tenantId,
      assignmentId: submission.assignmentId,
      studentId: submission.studentId,
    });
    const downloadUrl = await createDownloadUrl(
      submission.objectKey,
      objectKeyFileName(submission.objectKey) ?? "lampiran",
    );
    return Response.redirect(downloadUrl, 302);
  });
}

export async function DELETE(request: Request) {
  return handle(async () => {
    const session = await requireRole("siswa");
    const params = new URL(request.url).searchParams;
    const assignmentId = params.get("assignmentId") ?? "";
    const objectKey = params.get("objectKey") ?? "";
    if (!z.string().uuid().safeParse(assignmentId).success) bad("ID tugas tidak valid.");
    if (!isAttachmentObjectKeyForStudent(objectKey, session.tenantId, assignmentId, session.id)) {
      notFound("Lampiran tidak ditemukan.");
    }

    const exists = await withTenant(session.tenantId, async (tx) => {
      const task = await tx
        .select({ id: assignments.id })
        .from(assignments)
        .where(and(
          eq(assignments.id, assignmentId),
          eq(assignments.tenantId, session.tenantId),
        ))
        .limit(1);
      if (!task.length) notFound("Lampiran tidak ditemukan.");
      const linked = await tx
        .select({ id: submissions.id })
        .from(submissions)
        .where(and(
          eq(submissions.tenantId, session.tenantId),
          eq(submissions.fileName, objectKey),
        ))
        .limit(1);
      return linked.length > 0;
    });
    if (exists) bad("Lampiran sudah terhubung ke pengumpulan tugas.");

    await deleteStagedAttachment(objectKey, {
      tenantId: session.tenantId,
      assignmentId,
      studentId: session.id,
    });
    return ok({ dihapus: true });
  });
}
