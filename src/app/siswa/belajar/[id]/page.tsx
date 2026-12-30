"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, Badge, Button, Card, Gagal, Judul, Memuat } from "@/components/ui";
import { Tutor } from "@/components/Tutor";

type Materi = {
  id: string;
  title: string;
  subject: string;
  jenjang: string;
  topic: string;
  content: string;
  lampiran?: { nama: string } | null;
  hints: string[];
};

export default function DetailMateri() {
  const params = useParams<{ id: string }>();
  const id = params?.id ?? "";
  const [materi, setMateri] = useState<Materi | null>(null);
  const [pembahasan, setPembahasan] = useState<string | null>(null);
  const [terkunci, setTerkunci] = useState(false);
  const [gagal, setGagal] = useState("");
  const [memuat, setMemuat] = useState(true);

  const muat = async () => {
    setMemuat(true);
    try {
      const d = await api(`/api/materi?id=${id}`);
      setMateri(d.materi as Materi);
      setPembahasan((d.pembahasan as string | null) ?? null);
      setTerkunci(Boolean(d.pembahasanTerkunci));
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal memuat materi.");
    } finally {
      setMemuat(false);
    }
  };

  useEffect(() => {
    if (id) queueMicrotask(() => void muat());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (memuat) return <Memuat />;
  if (gagal) return <Gagal pesan={gagal} />;
  if (!materi) return <Gagal pesan="Materi tidak ditemukan." />;

  return (
    <div className="grid gap-3">
      <Link href="/siswa/belajar" className="text-xs font-semibold text-indigo-700">
        ← Kembali ke daftar materi
      </Link>
      <Card>
        <Judul sub={`${materi.subject} · ${materi.jenjang} · topik: ${materi.topic}`}>{materi.title}</Judul>
        <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800">{materi.content}</p>
        {materi.lampiran ? (
          <a href={`/api/materi?lampiran=${materi.id}`} download className="mt-3 inline-flex min-h-11 items-center font-semibold underline">
            Unduh {materi.lampiran.nama}
          </a>
        ) : null}
        {materi.hints?.length ? (
          <details className="mt-3 rounded-xl bg-indigo-50 p-3 text-sm text-indigo-900">
            <summary className="cursor-pointer font-semibold">Petunjuk bertahap</summary>
            <ol className="mt-2 list-decimal pl-5">
              {materi.hints.map((h, i) => (
                <li key={i}>{h}</li>
              ))}
            </ol>
          </details>
        ) : null}
        {terkunci ? (
          <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            <p className="font-semibold">Pembahasan masih terkunci</p>
            <p className="mt-1">
              Kerjakan satu latihan pada topik ini dulu, atau tunjukkan usahamu ke tutor. Setelah itu pembahasan terbuka.
            </p>
            <div className="mt-2">
              <Link
                href="/siswa/belajar"
                className="inline-flex min-h-11 items-center rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white"
              >
                Kerjakan latihan
              </Link>
            </div>
          </div>
        ) : null}
        {pembahasan ? (
          <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
            <p className="font-semibold">Pembahasan</p>
            <p className="mt-1 whitespace-pre-wrap">{pembahasan}</p>
          </div>
        ) : null}
        <p className="mt-3">
          <Badge warna="kuning">Materi contoh, belum diperiksa guru</Badge>
        </p>
      </Card>

      <Tutor materialId={materi.id} subject={materi.subject} />
    </div>
  );
}
