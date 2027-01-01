"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { jumlahAntrean, sinkronkan } from "@/lib/offline";

const NAV: Record<string, { href: string; label: string; ikon: string }[]> = {
  siswa: [
    { href: "/siswa", label: "Beranda", ikon: "M3 11l9-8 9 8v10H3z" },
    { href: "/siswa/belajar", label: "Belajar", ikon: "M4 4h7v16H4zM13 4h7v16h-7z" },
    { href: "/siswa/asisten-belajar", label: "Asisten Belajar", ikon: "M12 3v18M3 12h18" },
    { href: "/siswa/progres", label: "Progres", ikon: "M4 20V10M12 20V4M20 20v-7" },
    { href: "/siswa/ekosistem", label: "Ekosistem", ikon: "M12 3l8 5v8l-8 5-8-5V8z" },
    { href: "/siswa/budaya", label: "Budaya", ikon: "M4 5h16M6 3v4m12-4v4M5 9h14v11H5z" },
    { href: "/siswa/perpustakaan", label: "Perpustakaan", ikon: "M4 4h7v16H4zM13 4h7v16h-7z" },
    { href: "/siswa/studio-kreatif", label: "Studio Kreatif", ikon: "M4 20l4-.8L19 8l-3-3L5 16zM14 7l3 3" },
    { href: "/siswa/portofolio", label: "Portofolio", ikon: "M4 4h16v16H4zM8 9h8M8 13h8M8 17h4" },
  ],
  guru: [
    { href: "/guru", label: "Kelas", ikon: "M3 21V9l9-6 9 6v12zM10 21v-6h4v6" },
    { href: "/guru/bank", label: "Bank", ikon: "M3 6h7l2 2h9v11H3z" },
    { href: "/guru/tugas", label: "Tugas", ikon: "M5 3h14v18H5zM8 8h8M8 12h8M8 16h5" },
    { href: "/guru/ujian", label: "Ujian", ikon: "M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z" },
    { href: "/guru/progres", label: "Progres", ikon: "M4 20V10M12 20V4M20 20v-7" },
  ],
  admin: [
    { href: "/admin", label: "Akun", ikon: "M5 21v-3a4 4 0 018 0v3M9 10a3 3 0 100-6 3 3 0 000 6M17 21v-3M16 5a3 3 0 010 5" },
    { href: "/admin/keamanan", label: "Keamanan", ikon: "M5 11h14v10H5zM8 11V7a4 4 0 018 0v4" },
  ],
  tenant: [
    { href: "/tenant", label: "Organisasi", ikon: "M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6" },
  ],
};

function Ikon({ d }: { d: string }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" className="inline h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d={d} /></svg>;
}

export function AppShell({
  role,
  nama,
  sekolah,
  modeAi,
  platformAdmin = false,
  children,
}: {
  role: "siswa" | "guru" | "tenant" | "admin";
  nama: string;
  sekolah: string;
  modeAi: "model" | "demo";
  platformAdmin?: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const navItems = role === "admin" && platformAdmin
    ? [...NAV.admin, { href: "/admin/moderation", label: "Moderasi", ikon: "M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z" }]
    : NAV[role];
  const [online, setOnline] = useState(true);
  const [antrean, setAntrean] = useState(0);
  const [ukuran, setUkuran] = useState<"normal" | "besar" | "besar-2">("normal");
  const [pesan, setPesan] = useState("");

  useEffect(() => {
    queueMicrotask(() => setOnline(navigator.onLine));
    const naik = () => {
      setOnline(true);
      const hasil = sinkronkan().then((r) => {
        setAntrean(jumlahAntrean());
        if (r) setPesan("Data tanpa internet berhasil disinkronkan.");
      });
      void hasil;
    };
    const turun = () => setOnline(false);
    window.addEventListener("online", naik);
    window.addEventListener("offline", turun);
    queueMicrotask(() => void setAntrean(jumlahAntrean()));
    const tersimpan = window.localStorage.getItem("cendekarya.ukuran") as typeof ukuran | null;
    if (tersimpan) {
      queueMicrotask(() => setUkuran(tersimpan));
      document.documentElement.dataset.ukuran = tersimpan;
    }
    return () => {
      window.removeEventListener("online", naik);
      window.removeEventListener("offline", turun);
    };
  }, []);

  useEffect(() => {
    const id = setTimeout(() => setPesan(""), 6000);
    return () => clearTimeout(id);
  }, [pesan]);

  const ubahUkuran = () => {
    const urutan: typeof ukuran[] = ["normal", "besar", "besar-2"];
    const berikut = urutan[(urutan.indexOf(ukuran) + 1) % urutan.length];
    setUkuran(berikut);
    document.documentElement.dataset.ukuran = berikut;
    window.localStorage.setItem("cendekarya.ukuran", berikut);
  };

  const [menu, setMenu] = useState(false);
  // Halaman ringkasan memuat ulang datanya saat tab dibuka lagi, agar perubahan akun lain terlihat.
  const [versi, setVersi] = useState(0);
  useEffect(() => {
    if (!["/siswa", "/guru", "/admin", "/siswa/progres"].includes(pathname)) return;
    const segarkan = () => {
      if (document.visibilityState === "visible" && navigator.onLine) setVersi((v) => v + 1);
    };
    document.addEventListener("visibilitychange", segarkan);
    return () => document.removeEventListener("visibilitychange", segarkan);
  }, [pathname]);

  const keluar = async () => {
    await fetch("/api/auth", { method: "DELETE" });
    router.push("/login");
  };

  return (
    <div className="mx-auto min-h-screen w-full max-w-5xl pb-24 sm:pb-8">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="flex items-center gap-2 px-3 py-2.5 sm:px-4">
          <Link href={navItems[0].href} className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#1f45c4] text-sm font-extrabold text-[#ffd84d] shadow-sm">C</span>
            <span className="text-sm font-bold leading-tight">
              Cendekarya
              <span className="block text-[11px] font-medium text-slate-500">{sekolah}</span>
            </span>
          </Link>
          <div className="ml-auto flex items-center gap-1.5">
            <button
              onClick={ubahUkuran}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700"
              aria-label="Perbesar teks"
            >
              Aa {ukuran === "normal" ? "" : ukuran === "besar" ? "+" : "++"}
            </button>
            <button
              onClick={() => setMenu((m) => !m)}
              className="grid h-10 w-10 place-items-center rounded-lg border border-slate-300 sm:hidden"
              aria-label="Menu"
              aria-expanded={menu}
              aria-controls="menu-hp"
            >
              <Ikon d={menu ? "M6 6l12 12M18 6L6 18" : "M4 6h16M4 12h16M4 18h16"} />
            </button>
            <span
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                online ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900"
              }`}
            >
              {online ? "Tersambung" : "Tanpa internet"}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 px-3 pb-2 text-xs text-slate-600 sm:px-4">
          <span className="font-semibold text-slate-800">{nama}</span>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 capitalize">{role}</span>
          <span
            className={`rounded-full px-2 py-0.5 ${
              modeAi === "model" ? "bg-indigo-100 text-indigo-800" : "bg-amber-100 text-amber-900"
            }`}
            title={modeAi === "model" ? "Asisten AI tersambung" : "Jawaban contoh berjalan lokal"}
          >
            {modeAi === "model" ? "AI aktif" : "Contoh lokal"}
          </span>
          {antrean > 0 ? (
            <button
              onClick={async () => {
                const r = await sinkronkan();
                setAntrean(jumlahAntrean());
                setPesan(r ? "Sinkronisasi selesai." : "Belum bisa sinkron, coba lagi saat tersambung.");
              }}
              className="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-900"
            >
              {antrean} menunggu sinkron
            </button>
          ) : null}
        </div>
        {pesan ? <p className="bg-emerald-50 px-3 py-1 text-xs text-emerald-800">{pesan}</p> : null}
        <nav className="hidden flex-wrap gap-1 px-3 pb-2 sm:flex">
          {navItems.map((item) => {
            const aktif = pathname === item.href || (item.href !== navItems[0].href && pathname.startsWith(item.href + "/"));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-xl px-3 py-2 text-sm font-semibold ${
                  aktif ? "bg-amber-300 text-[#14213d]" : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                <Ikon d={item.ikon} /> {item.label}
              </Link>
            );
          })}
          <button onClick={keluar} className="ml-auto rounded-xl px-3 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50">
            Keluar
          </button>
        </nav>
        {menu ? (
          <nav id="menu-hp" className="grid gap-1 px-3 pb-3 sm:hidden">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMenu(false)}
                aria-current={pathname === item.href ? "page" : undefined}
                className={`flex min-h-11 items-center gap-2 rounded-xl px-3 font-semibold ${pathname === item.href ? "bg-amber-300 text-[#14213d]" : "text-slate-700"}`}
              >
                <Ikon d={item.ikon} /> {item.label}
              </Link>
            ))}
            <button onClick={keluar} className="flex min-h-11 items-center gap-2 px-3 font-semibold text-rose-700">
              <Ikon d="M9 4H4v16h5M15 8l4 4-4 4M19 12H9" /> Keluar
            </button>
          </nav>
        ) : null}
      </header>
      <main key={versi} id="utama" className="px-3 py-4 sm:px-4">
        {children}
      </main>
      <nav
        aria-label="Navigasi cepat"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur sm:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-flow-col auto-cols-fr gap-1 px-2 py-1.5">
          {navItems.slice(0, 4).map((item) => {
            const aktif = pathname === item.href || (item.href !== navItems[0].href && pathname.startsWith(item.href + "/"));
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={aktif ? "page" : undefined}
                className={`flex min-h-11 flex-col items-center justify-center rounded-xl px-1 py-1 text-[11px] font-semibold ${
                  aktif ? "bg-amber-300 text-[#14213d]" : "text-slate-600"
                }`}
              >
                <Ikon d={item.ikon} />
                <span className="mt-0.5 truncate max-w-full">{item.label.split(" ")[0]}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
