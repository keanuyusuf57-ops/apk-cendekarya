import { and, desc, eq, sql } from "drizzle-orm";
import { importJobs, questions, users } from "@/db/schema";
import { requireRole, requireUser } from "@/lib/auth";
import { withTenant } from "@/db/tenant";
import { bad, handle, notFound, num, ok, str } from "@/lib/http";

/**
 * GET /api/soal                  -> bank soal tenant (guru/admin)
 * GET /api/soal?mapel=&jenjang=  -> bank soal guru untuk menyusun ujian
 * POST { aksi: "impor", items }  -> impor JSON (maks 100 soal, ditandai diperiksa)
 */
export async function GET(request: Request) {
  return handle(async () => {
    const session = await requireUser();
    const params = new URL(request.url).searchParams;
    const mapel = params.get("mapel") ?? "";
    const jenjang = params.get("jenjang") ?? "";
    if (session.role === "siswa") bad("Bank soal hanya untuk guru dan admin.");

    return withTenant(session.tenantId, async (tx) => {
      const rows = await tx
        .select({ soal: questions, pembuat: users.name })
        .from(questions)
        .leftJoin(users, eq(users.id, questions.createdBy))
        .where(
          and(mapel ? eq(questions.subject, mapel) : sql`true`, jenjang ? eq(questions.jenjang, jenjang) : sql`true`),
        )
        .orderBy(desc(questions.createdAt))
        .limit(300);
      return ok({ daftar: rows });
    });
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const session = await requireRole("guru", "admin");
    const body = (await request.json()) as Record<string, unknown>;

    return withTenant(session.tenantId, async (tx) => {
      if (str(body.aksi) === "impor") {
        const items = Array.isArray(body.items) ? (body.items as Record<string, unknown>[]) : [];
        if (!items.length) bad("Data impor kosong.");
        if (items.length > 100) bad("Maksimal 100 soal per impor.");
        const valid = items.filter(
          (it) =>
            str(it.stem).trim() &&
            Array.isArray(it.options) &&
            (it.options as string[]).length >= 2 &&
            typeof num(it.correctIndex, -1) === "number" &&
            num(it.correctIndex, -1) >= 0,
        );
        if (!valid.length) bad("Tidak ada soal yang memenuhi format.");
        await tx.insert(questions).values(
          valid.map((it) => ({
            tenantId: session.tenantId,
            subject: str(it.subject, "Matematika"),
            jenjang: str(it.jenjang, "SMP"),
            topic: str(it.topic, "Umum"),
            stem: str(it.stem),
            options: (it.options as string[]).slice(0, 5),
            correctIndex: num(it.correctIndex, 0),
            hints: Array.isArray(it.hints) ? (it.hints as string[]).slice(0, 5) : [],
            solution: str(it.solution),
            reviewed: str(it.reviewed) === "true" || it.reviewed === true,
            createdBy: session.id,
          })),
        );
        const job = await tx
          .insert(importJobs)
          .values({
            tenantId: session.tenantId,
            userId: session.id,
            inserted: valid.length,
            skipped: items.length - valid.length,
          })
          .returning();
        return ok({ inserted: valid.length, skipped: items.length - valid.length, pekerjaan: job[0] }, 201);
      }

      const stem = str(body.stem).trim();
      const options = Array.isArray(body.options) ? (body.options as string[]).filter((o) => o.trim()) : [];
      if (!stem || options.length < 1) bad("Soal perlu teks dan jawaban.");
      const correctIndex = num(body.correctIndex, 0);
      if (correctIndex < 0 || correctIndex >= options.length) bad("Indeks jawaban benar tidak sah.");
      const rows = await tx
        .insert(questions)
        .values({
          tenantId: session.tenantId,
          subject: str(body.subject, "Matematika"),
          jenjang: str(body.jenjang, "SMP"),
          topic: str(body.topic, "Umum"),
          stem,
          options,
          correctIndex,
          hints: Array.isArray(body.hints) ? (body.hints as string[]).filter(Boolean).slice(0, 5) : [],
          solution: str(body.solution),
          reviewed: body.reviewed === true,
          createdBy: session.id,
        })
        .returning();
      return ok({ soal: rows[0] }, 201);
    });
  });
}

export async function PATCH(request: Request) {
  return handle(async () => {
    const session = await requireRole("guru", "admin");
    const body = (await request.json()) as Record<string, unknown>;
    const id = str(body.id);
    if (!id) bad("ID soal wajib ada.");
    return withTenant(session.tenantId, async (tx) => {
      const patch: Record<string, unknown> = {};
      for (const key of ["subject", "jenjang", "topic", "stem", "solution"]) {
        if (typeof body[key] === "string") patch[key] = (body[key] as string).trim();
      }
      if (Array.isArray(body.options)) patch.options = (body.options as string[]).filter((o) => o.trim());
      if (typeof body.correctIndex === "number") patch.correctIndex = body.correctIndex;
      if (Array.isArray(body.hints)) patch.hints = (body.hints as string[]).filter(Boolean).slice(0, 5);
      if (typeof body.reviewed === "boolean") patch.reviewed = body.reviewed;
      if (!Object.keys(patch).length) bad("Tidak ada perubahan.");
      const rows = await tx.update(questions).set(patch).where(eq(questions.id, id)).returning();
      if (!rows[0]) notFound("Soal tidak ditemukan.");
      return ok({ soal: rows[0] });
    });
  });
}

export async function DELETE(request: Request) {
  return handle(async () => {
    const session = await requireRole("guru", "admin");
    const body = (await request.json()) as Record<string, unknown>;
    const id = str(body.id);
    if (!id) bad("ID soal wajib ada.");
    if (str(body.konfirmasi).toLowerCase() !== "hapus") bad("Ketik HAPUS untuk mengonfirmasi.");
    return withTenant(session.tenantId, async (tx) => {
      const rows = await tx.delete(questions).where(eq(questions.id, id)).returning();
      if (!rows[0]) notFound("Soal tidak ditemukan.");
      return ok({ hapus: true });
    });
  });
}

