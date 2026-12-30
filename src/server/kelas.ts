import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { classes, enrollments, users } from "@/db/schema";
import { requireRole, requireUser } from "@/lib/auth";
import { withTenant } from "@/db/tenant";
import { bad, handle, notFound, ok, str } from "@/lib/http";

/** GET /api/kelas           -> daftar kelas sesuai peran
 *  GET /api/kelas?id=...    -> detail kelas + anggota
 */
export async function GET(request: Request) {
  return handle(async () => {
    const session = await requireUser();
    const id = new URL(request.url).searchParams.get("id");

    return withTenant(session.tenantId, async (tx) => {
      if (id) {
        const rows = await tx.select().from(classes).where(eq(classes.id, id)).limit(1);
        const cls = rows[0];
        if (!cls) notFound("Kelas tidak ditemukan.");
        if (session.role === "siswa") {
          const member = await tx
            .select()
            .from(enrollments)
            .where(and(eq(enrollments.classId, id), eq(enrollments.studentId, session.id)))
            .limit(1);
          if (!member.length) bad("Anda bukan anggota kelas ini.");
        } else if (session.role === "guru" && cls.teacherId !== session.id) {
          // guru lain di sekolah sama boleh melihat daftar, tapi tidak mengubah
        }
        const members = await tx
          .select({ id: users.id, name: users.name, email: users.email, jenjang: users.jenjang })
          .from(enrollments)
          .innerJoin(users, eq(users.id, enrollments.studentId))
          .where(eq(enrollments.classId, id))
          .orderBy(asc(users.name));
        return ok({ kelas: cls, anggota: members });
      }

      if (session.role === "siswa") {
        const rows = await tx
          .select({ kelas: classes, guru: users.name })
          .from(enrollments)
          .innerJoin(classes, eq(classes.id, enrollments.classId))
          .leftJoin(users, eq(users.id, classes.teacherId))
          .where(eq(enrollments.studentId, session.id))
          .orderBy(asc(classes.name));
        return ok({ daftar: rows });
      }
      if (session.role === "guru") {
        const rows = await tx
          .select({
            kelas: classes,
            jumlahSiswa: sql<number>`(select count(*)::int from enrollments e where e.class_id = ${classes.id})`,
          })
          .from(classes)
          .where(eq(classes.teacherId, session.id))
          .orderBy(asc(classes.name));
        return ok({ daftar: rows });
      }
      const rows = await tx
        .select({
          kelas: classes,
          guru: users.name,
          jumlahSiswa: sql<number>`(select count(*)::int from enrollments e where e.class_id = ${classes.id})`,
        })
        .from(classes)
        .leftJoin(users, eq(users.id, classes.teacherId))
        .orderBy(asc(classes.name));
      return ok({ daftar: rows });
    });
  });
}

/** POST: guru/admin membuat kelas */
export async function POST(request: Request) {
  return handle(async () => {
    const session = await requireRole("guru", "admin");
    const body = (await request.json()) as Record<string, unknown>;
    const name = str(body.name).trim();
    const subject = str(body.subject).trim();
    const jenjang = str(body.jenjang).trim();
    if (!name || !subject || !jenjang) bad("Nama kelas, mapel, dan jenjang wajib diisi.");

    return withTenant(session.tenantId, async (tx) => {
      let teacherId = session.id;
      if (session.role === "admin") {
        const requested = str(body.teacherId);
        if (!requested) bad("Admin harus memilih guru pengampu.");
        const g = await tx.select().from(users).where(eq(users.id, requested)).limit(1);
        if (!g[0] || g[0].role !== "guru") notFound("Guru pengampu tidak ditemukan di sekolah Anda.");
        teacherId = g[0].id;
      }
      const code = `KLS-${Math.random().toString(36).slice(2, 6).toUpperCase()}${Math.floor(Math.random() * 10)}`;
      const rows = await tx
        .insert(classes)
        .values({ tenantId: session.tenantId, name, subject, jenjang, code, teacherId })
        .returning();
      return ok({ kelas: rows[0] }, 201);
    });
  });
}

/** PATCH: ubah kelas (guru pengampu atau admin) */
export async function PATCH(request: Request) {
  return handle(async () => {
    const session = await requireRole("guru", "admin");
    const body = (await request.json()) as Record<string, unknown>;
    const id = str(body.id);
    if (!id) bad("ID kelas wajib ada.");

    return withTenant(session.tenantId, async (tx) => {
      const rows = await tx.select().from(classes).where(eq(classes.id, id)).limit(1);
      if (!rows[0]) notFound("Kelas tidak ditemukan.");
      if (session.role === "guru" && rows[0].teacherId !== session.id) {
        bad("Hanya guru pengampu yang dapat mengubah kelas ini.");
      }
      const patch: Record<string, unknown> = {};
      if (str(body.name)) patch.name = str(body.name).trim();
      if (str(body.subject)) patch.subject = str(body.subject).trim();
      if (str(body.jenjang)) patch.jenjang = str(body.jenjang).trim();
      if (str(body.teacherId)) {
        if (session.role !== "admin") bad("Hanya admin yang dapat mengganti guru pengampu.");
        patch.teacherId = str(body.teacherId);
      }
      if (!Object.keys(patch).length) bad("Tidak ada perubahan.");
      const updated = await tx.update(classes).set(patch).where(eq(classes.id, id)).returning();
      return ok({ kelas: updated[0] });
    });
  });
}

/** DELETE: hapus kelas + konfirmasi nama kelas */
export async function DELETE(request: Request) {
  return handle(async () => {
    const session = await requireRole("guru", "admin");
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const id = str(body.id);
    const confirm = str(body.konfirmasi).trim().toLowerCase();
    if (!id) bad("ID kelas wajib ada.");
    return withTenant(session.tenantId, async (tx) => {
      const rows = await tx.select().from(classes).where(eq(classes.id, id)).limit(1);
      const cls = rows[0];
      if (!cls) notFound("Kelas tidak ditemukan.");
      if (session.role === "guru" && cls.teacherId !== session.id) {
        bad("Hanya guru pengampu yang dapat menghapus kelas ini.");
      }
      if (confirm !== cls.name.toLowerCase()) {
        bad(`Konfirmasi gagal. Tuliskan nama kelas "${cls.name}" untuk menghapus.`, );
      }
      await tx.delete(classes).where(eq(classes.id, id));
      return ok({ hapus: true, nama: cls.name });
    });
  });
}

