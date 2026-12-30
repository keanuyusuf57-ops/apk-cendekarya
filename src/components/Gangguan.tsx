"use client";

export function Gangguan({ coba }: { coba: () => void }) {
  return (
    <div role="alert" className="mx-auto max-w-md p-6 text-center">
      <h1 className="text-lg font-bold">Halaman gagal dimuat</h1>
      <p className="mt-2 text-sm">Periksa sambungan internet, lalu coba lagi.</p>
      <button onClick={coba} className="mt-4 min-h-11 rounded-xl bg-indigo-700 px-4 font-semibold text-white">Coba lagi</button>
    </div>
  );
}
