import { describe, expect, it } from "vitest";
import { AI_QUIZ_DRAFT_REVIEW, canReviewAiQuizDraft, hideQuizAnswers } from "../src/domain/quiz";

describe("moderasi draf kuis AI", () => {
  it("membuat status awal menunggu tinjauan guru", () => {
    expect(AI_QUIZ_DRAFT_REVIEW).toBe("draft_review");
  });

  it("hanya mengizinkan keputusan moderasi satu kali dari status menunggu", () => {
    expect(canReviewAiQuizDraft("draft_review", "approved")).toBe(true);
    expect(canReviewAiQuizDraft("draft_review", "rejected")).toBe(true);
    expect(canReviewAiQuizDraft("approved", "rejected")).toBe(false);
    expect(canReviewAiQuizDraft("rejected", "approved")).toBe(false);
  });

  it("menghilangkan kunci draf sebelum hasil ditampilkan kepada siswa", () => {
    const [question] = hideQuizAnswers([{
      format: "multiple_choice" as const,
      prompt: "Pertanyaan contoh",
      options: ["A", "B"],
      answer: "A",
      explanation: "Alasan",
    }]);
    expect(question).not.toHaveProperty("answer");
    expect(question).toHaveProperty("explanation", "Alasan");
  });
});
