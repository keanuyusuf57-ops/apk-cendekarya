import { lewatWaktu } from "@/lib/aturan";
import type { DbLike } from "@/db/tenant";
import { eq } from "drizzle-orm";
import { examAttempts, exams } from "@/db/schema";
import { withTenant } from "@/db/tenant";

/** Tutor dan latihan mati selama ujian berlangsung (dicek di server). */
export async function checkActiveExam(studentId: string, tenantId: string): Promise<string | null> {
  return withTenant(tenantId, async (tx) => {
    const rows = await tx
      .select()
      .from(examAttempts)
      .where(eq(examAttempts.studentId, studentId));
    const active = rows.find(
      (a) => a.status === "berlangsung" && !lewatWaktu(a.expiresAt),
    );
    return active ? active.id : null;
  });
}

/** Semua soal yang dipakai ujian mana pun di sekolah ini (RLS membatasi tenant). */
export async function soalUjian(tx: DbLike): Promise<Set<string>> {
  const rows = await tx.select({ ids: exams.questionIds }).from(exams);
  return new Set(rows.flatMap((r) => r.ids));
}
