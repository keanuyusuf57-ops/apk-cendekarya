"use client";

import { useEffect, useState } from "react";
import { api, Card, Gagal, Judul, Memuat } from "@/components/ui";

type Overview = {
  roster: { id: string; name: string; email: string; role: string }[];
  jumlahAnggota: { guru: number; siswa: number };
  jadwal: { id: string; title: string; startsAt: string; endsAt: string | null }[];
  performa: { kesalahanBelumTuntas: number; drafKuisMenungguTinjauan: number };
  ringkasanKeuangan: { accountCode: string; balance: number }[];
};

export default function TenantHome() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void api("/api/tenant/overview")
      .then((result) => {
        if (active) setData(result as Overview);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Ringkasan tenant gagal dimuat.");
      });
    return () => {
      active = false;
    };
  }, []);

  if (error) return <main id="utama" className="px-4 py-6"><Gagal pesan={error} /></main>;
  if (!data) return <main id="utama" className="px-4 py-6"><Memuat /></main>;

  return (
    <main id="utama" className="space-y-4 px-4 py-6">
      <Judul sub="Roster, jadwal, performa, dan ringkasan jurnal tenant.">Ringkasan lembaga</Judul>
      <div className="grid gap-3 sm:grid-cols-2">
        <Card><strong>{data.jumlahAnggota.guru}</strong> guru · <strong>{data.jumlahAnggota.siswa}</strong> siswa</Card>
        <Card><strong>{data.performa.kesalahanBelumTuntas}</strong> catatan belajar belum tuntas</Card>
        <Card><strong>{data.performa.drafKuisMenungguTinjauan}</strong> draf kuis menunggu tinjauan</Card>
      </div>
      <Card>
        <h2 className="font-bold">Jadwal mendatang</h2>
        {data.jadwal.length
          ? <ul className="mt-2 space-y-2 text-sm">{data.jadwal.map((item) => (
            <li key={item.id}>{new Date(item.startsAt).toLocaleString("id-ID")} — {item.title}</li>
          ))}</ul>
          : <p className="mt-2 text-sm text-slate-600">Belum ada jadwal mendatang.</p>}
      </Card>
      <Card>
        <h2 className="font-bold">Saldo jurnal (debit dikurangi kredit)</h2>
        {data.ringkasanKeuangan.length
          ? <ul className="mt-2 space-y-1 text-sm">{data.ringkasanKeuangan.map((entry) => (
            <li key={entry.accountCode}>{entry.accountCode}: {entry.balance.toLocaleString("id-ID")}</li>
          ))}</ul>
          : <p className="mt-2 text-sm text-slate-600">Belum ada jurnal keuangan.</p>}
      </Card>
      <Card>
        <h2 className="font-bold">Roster anggota</h2>
        <ul className="mt-2 space-y-1 text-sm">{data.roster.map((member) => (
          <li key={member.id}>{member.name} · {member.role} · {member.email}</li>
        ))}</ul>
      </Card>
    </main>
  );
}
