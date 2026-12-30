// Aturan murni (tanpa impor) agar bisa diuji langsung.
export const TOLERANSI_MS = 5_000;
export const UMUR_SESI_MS = 12 * 3600_000;
export const lewatWaktu = (expiresAt: Date | string, now = Date.now()) => now > new Date(expiresAt).getTime() + TOLERANSI_MS;
export const sesiBerlaku = (t: unknown, now = Date.now()) => typeof t === "number" && now - t >= 0 && now - t < UMUR_SESI_MS;

const MENYERAH = /(tidak|nggak|gak|ga|belum)\s*(tahu|tau|ngerti|paham|bisa)|bingung|(kasih|beri|minta)\b.*jawab\w*/gi;
export function menunjukkanUsaha(teks: string): boolean {
  const s = teks.replace(MENYERAH, " ").trim();
  if (s.endsWith("?")) return false;
  return /(sa?ya|aku) (sudah )?(coba|dapat|hitung|pilih|pakai|jawab|kira|pikir|kali|bagi|tambah|kurang)|sudah coba|jawabanku|hasilnya \S|langkah(ku| pertama)|menurut (saya|aku)|karena \S|=\s*-?\d/i.test(s);
}

const UMUM = new Set("yang dari dengan untuk bagaimana berapa hitung hitunglah tentukan hasil soal jika adalah tolong bantu jawaban jawab sebuah pada".split(" "));
const kata = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !UMUM.has(w));
export function skorMateri(m: { title: string; topic: string }, kunci: string[]): number {
  const judul = new Set(kata(`${m.title} ${m.topic}`));
  return new Set(kunci.flatMap(kata).filter((w) => judul.has(w))).size;
}

export function petunjukSoal(soal: string): string {
  if (/persen|%/i.test(soal)) return "Ubah persen menjadi pecahan per seratus, lalu tentukan persen dari apa.";
  if (/\d\s*\/\s*\d|pecahan/i.test(soal)) return "Periksa penyebutnya. Kalau berbeda, samakan dulu sebelum menghitung.";
  if (/luas|keliling|volume/i.test(soal)) return "Sebutkan bentuk bangunnya, ukuran yang diketahui, dan rumus yang cocok.";
  if (/\d*x\b.*=/i.test(soal)) return "Usahakan x sendirian: lakukan operasi yang sama di kedua ruas.";
  if (/\d\s*[-+x×*:÷]\s*\d/i.test(soal)) return "Tentukan operasinya. Kerjakan kali dan bagi lebih dulu daripada tambah dan kurang.";
  if (/gaya|kecepatan|percepatan|energi|listrik|massa/i.test(soal)) return "Tulis besaran yang diketahui beserta satuannya, lalu cari rumus yang menghubungkannya.";
  if (/sel\b|fotosintesis|organ|ekosistem|unsur|reaksi/i.test(soal)) return "Sebutkan konsep IPA yang ditanyakan, lalu jelaskan prosesnya dengan kata-katamu.";
  if (/paragraf|kalimat|sinonim|antonim|teks/i.test(soal)) return "Baca lagi kalimatnya dan garis bawahi kata kunci yang ditanyakan.";
  if (/tense|sentence|meaning|english|the\b/i.test(soal)) return "Cari keterangan waktu dan subjek kalimatnya lebih dulu.";
  if (/sejarah|proklamasi|kerajaan|perang|tahun/i.test(soal)) return "Tentukan siapa, kapan, dan di mana, lalu cari hubungan sebab akibatnya.";
  return "Tuliskan apa yang diketahui dan apa yang ditanyakan.";
}
export function balasanSoal(soal: string): string {
  const kutip = soal.length > 140 ? `${soal.slice(0, 140)}…` : soal;
  return `Soalmu: “${kutip}”. ${petunjukSoal(soal)} Apa langkah pertamamu?`;
}
