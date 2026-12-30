import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession, homePath } from "@/lib/auth";
import { providerInfo } from "@/lib/ai/adapter";
import { ensureSeed } from "@/db/seed";

export default async function HalamanAwal() {
  await ensureSeed();
  const session = await getSession();
  if (session) redirect(homePath(session.role));
  const mode = providerInfo();
  return (
    <main id="utama" className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-bold">Cendekarya</h1>
      <p className="mt-2 text-sm text-slate-700">
        Platform pembelajaran untuk siswa, guru, pengelola lembaga, dan administrator. Kelola pembelajaran,
        asesmen, konten, analitik, serta aktivitas lembaga dalam satu ruang kerja.
      </p>
      <ul className="mt-4 grid gap-2 text-sm">
        <li className="card p-3"><strong>Siswa:</strong> materi, latihan, ujian, tutor, progres, budaya, perpustakaan, dan portofolio.</li>
        <li className="card p-3"><strong>Guru:</strong> kelas, bank materi dan soal, tugas, ujian, serta analitik progres.</li>
        <li className="card p-3"><strong>Pengelola lembaga:</strong> roster, jadwal, performa, dan ringkasan keuangan tenant.</li>
        <li className="card p-3"><strong>Administrator:</strong> manajemen akun, keamanan, dan moderasi konten.</li>
        <li className="card p-3"><strong>Lima agen AI:</strong> mentor, kurator kuis, literasi budaya, moderator, dan analis progres.</li>
      </ul>
      <Link
        href="/login"
        className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-indigo-700 px-4 py-2 text-sm font-semibold text-white"
      >
        Masuk ke Cendekarya
      </Link>
      <p className="mt-4 text-xs text-slate-500">
        {mode.mode === "model" ? "Asisten AI tersambung." : "Fitur AI menggunakan mode lokal sampai penyedia AI dikonfigurasi."}
        {" "}Jawaban AI dapat keliru, jadi periksa kembali informasi penting.
      </p>
    </main>
  );
}

export const dynamic = "force-dynamic";
