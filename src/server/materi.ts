import { tanpaKunci } from "@/lib/isian";
import { periksaLampiran } from "@/lib/lampiran";
import type { DbLike } from "@/db/tenant";
import { soalUjian } from "@/lib/guard";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { materials, practiceLogs, enrollments, classes } from "@/db/schema";
import { requireRole, requireUser } from "@/lib/auth";
import { withTenant } from "@/db/tenant";
import { bad, handle, notFound, ok, str } from "@/lib/http";

/**
 * GET /api/materi?mapel=&jenjang=&kelasId=   -> daftar
 * GET /api/materi?id=...&buka=1              -> detail (pembahasan dikunci sampai siswa mencoba)
 * GET /api/materi?unduh=1                    -> paket offline (materi + latihan terkait)
 */
export async function GET(request: Request) {
  return handle(async () => {
    const session = await requireUser();
    const params = new URL(request.url).searchParams;
    const id = params.get("id");
    const unduh = params.get("unduh") === "1";
    const mapel = params.get("mapel") ?? "";
    const jenjang = session.role === "siswa" ? session.jenjang ?? "SD" : params.get("jenjang") ?? "";

    return withTenant(session.tenantId, async (tx) => {
      const berkas = params.get("lampiran");
      if (berkas) {
        const [m] = await tx.select().from(materials).where(eq(materials.id, berkas)).limit(1);
        if (!m?.lampiran || !(await bolehLihat(tx, session, m.classId))) notFound("Berkas tidak ditemukan.");
        return new Response(Buffer.from(m.lampiran.data, "base64"), {
          headers: {
            "content-type": "application/octet-stream",
            "content-disposition": `attachment; filename="${m.lampiran.nama}"`,
          },
        });
      }
      if (unduh) {
        // Paket offline: materi + soal latihan terkait (pembahasan boleh diunduh untuk LATIHAN, bukan ujian).
        const mats = await tx
          .select()
          .from(materials)
          .where(jenjang ? and(eq(materials.jenjang, jenjang)) : sql`true`)
          .orderBy(asc(materials.subject), asc(materials.title));
        const latihan = await tx.execute(sql`
          select q.id, q.subject, q.jenjang, q.topic, q.stem, q.options, q.hints
          from questions q
          where q.tenant_id = current_setting('app.tenant_id', true)::uuid
            ${jenjang ? sql`and q.jenjang = ${jenjang}` : sql``}
          order by q.subject, q.topic
          `);
        const terkunci = await soalUjian(tx);
        const siswa = session.role === "siswa";
        return ok({
          diunduhPada: new Date().toISOString(),
          materi: mats.map((m) => ringkas(siswa ? { ...m, solution: "" } : m)),
          latihan: (latihan as unknown as { rows: { id: string; options: string[] }[] }).rows.filter((q) => !terkunci.has(q.id)).slice(0, 40).map(tanpaKunci),
        });
      }

      if (id) {
        const rows = await tx.select().from(materials).where(eq(materials.id, id)).limit(1);
        const mat = rows[0];
        if (!mat || !(await bolehLihat(tx, session, mat.classId))) notFound("Materi tidak ditemukan.");
        let pembahasanTerkunci = false;
        if (session.role === "siswa") {
          const tried = await tx
            .select()
            .from(practiceLogs)
            .where(
              and(
                eq(practiceLogs.studentId, session.id),
                eq(practiceLogs.topic, mat.topic),
                eq(practiceLogs.subject, mat.subject),
                sql`${practiceLogs.selectedIndex} >= 0`,
              ),
            )
            .limit(1);
          pembahasanTerkunci = tried.length === 0;
        }
        return ok({
          materi: ringkas(pembahasanTerkunci ? { ...mat, solution: "" } : mat),
          pembahasan: pembahasanTerkunci ? null : mat.solution,
          pembahasanTerkunci,
        });
      }

      const kelasId = params.get("kelasId");
      if (session.role === "siswa") {
        const myClasses = await tx
          .select({ id: classes.id })
          .from(enrollments)
          .innerJoin(classes, eq(classes.id, enrollments.classId))
          .where(eq(enrollments.studentId, session.id));
        const ids = myClasses.map((c) => c.id);
        const rows = await tx
          .select()
          .from(materials)
          .where(
            and(
              jenjang ? eq(materials.jenjang, jenjang) : sql`true`,
              mapel ? eq(materials.subject, mapel) : sql`true`,
              ids.length ? sql`(class_id is null or class_id = any(${sql.raw(`array['${ids.join("','")}']::uuid[]`)}))` : sql`class_id is null`,
            ),
          )
          .orderBy(asc(materials.subject), asc(materials.title));
        return ok({ daftar: rows.map((m) => ringkas({ ...m, solution: "" })) });
      }

      const rows = await tx
        .select({ materi: materials, kelas: classes.name })
        .from(materials)
        .leftJoin(classes, eq(classes.id, materials.classId))
        .where(and(mapel ? eq(materials.subject, mapel) : sql`true`, jenjang ? eq(materials.jenjang, jenjang) : sql`true`))
        .orderBy(desc(materials.createdAt));
      return ok({ daftar: rows });
    });
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const session = await requireRole("guru", "admin");
    const body = (await request.json()) as Record<string, unknown>;
    const title = str(body.title).trim();
    const content = str(body.content).trim();
    const topic = str(body.topic).trim();
    if (!title || !content || !topic) bad("Judul, isi materi, dan topik wajib diisi.");
    const subject = str(body.subject).trim();
    const jenjang = str(body.jenjang).trim();
    if (!subject || !jenjang) bad("Mapel dan jenjang wajib dipilih.");
    const hints = Array.isArray(body.hints) ? (body.hints as string[]).filter(Boolean).slice(0, 5) : [];
    const lampiran = periksaLampiran(body.lampiran);
    if (typeof lampiran === "string") bad(lampiran);
    return withTenant(session.tenantId, async (tx) => {
      const rows = await tx
        .insert(materials)
        .values({
          tenantId: session.tenantId,
          classId: str(body.classId) || null,
          title,
          subject,
          jenjang,
          topic,
          content,
          hints,
          solution: str(body.solution),
          lampiran,
        })
        .returning();
      return ok({ materi: ringkas(rows[0]) }, 201);
    });
  });
}

export async function PATCH(request: Request) {
  return handle(async () => {
    const session = await requireRole("guru", "admin");
    const body = (await request.json()) as Record<string, unknown>;
    const id = str(body.id);
    if (!id) bad("ID materi wajib ada.");
    return withTenant(session.tenantId, async (tx) => {
      const patch: Record<string, unknown> = { updatedAt: new Date() };
      for (const key of ["title", "subject", "jenjang", "topic", "content", "solution", "classId"]) {
        if (typeof body[key] === "string") patch[key] = (body[key] as string).trim() || null;
      }
      if (Array.isArray(body.hints)) patch.hints = (body.hints as string[]).filter(Boolean).slice(0, 5);
      const rows = await tx.update(materials).set(patch).where(eq(materials.id, id)).returning();
      if (!rows[0]) notFound("Materi tidak ditemukan.");
      return ok({ materi: rows[0] });
    });
  });
}

export async function DELETE(request: Request) {
  return handle(async () => {
    const session = await requireRole("guru", "admin");
    const body = (await request.json()) as Record<string, unknown>;
    const id = str(body.id);
    if (!id) bad("ID materi wajib ada.");
    if (str(body.konfirmasi).toLowerCase() !== "hapus") {
      bad("Ketik HAPUS untuk mengonfirmasi penghapusan materi.");
    }
    return withTenant(session.tenantId, async (tx) => {
      const rows = await tx.delete(materials).where(eq(materials.id, id)).returning();
      if (!rows[0]) notFound("Materi tidak ditemukan.");
      return ok({ hapus: true });
    });
  });
}


/** Daftar dan detail hanya membawa nama berkas; isinya diambil saat diunduh. */
function ringkas<T extends { lampiran: { nama: string } | null }>(m: T) {
  return { ...m, lampiran: m.lampiran ? { nama: m.lampiran.nama } : null };
}

/** Materi milik satu kelas hanya untuk siswa anggota kelas itu. */
async function bolehLihat(tx: DbLike, user: { id: string; role: string }, classId: string | null) {
  if (user.role !== "siswa" || !classId) return true;
  const rows = await tx
    .select()
    .from(enrollments)
    .where(and(eq(enrollments.classId, classId), eq(enrollments.studentId, user.id)))
    .limit(1);
  return rows.length > 0;
}
