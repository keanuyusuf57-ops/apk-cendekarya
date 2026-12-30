import { and, desc, eq } from "drizzle-orm";
import { examAttempts, examEvents, exams, users } from "@/db/schema";
import { requireRole, requireUser } from "@/lib/auth";
import { withTenant } from "@/db/tenant";
import { bad, handle, notFound, ok, str } from "@/lib/http";

/**
 * Catatan deteksi keluar layar.
 * GET    ?ujianId= -> guru/admin melihat catatan beserta penjelasan siswa
 * GET    (siswa)   -> catatan milik sendiri + penjelasan yang sudah ditulis
 * PATCH  -> guru meninjau (reviewed + catatan guru) atau siswa menambahkan penjelasan
 */
export async function GET(request: Request) {
  return handle(async () => {
    const session = await requireUser();
    const examId = new URL(request.url).searchParams.get("ujianId");
    return withTenant(session.tenantId, async (tx) => {
      if (session.role === "siswa") {
        const rows = await tx
          .select({ acara: examEvents, ujian: exams.title })
          .from(examEvents)
          .innerJoin(exams, eq(exams.id, examEvents.examId))
          .where(eq(examEvents.studentId, session.id))
          .orderBy(desc(examEvents.occurredAt));
        return ok({ daftar: rows });
      }
      await requireRole("guru", "admin");
      if (!examId) bad("Tentukan ujian yang ingin ditinjau.");
      const rows = await tx
        .select({ acara: examEvents, siswa: users.name, nilai: examAttempts.score, total: examAttempts.total })
        .from(examEvents)
        .innerJoin(users, eq(users.id, examEvents.studentId))
        .innerJoin(examAttempts, eq(examAttempts.id, examEvents.attemptId))
        .where(eq(examEvents.examId, examId))
        .orderBy(desc(examEvents.occurredAt));
      return ok({ daftar: rows });
    });
  });
}

export async function PATCH(request: Request) {
  return handle(async () => {
    const session = await requireUser();
    const body = (await request.json()) as Record<string, unknown>;
    const id = str(body.id);
    if (!id) bad("ID catatan wajib ada.");
    return withTenant(session.tenantId, async (tx) => {
      if (session.role === "siswa") {
        const rows = await tx
          .update(examEvents)
          .set({ studentNote: str(body.penjelasan).slice(0, 500) })
          .where(and(eq(examEvents.id, id), eq(examEvents.studentId, session.id)))
          .returning();
        if (!rows[0]) notFound("Catatan tidak ditemukan.");
        return ok({ acara: rows[0] });
      }
      await requireRole("guru", "admin");
      const rows = await tx
        .update(examEvents)
        .set({ reviewed: body.tinjau === true, teacherNote: str(body.catatanGuru).slice(0, 500) })
        .where(eq(examEvents.id, id))
        .returning();
      if (!rows[0]) notFound("Catatan tidak ditemukan.");
      return ok({ acara: rows[0] });
    });
  });
}

