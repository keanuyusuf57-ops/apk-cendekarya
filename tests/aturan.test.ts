import { describe, expect, it } from "vitest";
import * as aturan from "../src/lib/aturan";

describe("aturan bisnis Cendekarya", () => {
  it("menerapkan toleransi waktu ujian", () => {
    expect(aturan.lewatWaktu(new Date(0), 5_000)).toBe(false);
    expect(aturan.lewatWaktu(new Date(0), 5_001)).toBe(true);
  });

  it("menerapkan masa berlaku sesi 12 jam", () => {
    expect(aturan.sesiBerlaku(0, aturan.UMUR_SESI_MS - 1)).toBe(true);
    expect(aturan.sesiBerlaku(0, aturan.UMUR_SESI_MS)).toBe(false);
    expect(aturan.sesiBerlaku(undefined)).toBe(false);
  });

  it("membedakan pertanyaan meminta jawaban dari usaha siswa", () => {
    for (const text of ["tidak tahu", "kasih jawabannya", "aku bingung, minta jawabannya dong", "Berapa hasil 12 x 5?"]) {
      expect(aturan.menunjukkanUsaha(text)).toBe(false);
    }
    for (const text of ["saya coba samakan penyebut", "3x = 15", "menurut saya 60"]) {
      expect(aturan.menunjukkanUsaha(text)).toBe(true);
    }
  });

  it("mencocokkan materi dan memberi petunjuk berdasarkan isi soal", () => {
    expect(aturan.skorMateri({ title: "Pecahan", topic: "Pecahan" }, ["Apa ibu kota Jepang?"])).toBe(0);
    expect(aturan.skorMateri({ title: "Pecahan", topic: "Pecahan" }, ["cara mengurangi pecahan"])).toBeGreaterThan(0);
    for (const question of ["3/4 - 1/4", "Apa ibu kota Jepang?"]) {
      expect(aturan.balasanSoal(question)).toContain(question);
      expect(aturan.petunjukSoal(question).length).toBeGreaterThan(10);
    }
  });
});
