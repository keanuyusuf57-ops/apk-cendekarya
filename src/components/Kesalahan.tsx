"use client";

import { useEffect, useState } from "react";
import { api, Card, Judul } from "@/components/ui";

type Salah = { id: string; stem: string; topik: string; pembahasan: string };

export function Kesalahan() {
  const [daftar, setDaftar] = useState<Salah[] | null>(null);
  const [gagal, setGagal] = useState(false);
  useEffect(() => {
    api("/api/latihan?kesalahan=1")
      .then((d) => setDaftar(d.daftar as Salah[]))
      .catch(() => setGagal(true));
  }, []);
  return (
    <Card>
      <Judul sub="Soal latihan yang jawaban terakhirmu masih salah.">Catatan kesalahan</Judul>
      {gagal ? <p className="text-sm">Belum bisa dimuat. Periksa sambungan internet.</p> : null}
      {daftar?.length === 0 ? <p className="text-sm">Tidak ada kesalahan yang tercatat.</p> : null}
      <div className="grid gap-2">
        {daftar?.map((s) => (
          <details key={s.id} className="rounded-xl border border-slate-200 p-3 text-sm">
            <summary className="min-h-11 font-semibold">{s.topik}: {s.stem}</summary>
            <p className="mt-2 whitespace-pre-wrap">{s.pembahasan}</p>
          </details>
        ))}
      </div>
    </Card>
  );
}
