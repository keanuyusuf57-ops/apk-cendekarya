import { describe, expect, it } from "vitest";
import { cocok, tanpaKunci } from "../src/lib/isian";

describe("soal isian dan penyaringan kunci", () => {
  it("menerima variasi penulisan angka dan teks", () => {
    expect(cocok(" 18,0 ", "18")).toBe(true);
    expect(cocok("Fotosintesis.", "fotosintesis")).toBe(true);
    expect(cocok("", "0")).toBe(false);
    expect(cocok("19", "18")).toBe(false);
  });

  it("menghapus kunci dan pembahasan dari payload soal", () => {
    const safe = tanpaKunci({
      id: "q-1",
      options: ["A", "B", "C", "D"],
      correctIndex: 2,
      solution: "Kunci internal",
    });
    expect(safe).toEqual({ id: "q-1", options: ["A", "B", "C", "D"] });
  });

  it("tidak mengirim pilihan jawaban pada soal isian", () => {
    expect(tanpaKunci({ options: ["jawaban privat"], correctIndex: 0 }).options).toEqual([]);
  });
});
