import { and, asc, desc, eq, ne, sql } from "drizzle-orm";
import { assignments, classes, enrollments, submissions, users } from "@/db/schema";
import { requireRole, requireUser } from "@/lib/auth";
import { withTenant } from "@/db/tenant";
import { bad, handle, notFound, num, ok, str } from "@/lib/http";
import {
  deleteStagedAttachment,
  isAttachmentObjectKeyFor,
  isAttachmentObjectKeyForStudent,
  objectKeyFileName,
  verifyUploadedAttachment,
} from "@/server/storage";

function withAttachmentInfo<T extends { fileName: string | null }>(submission: T) {
  const attachmentName = submission.fileName ? objectKeyFileName(submission.fileName) : null;
  return {
    ...submission,
    attachmentName,
    objectKey: attachmentName ? submission.fileName : null,
  };
}

/**
 * GET  /api/tugas                -> daftar tugas (siswa + status pengumpulan)
 * POST { aksi: "buat"|"kumpul"|"nilai" }
 * PATCH ubah tugas, DELETE hapus tugas
 */
export async function GET(request: Request) {
  return handle(async () => {
    const session = await requireUser();
    const params = new URL(request.url).searchParams;
    const id = params.get("id");

    return withTenant(session.tenantId, async (tx) => {
      if (id) {
        const rows = await tx.select().from(assignments).where(eq(assignments.id, id)).limit(1);
        const task = rows[0];
        if (!task) notFound("Tugas tidak ditemukan.");
        if (session.role === "siswa") {
          const mine = await tx
            .select()
            .from(submissions)
            .where(and(eq(submissions.assignmentId, id), eq(submissions.studentId, session.id)))
            .limit(1);
          return ok({ tugas: task, pengumpulan: mine[0] ? withAttachmentInfo(mine[0]) : null });
        }
        const semua = await tx
          .select({ pengumpulan: submissions, siswa: users.name, email: users.email })
          .from(submissions)
          .innerJoin(users, eq(users.id, submissions.studentId))
          .where(eq(submissions.assignmentId, id))
          .orderBy(asc(users.name));
        return ok({
          tugas: task,
          pengumpulan: semua.map((entry) => ({
            ...entry,
            pengumpulan: withAttachmentInfo(entry.pengumpulan),
          })),
        });
      }

      if (session.role === "siswa") {
        const ids = (
          await tx.select({ id: enrollments.classId }).from(enrollments).where(eq(enrollments.studentId, session.id))
        ).map((c) => c.id);
        if (!ids.length) return ok({ daftar: [] });
        const rows = await tx
          .select({ tugas: assignments, kelas: classes.name })
          .from(assignments)
          .innerJoin(classes, eq(classes.id, assignments.classId))
          .where(sql`class_id = any(${sql.raw(`array['${ids.join("','")}']::uuid[]`)})`)
          .orderBy(desc(assignments.createdAt));
        const mine = await tx.select().from(submissions).where(eq(submissions.studentId, session.id));
        return ok({
          daftar: rows.map((r) => {
            const submission = mine.find((item) => item.assignmentId === r.tugas.id);
            return { ...r, pengumpulan: submission ? withAttachmentInfo(submission) : null };
          }),
        });
      }

      const myClassIds =
        session.role === "guru"
          ? (await tx.select({ id: classes.id }).from(classes).where(eq(classes.teacherId, session.id))).map((c) => c.id)
          : [];
      const rows = await tx
        .select({
          tugas: assignments,
          kelas: classes.name,
          terkumpul: sql<number>`(select count(*)::int from submissions s where s.assignment_id = ${assignments.id})`,
        })
        .from(assignments)
        .innerJoin(classes, eq(classes.id, assignments.classId))
        .where(session.role === "guru" && myClassIds.length ? sql`class_id = any(${sql.raw(`array['${myClassIds.join("','")}']::uuid[]`)})` : sql`true`)
        .orderBy(desc(assignments.createdAt));
      return ok({ daftar: rows });
    });
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const session = await requireUser();
    const body = (await request.json()) as Record<string, unknown>;
    const aksi = str(body.aksi, "buat");

    if (aksi === "kumpul") {
      if (session.role !== "siswa") bad("Hanya siswa yang dapat mengumpulkan tugas.");
      const assignmentId = str(body.assignmentId);
      const content = str(body.content).trim();
      const objectKey = str(body.fileKey ?? body.fileName).trim();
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
            eq(assignments.id, assignmentId),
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
        bad("Tenggat sudah lewat, tugas tidak bisa dikirim atau diubah.");
      }

      if (objectKey) {
        if (!isAttachmentObjectKeyForStudent(objectKey, session.tenantId, task.id, session.id)) {
          bad("Lampiran tidak sesuai dengan tugas ini.");
        }
        await verifyUploadedAttachment(objectKey, {
          tenantId: session.tenantId,
          assignmentId: task.id,
          studentId: session.id,
        });
      }

      let replacedObjectKey: string | null = null;
      const saved = await withTenant(session.tenantId, async (tx) => {
        const existing = (
          await tx
            .select()
            .from(submissions)
            .where(and(
              eq(submissions.assignmentId, task.id),
              eq(submissions.studentId, session.id),
              eq(submissions.tenantId, session.tenantId),
            ))
            .limit(1)
        )[0];
        if (!content && !objectKey && !existing?.fileName) {
          bad("Tulis jawaban atau unggah berkas.");
        }
        if (existing) {
          replacedObjectKey = existing.fileName;
          const updated = await tx
            .update(submissions)
            .set({
              content,
              fileName: objectKey || existing.fileName,
              status: "terkirim",
              updatedAt: new Date(),
            })
            .where(and(
              eq(submissions.id, existing.id),
              eq(submissions.tenantId, session.tenantId),
            ))
            .returning();
          return { pengumpulan: updated[0], diubah: true };
        }
        const created = await tx
          .insert(submissions)
          .values({
            tenantId: session.tenantId,
            assignmentId: task.id,
            studentId: session.id,
            content,
            fileName: objectKey || null,
          })
          .returning();
        return { pengumpulan: created[0], diubah: false };
      });

      let warning: string | undefined;
      const previousKey = replacedObjectKey;
      if (
        previousKey &&
        objectKey &&
        previousKey !== objectKey &&
        isAttachmentObjectKeyFor(previousKey, session.tenantId, task.id)
      ) {
        try {
          const stillLinked = await withTenant(session.tenantId, async (tx) =>
            tx
              .select({ id: submissions.id })
              .from(submissions)
              .where(and(
                eq(submissions.tenantId, session.tenantId),
                eq(submissions.fileName, previousKey),
                ne(submissions.id, saved.pengumpulan.id),
              ))
              .limit(1),
          );
          if (stillLinked.length) {
            warning = "Lampiran lama masih dipakai pengumpulan lain dan tidak dihapus.";
          } else {
            await deleteStagedAttachment(previousKey, {
              tenantId: session.tenantId,
              assignmentId: task.id,
              studentId: session.id,
            });
          }
        } catch (error) {
          console.error(
            "[storage] lampiran lama gagal dihapus:",
            error instanceof Error ? error.message : "kesalahan tidak diketahui",
          );
          warning = "Pengumpulan tersimpan, tetapi lampiran sebelumnya belum berhasil dihapus.";
        }
      }
      return ok({ ...saved, ...(warning ? { warning } : {}) }, saved.diubah ? 200 : 201);
    }

    return withTenant(session.tenantId, async (tx) => {
      if (aksi === "nilai") {
        if (session.role !== "guru" && session.role !== "admin") bad("Hanya guru yang dapat menilai.");
        const submissionId = str(body.submissionId);
        const score = num(body.score, -1);
        if (!submissionId) bad("ID pengumpulan wajib ada.");
        if (score < 0 || score > 100) bad("Nilai harus 0 sampai 100.");
        const updated = await tx
          .update(submissions)
          .set({ score, feedback: str(body.feedback), status: "dinilai", updatedAt: new Date() })
          .where(eq(submissions.id, submissionId))
          .returning();
        if (!updated[0]) notFound("Pengumpulan tidak ditemukan.");
        return ok({ pengumpulan: updated[0] });
      }

      // buat tugas baru
      if (session.role === "siswa") bad("Hanya guru yang dapat membuat tugas.");
      const classId = str(body.classId);
      const title = str(body.title).trim();
      const dueAt = str(body.dueAt);
      if (!classId || !title || !dueAt) bad("Kelas, judul, dan tenggat wajib diisi.");
      const cls = (await tx.select().from(classes).where(eq(classes.id, classId)).limit(1))[0];
      if (!cls) notFound("Kelas tidak ditemukan.");
      if (session.role === "guru" && cls.teacherId !== session.id) bad("Kelas ini bukan kelas yang Anda ampu.");
      const created = await tx
        .insert(assignments)
        .values({ tenantId: session.tenantId, classId, title, description: str(body.description), dueAt: new Date(dueAt) })
        .returning();
      return ok({ tugas: created[0] }, 201);
    });
  });
}

export async function PATCH(request: Request) {
  return handle(async () => {
    const session = await requireRole("guru", "admin");
    const body = (await request.json()) as Record<string, unknown>;
    const id = str(body.id);
    if (!id) bad("ID tugas wajib ada.");
    return withTenant(session.tenantId, async (tx) => {
      const patch: Record<string, unknown> = {};
      if (str(body.title)) patch.title = str(body.title).trim();
      if (typeof body.description === "string") patch.description = body.description;
      if (str(body.dueAt)) patch.dueAt = new Date(str(body.dueAt));
      if (!Object.keys(patch).length) bad("Tidak ada perubahan.");
      const rows = await tx.update(assignments).set(patch).where(eq(assignments.id, id)).returning();
      if (!rows[0]) notFound("Tugas tidak ditemukan.");
      return ok({ tugas: rows[0] });
    });
  });
}

export async function DELETE(request: Request) {
  return handle(async () => {
    const session = await requireRole("guru", "admin");
    const body = (await request.json()) as Record<string, unknown>;
    const id = str(body.id);
    if (!id) bad("ID tugas wajib ada.");
    if (str(body.konfirmasi).toLowerCase() !== "hapus") bad("Ketik HAPUS untuk mengonfirmasi.");
    return withTenant(session.tenantId, async (tx) => {
      const rows = await tx.delete(assignments).where(eq(assignments.id, id)).returning();
      if (!rows[0]) notFound("Tugas tidak ditemukan.");
      return ok({ hapus: true });
    });
  });
}

