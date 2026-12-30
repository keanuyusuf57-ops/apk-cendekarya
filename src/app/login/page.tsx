"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, Badge, Button, Card, Field, Gagal, Input, Memuat } from "@/components/ui";

type Akun = { tenantId: string; tenantName: string; role: string; name: string; email: string; jenjang: string | null };

export default function HalamanLogin() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [sandi, setSandi] = useState("");
  const [gagal, setGagal] = useState("");
  const [proses, setProses] = useState(false);
  const [akun, setAkun] = useState<Akun[]>([]);
  const [sandiDemo, setSandiDemo] = useState("");
  const [mode, setMode] = useState<"model" | "demo">("demo");
  const [memuat, setMemuat] = useState(true);

  useEffect(() => {
    api("/api/auth")
      .then((d) => {
        const daftar = (d.akun ?? []) as Akun[];
        setAkun(daftar);
        setSandiDemo(String(d.demoPassword ?? ""));
        const info = d.mode as { mode: "model" | "demo" };
        setMode(info.mode);
      })
      .catch(() => setGagal("Tidak bisa memuat opsi masuk."))
      .finally(() => setMemuat(false));
  }, []);

  const masuk = async (mail: string, sandiMasuk: string) => {
    setProses(true);
    setGagal("");
    try {
      const d = await api("/api/auth", { method: "POST", body: JSON.stringify({ email: mail, password: sandiMasuk }) });
      router.push(String(d.homePath ?? "/"));
    } catch (err) {
      setGagal(err instanceof Error ? err.message : "Gagal masuk.");
    } finally {
      setProses(false);
    }
  };

  const kelompok = akun.reduce<Record<string, Akun[]>>((acc, a) => {
    (acc[a.tenantId] ??= []).push(a);
    return acc;
  }, {});

  return (
    <main id="utama" className="mx-auto max-w-2xl px-4 py-6">
      <h1 className="text-xl font-bold">Masuk Cendekarya</h1>
      <p className="mt-1 text-sm text-slate-600">
        Masuk menggunakan kredensial akun lembaga Anda.
      </p>
      <p className="mt-2">
        <Badge warna={mode === "model" ? "indigo" : "kuning"}>
          {mode === "model" ? "Asisten AI aktif" : "Asisten contoh lokal"}
        </Badge>
      </p>

      <Card className="mt-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void masuk(email, sandi);
          }}
        >
          <Field label="Email">
            <Input value={email} onChange={(e) => setEmail(e.target.value)} inputMode="email" autoComplete="username" />
          </Field>
          <div className="mt-3">
            <Field label="Kata sandi">
              <Input
                type="password"
                value={sandi}
                onChange={(e) => setSandi(e.target.value)}
                autoComplete="current-password"
              />
            </Field>
          </div>
          {gagal ? <div className="mt-3"><Gagal pesan={gagal} /></div> : null}
          <Button className="mt-4 w-full" disabled={proses} type="submit">
            {proses ? "Memproses..." : "Masuk"}
          </Button>
        </form>
      </Card>

      {akun.length ? (
        <>
      <h2 className="mt-6 text-base font-bold">Pilih akun contoh</h2>
      <p className="mt-1 text-xs text-slate-600">
        Kata sandi semua akun contoh:{" "}
        <code className="rounded bg-slate-100 px-1">{sandiDemo}</code>
      </p>
        </>
      ) : null}
      {memuat ? <Memuat /> : null}
      {Object.entries(kelompok).map(([tenantId, daftar]) => (
        <Card key={tenantId} className="mt-3">
          <h3 className="text-sm font-bold">{daftar[0]?.tenantName ?? "Lembaga contoh"}</h3>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {daftar.map((a) => (
              <button
                key={a.email}
                onClick={() => void masuk(a.email, sandiDemo)}
                disabled={proses}
                className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-left text-xs hover:bg-slate-50"
              >
                <span>
                  <span className="block font-semibold text-slate-800">{a.name}</span>
                  <span className="text-slate-500">{a.email}</span>
                </span>
                <Badge warna={a.role === "admin" ? "merah" : a.role === "guru" ? "indigo" : "hijau"}>{a.role}</Badge>
              </button>
            ))}
          </div>
        </Card>
      ))}
      <p className="mt-6 text-xs text-slate-500">
        AI bisa keliru. Semua balasan tutor bisa dilaporkan lewat tombol lapor.
      </p>
    </main>
  );
}
