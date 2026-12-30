import { describe, expect, it } from "vitest";
import { periksaLampiran } from "../src/lib/lampiran";

describe("validasi lampiran", () => {
  it("menolak data kosong, tipe file tidak didukung, dan lampiran terlalu besar", () => {
    expect(periksaLampiran(undefined)).toBeNull();
    expect(typeof periksaLampiran({ nama: "a.exe", data: "QQ==" })).toBe("string");
    expect(typeof periksaLampiran({ nama: "a.pdf", data: "A".repeat(3_000_000) })).toBe("string");
  });

  it("membersihkan nama file yang mengandung karakter berbahaya", () => {
    const result = periksaLampiran({ nama: 'a".pdf', data: "QQ==" });
    if (!result || typeof result === "string") throw new Error("lampiran valid diharapkan");
    expect(result.nama).toBe("a_.pdf");
  });
});
