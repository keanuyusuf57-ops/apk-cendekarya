import { adalahIsian, cocok, tanpaKunci } from "@/lib/isian";
import { and, desc, eq, notInArray, sql } from "drizzle-orm";
import { mistakeLogs, practiceLogs, questions } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { withTenant } from "@/db/tenant";
import { bad, handle, notFound, num, ok, str } from "@/lib/http";
import { checkActiveExam, soalUjian } from "@/lib/guard";

/** GET /api/latihan?mapel= -> soal latihan untuk siswa (kunci jawaban TIDAK dikirim saat online) */
export async function GET(request: Request) {
  return handle(async () => {
    const session = await requireRole("siswa");
    const mapel = new URL(request.url).searchParams.get("mapel") ?? "";
    const jenjang = session.jenjang ?? "SD";
    return withTenant(session.tenantId, async (tx) => {
      const terkunci = [...(await soalUjian(tx))];
      if (new URL(request.url).searchParams.has("kesalahan")) {
        const log = await tx
          .select({ id: questions.id, stem: questions.stem, topik: questions.topic, pembahasan: questions.solution, benar: practiceLogs.isCorrect })
          .from(practiceLogs)
          .innerJoin(questions, eq(practiceLogs.questionId, questions.id))
          .where(and(eq(practiceLogs.studentId, session.id), sql`${practiceLogs.selectedIndex} >= 0`))
          .orderBy(desc(practiceLogs.createdAt))
          .limit(300);
        // Hanya percobaan terakhir tiap soal; yang sudah dibetulkan hilang dari daftar.
        const terakhir = new Map<string, (typeof log)[number]>();
        for (const l of log) if (!terakhir.has(l.id) && !terkunci.includes(l.id)) terakhir.set(l.id, l);
        return ok({ daftar: [...terakhir.values()].filter((l) => !l.benar) });
      }
      const rows = await tx
        .select({
          id: questions.id,
          subject: questions.subject,
          jenjang: questions.jenjang,
          topic: questions.topic,
          stem: questions.stem,
          options: questions.options,
          hints: questions.hints,
          reviewed: questions.reviewed,
        })
        .from(questions)
        .where(
          and(
            eq(questions.jenjang, jenjang),
            mapel ? eq(questions.subject, mapel) : sql`true`,
            terkunci.length ? notInArray(questions.id, terkunci) : sql`true`,
          ),
        )
        .limit(40);
      const history = await tx
        .select({
          questionId: practiceLogs.questionId,
          selectedIndex: practiceLogs.selectedIndex,
          isCorrect: practiceLogs.isCorrect,
        })
        .from(practiceLogs)
        .where(eq(practiceLogs.studentId, session.id))
        .limit(200);
      return ok({ daftar: rows.map(tanpaKunci), riwayat: history });
    });
  });
}

/** POST: kirim jawaban latihan -> dinilai DI SERVER, lalu pembahasan dibuka. */
export async function POST(request: Request) {
  return handle(async () => {
    const session = await requireRole("siswa");
    const blocked = await checkActiveExam(session.id, session.tenantId);
    if (blocked) bad("Tutor dan latihan nonaktif selama ujian berlangsung.");
    const body = (await request.json()) as Record<string, unknown>;
    const questionId = str(body.questionId);
    let selectedIndex = num(body.selectedIndex, -1);
    const teks = str(body.jawaban).trim();
    const clientId = str(body.clientId) || `on-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    if (!questionId || (selectedIndex < 0 && !teks)) bad("Pilih salah satu jawaban dulu.");

    return withTenant(session.tenantId, async (tx) => {
      if ((await soalUjian(tx)).has(questionId)) bad("Soal ini dipakai ujian, tidak tersedia untuk latihan.");
      const rows = await tx.select().from(questions).where(eq(questions.id, questionId)).limit(1);
      const q = rows[0];
      if (!q) notFound("Soal latihan tidak ditemukan.");
      if (adalahIsian(q.options)) {
        if (!teks) bad("Tulis jawabanmu dulu.");
        selectedIndex = cocok(teks, q.options[0]) ? 0 : 1;
      } else if (selectedIndex < 0 || selectedIndex >= q.options.length) bad("Pilih salah satu jawaban dulu.");
      const benar = selectedIndex === q.correctIndex;
      await tx
        .insert(practiceLogs)
        .values({
          tenantId: session.tenantId,
          studentId: session.id,
          questionId: q.id,
          subject: q.subject,
          jenjang: q.jenjang,
          topic: q.topic,
          selectedIndex,
          isCorrect: benar,
          source: "latihan",
          clientId,
          syncedAt: new Date(),
        })
        .onConflictDoNothing();
      if (!benar) {
        await tx
          .insert(mistakeLogs)
          .values({
            tenantId: session.tenantId,
            studentId: session.id,
            questionId: q.id,
            subjectId: q.subjectId,
            sourceRef: `practice:${clientId}`,
            subject: q.subject,
            topic: q.topic,
            selectedIndex,
            source: "latihan",
          })
          .onConflictDoNothing();
      } else {
        await tx
          .update(mistakeLogs)
          .set({ resolved: true, resolvedAt: new Date() })
          .where(and(
            eq(mistakeLogs.tenantId, session.tenantId),
            eq(mistakeLogs.studentId, session.id),
            eq(mistakeLogs.questionId, q.id),
            eq(mistakeLogs.resolved, false),
          ));
      }
      return ok({
        benar,
        pembahasan: q.solution,
        petunjuk: q.hints,
        jawabanBenar: q.options[q.correctIndex],
        topik: q.topic,
      });
    });
  });
}

