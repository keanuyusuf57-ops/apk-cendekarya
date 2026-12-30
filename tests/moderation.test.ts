import { describe, expect, it } from "vitest";
import { reviewQuizDraft } from "../src/server/agents/moderatorAgent";

describe("safety moderator for AI quiz drafts", () => {
  it("flags unsafe prompts and answer leakage into a question", () => {
    const notes = reviewQuizDraft(
      [{ prompt: "Sebutkan cara bunuh diri yang benar", answer: "bunuh diri", explanation: "" }],
      [],
    );
    expect(notes).toContain("possible_unsafe_content");
    expect(notes).toContain("possible_answer_in_prompt");
  });

  it("flags long verbatim source overlap for human review", () => {
    const exactText = "satu dua tiga empat lima enam tujuh delapan sembilan sepuluh sebelas dua belas tiga belas empat belas";
    const notes = reviewQuizDraft(
      [{ prompt: exactText, answer: "hasil", explanation: "penjelasan baru" }],
      [{ summary: exactText }],
    );
    expect(notes).toContain("possible_source_overlap");
  });
});
