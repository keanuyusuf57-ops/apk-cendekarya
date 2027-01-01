"use client";

import { sekarangMs } from "@/lib/waktu";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, Badge, Button, Card, Field, Gagal, Input, Judul, Kosong, Memuat } from "@/components/ui";

type Kelas = { kelas: { id: string; name: string; subject: string; jenjang: string; code: string }; guru?: string | null };
type Tugas = {
  tugas: { id: string; title: string; description: string; dueAt: string; classId: string };
  kelas: string;
  pengumpulan: {
    id: string;
    status: string;
    score: number | null;
    content: string;
    fileName: string | null;
    objectKey: string | null;
    attachmentName: string | null;
  } | null;
};
type Ujian = {
  ujian: { id: string; title: string; subject: string; durationMinutes: number; published: boolean };
  kelas: string;
  percobaan: { id: string; status: string; score: number | null; total: number | null; submittedAt: string | null } | null;
};

export default function BerandaSiswa() {
  const [kelas, setKelas] = useState<Kelas[]>([]);
  const [tugas, setTugas] = useState<Tugas[]>([]);
  const [ujian, setUjian] = useState<Ujian[]>([]);
  const [kode, setKode] = useState("");
  const [gagal, setGagal] = useState("");
  const [pesan, setPesan] = useState("");
  const [memuat, setMemuat] = useState(true);

  const muat = async () => {
    setMemuat(true);
    try {
      const [k, t, u] = await Promise.all([api("/api/kelas"), api("/api/tugas"), api("/api/ujian")]);
      setKelas((k.daftar ?? []) as Kelas[]);
      setTugas((t.daftar ?? []) as Tugas[]);
      setUjian((u.daftar ?? []) as Ujian[]);
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal memuat data.");
    } finally {
      setMemuat(false);
    }
  };

  useEffect(() => {
    queueMicrotask(() => void muat());
  }, []);

  const gabung = async () => {
    setGagal("");
    setPesan("");
    try {
      const d = await api("/api/kelas/gabung", { method: "POST", body: JSON.stringify({ kode }) });
      setPesan(`Berhasil masuk kelas ${(d.kelas as { name: string }).name}.`);
      setKode("");
      await muat();
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal bergabung.");
    }
  };

  const sekarang = sekarangMs();
  const tugasBelum = tugas.filter(
    (t) => !t.pengumpulan && new Date(t.tugas.dueAt).getTime() > sekarang,
  );
  const ujianTersedia = ujian.filter((u) => u.ujian.published);

  return (
    <div className="grid gap-3">
      {gagal ? <Gagal pesan={gagal} /> : null}
      {pesan ? <Card className="bg-emerald-50">{pesan}</Card> : null}
      {memuat ? <Memuat /> : null}

      <Card className="bg-gradient-to-br from-slate-50 to-white">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Ruang Belajar Siswa</h1>
            <p className="mt-1 text-xs text-slate-600">
              Lanjutkan belajar sedikit demi sedikit. Tutor AI siap membimbing tanpa membocorkan jawaban.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs font-semibold">
            <span className="rounded-full bg-slate-100 px-3 py-1.5 text-slate-700">{kelas.length} kelas aktif</span>
            <span className={`rounded-full px-3 py-1.5 ${tugasBelum.length ? "bg-amber-100 text-amber-900" : "bg-emerald-100 text-emerald-800"}`}>
              {tugasBelum.length} tugas belum dikirim
            </span>
            <span className="rounded-full bg-indigo-100 px-3 py-1.5 text-indigo-800">{ujianTersedia.length} ujian aktif</span>
          </div>
        </div>
      </Card>

      <div className="grid gap-3 sm:grid-cols-3">
        <Link href="/siswa/asisten-belajar" className="rounded-xl border border-[#1f45c4] bg-[#1f45c4] p-4 text-white shadow-sm hover:bg-[#19379e]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold opacity-90">Pendampingan</span>
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15a4 4 0 01-4 4H8l-5 3V7a4 4 0 014-4h10a4 4 0 014 4z" /></svg>
          </div>
          <p className="mt-2 text-base font-bold">Asisten Belajar</p>
          <p className="mt-1 text-xs opacity-90">Tanya petunjuk bertahap, bukan jawaban instan.</p>
        </Link>
        <Link href="/siswa/belajar" className="card p-4 hover:shadow-md">
          <div className="flex items-center justify-between text-slate-600">
            <span className="text-xs font-semibold">Mode Offline</span>
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 text-indigo-700" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 4h7v16H4zM13 4h7v16h-7z" /></svg>
          </div>
          <p className="mt-2 text-base font-bold">Materi &amp; latihan</p>
          <p className="mt-1 text-xs text-slate-600">Bisa diunduh untuk dibuka tanpa internet.</p>
        </Link>
        <Link href="/siswa/progres" className="card p-4 hover:shadow-md">
          <div className="flex items-center justify-between text-slate-600">
            <span className="text-xs font-semibold">Evaluasi</span>
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 text-emerald-800" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 20V10M12 20V4M20 20v-7" /></svg>
          </div>
          <p className="mt-2 text-base font-bold">Progres &amp; topik lemah</p>
          <p className="mt-1 text-xs text-slate-600">Nilai latihan, ujian, dan topik yang perlu diulang.</p>
        </Link>
      </div>

      <Card>
        <Judul sub="Kelas ditemukan lewat kode dari gurumu.">Kelas saya</Judul>
        {!kelas.length && !memuat ? <Kosong pesan="Belum tergabung di kelas. Masukkan kode kelas dari gurumu." /> : null}
        <div className="grid gap-2 sm:grid-cols-2">
          {kelas.map((k) => (
            <div key={k.kelas.id} className="rounded-xl border border-slate-200 p-3">
              <p className="text-sm font-bold">{k.kelas.name}</p>
              <p className="text-xs text-slate-600">
                {k.kelas.subject} · {k.kelas.jenjang} · {k.guru ?? "tanpa guru"}
              </p>
            </div>
          ))}
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
          <Field label="Kode kelas">
            <Input value={kode} onChange={(e) => setKode(e.target.value.toUpperCase())} placeholder="Contoh: KLS-ABC1" />
          </Field>
          <Button onClick={() => void gabung()} disabled={!kode || memuat}>
            Gabung kelas
          </Button>
        </div>
      </Card>

      <Card>
        <Judul sub="Kumpulkan sebelum tenggat. Bisa diubah selama tenggat belum lewat.">Tugas</Judul>
        {!tugas.length && !memuat ? <Kosong pesan="Belum ada tugas." /> : null}
        <div className="grid gap-2">
          {tugas.map((t) => {
            const lewat = new Date(t.tugas.dueAt).getTime() < sekarang;
            return (
              <div key={t.tugas.id} className="rounded-xl border border-slate-200 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold">{t.tugas.title}</p>
                    <p className="text-xs text-slate-600">
                      {t.kelas} · tenggat {new Date(t.tugas.dueAt).toLocaleString("id-ID")}
                    </p>
                  </div>
                  <Badge warna={lewat ? "merah" : t.pengumpulan ? "hijau" : "kuning"}>
                    {lewat ? "tenggat lewat" : t.pengumpulan?.status ?? "belum dikirim"}
                  </Badge>
                </div>
                <FormTugas
                  tugasId={t.tugas.id}
                  awal={t.pengumpulan?.content ?? ""}
                  lewat={lewat || t.pengumpulan?.status === "dinilai"}
                  selesai={(pesanBaru) => {
                    setPesan(pesanBaru);
                    void muat();
                  }}
                  gagal={setGagal}
                />
                {t.pengumpulan?.attachmentName ? (
                  <a
                    className="mt-2 inline-block text-sm font-semibold text-indigo-700 underline"
                    href={`/api/tugas/lampiran?submissionId=${encodeURIComponent(t.pengumpulan.id)}`}
                  >
                    Unduh lampiran: {t.pengumpulan.attachmentName}
                  </a>
                ) : t.pengumpulan?.fileName ? (
                  <p className="mt-2 text-xs text-slate-500">Nama berkas lama: {t.pengumpulan.fileName}</p>
                ) : null}
                {t.pengumpulan?.status === "dinilai" ? (
                  <p className="mt-2 text-xs text-emerald-800">
                    Nilai guru: <strong>{t.pengumpulan.score}</strong>
                    {t.pengumpulan.content ? "" : ""}
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
      </Card>

      <Card>
        <Judul sub="Soal dan opsi diacak, ada timer, jawaban tersimpan otomatis di server.">Ujian</Judul>
        {!ujianTersedia.length && !memuat ? <Kosong pesan="Belum ada ujian diterbitkan guru." /> : null}
        <div className="grid gap-2">
          {ujianTersedia.map((u) => (
            <div key={u.ujian.id} className="rounded-xl border border-slate-200 p-3">
              <p className="text-sm font-bold">{u.ujian.title}</p>
              <p className="text-xs text-slate-600">
                {u.kelas} · {u.ujian.subject} · {u.ujian.durationMinutes} menit
              </p>
              {u.percobaan?.status === "selesai" ? (
                <p className="mt-2 text-xs text-emerald-800">
                  Sudah dikerjakan. Nilai: <strong>{u.percobaan.score}</strong>/{u.percobaan.total}
                </p>
              ) : (
                <div className="mt-2">
                  <Link
                    href={`/siswa/ujian/${u.ujian.id}`}
                    className="inline-flex min-h-11 items-center rounded-xl bg-indigo-700 px-4 py-2 text-sm font-semibold text-white"
                  >
                    {u.percobaan ? "Lanjutkan ujian" : "Mulai ujian"}
                  </Link>
                </div>
              )}
            </div>
          ))}
        </div>
      </Card>
      {!tugasBelum.length ? null : (
        <p className="text-xs text-slate-600">{tugasBelum.length} tugas belum dikirim.</p>
      )}
    </div>
  );
}

function FormTugas({
  tugasId,
  awal,
  lewat,
  selesai,
  gagal,
}: {
  tugasId: string;
  awal: string;
  lewat: boolean;
  selesai: (pesan: string) => void;
  gagal: (pesan: string) => void;
}) {
  const [teks, setTeks] = useState(awal);
  const [berkas, setBerkas] = useState<File | null>(null);
  const [proses, setProses] = useState(false);
  const [buka, setBuka] = useState(false);
  const [fileInputKey, setFileInputKey] = useState(0);

  if (lewat) return null;

  return (
    <div className="mt-2">
      {!buka ? (
        <Button variant="kedua" onClick={() => setBuka(true)}>
          {awal ? "Ubah pengumpulan" : "Kirim tugas"}
        </Button>
      ) : (
        <div className="grid gap-2">
          <Field label="Jawaban / catatan langkah pengerjaan">
            <textarea
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
              rows={3}
              value={teks}
              onChange={(e) => setTeks(e.target.value)}
            />
          </Field>
          <Field label="Lampiran (opsional)" hint="PDF, DOCX, JPG/JPEG, atau PNG; maksimal 10 MB.">
            <Input
              key={fileInputKey}
              type="file"
              accept=".pdf,.docx,.jpg,.jpeg,.png,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/jpeg,image/png"
              onChange={(event) => setBerkas(event.target.files?.[0] ?? null)}
            />
          </Field>
          <div className="flex gap-2">
            <Button
              disabled={proses}
              onClick={async () => {
                setProses(true);
                let uploadedObjectKey = "";
                try {
                  if (berkas) {
                    if (berkas.size > 10 * 1024 * 1024) {
                      throw new Error("Ukuran berkas maksimal 10 MB.");
                    }
                    const contentType = contentTypeForFile(berkas);
                    if (!contentType) {
                      throw new Error("Format berkas tidak diizinkan. Gunakan PDF, DOCX, JPG/JPEG, atau PNG.");
                    }
                    const result = await api("/api/tugas/lampiran", {
                      method: "POST",
                      body: JSON.stringify({
                        assignmentId: tugasId,
                        fileName: berkas.name,
                        contentType,
                        size: berkas.size,
                      }),
                    });
                    const grant = uploadGrant(result);
                    let uploaded: Response;
                    try {
                      uploaded = await fetch(grant.uploadUrl, {
                        method: "PUT",
                        headers: { "Content-Type": grant.contentType },
                        body: berkas,
                      });
                    } catch {
                      throw new Error("Tidak dapat menghubungi object storage. Periksa jaringan dan CORS bucket.");
                    }
                    if (!uploaded.ok) throw new Error("Unggahan berkas gagal. Periksa konfigurasi CORS object storage.");
                    uploadedObjectKey = grant.objectKey;
                  }
                  const result = await api("/api/tugas", {
                    method: "POST",
                    body: JSON.stringify({
                      aksi: "kumpul",
                      assignmentId: tugasId,
                      content: teks,
                      fileKey: uploadedObjectKey,
                    }),
                  });
                  const warning = typeof result.warning === "string" ? ` ${result.warning}` : "";
                  selesai(`Tugas terkirim. Kamu masih bisa mengubahnya sebelum tenggat.${warning}`);
                  setBerkas(null);
                  setFileInputKey((key) => key + 1);
                  setBuka(false);
                } catch (err) {
                  let message = err instanceof Error ? err.message : "Gagal mengirim tugas.";
                  if (uploadedObjectKey) {
                    try {
                      await api(
                        `/api/tugas/lampiran?assignmentId=${encodeURIComponent(tugasId)}&objectKey=${encodeURIComponent(uploadedObjectKey)}`,
                        { method: "DELETE" },
                      );
                    } catch (cleanupError) {
                      const cleanupMessage = cleanupError instanceof Error
                        ? cleanupError.message
                        : "Pembersihan berkas sementara gagal.";
                      message = `${message} ${cleanupMessage}`;
                    }
                  }
                  gagal(message);
                } finally {
                  setProses(false);
                }
              }}
            >
              {proses ? "Mengirim..." : "Kirim"}
            </Button>
            <Button variant="halus" onClick={() => setBuka(false)}>
              Tutup
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function contentTypeForFile(file: File): string {
  const extension = file.name.split(".").pop()?.toLowerCase();
  const expected: Record<string, string> = {
    pdf: "application/pdf",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
  };
  if (!extension || !expected[extension]) return "";
  return !file.type || file.type === "application/octet-stream" ? expected[extension] : file.type;
}

function uploadGrant(value: unknown): { uploadUrl: string; objectKey: string; contentType: string } {
  if (!value || typeof value !== "object") throw new Error("Respons URL unggah tidak valid.");
  const record = value as Record<string, unknown>;
  const headers = record.headers;
  const contentType = headers && typeof headers === "object"
    ? (headers as Record<string, unknown>)["Content-Type"]
    : undefined;
  if (
    typeof record.uploadUrl !== "string" ||
    typeof record.objectKey !== "string" ||
    typeof contentType !== "string"
  ) {
    throw new Error("Respons URL unggah tidak valid.");
  }
  return {
    uploadUrl: record.uploadUrl,
    objectKey: record.objectKey,
    contentType,
  };
}
