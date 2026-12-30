import { and, asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import {
  aiUsageDaily,
  materials,
  practiceLogs,
  questions,
  tutorMessages,
  tutorReports,
  tutorSessions,
} from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { withTenant } from "@/db/tenant";
import { bad, handle, notFound, ok } from "@/lib/http";
import { checkActiveExam, soalUjian } from "@/lib/guard";
import { menunjukkanUsaha as showsWork } from "@/lib/aturan";
import { providerInfo } from "@/lib/ai/adapter";
import {
  checkDailyQuota,
  retrieveMaterial,
  sanitizeInput,
  similarQuestion,
  tutorReply,
  type TutorStage,
} from "@/lib/ai/workers";
import { authorizeAgentTools, reserveAgentQuota } from "@/server/agents/orchestrator";
import { mentorInputSchema, mentorOutputSchema } from "@/server/agents/mentorAgent";

const tutorRequestSchema = z.object({
  aksi: z.enum(["kirim", "lapor"]).optional(),
  message: z.string().trim().max(2_000).optional(),
  reason: z.string().trim().max(200).optional(),
  sessionId: z.string().uuid().optional(),
  questionId: z.string().uuid().optional(),
  materialId: z.string().uuid().optional(),
  subject: z.string().trim().max(100).optional(),
});

const tutorFollowupSchema = z.object({
  aksi: z.enum(["pembahasan", "serupa"]),
  sessionId: z.string().uuid(),
});

/** POST /api/tutor  { sessionId?, questionId?, materialId?, message, aksi? } */
export async function POST(request: Request) {
  return handle(async () => {
    const session = await requireRole("siswa");
    const parsedRequest = tutorRequestSchema.safeParse(await request.json().catch(() => null));
    if (!parsedRequest.success) bad("Permintaan tutor tidak valid.");
    const body = parsedRequest.data;
    const aksi = body.aksi ?? "kirim";
    const message = body.message ?? "";
    if (aksi !== "lapor" && !mentorInputSchema.safeParse({
      question: message,
      ...(body.subject ? { subject: body.subject } : {}),
      ...(session.jenjang ? { jenjang: session.jenjang } : {}),
    }).success) {
      bad("Pertanyaan mentor tidak valid.");
    }

    const ujianAktif = await checkActiveExam(session.id, session.tenantId);
    if (ujianAktif) {
      return ok({
        diblokir: true,
        pesan:
          "Tutor nonaktif selama ujian berlangsung. Tutor tidak boleh membantu saat ujian (aturan Cendekarya).",
        mode: "demo",
      });
    }

    return withTenant(session.tenantId, async (tx) => {
      if (aksi === "lapor") {
        if (!message) bad("Tuliskan alasan lapor.");
        const rows = await tx
          .insert(tutorReports)
          .values({
            tenantId: session.tenantId,
            sessionId: body.sessionId ?? null,
            studentId: session.id,
            reason: body.reason ?? "Balasan AI keliru",
            detail: message.slice(0, 600),
          })
          .returning();
        return ok({ lapor: true, id: rows[0].id }, 201);
      }

      if (!message) bad("Tulis pertanyaan atau jawabanmu dulu.");

      const terkunciUjian = await soalUjian(tx);
      // sesi
      let sessionId = body.sessionId ?? "";
      let subject = "";
      let jenjang = session.jenjang ?? "SD";
      let questionId = body.questionId ?? null;
      let materialId = body.materialId ?? null;

      if (sessionId) {
        const rows = await tx.select().from(tutorSessions).where(eq(tutorSessions.id, sessionId)).limit(1);
        const s = rows[0];
        if (!s) notFound("Sesi tutor tidak ditemukan.");
        if (s.studentId !== session.id) notFound("Sesi tutor tidak ditemukan.");
        subject = s.subject;
        jenjang = s.jenjang;
        questionId = s.questionId;
        materialId = s.materialId;
      } else {
        let qSubject = body.subject ?? "";
        if (questionId) {
          const q = await tx.select().from(questions).where(eq(questions.id, questionId)).limit(1);
          if (!q[0]) notFound("Soal tidak ditemukan.");
          qSubject = q[0].subject;
          jenjang = q[0].jenjang;
        } else if (materialId) {
          const m = await tx.select().from(materials).where(eq(materials.id, materialId)).limit(1);
          if (!m[0]) notFound("Materi tidak ditemukan.");
          qSubject = m[0].subject;
          jenjang = m[0].jenjang;
        }
        subject = qSubject || "Umum";
        const created = await tx
          .insert(tutorSessions)
          .values({
            tenantId: session.tenantId,
            studentId: session.id,
            questionId,
            materialId,
            subject,
            jenjang,
          })
          .returning();
        sessionId = created[0].id;
      }

      if (questionId && terkunciUjian.has(questionId)) bad("Soal ini dipakai ujian, tutor tidak tersedia.");

      // A. PENYARING MASUK
      const filtered = sanitizeInput(message, session.name);
      if (filtered.blocked) {
        await tx.insert(tutorMessages).values([
          { tenantId: session.tenantId, sessionId, role: "siswa", content: message, mode: "bimbing" },
          { tenantId: session.tenantId, sessionId, role: "tutor", content: filtered.reason, mode: "bimbing", blocked: true },
        ]);
        return ok({ sessionId, balasan: filtered.reason, diblokirPenyaring: true, mode: "demo" });
      }

      // kuota 10 balasan per siswa per hari
      const day = new Date().toISOString().slice(0, 10);
      const usageRows = await tx
        .select()
        .from(aiUsageDaily)
        .where(and(eq(aiUsageDaily.studentId, session.id), eq(aiUsageDaily.day, day)))
        .limit(1);
      const used = usageRows[0]?.replies ?? 0;
      const quota = checkDailyQuota(used);
      if (!quota.allowed) {
        return ok({
          sessionId,
          balasan: `Kuota bantuan AI hari ini sudah habis (10 balasan per hari). Coba lagi besok, atau gunakan materi dan latihan offline.`,
          habisKuota: true,
          mode: "demo",
        });
      }

      // konteks soal / materi
      let stem = "";
      let options: string[] = [];
      let correctText = "";
      let solution = "";
      let hints: string[] = [];
      let topic = subject;
      if (questionId) {
        const q = (await tx.select().from(questions).where(eq(questions.id, questionId)).limit(1))[0];
        if (q) {
          stem = q.stem;
          options = q.options.length === 1 ? [] : q.options;
          correctText = q.options[q.correctIndex] ?? "";
          solution = q.solution;
          hints = q.hints;
          topic = q.topic;
        }
      } else if (materialId) {
        const m = (await tx.select().from(materials).where(eq(materials.id, materialId)).limit(1))[0];
        if (m) {
          stem = m.title;
          solution = m.solution;
          hints = m.hints;
          topic = m.topic;
        }
      }

      // B. PENCARI MATERI
      const konteks = await retrieveMaterial(session.tenantId, {
        subject,
        jenjang,
        keywords: questionId || materialId ? [topic] : [message],
      });

      // riwayat + tahap
      const history = await tx
        .select()
        .from(tutorMessages)
        .where(eq(tutorMessages.sessionId, sessionId))
        .orderBy(asc(tutorMessages.createdAt));
      const tutorCount = history.filter((h) => h.role === "tutor" && !h.blocked).length;
      const stage = Math.min(3, tutorCount) as TutorStage;
      const tried = history.some((h) => h.role === "siswa" && showsWork(h.content)) || showsWork(filtered.clean);

      const soalKetik = !questionId && !materialId;
      if (soalKetik) stem = history.find((h) => h.role === "siswa")?.content ?? filtered.clean;

      // C. TUTOR PEMBIMBING + E. PENJAGA JAWABAN
      authorizeAgentTools("mentorAgent", ["read_tenant_materials"]);
      await reserveAgentQuota("mentorAgent", { tenantId: session.tenantId, userId: session.id });
      const result = await tutorReply(
        {
          subject,
          jenjang,
          stem,
          soalKetik,
          options,
          correctText,
          solution,
          hints,
          stage,
          tried,
          materialTitle: konteks[0]?.title,
          materialSnippet: konteks[0]?.snippet,
          history: history.map((h) => ({ role: h.role as "siswa" | "tutor", content: h.content })),
        },
        filtered.clean,
      );
      result.reply = mentorOutputSchema.parse(result.reply);

      await tx.insert(tutorMessages).values([
        { tenantId: session.tenantId, sessionId, role: "siswa", content: message, mode: "bimbing" },
        {
          tenantId: session.tenantId,
          sessionId,
          role: "tutor",
          content: result.reply,
          mode: "bimbing",
          blocked: result.blocked,
        },
      ]);

      await tx
        .insert(aiUsageDaily)
        .values({ tenantId: session.tenantId, studentId: session.id, day, replies: 1 })
        .onConflictDoUpdate({
          target: [aiUsageDaily.studentId, aiUsageDaily.day],
          set: { replies: sql`${aiUsageDaily.replies} + 1` },
        });

      return ok({
        sessionId,
        balasan: result.reply,
        tahap: stage,
        sudahMenunjukkanUsaha: tried,
        terjagaJawaban: result.blocked,
        alasanPenjaga: result.blockReason,
        sisaKuota: quota.left - 1,
        konteksMateri: konteks.map((k) => k.title),
        mode: result.mode,
        labelMode: result.mode === "demo" ? "Mode Demo (tanpa API key)" : "Mode Model",
        penyedia: providerInfo(),
      });
    });
  });
}

/** GET /api/tutor?sessionId= -> riwayat sesi */
export async function GET(request: Request) {
  return handle(async () => {
    const session = await requireRole("siswa");
    const sessionId = new URL(request.url).searchParams.get("sessionId") ?? "";
    return withTenant(session.tenantId, async (tx) => {
      if (!sessionId) return ok({ pesan: [], mode: providerInfo().mode });
      const rows = await tx.select().from(tutorSessions).where(eq(tutorSessions.id, sessionId)).limit(1);
      if (!rows[0] || rows[0].studentId !== session.id) notFound("Sesi tutor tidak ditemukan.");
      const pesan = await tx
        .select()
        .from(tutorMessages)
        .where(eq(tutorMessages.sessionId, sessionId))
        .orderBy(asc(tutorMessages.createdAt));
      return ok({ pesan, sesi: rows[0], mode: providerInfo().mode });
    });
  });
}

/** PUT: pembahasan terbuka / soal serupa (hanya setelah siswa mencoba) */
export async function PUT(request: Request) {
  return handle(async () => {
    const session = await requireRole("siswa");
    const parsedRequest = tutorFollowupSchema.safeParse(await request.json().catch(() => null));
    if (!parsedRequest.success) bad("Permintaan lanjutan tutor tidak valid.");
    const { aksi, sessionId } = parsedRequest.data;

    const ujianAktif = await checkActiveExam(session.id, session.tenantId);
    if (ujianAktif) bad("Tutor nonaktif selama ujian berlangsung.");

    return withTenant(session.tenantId, async (tx) => {
      const rows = await tx.select().from(tutorSessions).where(eq(tutorSessions.id, sessionId)).limit(1);
      const sesi = rows[0];
      if (!sesi || sesi.studentId !== session.id) notFound("Sesi tutor tidak ditemukan.");

      if (sesi.questionId && (await soalUjian(tx)).has(sesi.questionId)) bad("Soal ini dipakai ujian.");

      // E. PENJAGA JAWABAN: pembahasan hanya terbuka setelah siswa mencoba soal/topik ini
      const attempts = !sesi.questionId ? [] : await tx
        .select()
        .from(practiceLogs)
        .where(and(eq(practiceLogs.studentId, session.id), eq(practiceLogs.questionId, sesi.questionId), sql`${practiceLogs.selectedIndex} >= 0`))
        .limit(1);
      const chatted = await tx
        .select()
        .from(tutorMessages)
        .where(and(eq(tutorMessages.sessionId, sessionId), eq(tutorMessages.role, "siswa")));
      const sudahCoba = attempts.length > 0 || chatted.some((c) => showsWork(c.content));
      if (!sudahCoba) {
        return ok({
          terkunci: true,
          pesan: "Pembahasan terbuka setelah kamu mencoba menjawab atau menuliskan usahamu dulu.",
        });
      }

      if (aksi === "serupa") {
        let stem = "Materi: " + sesi.subject;
        let solution = "";
        let topic = sesi.subject;
        if (sesi.questionId) {
          const q = (await tx.select().from(questions).where(eq(questions.id, sesi.questionId)).limit(1))[0];
          if (q) {
            stem = q.stem;
            solution = q.solution;
            topic = q.topic;
          }
        }
        const soal = await similarQuestion({
          subject: sesi.subject,
          jenjang: sesi.jenjang,
          topic: sesi.questionId ? topic : sesi.subject,
          stem,
          solution,
        });
        return ok({ soalSerupa: soal, labelMode: soal.mode === "demo" ? "Mode Demo" : "Mode Model" });
      }

      let pembahasan = "Pembahasan belum tersedia untuk topik ini.";
      if (sesi.questionId) {
        const q = (await tx.select().from(questions).where(eq(questions.id, sesi.questionId)).limit(1))[0];
        if (q) pembahasan = q.solution;
      } else if (sesi.materialId) {
        const m = (await tx.select().from(materials).where(eq(materials.id, sesi.materialId)).limit(1))[0];
        if (m) pembahasan = m.solution;
      }
      return ok({ pembahasan });
    });
  });
}

