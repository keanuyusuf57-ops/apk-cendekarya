import { and, asc, desc, eq, sql } from "drizzle-orm";
import { classes, enrollments, examAttempts, exams, questions, users } from "@/db/schema";
import { requireRole, requireUser } from "@/lib/auth";
import { withTenant } from "@/db/tenant";
import { bad, handle, notFound, num, ok, str, bool } from "@/lib/http";

/** GET /api/ujian                 -> guru/admin: daftar ujian sekolah; siswa: ujian kelasnya */
export async function GET(request: Request) {
  return handle(async () => {
    const session = await requireUser();
    const id = new URL(request.url).searchParams.get("id");
    return withTenant(session.tenantId, async (tx) => {
      if (session.role === "siswa") {
        const myClasses = await tx
          .select({ id: enrollments.classId })
          .from(enrollments)
          .where(eq(enrollments.studentId, session.id));
        const ids = myClasses.map((c) => c.id);
        if (!ids.length) return ok({ daftar: [] });
        const rows = await tx
          .select({ ujian: exams, kelas: classes.name })
          .from(exams)
          .innerJoin(classes, eq(classes.id, exams.classId))
          .where(and(eq(exams.published, true), sql`class_id = any(${sql.raw(`array['${ids.join("','")}']::uuid[]`)})`))
          .orderBy(desc(exams.createdAt));
        const attempts = await tx.select().from(examAttempts).where(eq(examAttempts.studentId, session.id));
        return ok({
          daftar: rows.map((r) => {
            const at = attempts.find((a) => a.examId === r.ujian.id);
            return {
              ...r,
              percobaan: at
                ? { id: at.id, status: at.status, score: at.score, total: at.total, expiresAt: at.expiresAt, submittedAt: at.submittedAt }
                : null,
            };
          }),
        });
      }

      if (id) {
        const rows = await tx.select().from(exams).where(eq(exams.id, id)).limit(1);
        const exam = rows[0];
        if (!exam) notFound("Ujian tidak ditemukan.");
        const soal = await tx
          .select()
          .from(questions)
          .where(sql`id = any(${sql.raw(`array['${exam.questionIds.join("','")}']::uuid[]`)})`)
          .orderBy(asc(questions.createdAt));
        const attempts = await tx
          .select({ attempt: examAttempts, siswa: users.name })
          .from(examAttempts)
          .innerJoin(users, eq(users.id, examAttempts.studentId))
          .where(eq(examAttempts.examId, id))
          .orderBy(desc(examAttempts.startedAt));
        return ok({ ujian: exam, soal, percobaan: attempts });
      }

      const rows = await tx
        .select({ ujian: exams, kelas: classes.name, jumlahSoal: sql<number>`jsonb_array_length(${exams.questionIds})` })
        .from(exams)
        .innerJoin(classes, eq(classes.id, exams.classId))
        .orderBy(desc(exams.createdAt));
      return ok({ daftar: rows });
    });
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const session = await requireRole("guru", "admin");
    const body = (await request.json()) as Record<string, unknown>;
    const classId = str(body.classId);
    const title = str(body.title).trim();
    const ids = Array.isArray(body.questionIds) ? (body.questionIds as string[]) : [];
    if (!classId || !title) bad("Kelas dan judul ujian wajib diisi.");
    if (ids.length < 1) bad("Pilih minimal 1 soal untuk ujian.");

    return withTenant(session.tenantId, async (tx) => {
      const cls = (await tx.select().from(classes).where(eq(classes.id, classId)).limit(1))[0];
      if (!cls) notFound("Kelas tidak ditemukan di sekolah Anda.");
      if (session.role === "guru" && cls.teacherId !== session.id) bad("Kelas ini bukan kelas yang Anda ampu.");
      const bank = await tx
        .select({ id: questions.id, subject: questions.subject, jenjang: questions.jenjang })
        .from(questions)
        .where(sql`id = any(${sql.raw(`array['${ids.join("','")}']::uuid[]`)})`);
      if (bank.length !== ids.length) bad("Ada soal yang tidak ada di bank soal sekolah Anda.");
      const rows = await tx
        .insert(exams)
        .values({
          tenantId: session.tenantId,
          classId,
          title,
          subject: cls.subject,
          jenjang: cls.jenjang,
          durationMinutes: num(body.durationMinutes, 20),
          shuffleQuestions: bool(body.shuffleQuestions, true),
          shuffleOptions: bool(body.shuffleOptions, true),
          published: bool(body.published, false),
          questionIds: ids,
        })
        .returning();
      return ok({ ujian: rows[0] }, 201);
    });
  });
}

export async function PATCH(request: Request) {
  return handle(async () => {
    const session = await requireRole("guru", "admin");
    const body = (await request.json()) as Record<string, unknown>;
    const id = str(body.id);
    if (!id) bad("ID ujian wajib ada.");
    return withTenant(session.tenantId, async (tx) => {
      const patch: Record<string, unknown> = {};
      if (str(body.title)) patch.title = str(body.title).trim();
      if (typeof body.durationMinutes === "number") patch.durationMinutes = body.durationMinutes;
      if (typeof body.published === "boolean") patch.published = body.published;
      if (typeof body.shuffleQuestions === "boolean") patch.shuffleQuestions = body.shuffleQuestions;
      if (typeof body.shuffleOptions === "boolean") patch.shuffleOptions = body.shuffleOptions;
      if (Array.isArray(body.questionIds)) patch.questionIds = body.questionIds as string[];
      if (!Object.keys(patch).length) bad("Tidak ada perubahan.");
      const rows = await tx.update(exams).set(patch).where(eq(exams.id, id)).returning();
      if (!rows[0]) notFound("Ujian tidak ditemukan.");
      return ok({ ujian: rows[0] });
    });
  });
}

export async function DELETE(request: Request) {
  return handle(async () => {
    const session = await requireRole("guru", "admin");
    const body = (await request.json()) as Record<string, unknown>;
    const id = str(body.id);
    if (!id) bad("ID ujian wajib ada.");
    if (str(body.konfirmasi).toLowerCase() !== "hapus") bad("Ketik HAPUS untuk mengonfirmasi.");
    return withTenant(session.tenantId, async (tx) => {
      const rows = await tx.delete(exams).where(eq(exams.id, id)).returning();
      if (!rows[0]) notFound("Ujian tidak ditemukan.");
      return ok({ hapus: true });
    });
  });
}

