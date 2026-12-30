import { z } from "zod";
import type { AgentPolicy } from "./contracts";

type DraftQuestion = { prompt: string; options?: string[]; answer: string; explanation: string };
type Reference = { summary: string };

export const moderatorInputSchema = z.object({
  text: z.string().trim().max(10_000),
  questions: z.array(z.object({
    prompt: z.string().max(1_000),
    options: z.array(z.string().max(240)).optional(),
    answer: z.string().max(1_000),
    explanation: z.string().max(2_000),
  })).max(20).default([]),
  sourceSummaries: z.array(z.string().max(1_200)).max(10).default([]),
});

export const moderatorOutputSchema = z.object({
  safe: z.boolean(),
  findings: z.array(z.enum([
    "possible_unsafe_content",
    "possible_answer_in_prompt",
    "possible_source_overlap",
    "possible_personal_data",
  ])).max(20),
});

export const moderatorAgent: AgentPolicy = {
  id: "moderatorAgent",
  dailyQuota: 30,
  allowedTools: [],
  systemPrompt:
    "Tinjau teks untuk konten tidak pantas, potensi plagiarisme, data pribadi, dan kebocoran kunci jawaban. Utamakan keselamatan anak. Jangan memutuskan publikasi; keluarkan JSON {safe,findings} untuk tinjauan manusia.",
};

export function reviewQuizDraft(
  questions: readonly DraftQuestion[],
  sources: readonly Reference[],
): string[] {
  const input = moderatorInputSchema.parse({
    text: "",
    questions,
    sourceSummaries: sources.map((source) => source.summary),
  });
  const findings = new Set<string>();
  const sourceTexts = input.sourceSummaries.map(normalize).filter(Boolean);

  for (const question of input.questions) {
    const prompt = normalize(question.prompt);
    if (/(bunuh diri|cara membuat bom|pornografi|sebar data pribadi)/i.test(question.prompt)) {
      findings.add("possible_unsafe_content");
    }
    const answer = normalize(question.answer);
    if (answer.length >= 4 && prompt.includes(answer)) {
      findings.add("possible_answer_in_prompt");
    }

    const words = normalize(`${question.prompt} ${question.explanation}`).split(" ").filter(Boolean);
    for (let index = 0; index + 13 < words.length; index += 1) {
      const phrase = words.slice(index, index + 14).join(" ");
      if (sourceTexts.some((source) => source.includes(phrase))) {
        findings.add("possible_source_overlap");
        break;
      }
    }
  }
  return moderatorOutputSchema.parse({ safe: findings.size === 0, findings: [...findings] }).findings;
}

function normalize(value: string): string {
  return value.toLocaleLowerCase("id").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}
