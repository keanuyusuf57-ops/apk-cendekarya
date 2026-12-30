import Link from "next/link";

export default function TidakDitemukan() {
  return (
    <main className="mx-auto max-w-md p-6 text-center">
      <h1 className="text-lg font-bold">Halaman tidak ditemukan</h1>
      <p className="mt-2 text-sm">Alamatnya salah atau halaman sudah dipindahkan.</p>
      <Link href="/" className="mt-4 inline-block min-h-11 font-semibold underline">Kembali ke beranda</Link>
    </main>
  );
}
