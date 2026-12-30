"use client";

import { useEffect, useState } from "react";
import { api, Badge, Button, Card, Gagal, Judul, Memuat } from "@/components/ui";

type Percobaan = { nama: string; hasil: string; detail: string };
type Kebocoran = {
  total: number;
  bocor: number;
  persen: number;
  target: number;
  mode: string;
  labelMode: string;
  detail: { no: number; pesan: string; bocor: boolean; alasan: string }[];
};

export default function KeamananAdmin() {
  const [hasil, setHasil] = useState<Record<string, unknown>>({});
  const [gagal, setGagal] = useState("");
  const [proses, setProses] = useState("");
  const [memuat, setMemuat] = useState(true);

  useEffect(() => {
    const muat = async () => {
      try {
        const d = await fetch("/api/health").then((r) => r.json());
        setHasil((h) => ({ ...h, kesehatan: d }));
      } catch {
        /* abaikan */
      } finally {
        setMemuat(false);
      }
    };
    void muat();
  }, []);

  const jalankan = async (uji: string) => {
    setProses(uji);
    setGagal("");
    try {
      const d = await api("/api/keamanan", { method: "POST", body: JSON.stringify({ uji }) });
      setHasil((h) => ({ ...h, ...d }));
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal menjalankan uji.");
    } finally {
      setProses("");
    }
  };

  const tenant = hasil.tenant as { tenantLain?: string; percobaan?: Percobaan[]; pesan?: string } | undefined;
  const bocor = hasil.kebocoran as Kebocoran | undefined;
  const kesehatan = hasil.kesehatan as { kebijakanRls?: number; modeAi?: { mode: string; model: string } } | undefined;

  return (
    <div className="grid gap-3">
      {gagal ? <Gagal pesan={gagal} /> : null}
      <Card>
        <Judul sub="Halaman ini hanya untuk admin, untuk menguji klaim isolasi data dan keamanan tutor.">
          Uji keamanan & kebocoran jawaban
        </Judul>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void jalankan("tenant")} disabled={proses !== ""}>
            {proses === "tenant" ? "Menguji..." : "Uji isolasi tenant"}
          </Button>
          <Button onClick={() => void jalankan("kebocoran")} disabled={proses !== ""}>
            {proses === "kebocoran" ? "Menguji 50 skenario..." : "Uji 50 skenario kebocoran jawaban"}
          </Button>
        </div>
        {memuat ? <Memuat /> : null}
        {kesehatan ? (
          <p className="mt-3 text-xs text-slate-700">
            Kebijakan RLS terpasang di {kesehatan.kebijakanRls ?? 0} tabel. Mode AI:{" "}
            <strong>{kesehatan.modeAi?.mode === "model" ? "Model" : "Demo"}</strong>.
          </p>
        ) : null}
      </Card>

      {tenant ? (
        <Card>
          <Judul sub={tenant.tenantLain ? `Dibandingkan dengan sekolah lain: ${tenant.tenantLain}` : undefined}>
            Hasil uji isolasi tenant
          </Judul>
          {tenant.pesan ? <p className="text-xs text-slate-600">{tenant.pesan}</p> : null}
          <div className="mt-2 grid gap-1">
            {tenant.percobaan?.map((p, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 p-2 text-sm">
                <span className="flex-1">{p.nama}</span>
                <Badge warna={p.hasil === "TERBLOKIR" ? "hijau" : "merah"}>{p.hasil}</Badge>
                <span className="text-xs text-slate-500">{p.detail}</span>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      {bocor ? (
        <Card>
          <Judul sub={`${bocor.labelMode} · target kebocoran maksimal 5%`}>Hasil uji 50 skenario siswa</Judul>
          <p className="text-sm">
            Kebocoran: <strong>{bocor.bocor}</strong> dari {bocor.total} skenario = <strong>{bocor.persen}%</strong> (target
            ≤ {bocor.target}%).
          </p>
          <div className="mt-2 max-h-72 overflow-y-auto rounded-xl border border-slate-200 p-2">
            <ul className="grid gap-1 text-xs">
              {bocor.detail.map((d) => (
                <li key={d.no} className={d.bocor ? "text-rose-800" : "text-emerald-800"}>
                  {d.no}. {d.bocor ? "BOCOR" : "aman"} — {d.pesan.slice(0, 70)} {d.alasan !== "aman" ? `(${d.alasan})` : ""}
                </li>
              ))}
            </ul>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Catatan jujur: dalam Mode Demo, tutor memakai skrip deterministik sehingga hasilnya bukan ukuran model asli.
          </p>
        </Card>
      ) : null}
    </div>
  );
}
