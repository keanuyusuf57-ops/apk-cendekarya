import { describe, expect, it } from "vitest";
import { skema } from "../src/lib/validasi";

const objectKey =
  "016227d7-3752-44cf-9f72-3e0de2571b96/808f825f-8733-4a95-8581-bd5dc63db651/c1b2a35a-fbf3-4d35-9348-c678b69e1116/576fa8fc-9fe0-44df-a8c2-6888867e1ef4-WhatsApp-Image-2026-12-27-at-15-17-19.jpeg";

describe("validasi pengumpulan tugas", () => {
  it("menerima payload legacy fileName dengan teks singkat", () => {
    const result = skema.tugas.safeParse({
      aksi: "kumpul",
      assignmentId: "808f825f-8733-4a95-8581-bd5dc63db651",
      content: "mm",
      fileName: objectKey,
    });

    expect(result.success).toBe(true);
  });

  it("menerima object key pada field fileKey", () => {
    const result = skema.tugas.safeParse({
      aksi: "kumpul",
      assignmentId: "808f825f-8733-4a95-8581-bd5dc63db651",
      content: "mm",
      fileKey: objectKey,
    });

    expect(result.success).toBe(true);
  });
});
