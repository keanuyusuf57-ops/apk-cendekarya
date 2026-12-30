export const AI_QUIZ_DRAFT_REVIEW = "draft_review" as const;

export type AiQuizDraftStatus =
  | typeof AI_QUIZ_DRAFT_REVIEW
  | "approved"
  | "rejected";

export type QuizDraftQuestion = {
  format: "multiple_choice" | "essay";
  prompt: string;
  options?: string[];
  answer: string;
  explanation: string;
};

export function hideQuizAnswers<T extends QuizDraftQuestion>(
  questions: readonly T[],
): Omit<T, "answer">[] {
  return questions.map(({ answer: _answer, ...question }) => question);
}

export function canReviewAiQuizDraft(
  current: AiQuizDraftStatus,
  next: "approved" | "rejected",
): boolean {
  return current === AI_QUIZ_DRAFT_REVIEW && (next === "approved" || next === "rejected");
}
