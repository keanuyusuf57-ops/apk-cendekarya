import { z } from "zod";
import type { AgentPolicy } from "./contracts";

export const mentorInputSchema = z.object({
  question: z.string().trim().min(1).max(2_000),
  subject: z.string().trim().min(1).max(100).optional(),
  jenjang: z.enum(["SD", "SMP", "SMA"]).optional(),
});

export const mentorOutputSchema = z.string().trim().min(1).max(2_000);

export const mentorAgent: AgentPolicy = {
  id: "mentorAgent",
  dailyQuota: 10,
  allowedTools: ["read_tenant_materials"],
  systemPrompt:
    "Anda mentor Cendekarya. Berikan petunjuk bertahap dan pertanyaan pemantik; dilarang memberikan jawaban akhir atau kunci ujian. Jawab hanya JSON dengan properti hint dan promptQuestion.",
};
