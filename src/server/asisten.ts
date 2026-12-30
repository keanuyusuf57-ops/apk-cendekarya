import { and, desc, eq } from "drizzle-orm";
import { aiDrafts, questions } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { withTenant } from "@/db/tenant";
import { bad, handle, notFound, ok, str } from "@/lib/http";
import { providerInfo } from "@/lib/ai/adapter";
import { teacherDraft } from "@/lib/ai/workers";

/** G. ASISTEN GURU — hanya peran guru. Draf kunci & pembahasan, wajib disetujui guru. */
export async function GET() {
  return handle(async () => {
    const session = await requireRole("guru");
    return withTenant(session.tenantId, async (tx) => {
      const rows = await tx
        .select()
        .from(aiDrafts)
        .where(eq(aiDrafts.teacherId, session.id))
        .orderBy(desc(aiDrafts.createdAt))
        .limit(50);
      return ok({ daftar: rows, mode: providerInfo().mode });
    });
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const session = await requireRole("guru");
    const body = (await request.json()) as Record<string, unknown>;
    const questionId = str(body.questionId);
    if (!questionId) bad("Pilih soal terlebih dahulu.");
    return withTenant(session.tenantId, async (tx) => {
      const q = (await tx.select().from(questions).where(eq(questions.id, questionId)).limit(1))[0];
      if (!q) notFound("Soal tidak ditemukan di bank soal sekolah Anda.");
      const draft = await teacherDraft({
        subject: q.subject,
        jenjang: q.jenjang,
        stem: q.stem,
        options: q.options,
        correctText: q.options[q.correctIndex],
      });
      const rows = await tx
        .insert(aiDrafts)
        .values({
          tenantId: session.tenantId,
          teacherId: session.id,
          questionId: q.id,
          subject: q.subject,
          jenjang: q.jenjang,
          stem: q.stem,
          keyDraft: draft.keyDraft,
          solutionDraft: draft.solutionDraft,
          status: "draf",
        })
        .returning();
      return ok({ draf: rows[0], labelMode: draft.mode === "demo" ? "Mode Demo" : "Mode Model" }, 201);
    });
  });
}

/** PATCH: guru menyetujui / mengedit draf. */
export async function PATCH(request: Request) {
  return handle(async () => {
    const session = await requireRole("guru");
    const body = (await request.json()) as Record<string, unknown>;
    const id = str(body.id);
    if (!id) bad("ID draf wajib ada.");
    return withTenant(session.tenantId, async (tx) => {
      const patch: Record<string, unknown> = {};
      if (typeof body.keyDraft === "string") patch.keyDraft = body.keyDraft;
      if (typeof body.solutionDraft === "string") patch.solutionDraft = body.solutionDraft;
      if (body.setujui === true) {
        patch.status = "disetujui";
        patch.approvedAt = new Date();
      }
      if (!Object.keys(patch).length) bad("Tidak ada perubahan.");
      const rows = await tx
        .update(aiDrafts)
        .set(patch)
        .where(and(eq(aiDrafts.id, id), eq(aiDrafts.teacherId, session.id)))
        .returning();
      if (!rows[0]) notFound("Draf tidak ditemukan.");
      return ok({ draf: rows[0] });
    });
  });
}

