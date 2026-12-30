import { and, eq, gte, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { withTenant } from "@/db/tenant";
import { creativeChallenges, creativeSubmissions } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { bad, handle, notFound, ok } from "@/lib/http";

const submissionSchema = z.object({
  challengeId: z.string().uuid(),
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(2_000).default(""),
  artifactUrl: z.string().url().refine((value) => value.startsWith("https://")).optional(),
});

export async function GET() {
  return handle(async () => {
    const session = await requireRole("siswa");
    const challenges = await withTenant(session.tenantId, async (tx) =>
      tx.select({
        id: creativeChallenges.id,
        title: creativeChallenges.title,
        prompt: creativeChallenges.prompt,
        dueAt: creativeChallenges.dueAt,
        cultureEntryId: creativeChallenges.cultureEntryId,
      }).from(creativeChallenges).where(and(
        eq(creativeChallenges.tenantId, session.tenantId),
        eq(creativeChallenges.status, "published"),
        or(isNull(creativeChallenges.dueAt), gte(creativeChallenges.dueAt, new Date())),
      )).limit(100),
    );
    return ok({ challenges });
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const session = await requireRole("siswa");
    const parsed = submissionSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) bad("Pengumpulan karya budaya tidak valid.");
    const submission = await withTenant(session.tenantId, async (tx) => {
      const [challenge] = await tx.select({ id: creativeChallenges.id })
        .from(creativeChallenges).where(and(
          eq(creativeChallenges.id, parsed.data.challengeId),
          eq(creativeChallenges.tenantId, session.tenantId),
          eq(creativeChallenges.status, "published"),
          or(isNull(creativeChallenges.dueAt), gte(creativeChallenges.dueAt, new Date())),
        )).limit(1);
      if (!challenge) notFound("Tantangan tidak ditemukan atau sudah ditutup.");
      const [saved] = await tx.insert(creativeSubmissions).values({
        tenantId: session.tenantId,
        challengeId: challenge.id,
        studentId: session.id,
        title: parsed.data.title,
        description: parsed.data.description,
        artifactUrl: parsed.data.artifactUrl ?? null,
      }).returning();
      return saved;
    });
    return ok({ submission }, 201);
  });
}
