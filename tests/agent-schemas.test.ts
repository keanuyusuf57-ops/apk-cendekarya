import { describe, expect, it } from "vitest";
import { mentorAgent, mentorInputSchema, mentorOutputSchema } from "../src/server/agents/mentorAgent";
import {
  quizCuratorAgent,
  quizCuratorInputSchema,
  quizCuratorOutputSchema,
} from "../src/server/agents/quizCuratorAgent";
import { literacyCultureAgent, literacyCultureInputSchema } from "../src/server/agents/literacyCultureAgent";
import { moderatorAgent, moderatorInputSchema, moderatorOutputSchema } from "../src/server/agents/moderatorAgent";
import { progressAnalystAgent, progressAnalystInputSchema, progressAnalystOutputSchema } from "../src/server/agents/progressAnalystAgent";

describe("kontrak lima agen", () => {
  it("menggunakan ID peran server yang resmi dan izin tool terbatas", () => {
    expect([
      mentorAgent.id,
      quizCuratorAgent.id,
      literacyCultureAgent.id,
      moderatorAgent.id,
      progressAnalystAgent.id,
    ]).toEqual([
      "mentorAgent",
      "quizCuratorAgent",
      "literacyCultureAgent",
      "moderatorAgent",
      "progressAnalystAgent",
    ]);
    expect(mentorAgent.allowedTools).not.toContain("web_search");
    expect(moderatorAgent.allowedTools).toEqual([]);
  });

  it("memvalidasi payload input/output dan menolak soal pilihan ganda tanpa jawaban yang cocok", () => {
    expect(mentorInputSchema.safeParse({ question: "Bagaimana fotosintesis bekerja?" }).success).toBe(true);
    expect(mentorOutputSchema.safeParse("Coba uraikan konsepnya dahulu.").success).toBe(true);
    expect(quizCuratorInputSchema.safeParse({
      topic: "Fotosintesis",
      subject: "IPA",
      jenjang: "SMP",
    }).success).toBe(true);
    expect(quizCuratorOutputSchema.safeParse({
      questions: [{
        format: "multiple_choice",
        prompt: "Apa fungsi klorofil pada tumbuhan?",
        options: ["Menyerap cahaya", "Mengikat akar"],
        answer: "Menghasilkan suara",
        explanation: "Penjelasan",
      }],
    }).success).toBe(false);
    expect(literacyCultureInputSchema.safeParse({ query: "aksara Sunda" }).success).toBe(true);
    expect(moderatorInputSchema.safeParse({ text: "Teks untuk moderasi" }).success).toBe(true);
    expect(moderatorOutputSchema.safeParse({ safe: true, findings: [] }).success).toBe(true);
    expect(progressAnalystInputSchema.safeParse({ studentId: "not-an-id" }).success).toBe(false);
    expect(progressAnalystOutputSchema.safeParse({ analysis: "Ulangi topik.", repeatedTopics: [] }).success).toBe(true);
  });
});
