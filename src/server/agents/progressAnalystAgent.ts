import { z } from "zod";
import type { AgentPolicy } from "./contracts";
import type { AgentIdentity } from "./contracts";
import { and, desc, eq } from "drizzle-orm";
import { mistakeLogs } from "@/db/schema";
import { withTenant } from "@/db/tenant";
import { AgentUnavailableError } from "./errors";

export const progressAnalystInputSchema = z.object({
  studentId: z.string().uuid(),
  subject: z.string().trim().min(1).max(100).optional(),
});

export const progressAnalystOutputSchema = z.object({
  analysis: z.string().trim().min(1).max(2_000),
  repeatedTopics: z.array(z.object({
    subject: z.string(),
    topic: z.string(),
    count: z.number().int().nonnegative(),
  })).max(5),
});

export const progressAnalystAgent: AgentPolicy = {
  id: "progressAnalystAgent",
  dailyQuota: 6,
  allowedTools: ["read_mistake_logs"],
  systemPrompt:
    "Ringkas pola kesalahan belajar secara suportif dan sarankan topik untuk diulang. Jangan memberi label kemampuan tetap atau menyimpulkan kondisi kesehatan siswa.",
};

export async function analyzeStudentMistakes(
  identity: AgentIdentity,
  studentId: string,
  subject?: string,
): Promise<{ analysis: string; repeatedTopics: { subject: string; topic: string; count: number }[] }> {
  const input = progressAnalystInputSchema.parse({ studentId, subject });
  const entries = await withTenant(identity.tenantId, async (tx) =>
    tx
      .select({
        subject: mistakeLogs.subject,
        topic: mistakeLogs.topic,
        resolved: mistakeLogs.resolved,
        createdAt: mistakeLogs.createdAt,
      })
      .from(mistakeLogs)
      .where(and(
        eq(mistakeLogs.tenantId, identity.tenantId),
        eq(mistakeLogs.studentId, studentId),
        ...(input.subject ? [eq(mistakeLogs.subject, input.subject)] : []),
      ))
      .orderBy(desc(mistakeLogs.createdAt))
      .limit(200),
  );
  const totals = new Map<string, { subject: string; topic: string; count: number }>();
  for (const entry of entries) {
    if (entry.resolved) continue;
    const key = `${entry.subject}\u0000${entry.topic}`;
    const total = totals.get(key) ?? { subject: entry.subject, topic: entry.topic, count: 0 };
    total.count += 1;
    totals.set(key, total);
  }
  const repeatedTopics = [...totals.values()].sort((a, b) => b.count - a.count).slice(0, 5);
  if (!repeatedTopics.length) {
    return progressAnalystOutputSchema.parse({
      analysis: "Belum ada pola kesalahan yang belum terselesaikan untuk dianalisis.",
      repeatedTopics,
    });
  }

  try {
    const { runAgent } = await import("./orchestrator");
    const analysis = await runAgent(
      "progressAnalystAgent",
      identity,
      "Berikan maksimal tiga saran topik dan satu langkah latihan kecil. Jangan memberi label kemampuan siswa.",
      { context: repeatedTopics, tools: ["read_mistake_logs"], maxTokens: 500 },
    );
    return progressAnalystOutputSchema.parse({ analysis, repeatedTopics });
  } catch (error) {
    if (!(error instanceof AgentUnavailableError)) throw error;
    return progressAnalystOutputSchema.parse({
      analysis: `Ulangi topik ${repeatedTopics.slice(0, 3).map((topic) => `${topic.topic} (${topic.count} catatan)`).join(", ")}.`,
      repeatedTopics,
    });
  }
}
