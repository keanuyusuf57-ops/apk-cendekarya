import { adalahIsian, cocok } from "@/lib/isian";
import { soalUjian } from "@/lib/guard";
import { lewatWaktu } from "@/lib/aturan";
import { eq, sql } from "drizzle-orm";
import { examAttempts, examEvents, practiceLogs } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { withTenant } from "@/db/tenant";
import { bad, handle, num, ok, str } from "@/lib/http";

/**
 * Sinkronisasi data offline: log latihan yang dikerjakan tanpa internet,
 * jawaban ujian yang tertahan di perangkat, dan catatan deteksi keluar layar.
 * Batas waktu ujian tetap dihitung server.
 */
export async function POST(request: Request) {
  return handle(async () => {
    const session = await requireRole("siswa");
    const body = (await request.json()) as Record<string, unknown>;
    const latihan = Array.isArray(body.latihan) ? (body.latihan as Record<string, unknown>[]) : [];
    const ujian = Array.isArray(body.ujian) ? (body.ujian as Record<string, unknown>[]) : [];
    const acara = Array.isArray(body.acara) ? (body.acara as Record<string, unknown>[]) : [];
    const hasil: Record<string, unknown> = { latihanTersimpan: 0, latihanDitolak: 0, ujianDisinkron: 0, acaraTersimpan: 0, ujianWaktuHabis: false };

    return withTenant(session.tenantId, async (tx) => {
      const terkunci = await soalUjian(tx);
      for (const item of latihan.slice(0, 200)) {
        const clientId = str(item.clientId);
        const questionId = str(item.questionId);
        if (!clientId || !questionId || terkunci.has(questionId)) {
          hasil.latihanDitolak = (hasil.latihanDitolak as number) + 1;
          continue;
        }
        const q = (await tx.execute(
          // soal hanya boleh milik tenant yang sama
          sql`select subject, jenjang, topic, correct_index, options from questions
            where id = ${questionId} and tenant_id = current_setting('app.tenant_id', true)::uuid limit 1`,
        )) as unknown as { rows: { subject: string; jenjang: string; topic: string; correct_index: number; options: string[] }[] };
        const q0 = q.rows[0];
        if (!q0) {
          hasil.latihanDitolak = (hasil.latihanDitolak as number) + 1;
          continue;
        }
        const selectedIndex = adalahIsian(q0.options)
          ? str(item.jawaban).trim() ? (cocok(str(item.jawaban), q0.options[0]) ? 0 : 1) : -1
          : num(item.selectedIndex, -1);
        if (selectedIndex < 0) {
          hasil.latihanDitolak = (hasil.latihanDitolak as number) + 1;
          continue;
        }
        const benar = selectedIndex === q0.correct_index;
        const inserted = await tx
          .insert(practiceLogs)
          .values({
            tenantId: session.tenantId,
            studentId: session.id,
            questionId,
            subject: q0.subject,
            jenjang: q0.jenjang,
            topic: q0.topic,
            selectedIndex,
            isCorrect: benar,
            source: "offline",
            clientId,
            syncedAt: new Date(),
          })
          .onConflictDoNothing()
          .returning();
        if (inserted.length) hasil.latihanTersimpan = (hasil.latihanTersimpan as number) + 1;
      }

      for (const item of ujian.slice(0, 5)) {
        const attemptId = str(item.attemptId);
        if (!attemptId) continue;
        const attempt = (await tx.select().from(examAttempts).where(eq(examAttempts.id, attemptId)).limit(1))[0];
        if (!attempt || attempt.studentId !== session.id) continue;
        if (attempt.status === "selesai") continue;
        if (lewatWaktu(attempt.expiresAt)) {
          hasil.ujianWaktuHabis = true;
          continue; // jawaban terlambat tidak disimpan
        }
        const jawaban = (item.jawaban ?? {}) as Record<string, unknown>;
        const mapped: Record<string, number | string> = { ...attempt.answers };
        for (const [qid, displayed] of Object.entries(jawaban)) {
          const mapping = attempt.optionOrder[qid] ?? [];
          const idx = num(displayed, -1);
          if (!attempt.order.includes(qid)) continue; // tolak soal di luar ujian ini
          if (mapping.length === 1) {
            if (typeof displayed === "string" && displayed.trim()) mapped[qid] = displayed.trim().slice(0, 300);
          } else if (idx >= 0 && idx < mapping.length) mapped[qid] = mapping[idx];
        }
        await tx.update(examAttempts).set({ answers: mapped, syncedOffline: true }).where(eq(examAttempts.id, attemptId));
        hasil.ujianDisinkron = (hasil.ujianDisinkron as number) + 1;
      }

      for (const item of acara.slice(0, 100)) {
        const attemptId = str(item.attemptId);
        const type = str(item.type);
        if (!attemptId || !["pindah_tab", "keluar_fullscreen", "kembali_fullscreen"].includes(type)) continue;
        const attempt = (await tx.select().from(examAttempts).where(eq(examAttempts.id, attemptId)).limit(1))[0];
        if (!attempt || attempt.studentId !== session.id) continue;
        const rawOccurredAt = item.occurredAt ? new Date(str(item.occurredAt)) : null;
        const occurredAt = rawOccurredAt && !Number.isNaN(rawOccurredAt.getTime()) ? rawOccurredAt : new Date();
        await tx.insert(examEvents).values({
          tenantId: session.tenantId,
          examId: attempt.examId,
          attemptId,
          studentId: session.id,
          type,
          detail: str(item.detail, "").slice(0, 200),
          occurredAt,
        });
        hasil.acaraTersimpan = (hasil.acaraTersimpan as number) + 1;
      }

      return ok(hasil);
    });
  });
}

