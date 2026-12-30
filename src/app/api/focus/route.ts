import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { withTenant } from "@/db/tenant";
import { dailyReflections, focusSessions } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { bad, handle, ok } from "@/lib/http";

const focusSchema = z.object({
  durationMinutes: z.number().int().min(1).max(180),
  reflection: z.string().trim().max(800).optional(),
});

export async function GET() {
  return handle(async () => {
    const session = await requireRole("siswa");
    return withTenant(session.tenantId, async (tx) => {
      const [sessions, reflection] = await Promise.all([
        tx.select({
          id: focusSessions.id,
          startedAt: focusSessions.startedAt,
          durationMinutes: focusSessions.durationMinutes,
          reflection: focusSessions.reflection,
        }).from(focusSessions)
          .where(and(
            eq(focusSessions.tenantId, session.tenantId),
            eq(focusSessions.studentId, session.id),
          ))
          .orderBy(desc(focusSessions.startedAt))
          .limit(30),
        tx.select({
          reflection: dailyReflections.reflection,
          createdAt: dailyReflections.createdAt,
        }).from(dailyReflections)
          .where(and(
            eq(dailyReflections.tenantId, session.tenantId),
            eq(dailyReflections.studentId, session.id),
            eq(dailyReflections.reflectionDate, new Date().toISOString().slice(0, 10)),
          ))
          .limit(1),
      ]);
      return ok({ sessions, reflection: reflection[0] ?? null });
    });
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const session = await requireRole("siswa");
    const parsed = focusSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) bad("Catatan sesi fokus tidak valid.");
    const reflectionDate = new Date().toISOString().slice(0, 10);
    const startedAt = new Date(Date.now() - parsed.data.durationMinutes * 60_000);

    return withTenant(session.tenantId, async (tx) => {
      const [saved] = await tx.insert(focusSessions).values({
        tenantId: session.tenantId,
        studentId: session.id,
        startedAt,
        durationMinutes: parsed.data.durationMinutes,
        reflection: parsed.data.reflection ?? null,
      }).returning();

      if (parsed.data.reflection) {
        await tx.insert(dailyReflections).values({
          tenantId: session.tenantId,
          studentId: session.id,
          reflectionDate,
          reflection: parsed.data.reflection,
        }).onConflictDoUpdate({
          target: [dailyReflections.tenantId, dailyReflections.studentId, dailyReflections.reflectionDate],
          set: { reflection: parsed.data.reflection, createdAt: new Date() },
        });
      }
      return ok({ session: saved }, 201);
    });
  });
}
