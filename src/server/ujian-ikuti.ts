import { cocok, tanpaKunci } from "@/lib/isian";
import { lewatWaktu } from "@/lib/aturan";
import { and, eq, inArray } from "drizzle-orm";
import { classes, enrollments, examAttempts, examEvents, exams, mistakeLogs, practiceLogs, questions } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { withTenant } from "@/db/tenant";
import { bad, handle, notFound, num, ok, str } from "@/lib/http";

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * GET  /api/ujian/ikuti?percobaan=  -> status percobaan (waktu server, jawaban tersimpan)
 * POST { aksi: "mulai" | "simpan" | "selesai" | "acara" }
 */
export async function GET(request: Request) {
  return handle(async () => {
    const session = await requireRole("siswa");
    const attemptId = new URL(request.url).searchParams.get("percobaan") ?? "";
    if (!attemptId) bad("ID percobaan wajib ada.");
    return withTenant(session.tenantId, async (tx) => {
      const rows = await tx.select().from(examAttempts).where(eq(examAttempts.id, attemptId)).limit(1);
      const attempt = rows[0];
      if (!attempt || attempt.studentId !== session.id) notFound("Percobaan tidak ditemukan.");
      const examRows = await tx.select().from(exams).where(eq(exams.id, attempt.examId)).limit(1);
      const exam = examRows[0];
      if (!exam) notFound("Ujian tidak ditemukan.");
      if (attempt.status === "berlangsung" && lewatWaktu(attempt.expiresAt)) {
        // deadline dihitung server: tandai selesai walau siswa tidak mengirim
        const graded = await gradeAttempt(tx, attempt);
        const [akhir] = await tx.select().from(examAttempts).where(eq(examAttempts.id, attempt.id)).limit(1);
        return ok({
          ...graded,
          percobaan: { id: attempt.id, status: "selesai", answers: {}, score: akhir.score, total: akhir.total },
          soal: [],
          sisaDetik: 0,
          waktuHabisOtomatis: true,
          serverNow: new Date().toISOString(),
        });
      }
      // Soal untuk perangkat siswa: hanya kolom teks soal + opsi sesuai urutan acak. Kunci jawaban TIDAK ditarik.
      const bank = attempt.order.length === 0
        ? []
        : await tx
            .select({
              id: questions.id,
              stem: questions.stem,
              options: questions.options,
            })
            .from(questions)
            .where(inArray(questions.id, attempt.order));
      const soalSiswa = attempt.order.map((qid) => {
        const q = bank.find((b) => b.id === qid);
        if (!q) return { id: qid, stem: "Soal tidak tersedia", options: [] as string[] };
        const urutan = attempt.optionOrder[qid] ?? q.options.map((_, i) => i);
        return tanpaKunci({ id: q.id, stem: q.stem, options: urutan.map((i) => q.options[i]) });
      });
      return ok({
        percobaan: {
          id: attempt.id,
          status: attempt.status,
          answers: Object.fromEntries(Object.entries(attempt.answers).map(([q, i]) => [q, typeof i === "string" ? i : (attempt.optionOrder[q] ?? []).indexOf(i)])),
          score: attempt.score,
          total: attempt.total,
          submittedAt: attempt.submittedAt,
        },
        ujian: { id: exam.id, title: exam.title, durationMinutes: exam.durationMinutes },
        soal: soalSiswa,
        order: attempt.order,
        optionOrder: attempt.optionOrder,
        sisaDetik: Math.max(0, Math.floor((new Date(attempt.expiresAt).getTime() - Date.now()) / 1000)),
        serverNow: new Date().toISOString(),
      });
    });
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const session = await requireRole("siswa");
    const body = (await request.json()) as Record<string, unknown>;
    const aksi = str(body.aksi, "mulai");

    return withTenant(session.tenantId, async (tx) => {
      if (aksi === "mulai") {
        const examId = str(body.examId);
        if (!examId) bad("ID ujian wajib ada.");
        const exam = (await tx.select().from(exams).where(eq(exams.id, examId)).limit(1))[0];
        if (!exam) notFound("Ujian tidak ditemukan.");
        if (!exam.published) bad("Ujian belum diterbitkan guru.");
        const member = await tx
          .select()
          .from(enrollments)
          .innerJoin(classes, eq(classes.id, enrollments.classId))
          .where(and(eq(enrollments.classId, exam.classId), eq(enrollments.studentId, session.id)))
          .limit(1);
        if (!member.length) bad("Anda bukan anggota kelas ujian ini.");

        const existing = (await tx.select().from(examAttempts).where(eq(examAttempts.examId, examId))).find(
          (a) => a.studentId === session.id,
        );
        if (existing && existing.status === "selesai") {
          return ok({ sudahSelesai: true, percobaan: { id: existing.id, score: existing.score, total: existing.total } });
        }
        if (existing) {
          return ok({
            percobaan: { id: existing.id, status: existing.status },
            sisaDetik: Math.max(0, Math.floor((new Date(existing.expiresAt).getTime() - Date.now()) / 1000)),
          });
        }

        // acak urutan soal dan opsi; kunci jawaban TIDAK dikirim ke perangkat siswa
        const bank = exam.questionIds.length === 0
          ? []
          : await tx
              .select({
                id: questions.id,
                options: questions.options,
              })
              .from(questions)
              .where(inArray(questions.id, exam.questionIds));
        const order = exam.shuffleQuestions
          ? shuffle(exam.questionIds).filter((qid) => bank.some((b) => b.id === qid))
          : exam.questionIds.filter((qid) => bank.some((b) => b.id === qid));
        const optionOrder = Object.fromEntries(
          bank.map((b) => [b.id, exam.shuffleOptions ? shuffle(b.options.map((_, i) => i)) : b.options.map((_, i) => i)]),
        );
        const expiresAt = new Date(Date.now() + exam.durationMinutes * 60 * 1000);
        const created = await tx
          .insert(examAttempts)
          .values({
            tenantId: session.tenantId,
            examId,
            studentId: session.id,
            order,
            optionOrder,
            answers: {},
            expiresAt,
            status: "berlangsung",
          })
          .returning();
        return ok(
          {
            percobaan: { id: created[0].id, status: created[0].status },
            sisaDetik: exam.durationMinutes * 60,
            order,
            optionOrder,
            catatanPencatatan:
              "Selama ujian, Cendekarya mencatat waktu kamu pindah tab atau keluar layar penuh beserta waktunya. Catatan ini adalah bahan tinjauan guru, bukan vonis. Kamu bisa menambahkan penjelasan setelah ujian. Tidak ada kamera, mikrofon, atau rekaman layar.",
          },
          201,
        );
      }

      const attemptId = str(body.attemptId);
      if (!attemptId) bad("ID percobaan wajib ada.");
      const attempt = (await tx.select().from(examAttempts).where(eq(examAttempts.id, attemptId)).limit(1))[0];
      if (!attempt || attempt.studentId !== session.id) notFound("Percobaan tidak ditemukan.");

      if (aksi === "acara") {
        const type = str(body.type, "pindah_tab");
        if (!["pindah_tab", "keluar_fullscreen", "kembali_fullscreen"].includes(type)) {
          bad("Jenis catatan tidak dikenal.");
        }
        const rows = await tx
          .insert(examEvents)
          .values({
            tenantId: session.tenantId,
            examId: attempt.examId,
            attemptId: attempt.id,
            studentId: session.id,
            type,
            detail: str(body.detail, "").slice(0, 200),
          })
          .returning();
        return ok({ tercatat: true, id: rows[0].id, occurredAt: rows[0].occurredAt }, 201);
      }

      const expired = lewatWaktu(attempt.expiresAt);
      if (aksi === "simpan") {
        if (attempt.status === "selesai") bad("Ujian sudah dikirim.");
        if (expired) {
          const graded = await gradeAttempt(tx, attempt);
          return ok({ ...graded, waktuHabis: true });
        }
        const qid = str(body.questionId);
        const displayed = num(body.displayedIndex, -1);
        if (!qid) bad("ID soal wajib ada.");
        const mapping = attempt.optionOrder[qid] ?? [];
        const originalIndex = displayed >= 0 && displayed < mapping.length ? mapping[displayed] : -1;
        const answers = { ...attempt.answers };
        const teks = str(body.jawaban).trim().slice(0, 300);
        const nilai = mapping.length === 1 ? teks || undefined : originalIndex < 0 ? undefined : originalIndex;
        if (!attempt.order.includes(qid)) notFound("Soal tidak ada di ujian ini.");
        if (nilai === undefined) delete answers[qid];
        else answers[qid] = nilai;
        await tx.update(examAttempts).set({ answers }).where(eq(examAttempts.id, attempt.id));
        return ok({ tersimpan: true, jumlahJawaban: Object.keys(answers).length, serverNow: new Date().toISOString() });
      }

      if (aksi === "selesai") {
        if (attempt.status === "selesai") return ok({ sudahSelesai: true, score: attempt.score, total: attempt.total });
        const graded = await gradeAttempt(tx, attempt);
        return ok(graded);
      }

      bad("Aksi tidak dikenal.");
    });
  });
}

type Tx = Parameters<Parameters<typeof withTenant>[1]>[0];

/** Penilaian dilakukan di server; kunci jawaban tidak pernah dikirim ke perangkat siswa. */
async function gradeAttempt(tx: Tx, attempt: typeof examAttempts.$inferSelect) {
  const expired = new Date(attempt.expiresAt).getTime() <= Date.now();
  const exam = (await tx.select().from(exams).where(eq(exams.id, attempt.examId)).limit(1))[0];
  const bank = attempt.order.length === 0
    ? []
    : await tx
        .select()
        .from(questions)
        .where(inArray(questions.id, attempt.order));
  let score = 0;
  const perSoal: { questionId: string; topik: string; benar: boolean }[] = [];
  for (const qid of attempt.order) {
    const q = bank.find((b) => b.id === qid);
    if (!q) continue;
    const chosen = attempt.answers[qid];
    const benar = q.options.length === 1
      ? typeof chosen === "string" && cocok(chosen, q.options[0])
      : chosen === q.correctIndex;
    if (benar) score += 1;
    perSoal.push({ questionId: q.id, topik: q.topic, benar });
    await tx
      .insert(practiceLogs)
      .values({
        tenantId: attempt.tenantId,
        studentId: attempt.studentId,
        questionId: q.id,
        subject: q.subject,
        jenjang: q.jenjang,
        topic: q.topic,
        selectedIndex: typeof chosen === "number" ? chosen : chosen === undefined ? -1 : benar ? 0 : 1,
        isCorrect: benar,
        source: "ujian",
        clientId: `ujian-${attempt.id}-${q.id}`,
        syncedAt: new Date(),
      })
      .onConflictDoNothing();
    if (!benar) {
      await tx
        .insert(mistakeLogs)
        .values({
          tenantId: attempt.tenantId,
          studentId: attempt.studentId,
          classId: exam?.classId ?? null,
          questionId: q.id,
          subjectId: q.subjectId,
          sourceRef: `exam:${attempt.id}:${q.id}`,
          subject: q.subject,
          topic: q.topic,
          selectedIndex: typeof chosen === "number" ? chosen : chosen === undefined ? -1 : 1,
          source: "ujian",
        })
        .onConflictDoNothing();
    } else {
      await tx
        .update(mistakeLogs)
        .set({ resolved: true, resolvedAt: new Date() })
        .where(and(
          eq(mistakeLogs.tenantId, attempt.tenantId),
          eq(mistakeLogs.studentId, attempt.studentId),
          eq(mistakeLogs.questionId, q.id),
          eq(mistakeLogs.resolved, false),
        ));
    }
  }
  await tx
    .update(examAttempts)
    .set({
      status: "selesai",
      submittedAt: new Date(),
      score,
      total: attempt.order.length,
      syncedOffline: attempt.syncedOffline || expired,
    })
    .where(eq(examAttempts.id, attempt.id));
  void exam;
  return {
    selesai: true,
    nilai: score,
    total: attempt.order.length,
    waktuHabis: expired,
    perSoal,
  };
}

