import { and, desc, eq, sql } from "drizzle-orm";
import { classes, enrollments, examAttempts, exams, mistakeLogs, practiceLogs, users } from "@/db/schema";
import { requireRole, requireUser } from "@/lib/auth";
import { withTenant } from "@/db/tenant";
import { bad, handle, notFound, ok, str } from "@/lib/http";

/**
 * GET /api/progres             -> progres siswa sendiri
 * GET /api/progres?siswaId=    -> progres satu siswa (guru/admin sekolah sama)
 * GET /api/progres?kelasId=    -> progres semua siswa kelas (guru/admin)
 */
export async function GET(request: Request) {
  return handle(async () => {
    const session = await requireUser();
    const params = new URL(request.url).searchParams;
    const siswaId = params.get("siswaId");
    const kelasId = params.get("kelasId");

    return withTenant(session.tenantId, async (tx) => {
      const build = async (studentId: string, studentName: string) => {
        const logs = await tx
          .select()
          .from(practiceLogs)
          .where(eq(practiceLogs.studentId, studentId))
          .orderBy(desc(practiceLogs.createdAt))
          .limit(400);
        const total = logs.length;
        const benar = logs.filter((l) => l.isCorrect).length;
        const byTopic = new Map<string, { topik: string; mapel: string; total: number; benar: number }>();
        for (const l of logs) {
          const key = `${l.subject}|${l.topic}`;
          const cur = byTopic.get(key) ?? { topik: l.topic, mapel: l.subject, total: 0, benar: 0 };
          cur.total += 1;
          if (l.isCorrect) cur.benar += 1;
          byTopic.set(key, cur);
        }
        const topik = Array.from(byTopic.values())
          .map((t) => ({ ...t, persen: Math.round((t.benar / t.total) * 100) }))
          .sort((a, b) => a.persen - b.persen);
        const attempts = await tx
          .select({ attempt: examAttempts, ujian: exams.title })
          .from(examAttempts)
          .innerJoin(exams, eq(exams.id, examAttempts.examId))
          .where(and(eq(examAttempts.studentId, studentId), eq(examAttempts.status, "selesai")))
          .orderBy(desc(examAttempts.submittedAt))
          .limit(20);
        const mistakes = await tx
          .select({
            subject: mistakeLogs.subject,
            topic: mistakeLogs.topic,
            resolved: mistakeLogs.resolved,
            createdAt: mistakeLogs.createdAt,
          })
          .from(mistakeLogs)
          .where(and(
            eq(mistakeLogs.tenantId, session.tenantId),
            eq(mistakeLogs.studentId, studentId),
          ))
          .orderBy(desc(mistakeLogs.createdAt))
          .limit(100);
        return {
          siswa: studentName,
          siswaId: studentId,
          totalLatihan: total,
          benar,
          persen: total ? Math.round((benar / total) * 100) : 0,
          topik: topik.slice(0, 8),
          topikLemah: topik.filter((t) => t.total >= 2 && t.persen < 60).slice(0, 5),
          mistakeLog: mistakes,
          ujian: attempts.map((a) => ({
            ujian: a.ujian,
            nilai: a.attempt.score,
            total: a.attempt.total,
            submittedAt: a.attempt.submittedAt,
          })),
        };
      };

      if (session.role === "siswa") {
        if (siswaId && siswaId !== session.id) notFound("Progres tidak ditemukan.");
        return ok(await build(session.id, session.name));
      }

      if (siswaId) {
        const u = (await tx.select().from(users).where(and(
          eq(users.id, siswaId),
          eq(users.role, "siswa"),
        )).limit(1))[0];
        if (!u) notFound("Siswa tidak ditemukan di sekolah Anda.");
        if (session.role === "guru") {
          const membership = await tx
            .select({ studentId: enrollments.studentId })
            .from(enrollments)
            .innerJoin(classes, eq(classes.id, enrollments.classId))
            .where(and(eq(enrollments.studentId, u.id), eq(classes.teacherId, session.id)))
            .limit(1);
          if (!membership.length) notFound("Siswa tidak ditemukan di kelas Anda.");
        }
        return ok(await build(u.id, u.name));
      }

      if (kelasId) {
        const cls = (await tx.select().from(classes).where(and(
          eq(classes.id, kelasId),
          session.role === "guru" ? eq(classes.teacherId, session.id) : sql`true`,
        )).limit(1))[0];
        if (!cls) notFound("Kelas tidak ditemukan.");
        const anggota = await tx.execute(sql`
          select u.id, u.name from enrollments e join users u on u.id = e.student_id
          where e.class_id = ${kelasId}
            and u.tenant_id = current_setting('app.tenant_id', true)::uuid
            and u.role = 'siswa'
          order by u.name
        `);
        const rows = (anggota as unknown as { rows: { id: string; name: string }[] }).rows;
        const hasil = [];
        for (const s of rows) hasil.push(await build(s.id, s.name));
        return ok({ daftar: hasil });
      }

      bad("Tentukan siswaId atau kelasId.");
    });
  });
}

