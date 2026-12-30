import { and, eq } from "drizzle-orm";
import { classes, enrollments } from "@/db/schema";
import { requireRole, HttpError } from "@/lib/auth";
import { checkActiveExam } from "@/lib/guard";
import { bad, handle, notFound, ok } from "@/lib/http";
import { withTenant } from "@/db/tenant";
import { analyzeStudentMistakes } from "@/server/agents/progressAnalystAgent";

export async function GET(request: Request) {
  return handle(async () => {
    const session = await requireRole("siswa", "guru");
    if (session.role === "siswa" && await checkActiveExam(session.id, session.tenantId)) {
      throw new HttpError(403, "Analisis progres tidak tersedia selama ujian berlangsung.");
    }

    const params = new URL(request.url).searchParams;
    const studentId = session.role === "siswa" ? session.id : params.get("studentId") ?? "";
    const subject = params.get("subject") ?? undefined;
    if (!studentId) bad("ID siswa wajib ada.");

    if (session.role === "guru") {
      const membership = await withTenant(session.tenantId, async (tx) =>
        tx
          .select({ studentId: enrollments.studentId })
          .from(enrollments)
          .innerJoin(classes, eq(classes.id, enrollments.classId))
          .where(and(eq(enrollments.studentId, studentId), eq(classes.teacherId, session.id)))
          .limit(1),
      );
      if (!membership.length) notFound("Siswa tidak ditemukan di kelas Anda.");
    }

    const result = await analyzeStudentMistakes(
      { tenantId: session.tenantId, userId: session.id },
      studentId,
      subject,
    );
    return ok(result);
  });
}
