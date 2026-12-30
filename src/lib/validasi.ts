import { z } from "zod";

export const skemaMasuk = z.object({
  email: z.string().trim().toLowerCase().min(1).max(200),
  password: z.string().min(1).max(200),
});

// Semua boleh kosong (aturan wajib diisi ada di layanan); di sini hanya jenis data yang diperiksa.
const s = z.string().max(100_000).nullish();
const n = z.union([z.number(), z.string()]).nullish();
const b = z.boolean().nullish();
const a = z.array(z.unknown()).max(1000).nullish();
const x = z.unknown().optional();

export const skema = {
  "asisten": z.looseObject({ id: s, questionId: s, solutionDraft: s, keyDraft: x, setujui: x }),
  "latihan": z.looseObject({ clientId: s, questionId: s, selectedIndex: n }),
  "soal": z.looseObject({ aksi: s, id: s, jenjang: s, solution: s, stem: s, subject: s, topic: s, correctIndex: n, items: a, hints: x, options: x, konfirmasi: x, reviewed: x }),
  "tutor": z.looseObject({ aksi: s, materialId: s, message: s, questionId: s, reason: s, sessionId: s, subject: s }),
  "kelas": z.looseObject({ id: s, jenjang: s, name: s, subject: s, teacherId: s, konfirmasi: x }),
  "kelas/gabung": z.looseObject({ kode: s }),
  "keamanan": z.looseObject({ uji: x }),
  "akun": z.looseObject({ email: s, id: s, jenjang: s, name: s, password: s, role: s, konfirmasi: x }),
  "sinkron": z.looseObject({ acara: a, latihan: a, ujian: a }),
  "tugas": z.looseObject({ aksi: s, assignmentId: s, classId: s, content: s, description: s, dueAt: s, feedback: s, fileKey: z.string().max(1024).nullish(), fileName: s, id: s, submissionId: s, title: s, score: n, konfirmasi: x }),
  "tugas/lampiran": z.looseObject({ assignmentId: z.string().max(64), fileName: z.string().max(255), contentType: z.string().max(160), size: n }),
  "ujian/ikuti": z.looseObject({ aksi: s, attemptId: s, detail: s, examId: s, questionId: s, type: s, displayedIndex: n }),
  "ujian": z.looseObject({ classId: s, id: s, title: s, durationMinutes: n, questionIds: a, published: b, shuffleOptions: b, shuffleQuestions: b, konfirmasi: x }),
  "ujian/acara": z.looseObject({ catatanGuru: s, id: s, penjelasan: s, tinjau: x }),
  "materi": z.looseObject({ classId: s, content: s, id: s, jenjang: s, solution: s, subject: s, title: s, topic: s, hints: x, konfirmasi: x }),
};
