import { and, eq } from "drizzle-orm";
import { classes, enrollments } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { withTenant } from "@/db/tenant";
import { bad, handle, notFound, ok, str } from "@/lib/http";

/** Siswa bergabung ke kelas dengan kode kelas. */
export async function POST(request: Request) {
  return handle(async () => {
    const session = await requireRole("siswa");
    const body = (await request.json()) as Record<string, unknown>;
    const kode = str(body.kode).trim().toUpperCase();
    if (!kode) bad("Kode kelas wajib diisi.");

    return withTenant(session.tenantId, async (tx) => {
      const rows = await tx.select().from(classes).where(eq(classes.code, kode)).limit(1);
      const cls = rows[0];
      if (!cls) notFound("Kode kelas tidak ditemukan di sekolah Anda.");
      const existing = await tx
        .select()
        .from(enrollments)
        .where(and(eq(enrollments.classId, cls.id), eq(enrollments.studentId, session.id)))
        .limit(1);
      if (existing.length) bad("Anda sudah tergabung di kelas ini.");
      await tx.insert(enrollments).values({
        tenantId: session.tenantId,
        classId: cls.id,
        studentId: session.id,
      });
      return ok({ gabung: true, kelas: { id: cls.id, name: cls.name, subject: cls.subject } }, 201);
    });
  });
}

