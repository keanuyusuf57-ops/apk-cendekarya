import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { hashPassword } from "@/lib/auth";
import { isDemoMode, periksaEnv } from "@/lib/env";
import { withTenant } from "@/db/tenant";
import { ensureRls } from "@/db/rls";
import {
  aiUsageDaily,
  assignments,
  classes,
  cultureEntries,
  enrollments,
  examAttempts,
  examEvents,
  exams,
  materials,
  libraryItems,
  learningCategories,
  practiceLogs,
  questions,
  subjects,
  tenants,
  users,
  type UserRole,
} from "@/db/schema";

export const DEMO_PASSWORD = "cendekarya123";

type SeedQuestion = {
  subject: string;
  jenjang: string;
  topic: string;
  stem: string;
  options: string[];
  correctIndex: number;
  hints: string[];
  solution: string;
};

export const SUBJECTS = [
  "Matematika",
  "IPA",
  "IPS",
  "Bahasa Indonesia",
  "Bahasa Inggris",
  "PPKn",
  "Seni Budaya",
  "Informatika",
  "PJOK",
];
export const JENJANG = ["SD", "SMP", "SMA"];

const SEED_CATEGORIES = [
  { slug: "akademik", name: "Pelajaran sekolah", domain: "akademik" },
  { slug: "karier-minat", name: "Karier dan minat bakat", domain: "karier" },
  { slug: "usaha-digital", name: "Kewirausahaan dan keterampilan digital", domain: "keterampilan" },
  { slug: "fokus-refleksi", name: "Fokus dan refleksi belajar", domain: "kesejahteraan" },
  { slug: "dampak-sosial", name: "Proyek sosial dan lingkungan", domain: "sosial" },
  { slug: "budaya-nusantara", name: "Budaya Nusantara", domain: "budaya" },
];

const SEED_CULTURE = [
  {
    category: "rumah_adat",
    name: "Rumah Gadang",
    province: "Sumatera Barat",
    summary: "Rumah adat Minangkabau ini dikenal dengan atap bergonjong dan ruang bersama untuk keluarga.",
    content: "Kartu contoh yang ditulis untuk prototipe. Tambahkan sumber rujukan lembaga sebelum dipakai sebagai materi resmi.",
  },
  {
    category: "tarian",
    name: "Tari Saman",
    province: "Aceh",
    summary: "Tari Saman menampilkan gerak kompak yang dilakukan sambil duduk dan berkembang di masyarakat Gayo.",
    content: "Kartu contoh yang ditulis untuk prototipe. Tambahkan sumber rujukan lembaga sebelum dipakai sebagai materi resmi.",
  },
  {
    category: "kuliner",
    name: "Rendang",
    province: "Sumatera Barat",
    summary: "Rendang dibuat dengan bumbu dan proses memasak perlahan; resepnya dapat berbeda antardaerah dan keluarga.",
    content: "Kartu contoh yang ditulis untuk prototipe. Tambahkan sumber rujukan lembaga sebelum dipakai sebagai materi resmi.",
  },
];

const SEED_LIBRARY = [
  {
    type: "novel",
    title: "The Adventures of Sherlock Holmes",
    author: "Arthur Conan Doyle",
    jenjang: "SMA",
    licenseType: "public_domain" as const,
    sourceUrl: "https://www.gutenberg.org/ebooks/1661",
  },
  {
    type: "artikel",
    title: "Rumah Gadang",
    author: "Wikipedia bahasa Indonesia",
    jenjang: "SMP",
    licenseType: "open_access" as const,
    sourceUrl: "https://id.wikipedia.org/wiki/Rumah_Gadang",
  },
];

/** 90 soal contoh (3 mapel x 3 jenjang x 10), semua ditandai "belum diperiksa guru". */
export const SEED_QUESTIONS: SeedQuestion[] = [
  {
    subject: "Matematika", jenjang: "SD", topic: "Pecahan",
    stem: "Bu Ani membeli 3/4 kg gula. Ia memakai 1/4 kg untuk membuat kue. Berapa kg gula yang tersisa?",
    options: ["1/2 kg", "1/3 kg", "3/4 kg", "1 kg"], correctIndex: 0,
    hints: ["Pecahan boleh dikurangkan bila penyebutnya sudah sama.", "Kurangkan pembilangnya: 3 - 1, penyebut tetap 4.", "Coba juga sederhanakan 2/4 dengan membagi pembilang dan penyebut oleh 2."],
    solution: "3/4 - 1/4 = 2/4. Karena 2 dan 4 bisa dibagi 2, maka 2/4 = 1/2. Jadi gula yang tersisa 1/2 kg.",
  },
  {
    subject: "Matematika", jenjang: "SD", topic: "Perkalian",
    stem: "Hasil dari 25 × 8 adalah ...",
    options: ["200", "180", "205", "160"], correctIndex: 0,
    hints: ["Pecah 8 menjadi 4 × 2 agar perkaliannya ringan.", "Hitung dulu 25 × 4.", "Lalu kalikan hasilnya dengan 2."],
    solution: "25 × 8 = 25 × 4 × 2 = 100 × 2 = 200.",
  },
  {
    subject: "Matematika", jenjang: "SMP", topic: "Persamaan Linear Satu Variabel",
    stem: "Jika 3x + 5 = 20, maka nilai x adalah ...",
    options: ["5", "4", "6", "15"], correctIndex: 0,
    hints: ["Tujuannya: pisahkan variabel x di satu ruas.", "Kurangi kedua ruas dengan 5 agar ruas kanan berisi 15.", "Bagi kedua ruas dengan koefisien 3."],
    solution: "3x + 5 = 20 → 3x = 20 - 5 = 15 → x = 15/3 = 5.",
  },
  {
    subject: "Matematika", jenjang: "SMP", topic: "Teorema Pythagoras",
    stem: "Segitiga siku-siku memiliki sisi tegak 6 cm dan 8 cm. Panjang sisi miringnya adalah ...",
    options: ["10 cm", "12 cm", "14 cm", "9 cm"], correctIndex: 0,
    hints: ["Sisi miring adalah sisi terpanjang dan dihitung dengan c² = a² + b².", "Hitung 6² + 8² terlebih dahulu.", "Ambil akar kuadrat dari hasil penjumlahannya."],
    solution: "c² = 6² + 8² = 36 + 64 = 100, maka c = √100 = 10 cm.",
  },
  {
    subject: "Matematika", jenjang: "SMA", topic: "Fungsi Kuadrat",
    stem: "Titik puncak parabola y = x² - 6x + 8 adalah ...",
    options: ["(3, -1)", "(3, 1)", "(-3, -1)", "(6, 8)"], correctIndex: 0,
    hints: ["Absis puncak memakai x = -b/(2a) dengan a = 1 dan b = -6.", "Setelah x ditemukan, substitusikan ke persamaan untuk mendapat y.", "Perhatikan tanda b = -6 saat menghitung -b/(2a)."],
    solution: "x = -(-6)/(2·1) = 3. y = 3² - 6·3 + 8 = 9 - 18 + 8 = -1. Puncak (3, -1).",
  },
  {
    subject: "Matematika", jenjang: "SMA", topic: "Logaritma",
    stem: "Nilai dari log₂ 32 adalah ...",
    options: ["5", "4", "6", "10"], correctIndex: 0,
    hints: ["Logaritma menjawab: 2 pangkat berapa supaya hasilnya 32?", "Tuliskan 32 sebagai 2 pangkat n.", "Hitung pangkat tersebut."],
    solution: "32 = 2⁵, sehingga log₂ 32 = 5.",
  },
  {
    subject: "Bahasa Indonesia", jenjang: "SD", topic: "Ide Pokok Paragraf",
    stem: "Perhatikan paragraf ini: \"Setiap pagi, Dina menyiram tanaman di halaman. Ia juga membersihkan daun yang menguning. Setelah itu, Dina menata pot sesuai ukurannya.\" Ide pokok paragraf tersebut adalah ...",
    options: ["Dina merawat tanaman di halaman", "Dina menata pot sesuai ukuran", "Daun tanaman menguning", "Halaman rumah Dina luas"], correctIndex: 0,
    hints: ["Ide pokok biasanya merangkum seluruh kalimat, bukan satu detail saja.", "Cari kalimat yang mewakili semua kegiatan Dina.", "Hindari pilihan yang hanya menyebut satu kegiatan kecil."],
    solution: "Semua kalimat berbicara tentang kegiatan Dina merawat tanaman. Ide pokok: Dina merawat tanaman di halaman.",
  },
  {
    subject: "Bahasa Indonesia", jenjang: "SD", topic: "Sinonim",
    stem: "Sinonim dari kata \"rajin\" adalah ...",
    options: ["tekun", "malas", "cepat", "kuat"], correctIndex: 0,
    hints: ["Sinonim adalah kata yang maknanya mirip, bukan lawan.", "Cari kata yang maknanya gigih dan tidak mudah menyerah.", "Perhatikan satu pilihan justru bermakna lawan."],
    solution: "Rajin bermakna gigih bekerja, sinonimnya tekun. Malas adalah antonim.",
  },
  {
    subject: "Bahasa Indonesia", jenjang: "SMP", topic: "Teks Prosedur",
    stem: "Bagian teks prosedur yang berisi langkah-langkah bernomor disebut ...",
    options: ["langkah kerja", "orientasi", "penutup", "daftar isi"], correctIndex: 0,
    hints: ["Teks prosedur punya tujuan, alat, dan bagian berurutan.", "Bagian berurutan berisi instruksi yang harus dikerjakan satu per satu.", "Orientasi adalah pembuka, bukan bagian bernomor."],
    solution: "Bagian bernomor yang memuat urutan kerja disebut langkah kerja.",
  },
  {
    subject: "Bahasa Indonesia", jenjang: "SMP", topic: "Makna Kata",
    stem: "Dalam kalimat \"Hewan menyimpan lemak sebagai cadangan energi saat musim dingin\", kata \"cadangan\" bermakna ...",
    options: ["simpanan untuk keperluan kelak", "barang yang sudah dibuang", "energi yang hilang", "makanan yang busuk"], correctIndex: 0,
    hints: ["Baca kalimat sekitarnya untuk menemukan konteks kata.", "Cadangan berkaitan dengan keperluan di masa depan.", "Hindari makna yang bertentangan dengan kalimat."],
    solution: "Cadangan berarti simpanan yang dipakai bila diperlukan, yaitu untuk keperluan kelak.",
  },
  {
    subject: "Bahasa Indonesia", jenjang: "SMA", topic: "Kalimat Efektif",
    stem: "Kalimat berikut yang paling efektif adalah ...",
    options: ["Para siswa-siswa mengikuti lomba cerdas cermat di sekolah.", "Siswa-siswa mengikuti lomba cerdas cermat di sekolah.", "Para siswa mengikuti lomba cerdas cermat di dalam lingkungan sekolah mereka sendiri.", "Lomba cerdas cermat diikuti oleh para siswa-siswa."], correctIndex: 1,
    hints: ["Kalimat efektif tidak memakai kata ganda bila sudah ada kata 'para'.", "Perhatikan kata 'para' + kata berulang.", "Pilih kalimat paling ringkas tanpa pengulangan."],
    solution: "'Para' sudah menandakan banyak, jadi jangan digabung dengan kata ulang. Pilihan yang benar memakai kata ulang saja, tanpa kata para, dan paling ringkas: Siswa-siswa mengikuti lomba cerdas cermat di sekolah.",
  },
  {
    subject: "Bahasa Indonesia", jenjang: "SMA", topic: "Gaya Bahasa",
    stem: "\"Kata-katanya adalah pisau tajam yang menyayat hati.\" Gaya bahasa dalam kalimat ini adalah ...",
    options: ["metafora", "hiperbola", "personifikasi", "aliterasi"], correctIndex: 0,
    hints: ["Perhatikan apakah perbandingan memakai kata 'seperti' atau langsung menyetarakan.", "Jika disetarakan tanpa kata pembanding, gayanya adalah metafora.", "Hiperbola menekankan pemberlebihan, bukan perbandingan."],
    solution: "Kalimat langsung menyamakan kata-kata dengan pisau tanpa kata pembanding, sehingga gaya bahasanya metafora.",
  },
  {
    subject: "Bahasa Inggris", jenjang: "SD", topic: "Simple Present Tense",
    stem: "Choose the correct sentence: \"She ___ to school every day.\"",
    options: ["goes", "go", "going", "gone"], correctIndex: 0,
    hints: ["Subjek 'she' adalah orang ketiga tunggal, sehingga kata kerjanya berakhiran -s/-es.", "Kata 'go' berubah menjadi 'goes' untuk she/he/it.", "Kata 'going' butuh kata bantu seperti 'is'."],
    solution: "She goes to school every day. Kata kerja orang ketiga tunggal memakai bentuk -es: goes.",
  },
  {
    subject: "Bahasa Inggris", jenjang: "SD", topic: "Vocabulary",
    stem: "The opposite of \"big\" is ...",
    options: ["small", "tall", "long", "wide"], correctIndex: 0,
    hints: ["Opposite berarti antonym atau lawan kata.", "Carilah kata yang menyatakan ukuran kecil.", "'Tall' dan 'long' bukan lawan dari ukuran besar."],
    solution: "The opposite of big is small.",
  },
  {
    subject: "Bahasa Inggris", jenjang: "SMP", topic: "Passive Voice",
    stem: "Change into passive: \"Rina cleans the classroom every day.\"",
    options: ["The classroom is cleaned by Rina every day.", "The classroom cleans by Rina every day.", "The classroom is cleaning Rina every day.", "Rina is cleaned the classroom every day."], correctIndex: 0,
    hints: ["Kalimat pasif memakai to be + past participle (V3).", "Objek kalimat aktif menjadi subjek kalimat pasif.", "Cleans berubah menjadi is + cleaned."],
    solution: "Aktif: Rina cleans the classroom. Pasif: The classroom is cleaned by Rina every day.",
  },
  {
    subject: "Bahasa Inggris", jenjang: "SMP", topic: "Antonym",
    stem: "What is the antonym of the word \"careful\"?",
    options: ["careless", "useful", "helpful", "carefully"], correctIndex: 0,
    hints: ["Antonym adalah lawan kata.", "Akhiran -less berarti tanpa.", "'Carefully' adalah adverb, bukan lawan makna."],
    solution: "Careful berarti hati-hati; lawannya careless (tidak hati-hati).",
  },
  {
    subject: "Bahasa Inggris", jenjang: "SMA", topic: "Reading Comprehension",
    stem: "\"Although the government has built new schools in rural areas, many children still drop out because of family income.\" The best inference is ...",
    options: ["Building schools alone does not solve dropout problems.", "Rural schools are too expensive.", "Children dislike studying in rural areas.", "The government has not built any schools."], correctIndex: 0,
    hints: ["Inference bukan informasi tersurat, tapi kesimpulan dari hubungan antar klausa.", "Perhatikan kontras 'although' dan penyebab 'because of'.", "Cari jawaban yang menyatukan dua penyebab berbeda."],
    solution: "Kalimat menunjukkan dua penyebab berbeda (sarana dan pendapatan keluarga), sehingga kesimpulannya: pembangunan sekolah saja belum menyelesaikan masalah putus sekolah.",
  },
  {
    subject: "Bahasa Inggris", jenjang: "SMA", topic: "Reported Speech",
    stem: "Change into reported speech: \"I will finish my homework tonight,\" he said.",
    options: ["He said that he would finish his homework that night.", "He says he will finish his homework tonight.", "He said that I will finish my homework tonight.", "He said he finish his homework that night."], correctIndex: 0,
    hints: ["Reported speech mundur satu tingkat waktu: will menjadi would.", "Ganti kata ganti orang: I menjadi he, my menjadi his.", "Kata 'tonight' berubah menjadi 'that night'."],
    solution: "\"I will finish my homework tonight\" → He said that he would finish his homework that night.",
  },
  // ── Matematika SD (8 soal tambahan → total 10) ─────────────────────────────
  {
    subject: "Matematika", jenjang: "SD", topic: "Penjumlahan",
    stem: "Di perpustakaan ada 145 buku cerita dan 238 buku pelajaran. Berapa jumlah seluruh buku tersebut?",
    options: ["383", "373", "393", "363"], correctIndex: 0,
    hints: ["Jumlahkan satuan, puluhan, dan ratusan secara berurutan.", "5 + 8 = 13, tulis 3 dan simpan 1 ke puluhan.", "Tambahkan simpanan 1 ke 4 + 3, lalu jumlahkan ratusan 1 + 2."],
    solution: "145 + 238 = 383. Jadi jumlah seluruh buku ada 383 buku.",
  },
  {
    subject: "Matematika", jenjang: "SD", topic: "Pembagian",
    stem: "Sebanyak 96 permen dibagikan sama rata kepada 8 anak. Berapa permen yang diterima setiap anak?",
    options: ["12", "11", "14", "16"], correctIndex: 0,
    hints: ["Pecah 96 menjadi 80 + 16 agar mudah dibagi 8.", "Hitung 80 ÷ 8 dan 16 ÷ 8.", "Jumlahkan kedua hasil pembagian tersebut."],
    solution: "96 ÷ 8 = (80 ÷ 8) + (16 ÷ 8) = 10 + 2 = 12 permen.",
  },
  {
    subject: "Matematika", jenjang: "SD", topic: "Keliling Persegi Panjang",
    stem: "Sebuah taman berbentuk persegi panjang dengan panjang 12 m dan lebar 7 m. Berapa keliling taman tersebut?",
    options: ["38 m", "19 m", "84 m", "34 m"], correctIndex: 0,
    hints: ["Keliling adalah jumlah panjang keempat sisi.", "Gunakan rumus K = 2 × (panjang + lebar).", "Hitung dulu 12 + 7, lalu kalikan dengan 2."],
    solution: "K = 2 × (12 + 7) = 2 × 19 = 38 m.",
  },
  {
    subject: "Matematika", jenjang: "SD", topic: "Luas Persegi",
    stem: "Lantai kamar berbentuk persegi dengan panjang sisi 9 m. Berapa luas lantai tersebut?",
    options: ["81 m²", "36 m²", "18 m²", "72 m²"], correctIndex: 0,
    hints: ["Bedakan rumus keliling dan luas persegi.", "Luas persegi = sisi × sisi.", "Hitung 9 × 9."],
    solution: "Luas = 9 × 9 = 81 m².",
  },
  {
    subject: "Matematika", jenjang: "SD", topic: "KPK",
    stem: "Kelipatan Persekutuan Terkecil (KPK) dari 6 dan 8 adalah ...",
    options: ["24", "12", "16", "48"], correctIndex: 0,
    hints: ["Tuliskan kelipatan 6: 6, 12, 18, 24, ...", "Tuliskan kelipatan 8: 8, 16, 24, ...", "Ambil bilangan sama yang paling kecil."],
    solution: "Kelipatan persekutuan terkecil dari 6 dan 8 adalah 24.",
  },
  {
    subject: "Matematika", jenjang: "SD", topic: "FPB",
    stem: "Faktor Persekutuan Terbesar (FPB) dari 18 dan 24 adalah ...",
    options: ["6", "3", "12", "8"], correctIndex: 0,
    hints: ["Daftar faktor dari 18 dan faktor dari 24.", "Cari faktor yang sama pada keduanya.", "Pilih yang nilainya paling besar."],
    solution: "Faktor 18: 1, 2, 3, 6, 9, 18. Faktor 24: 1, 2, 3, 4, 6, 8, 12, 24. FPB = 6.",
  },
  {
    subject: "Matematika", jenjang: "SD", topic: "Satuan Waktu",
    stem: "2 jam 25 menit sama dengan ... menit.",
    options: ["145", "125", "135", "155"], correctIndex: 0,
    hints: ["Ingat bahwa 1 jam = 60 menit.", "Ubah 2 jam ke menit dengan 2 × 60.", "Tambahkan 25 menit ke hasilnya."],
    solution: "2 × 60 + 25 = 120 + 25 = 145 menit.",
  },
  {
    subject: "Matematika", jenjang: "SD", topic: "Persentase",
    stem: "Dari 40 siswa di kelas, 25% menyukai olahraga renang. Berapa banyak siswa yang menyukai renang?",
    options: ["10 siswa", "8 siswa", "12 siswa", "15 siswa"], correctIndex: 0,
    hints: ["25% sama dengan pecahan 1/4.", "Untuk mencari 1/4 dari 40, bagi 40 dengan 4.", "Periksa ulang: 10 × 4 = 40."],
    solution: "25% × 40 = (25/100) × 40 = (1/4) × 40 = 10 siswa.",
  },
  // ── Matematika SMP (8 soal tambahan → total 10) ────────────────────────────
  {
    subject: "Matematika", jenjang: "SMP", topic: "Bilangan Bulat",
    stem: "Hasil dari -12 + 7 × 4 adalah ...",
    options: ["16", "-20", "40", "-16"], correctIndex: 0,
    hints: ["Ikuti urutan operasi: perkalian dikerjakan lebih dulu daripada penjumlahan.", "Hitung 7 × 4 terlebih dahulu.", "Lalu tambahkan -12 dengan hasilnya."],
    solution: "-12 + (7 × 4) = -12 + 28 = 16.",
  },
  {
    subject: "Matematika", jenjang: "SMP", topic: "Perbandingan",
    stem: "Harga 3 buku tulis adalah Rp15.000. Berapa harga 7 buku tulis yang sama?",
    options: ["Rp35.000", "Rp30.000", "Rp45.000", "Rp25.000"], correctIndex: 0,
    hints: ["Cari harga 1 buku terlebih dahulu.", "Bagi Rp15.000 dengan 3.", "Kalikan harga satuan tersebut dengan 7."],
    solution: "Harga 1 buku = 15.000 ÷ 3 = Rp5.000. Harga 7 buku = 7 × 5.000 = Rp35.000.",
  },
  {
    subject: "Matematika", jenjang: "SMP", topic: "Aritmetika Sosial",
    stem: "Sebuah jaket berharga Rp200.000 mendapat diskon 15%. Berapa harga yang harus dibayar?",
    options: ["Rp170.000", "Rp185.000", "Rp165.000", "Rp175.000"], correctIndex: 0,
    hints: ["Hitung besar potongan: 15% × Rp200.000.", "10% dari Rp200.000 adalah Rp20.000, lalu 5% adalah Rp10.000.", "Kurangkan potongan dari harga awal."],
    solution: "Diskon = 15% × 200.000 = Rp30.000. Harga bayar = 200.000 - 30.000 = Rp170.000.",
  },
  {
    subject: "Matematika", jenjang: "SMP", topic: "Aljabar",
    stem: "Bentuk sederhana dari 4a + 3b - 2a + 5b adalah ...",
    options: ["2a + 8b", "6a + 8b", "2a + 2b", "6a + 2b"], correctIndex: 0,
    hints: ["Kelompokkan suku yang variabelnya sama.", "Hitung koefisien a: 4a - 2a.", "Hitung koefisien b: 3b + 5b."],
    solution: "(4a - 2a) + (3b + 5b) = 2a + 8b.",
  },
  {
    subject: "Matematika", jenjang: "SMP", topic: "Luas Lingkaran",
    stem: "Sebuah lingkaran memiliki jari-jari 7 cm (π = 22/7). Berapa luas lingkaran tersebut?",
    options: ["154 cm²", "44 cm²", "88 cm²", "147 cm²"], correctIndex: 0,
    hints: ["Gunakan rumus luas lingkaran L = π × r².", "Masukkan r = 7 dan π = 22/7.", "Coret satu angka 7 di pembilang dan penyebut sebelum mengalikan."],
    solution: "L = (22/7) × 7 × 7 = 22 × 7 = 154 cm².",
  },
  {
    subject: "Matematika", jenjang: "SMP", topic: "Statistika",
    stem: "Nilai ulangan Raka adalah 7, 8, 9, 6, dan 10. Berapa rata-rata nilai Raka?",
    options: ["8", "7", "8,5", "9"], correctIndex: 0,
    hints: ["Rata-rata = jumlah seluruh data ÷ banyaknya data.", "Jumlahkan 7 + 8 + 9 + 6 + 10.", "Bagi hasilnya dengan 5."],
    solution: "Jumlah = 40. Rata-rata = 40 ÷ 5 = 8.",
  },
  {
    subject: "Matematika", jenjang: "SMP", topic: "Peluang",
    stem: "Sebuah dadu bersisi enam dilempar sekali. Peluang munculnya mata dadu bilangan genap adalah ...",
    options: ["1/2", "1/3", "2/3", "1/6"], correctIndex: 0,
    hints: ["Ruang sampel dadu adalah {1, 2, 3, 4, 5, 6} (6 kemungkinan).", "Bilangan genap pada dadu adalah {2, 4, 6}.", "Peluang = banyak kejadian ÷ banyak ruang sampel, lalu sederhanakan."],
    solution: "Kejadian genap = 3, ruang sampel = 6. Peluang = 3/6 = 1/2.",
  },
  {
    subject: "Matematika", jenjang: "SMP", topic: "Bangun Ruang",
    stem: "Sebuah balok berukuran panjang 10 cm, lebar 4 cm, dan tinggi 5 cm. Berapa volumenya?",
    options: ["200 cm³", "190 cm³", "100 cm³", "220 cm³"], correctIndex: 0,
    hints: ["Volume balok = panjang × lebar × tinggi.", "Kalikan 10 × 4 terlebih dahulu.", "Kalikan hasilnya dengan 5."],
    solution: "V = 10 × 4 × 5 = 200 cm³.",
  },
  // ── Matematika SMA (8 soal tambahan → total 10) ────────────────────────────
  {
    subject: "Matematika", jenjang: "SMA", topic: "Barisan Aritmetika",
    stem: "Diketahui barisan aritmetika 4, 7, 10, 13, ... Suku ke-10 barisan tersebut adalah ...",
    options: ["31", "30", "34", "28"], correctIndex: 0,
    hints: ["Tentukan suku pertama (a) dan beda (b).", "Gunakan rumus Uₙ = a + (n - 1)b.", "Substitusikan a = 4, b = 3, dan n = 10."],
    solution: "U₁₀ = 4 + (10 - 1) × 3 = 4 + 27 = 31.",
  },
  {
    subject: "Matematika", jenjang: "SMA", topic: "Turunan Fungsi",
    stem: "Turunan pertama dari f(x) = 3x² - 4x + 5 adalah ...",
    options: ["6x - 4", "3x - 4", "6x + 5", "6x² - 4"], correctIndex: 0,
    hints: ["Gunakan aturan pangkat: turunan axⁿ adalah n·axⁿ⁻¹.", "Turunan dari -4x adalah -4.", "Turunan dari konstanta 5 adalah 0."],
    solution: "f'(x) = 2·3x¹ - 4 + 0 = 6x - 4.",
  },
  {
    subject: "Matematika", jenjang: "SMA", topic: "Integral Tak Tentu",
    stem: "Hasil dari ∫ (2x + 3) dx adalah ...",
    options: ["x² + 3x + C", "2x² + 3x + C", "x² + 3 + C", "2 + C"], correctIndex: 0,
    hints: ["Integral axⁿ adalah (a/(n+1))xⁿ⁺¹.", "Integral dari 2x adalah (2/2)x² = x².", "Jangan lupa tambahkan konstanta integrasi C."],
    solution: "∫ (2x + 3) dx = x² + 3x + C.",
  },
  {
    subject: "Matematika", jenjang: "SMA", topic: "Trigonometri",
    stem: "Nilai dari sin 30° + cos 60° adalah ...",
    options: ["1", "1/2", "√3", "0"], correctIndex: 0,
    hints: ["Ingat nilai sudut istimewa: sin 30° = 1/2.", "Nilai cos 60° juga sama dengan sin 30°.", "Jumlahkan kedua nilai tersebut."],
    solution: "sin 30° + cos 60° = 1/2 + 1/2 = 1.",
  },
  {
    subject: "Matematika", jenjang: "SMA", topic: "Limit Fungsi",
    stem: "Nilai dari lim (x → 2) (x² - 4) / (x - 2) adalah ...",
    options: ["4", "2", "0", "8"], correctIndex: 0,
    hints: ["Jika langsung disubstitusi x = 2 hasilnya 0/0 (bentuk tak tentu).", "Faktorkan pembilang: x² - 4 = (x - 2)(x + 2).", "Sederhanakan faktor (x - 2), lalu substitusi x = 2."],
    solution: "(x² - 4)/(x - 2) = x + 2 untuk x ≠ 2. Saat x → 2, nilainya 2 + 2 = 4.",
  },
  {
    subject: "Matematika", jenjang: "SMA", topic: "Kombinatorika",
    stem: "Banyak cara memilih 2 siswa dari 5 siswa untuk menjadi perwakilan lomba adalah ...",
    options: ["10", "20", "25", "12"], correctIndex: 0,
    hints: ["Urutan pemilihan tidak diperhatikan, jadi gunakan kombinasi C(n, r).", "Rumus C(5, 2) = 5! / (2! × 3!).", "Hitung (5 × 4) ÷ (2 × 1)."],
    solution: "C(5, 2) = (5 × 4) / 2 = 10 cara.",
  },
  {
    subject: "Matematika", jenjang: "SMA", topic: "Matriks",
    stem: "Determinan dari matriks [[2, 3], [1, 5]] adalah ...",
    options: ["7", "13", "10", "-7"], correctIndex: 0,
    hints: ["Untuk matriks [[a, b], [c, d]], determinannya ad - bc.", "Hitung perkalian diagonal utama: 2 × 5.", "Kurangkan hasil perkalian diagonal samping: 3 × 1."],
    solution: "det = (2 × 5) - (3 × 1) = 10 - 3 = 7.",
  },
  {
    subject: "Matematika", jenjang: "SMA", topic: "Eksponen",
    stem: "Nilai dari 2³ × 2⁴ ÷ 2⁵ adalah ...",
    options: ["4", "2", "8", "16"], correctIndex: 0,
    hints: ["Untuk basis sama, perkalian menambah pangkat dan pembagian mengurangi pangkat.", "Hitung pangkat: 3 + 4 - 5.", "Hitung 2 pangkat hasil tersebut."],
    solution: "2^(3 + 4 - 5) = 2² = 4.",
  },
  // ── Bahasa Indonesia SD (8 soal tambahan → total 10) ───────────────────────
  {
    subject: "Bahasa Indonesia", jenjang: "SD", topic: "Antonim",
    stem: "Lawan kata (antonim) dari \"luas\" adalah ...",
    options: ["sempit", "besar", "lebar", "tinggi"], correctIndex: 0,
    hints: ["Antonim berarti kata yang maknanya berlawanan.", "Cari kata yang menggambarkan ruang kecil.", "'Besar' dan 'lebar' justru mirip maknanya dengan 'luas'."],
    solution: "Antonim dari luas adalah sempit.",
  },
  {
    subject: "Bahasa Indonesia", jenjang: "SD", topic: "Tanda Baca",
    stem: "Tanda baca yang tepat untuk mengakhiri kalimat tanya \"Di mana kamu tinggal___\" adalah ...",
    options: ["tanda tanya (?)", "tanda seru (!)", "tanda titik (.)", "tanda koma (,)"], correctIndex: 0,
    hints: ["Perhatikan kata 'Di mana' di awal kalimat.", "Kalimat tersebut menanyakan sesuatu.", "Gunakan tanda baca khusus pertanyaan."],
    solution: "Kalimat tanya diakhiri dengan tanda tanya (?).",
  },
  {
    subject: "Bahasa Indonesia", jenjang: "SD", topic: "Huruf Kapital",
    stem: "Penulisan kalimat yang menggunakan huruf kapital dengan benar adalah ...",
    options: ["Hari Senin, Budi pergi ke Bandung.", "hari senin, budi pergi ke bandung.", "Hari senin, Budi pergi ke bandung.", "Hari Senin, budi pergi Ke Bandung."], correctIndex: 0,
    hints: ["Huruf kapital dipakai di awal kalimat.", "Nama hari, nama orang, dan nama kota diawali huruf kapital.", "Kata depan 'ke' ditulis huruf kecil di tengah kalimat."],
    solution: "Awal kalimat, nama hari (Senin), nama orang (Budi), dan nama kota (Bandung) memakai huruf kapital.",
  },
  {
    subject: "Bahasa Indonesia", jenjang: "SD", topic: "Kata Baku",
    stem: "Bentuk baku dari kata \"apotik\" adalah ...",
    options: ["apotek", "apotheek", "apotick", "apoteek"], correctIndex: 0,
    hints: ["Periksa penulisan sesuai KBBI.", "Huruf vokal kedua menggunakan 'e', bukan 'i'.", "Contoh turunannya adalah 'apoteker'."],
    solution: "Penulisan baku menurut KBBI adalah 'apotek'.",
  },
  {
    subject: "Bahasa Indonesia", jenjang: "SD", topic: "Kalimat Ajakan",
    stem: "Manakah yang termasuk kalimat ajakan?",
    options: ["Ayo, kita jaga kebersihan kelas bersama-sama!", "Kelas kita terlihat bersih hari ini.", "Siapa yang bertugas piket pagi ini?", "Adik sedang menyapu halaman rumah."], correctIndex: 0,
    hints: ["Kalimat ajakan biasanya memakai kata 'ayo' atau 'mari'.", "Kalimat berita hanya menyampaikan informasi.", "Kalimat tanya meminta jawaban."],
    solution: "Kalimat 'Ayo, kita jaga kebersihan kelas bersama-sama!' adalah kalimat ajakan.",
  },
  {
    subject: "Bahasa Indonesia", jenjang: "SD", topic: "Kata Tanya",
    stem: "Kata tanya yang tepat untuk menanyakan waktu kejadian adalah ...",
    options: ["Kapan", "Siapa", "Di mana", "Mengapa"], correctIndex: 0,
    hints: ["'Siapa' menanyakan orang dan 'Di mana' menanyakan tempat.", "'Mengapa' menanyakan alasan.", "Pilih kata tanya untuk hari, jam, atau tanggal."],
    solution: "Kata tanya untuk menanyakan waktu adalah 'Kapan'.",
  },
  {
    subject: "Bahasa Indonesia", jenjang: "SD", topic: "Fabel",
    stem: "Cerita fiksi yang tokoh-tokohnya berupa hewan yang berperilaku seperti manusia disebut ...",
    options: ["fabel", "biografi", "laporan", "pantun"], correctIndex: 0,
    hints: ["Ingat cerita seperti 'Kancil dan Buaya'.", "Biografi berisi kisah nyata seseorang.", "Pilih istilah khusus untuk cerita hewan."],
    solution: "Cerita hewan yang berperilaku seperti manusia disebut fabel.",
  },
  {
    subject: "Bahasa Indonesia", jenjang: "SD", topic: "Pantun",
    stem: "Dalam pantun empat baris, baris pertama dan kedua disebut ...",
    options: ["sampiran", "isi", "amanat", "judul"], correctIndex: 0,
    hints: ["Pantun terdiri atas dua bagian utama: pembuka dan pesan.", "Baris 3 dan 4 merupakan bagian isi.", "Apa nama bagian pengantar pada baris 1 dan 2?"],
    solution: "Baris pertama dan kedua pada pantun disebut sampiran.",
  },
  // ── Bahasa Indonesia SMP (8 soal tambahan → total 10) ──────────────────────
  {
    subject: "Bahasa Indonesia", jenjang: "SMP", topic: "Teks Eksposisi",
    stem: "Tujuan utama teks eksposisi adalah ...",
    options: ["memaparkan informasi atau pendapat beserta alasannya", "menghibur pembaca dengan kisah lucu", "menggambarkan objek seolah terlihat jelas", "menceritakan urutan peristiwa sejarah"], correctIndex: 0,
    hints: ["Eksposisi bersifat informatif dan logis.", "Berbeda dengan narasi yang berfokus pada alur cerita.", "Teks ini memuat tesis dan argumentasi."],
    solution: "Teks eksposisi bertujuan memaparkan informasi atau pendapat yang didukung alasan/data.",
  },
  {
    subject: "Bahasa Indonesia", jenjang: "SMP", topic: "Kalimat Pasif",
    stem: "Kalimat berikut yang merupakan kalimat pasif adalah ...",
    options: ["Buku itu dibaca oleh Sinta di perpustakaan.", "Sinta membaca buku itu di perpustakaan.", "Sinta meminjam dua buku cerita baru.", "Adik menulis puisi bertema alam."], correctIndex: 0,
    hints: ["Perhatikan imbuhan pada kata kerja (predikat).", "Kalimat pasif umumnya memakai kata kerja berawalan di- atau ter-.", "Subjek kalimat pasif dikenai pekerjaan."],
    solution: "'Buku itu dibaca oleh Sinta...' adalah kalimat pasif karena predikatnya berawalan di-.",
  },
  {
    subject: "Bahasa Indonesia", jenjang: "SMP", topic: "Konjungsi",
    stem: "Kalimat \"Rani tetap berangkat sekolah ___ hujan turun sangat deras.\" Konjungsi yang tepat adalah ...",
    options: ["meskipun", "karena", "sehingga", "dan"], correctIndex: 0,
    hints: ["Hubungan kedua klausa bersifat pertentangan.", "Jika hujan deras, biasanya orang menunda berangkat.", "Pilih konjungsi konsesif/pertentangan."],
    solution: "Konjungsi yang menyatakan pertentangan adalah 'meskipun'.",
  },
  {
    subject: "Bahasa Indonesia", jenjang: "SMP", topic: "Teks Berita",
    stem: "Unsur teks berita \"5W + 1H\" yang menanyakan proses terjadinya peristiwa adalah ...",
    options: ["Bagaimana (How)", "Siapa (Who)", "Kapan (When)", "Di mana (Where)"], correctIndex: 0,
    hints: ["Who = orang, When = waktu, Where = tempat.", "Proses atau kronologi dijelaskan oleh unsur '1H'.", "Pilih padanan bahasa Indonesia dari 'How'."],
    solution: "Unsur yang menjelaskan proses terjadinya peristiwa adalah Bagaimana (How).",
  },
  {
    subject: "Bahasa Indonesia", jenjang: "SMP", topic: "Imbuhan",
    stem: "Kata \"bermain\" mendapat imbuhan awalan (prefiks) ...",
    options: ["ber-", "me-", "di-", "ter-"], correctIndex: 0,
    hints: ["Tentukan kata dasarnya terlebih dahulu.", "Kata dasarnya adalah 'main'.", "Bagian yang menempel di depan kata dasar adalah prefiksnya."],
    solution: "'bermain' terdiri atas prefiks 'ber-' + kata dasar 'main'.",
  },
  {
    subject: "Bahasa Indonesia", jenjang: "SMP", topic: "Paragraf Deduktif",
    stem: "Paragraf yang kalimat utamanya terletak di awal paragraf disebut paragraf ...",
    options: ["deduktif", "induktif", "campuran", "naratif"], correctIndex: 0,
    hints: ["Ingat pasangan istilah deduktif dan induktif.", "Induktif memiliki kalimat utama di akhir.", "Pilih kebalikan dari induktif."],
    solution: "Paragraf dengan kalimat utama di awal disebut paragraf deduktif.",
  },
  {
    subject: "Bahasa Indonesia", jenjang: "SMP", topic: "Fakta dan Opini",
    stem: "Kalimat berikut yang merupakan fakta adalah ...",
    options: ["Indonesia merdeka pada tanggal 17 Agustus 1945.", "Pantai itu adalah tempat paling indah di dunia.", "Menurut saya, matematika adalah pelajaran tersulit.", "Film tersebut pasti disukai semua remaja."], correctIndex: 0,
    hints: ["Fakta dapat dibuktikan kebenarannya secara objektif.", "Opini berisi pendapat, perasaan, atau penilaian.", "Perhatikan mana kalimat yang memuat data sejarah pasti."],
    solution: "Tanggal kemerdekaan Indonesia dapat diverifikasi secara objektif sehingga merupakan fakta.",
  },
  {
    subject: "Bahasa Indonesia", jenjang: "SMP", topic: "Amanat Cerita",
    stem: "Pesan moral yang ingin disampaikan penulis kepada pembaca dalam sebuah cerita disebut ...",
    options: ["amanat", "latar", "alur", "tokoh"], correctIndex: 0,
    hints: ["Latar berkaitan dengan waktu dan tempat.", "Alur adalah jalan cerita.", "Pilih unsur intrinsik yang berupa pesan kebaikan."],
    solution: "Pesan moral dalam cerita disebut amanat.",
  },
  // ── Bahasa Indonesia SMA (8 soal tambahan → total 10) ──────────────────────
  {
    subject: "Bahasa Indonesia", jenjang: "SMA", topic: "Teks Argumentasi",
    stem: "Ciri utama paragraf argumentasi yang membedakannya dari narasi adalah ...",
    options: ["didukung bukti dan alasan logis untuk meyakinkan pembaca", "memiliki konflik dan resolusi antar tokoh", "disusun menurut urutan waktu kejadian", "lebih banyak memakai dialog imajinatif"], correctIndex: 0,
    hints: ["Narasi menekankan cerita dan alur waktu.", "Argumentasi bertujuan memengaruhi pendapat pembaca secara rasional.", "Cari pilihan yang menyebut bukti dan alasan logis."],
    solution: "Paragraf argumentasi ditandai oleh penggunaan data, bukti, dan alasan logis.",
  },
  {
    subject: "Bahasa Indonesia", jenjang: "SMA", topic: "Kata Baku",
    stem: "Manakah kelompok kata yang seluruhnya baku menurut KBBI?",
    options: ["analisis, risiko, kualitas", "analisa, resiko, kwalitas", "analisis, resiko, kualitas", "analisa, risiko, kwalitas"], correctIndex: 0,
    hints: ["Bentuk baku dari 'analisa' adalah 'analisis'.", "Bentuk baku dari 'resiko' adalah 'risiko'.", "Periksa pula penulisan baku dari 'kwalitas'."],
    solution: "Menurut KBBI, bentuk bakunya adalah analisis, risiko, dan kualitas.",
  },
  {
    subject: "Bahasa Indonesia", jenjang: "SMA", topic: "Kohesi dan Koherensi",
    stem: "Kepaduan makna antar kalimat dalam satu paragraf sehingga membentuk gagasan yang utuh disebut ...",
    options: ["koherensi", "diksi", "majas", "prefiks"], correctIndex: 0,
    hints: ["Bedakan kohesi (keterkaitan bentuk/kata) dan keterpaduan makna.", "Diksi adalah pilihan kata.", "Pilih istilah yang merujuk pada keutuhan makna paragraf."],
    solution: "Kepaduan makna antar kalimat dalam paragraf disebut koherensi.",
  },
  {
    subject: "Bahasa Indonesia", jenjang: "SMA", topic: "Majas Personifikasi",
    stem: "Manakah kalimat yang menggunakan majas personifikasi?",
    options: ["Angin malam berbisik lembut di antara dedaunan.", "Suaranya menggelegar membelah angkasa.", "Dia adalah bintang kelas di sekolah kami.", "Pena itu tidak pernah salah menulis."], correctIndex: 0,
    hints: ["Personifikasi memberi sifat manusia pada benda mati.", "Cari benda mati yang melakukan aktivitas seperti manusia.", "'Berbisik' biasanya dilakukan oleh manusia."],
    solution: "'Angin malam berbisik' memberi sifat manusia kepada angin, sehingga termasuk personifikasi.",
  },
  {
    subject: "Bahasa Indonesia", jenjang: "SMA", topic: "Surat Lamaran Kerja",
    stem: "Penulisan tempat dan tanggal surat yang sesuai kaidah bahasa Indonesia adalah ...",
    options: ["Semarang, 12 Januari 2027", "Semarang, 12-01-2027.", "Semarang: 12 Januari 2027", "Semarang 12 Januari 2027."], correctIndex: 0,
    hints: ["Pisahkan nama kota dan tanggal dengan tanda koma (,).", "Tuliskan nama bulan dengan huruf, bukan angka.", "Jangan akhiri baris tempat dan tanggal dengan tanda titik."],
    solution: "Kaidah yang benar: 'Semarang, 12 Januari 2027' (koma setelah kota, bulan huruf, tanpa titik di akhir).",
  },
  {
    subject: "Bahasa Indonesia", jenjang: "SMA", topic: "Teks Editorial",
    stem: "Teks editorial dalam surat kabar berisi pandangan redaksi terhadap ...",
    options: ["isu aktual yang sedang hangat diperbincangkan", "jadwal tayang program televisi mingguan", "iklan produk dari perusahaan mitra", "biografi tokoh sejarah abad ke-19"], correctIndex: 0,
    hints: ["Editorial biasanya muncul di halaman opini.", "Topiknya berkaitan dengan peristiwa yang baru terjadi.", "Pilih jawaban yang menyebut isu aktual."],
    solution: "Teks editorial membahas isu aktual yang menjadi perhatian masyarakat.",
  },
  {
    subject: "Bahasa Indonesia", jenjang: "SMA", topic: "Kalimat Majemuk Bertingkat",
    stem: "Manakah yang termasuk kalimat majemuk bertingkat?",
    options: ["Kami tetap berdiskusi walaupun listrik di ruangan padam.", "Ayah membaca koran dan ibu menyeduh teh.", "Raka suka bermain catur, tetapi adiknya lebih suka futsal.", "Dina rajin menabung atau ia membeli buku bekas."], correctIndex: 0,
    hints: ["Kalimat majemuk setara memakai konjungsi seperti 'dan', 'atau', 'tetapi'.", "Kalimat majemuk bertingkat memiliki induk kalimat dan anak kalimat.", "Cari konjungsi subordinatif seperti 'walaupun'."],
    solution: "Konjungsi 'walaupun' menghubungkan induk kalimat dengan anak kalimat keterangan konsesif.",
  },
  {
    subject: "Bahasa Indonesia", jenjang: "SMA", topic: "Resensi Buku",
    stem: "Bagian resensi yang memuat kelebihan dan kekurangan sebuah buku disebut ...",
    options: ["penilaian atau evaluasi", "identitas buku", "daftar pustaka", "kata pengantar"], correctIndex: 0,
    hints: ["Identitas buku memuat judul, penulis, penerbit, dan jumlah halaman.", "Resensi bertujuan memberi pertimbangan kepada calon pembaca.", "Pilih bagian yang berisi kritik membangun atas buku."],
    solution: "Bagian kelebihan dan kekurangan buku dalam resensi disebut penilaian/evaluasi.",
  },
  // ── Bahasa Inggris SD (8 soal tambahan → total 10) ─────────────────────────
  {
    subject: "Bahasa Inggris", jenjang: "SD", topic: "To Be",
    stem: "Choose the correct word: \"They ___ my classmates.\"",
    options: ["are", "is", "am", "be"], correctIndex: 0,
    hints: ["Look at the subject 'They' (more than one person).", "Use 'am' for I, 'is' for he/she/it.", "Which form of 'to be' is used for we/you/they?"],
    solution: "For plural subject 'They', we use 'are': They are my classmates.",
  },
  {
    subject: "Bahasa Inggris", jenjang: "SD", topic: "Articles",
    stem: "Fill in the blank: \"I have ___ apple in my bag.\"",
    options: ["an", "a", "two", "are"], correctIndex: 0,
    hints: ["Look at the first sound of the word 'apple'.", "'Apple' starts with a vowel sound (a).", "Use 'an' before singular nouns starting with a vowel sound."],
    solution: "Because 'apple' starts with a vowel sound, use 'an': I have an apple in my bag.",
  },
  {
    subject: "Bahasa Inggris", jenjang: "SD", topic: "Plural Nouns",
    stem: "What is the plural form of \"book\"?",
    options: ["books", "bookes", "book", "bookies"], correctIndex: 0,
    hints: ["Most regular English nouns add -s to become plural.", "Check whether 'book' ends in s, x, ch, or sh.", "Just add a single letter at the end."],
    solution: "The plural form of 'book' is 'books'.",
  },
  {
    subject: "Bahasa Inggris", jenjang: "SD", topic: "Days of the Week",
    stem: "What day comes after Wednesday?",
    options: ["Thursday", "Tuesday", "Friday", "Monday"], correctIndex: 0,
    hints: ["Recite the days in order: Monday, Tuesday, Wednesday, ...", "Tuesday comes before Wednesday.", "Choose the fourth day of the week."],
    solution: "The day after Wednesday is Thursday.",
  },
  {
    subject: "Bahasa Inggris", jenjang: "SD", topic: "Prepositions of Place",
    stem: "\"The cat is ___ the table.\" (Kucing itu berada di bawah meja.)",
    options: ["under", "on", "behind", "next to"], correctIndex: 0,
    hints: ["'On' means di atas (touching the surface).", "'Behind' means di belakang.", "Which preposition means di bawah?"],
    solution: "'Under' means 'di bawah'.",
  },
  {
    subject: "Bahasa Inggris", jenjang: "SD", topic: "Colors",
    stem: "What color do you get when you mix blue and yellow?",
    options: ["green", "purple", "orange", "brown"], correctIndex: 0,
    hints: ["Blue + red = purple, red + yellow = orange.", "Think about the color of leaves and grass.", "Which color matches?"],
    solution: "Mixing blue and yellow makes green.",
  },
  {
    subject: "Bahasa Inggris", jenjang: "SD", topic: "Possessive Adjectives",
    stem: "Choose the correct word: \"This is Rani. ___ favorite subject is Math.\"",
    options: ["Her", "His", "Their", "Our"], correctIndex: 0,
    hints: ["Rani is a girl (singular, female).", "Use 'his' for a boy and 'their' for more than one person.", "Choose the possessive adjective for 'she'."],
    solution: "For 'she' (Rani), the possessive adjective is 'Her'.",
  },
  {
    subject: "Bahasa Inggris", jenjang: "SD", topic: "Greetings",
    stem: "What do you say when you meet your teacher at 7:00 a.m.?",
    options: ["Good morning", "Good night", "Good evening", "Goodbye"], correctIndex: 0,
    hints: ["7:00 a.m. is in the morning.", "'Good night' is used before sleeping.", "Pick the morning greeting."],
    solution: "At 7:00 a.m., the correct greeting is 'Good morning'.",
  },
  // ── Bahasa Inggris SMP (8 soal tambahan → total 10) ────────────────────────
  {
    subject: "Bahasa Inggris", jenjang: "SMP", topic: "Simple Past Tense",
    stem: "Choose the correct verb: \"Yesterday, we ___ to the museum.\"",
    options: ["went", "go", "goes", "going"], correctIndex: 0,
    hints: ["Look at the time marker 'Yesterday'.", "You need the past tense (V2) of 'go'.", "'Go' is an irregular verb."],
    solution: "The past tense of 'go' is 'went': Yesterday, we went to the museum.",
  },
  {
    subject: "Bahasa Inggris", jenjang: "SMP", topic: "Comparative Degree",
    stem: "Choose the correct sentence:",
    options: ["This bag is heavier than that one.", "This bag is more heavy than that one.", "This bag is heaviest than that one.", "This bag is heavy than that one."], correctIndex: 0,
    hints: ["For comparing two things, use the comparative form + 'than'.", "For two-syllable adjectives ending in -y, change -y to -ier.", "Avoid using 'more' with -er adjectives."],
    solution: "'Heavy' becomes 'heavier' when comparing two things: heavier than.",
  },
  {
    subject: "Bahasa Inggris", jenjang: "SMP", topic: "Modal Verbs",
    stem: "\"Students ___ wear a uniform at school.\" (Aturan wajib)",
    options: ["must", "might", "could", "would"], correctIndex: 0,
    hints: ["Look at the clue '(Aturan wajib)'.", "'Might' expresses possibility, not obligation.", "Choose the modal verb that expresses strong obligation."],
    solution: "'Must' expresses strong obligation or rule.",
  },
  {
    subject: "Bahasa Inggris", jenjang: "SMP", topic: "Present Continuous Tense",
    stem: "Fill in the blank: \"Listen! The birds ___ in the garden right now.\"",
    options: ["are singing", "sing", "sang", "is singing"], correctIndex: 0,
    hints: ["'Listen!' and 'right now' show an action happening at the moment.", "Use am/is/are + V-ing.", "The subject 'birds' is plural."],
    solution: "Plural subject 'The birds' + 'are' + 'singing' → are singing.",
  },
  {
    subject: "Bahasa Inggris", jenjang: "SMP", topic: "Quantifiers",
    stem: "Choose the correct word: \"How ___ water do you drink every day?\"",
    options: ["much", "many", "few", "several"], correctIndex: 0,
    hints: ["Decide if 'water' is countable or uncountable.", "'Water' cannot be counted individually (uncountable).", "Use 'much' for uncountable nouns and 'many' for countable nouns."],
    solution: "'Water' is uncountable, so the correct word is 'much'.",
  },
  {
    subject: "Bahasa Inggris", jenjang: "SMP", topic: "Conjunctions",
    stem: "\"Budi studied hard ___ he passed the exam with a high score.\"",
    options: ["so", "but", "or", "although"], correctIndex: 0,
    hints: ["The second clause is the result of the first clause.", "'But' and 'although' show contrast.", "Choose the conjunction that shows cause and result."],
    solution: "'So' introduces the result: he studied hard, so he passed the exam.",
  },
  {
    subject: "Bahasa Inggris", jenjang: "SMP", topic: "Pronouns",
    stem: "\"My brother and I love soccer. ___ play it every weekend.\"",
    options: ["We", "They", "He", "Us"], correctIndex: 0,
    hints: ["'My brother and I' includes the speaker.", "You need a subject pronoun before the verb 'play'.", "What is the plural subject pronoun for 'my brother and I'?"],
    solution: "The subject pronoun for 'My brother and I' is 'We'.",
  },
  {
    subject: "Bahasa Inggris", jenjang: "SMP", topic: "Notice Text",
    stem: "A sign in the library says \"KEEP SILENT\". What does it mean?",
    options: ["Visitors must not make noise.", "Visitors may talk loudly.", "Visitors must bring books.", "Visitors should leave immediately."], correctIndex: 0,
    hints: ["'Silent' means no sound or quiet.", "In a library, people need to concentrate.", "Match that meaning to the options."],
    solution: "'KEEP SILENT' means visitors must stay quiet and not make noise.",
  },
  // ── Bahasa Inggris SMA (8 soal tambahan → total 10) ────────────────────────
  {
    subject: "Bahasa Inggris", jenjang: "SMA", topic: "Conditional Sentence Type 2",
    stem: "\"If I ___ more time, I would learn to play the guitar.\"",
    options: ["had", "have", "will have", "has"], correctIndex: 0,
    hints: ["Notice 'would learn' in the main clause — this is Conditional Type 2.", "Type 2 pattern: If + Simple Past (V2), ... would + V1.", "What is the past form of 'have'?"],
    solution: "Conditional Type 2 uses 'had' in the if-clause: If I had more time, I would learn...",
  },
  {
    subject: "Bahasa Inggris", jenjang: "SMA", topic: "Passive Voice (Past)",
    stem: "Change into passive: \"The chef cooked the meal carefully.\"",
    options: ["The meal was cooked carefully by the chef.", "The meal is cooked carefully by the chef.", "The meal were cooked carefully by the chef.", "The chef was cooked the meal carefully."], correctIndex: 0,
    hints: ["'Cooked' is in the Simple Past tense.", "Passive Simple Past uses was/were + V3.", "'The meal' is singular, so use 'was'."],
    solution: "Simple past passive: The meal was cooked carefully by the chef.",
  },
  {
    subject: "Bahasa Inggris", jenjang: "SMA", topic: "Relative Pronouns",
    stem: "\"The student ___ won the science competition is my cousin.\"",
    options: ["who", "which", "whose", "where"], correctIndex: 0,
    hints: ["Look at the noun before the blank: 'The student' (a person).", "The blank acts as the subject of the verb 'won'.", "Use 'who' for people as subjects, 'which' for things."],
    solution: "Use 'who' to refer to a person acting as the subject of the clause.",
  },
  {
    subject: "Bahasa Inggris", jenjang: "SMA", topic: "Gerund",
    stem: "Choose the correct form: \"She enjoys ___ historical novels in her free time.\"",
    options: ["reading", "to read", "read", "reads"], correctIndex: 0,
    hints: ["The verb 'enjoy' is always followed by a specific verb form.", "Remember: enjoy + V-ing (gerund).", "Avoid infinitives like 'to read' after 'enjoy'."],
    solution: "After 'enjoy', use a gerund (V-ing): She enjoys reading historical novels.",
  },
  {
    subject: "Bahasa Inggris", jenjang: "SMA", topic: "Subject-Verb Agreement",
    stem: "\"Neither the teacher nor the students ___ in the hall right now.\"",
    options: ["are", "is", "was", "has been"], correctIndex: 0,
    hints: ["With 'neither ... nor ...', the verb agrees with the subject closest to it.", "The subject closest to the blank is 'the students' (plural).", "The time marker is 'right now' (present tense)."],
    solution: "'the students' is plural and the sentence is present tense, so use 'are'.",
  },
  {
    subject: "Bahasa Inggris", jenjang: "SMA", topic: "Transition Signals",
    stem: "\"The experiment failed at first; ___, the team did not give up and tried again.\"",
    options: ["however", "therefore", "because", "similarly"], correctIndex: 0,
    hints: ["Compare the two ideas: failing at first vs. not giving up.", "The relationship is contrast.", "Choose the transition word meaning 'namun'."],
    solution: "'However' shows contrast between failure and persistence.",
  },
  {
    subject: "Bahasa Inggris", jenjang: "SMA", topic: "Vocabulary in Context",
    stem: "\"Solar energy is considered a sustainable source because it does not run out.\" The word \"sustainable\" is closest in meaning to ...",
    options: ["long-lasting and renewable", "dangerous and toxic", "rare and expensive", "temporary and weak"], correctIndex: 0,
    hints: ["Use the context clue 'does not run out'.", "Something that does not run out can continue for a long time.", "Match with the closest positive phrase."],
    solution: "'Sustainable' means able to be maintained long-term, closest to 'long-lasting and renewable'.",
  },
  {
    subject: "Bahasa Inggris", jenjang: "SMA", topic: "Cause and Effect",
    stem: "\"The match was postponed ___ the heavy storm.\"",
    options: ["because of", "because", "although", "even though"], correctIndex: 0,
    hints: ["Look at what follows the blank: 'the heavy storm' (a noun phrase, not a full clause).", "Use 'because' before a subject + verb.", "Use 'because of' before a noun phrase."],
    solution: "'the heavy storm' is a noun phrase, so use 'because of'.",
  },
];

export type SeedTenant = {
  code: string;
  name: string;
  accounts: { role: UserRole; name: string; email: string; jenjang?: string }[];
  classes: { name: string; subject: string; jenjang: string }[];
  materials: { title: string; subject: string; jenjang: string; topic: string; content: string; hints: string[]; solution: string }[];
};

const SEED_TENANTS: SeedTenant[] = [
  {
    code: "sdn-cendekarya",
    name: "SDN 2 Cendekarya",
    accounts: [
      { role: "admin", name: "Ratih Prasasti", email: "admin@sdn2cendekarya.demo" },
      { role: "tenant", name: "Pengelola SDN 2 Cendekarya", email: "tenant@sdn2cendekarya.demo" },
      { role: "guru", name: "Bu Wulan Sari", email: "guru.matematika@sdn2cendekarya.demo" },
      { role: "guru", name: "Pak Dimas Anggara", email: "guru.indo@sdn2cendekarya.demo" },
      { role: "siswa", name: "Nayla Putri", email: "siswa.nayla@sdn2cendekarya.demo", jenjang: "SD" },
      { role: "siswa", name: "Bayu Ardiansyah", email: "siswa.bayu@sdn2cendekarya.demo", jenjang: "SD" },
      { role: "siswa", name: "Kirana Dewi", email: "siswa.kirana@sdn2cendekarya.demo", jenjang: "SD" },
    ],
    classes: [
      { name: "5A - Matematika", subject: "Matematika", jenjang: "SD" },
      { name: "5A - Bahasa Indonesia", subject: "Bahasa Indonesia", jenjang: "SD" },
    ],
    materials: [
      {
        title: "Mengenal Pecahan Senilai", subject: "Matematika", jenjang: "SD", topic: "Pecahan",
        content: "Pecahan senilai adalah pecahan yang nilainya sama walaupun bentuknya berbeda, contohnya 2/4 dan 1/2. Untuk mengurangkan pecahan dengan penyebut sama, kurangkan pembilangnya. Bila penyebut berbeda, samakan dulu penyebutnya dengan KPK.",
        hints: ["Penyebut sama dulu, baru pembilang dihitung.", "2/4 = 1/2 karena keduanya dibagi 2."],
        solution: "3/4 - 1/4 = 2/4 = 1/2 kg.",
      },
      {
        title: "Ide Pokok dan Kalimat Utama", subject: "Bahasa Indonesia", jenjang: "SD", topic: "Ide Pokok Paragraf",
        content: "Ide pokok adalah gagasan utama paragraf yang biasanya berada di kalimat utama. Kalimat utama bisa berada di awal, tengah, atau akhir paragraf. Kalimat penjelas memberi contoh atau rincian.",
        hints: ["Baca seluruh paragraf, lalu tanyakan: apa yang dibicarakan?", "Detail kecil bukan ide pokok."],
        solution: "Ide pokok merangkum seluruh isi paragraf.",
      },
      {
        title: "Simple Present Tense untuk SD", subject: "Bahasa Inggris", jenjang: "SD", topic: "Simple Present Tense",
        content: "Simple present tense dipakai untuk kebiasaan atau kebenaran umum. Untuk subjek he, she, it, kata kerja memakai akhiran -s atau -es. Contoh: She goes to school. Untuk I, you, we, they memakai bentuk dasar.",
        hints: ["Cek subjeknya dulu: tunggal ketiga atau bukan?", "go → goes untuk she."],
        solution: "She goes to school every day.",
      },
    ],
  },
  {
    code: "sma-harapan",
    name: "SMA Harapan Bangsa",
    accounts: [
      { role: "admin", name: "Yusuf Handoko", email: "admin@smaharapan.demo" },
      { role: "tenant", name: "Pengelola SMA Harapan Bangsa", email: "tenant@smaharapan.demo" },
      { role: "guru", name: "Bu Laras Wikantri", email: "guru.mateks@smaharapan.demo" },
      { role: "guru", name: "Pak Reza Mahendra", email: "guru.inggris@smaharapan.demo" },
      { role: "siswa", name: "Alif Ramadhan", email: "siswa.alif@smaharapan.demo", jenjang: "SMA" },
      { role: "siswa", name: "Sekar Melati", email: "siswa.sekar@smaharapan.demo", jenjang: "SMA" },
      { role: "siswa", name: "Hendra Wibowo", email: "siswa.hendra@smaharapan.demo", jenjang: "SMA" },
    ],
    classes: [
      { name: "XI IPA 1 - Matematika", subject: "Matematika", jenjang: "SMA" },
      { name: "XI IPA 1 - Bahasa Inggris", subject: "Bahasa Inggris", jenjang: "SMA" },
    ],
    materials: [
      {
        title: "Titik Puncak Parabola", subject: "Matematika", jenjang: "SMA", topic: "Fungsi Kuadrat",
        content: "Untuk fungsi kuadrat y = ax² + bx + c dengan a ≠ 0, absis titik puncak adalah x = -b/(2a). Ordinatnya diperoleh dengan substitusi nilai x tersebut ke persamaan. Jika a > 0 parabola terbuka ke atas, jika a < 0 terbuka ke bawah.",
        hints: ["Tentukan a, b, c terlebih dahulu.", "Substitusi x puncak ke persamaan untuk mendapat y."],
        solution: "y = x² - 6x + 8 → x = 3, y = -1, puncak (3, -1).",
      },
      {
        title: "Reported Speech", subject: "Bahasa Inggris", jenjang: "SMA", topic: "Reported Speech",
        content: "Reported speech menyampaikan ucapan orang lain. Time expression mundur satu tingkat: will menjadi would, tonight menjadi that night, now menjadi then. Kata ganti orang menyesuaikan penutur.",
        hints: ["Turunkan tense satu tingkat.", "Sesuaikan pronoun dan keterangan waktu."],
        solution: "He said that he would finish his homework that night.",
      },
    ],
  },
];

function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

let seeding: Promise<{ seeded: boolean }> | null = null;
let seededForProcess = false;

export async function ensureSeed(options: { force?: boolean } = {}): Promise<{ seeded: boolean }> {
  if (seededForProcess && !options.force) return { seeded: true };
  if (seeding) return seeding;
  seeding = (async () => {
    const env = periksaEnv();
    if (options.force && env.NODE_ENV === "production") {
      throw new Error("Data contoh hanya boleh dibuat di lingkungan lokal.");
    }
    const rls = await ensureRls();
    if (rls.errors.length) {
      throw new Error(`RLS tidak siap; operasi dihentikan: ${rls.errors.join("; ")}`);
    }
    if (!options.force && !isDemoMode(env)) return { seeded: false };

    const passwordHash = hashPassword(DEMO_PASSWORD);
    for (const tenantSeed of SEED_TENANTS) {
      await db
        .insert(tenants)
        .values({ name: tenantSeed.name, code: tenantSeed.code })
        .onConflictDoNothing();
      const tenant = (await db.select({ id: tenants.id }).from(tenants)
        .where(eq(tenants.code, tenantSeed.code)).limit(1))[0];
      if (!tenant) throw new Error(`Lembaga contoh ${tenantSeed.code} gagal disiapkan.`);
      const tenantId = tenant.id;

      const created: Record<string, string> = {};
      const classIds: { id: string; subject: string; jenjang: string }[] = [];

      await withTenant(tenantId, async (tx) => {
        for (const acc of tenantSeed.accounts) {
          await tx
            .insert(users)
            .values({
              tenantId,
              role: acc.role,
              name: acc.name,
              email: acc.email,
              passwordHash,
              jenjang: acc.jenjang ?? null,
            })
            .onConflictDoNothing();
          const account = (await tx.select({ id: users.id, tenantId: users.tenantId })
            .from(users).where(eq(users.email, acc.email)).limit(1))[0];
          if (!account || account.tenantId !== tenantId) {
            throw new Error(`Akun contoh ${acc.email} sudah dipakai lembaga lain.`);
          }
          created[acc.email] = account.id;
        }

        for (const category of SEED_CATEGORIES) {
          await tx.insert(learningCategories).values({
            tenantId,
            ...category,
            jenjang: JENJANG,
          }).onConflictDoNothing();
        }
        const academicCategory = (await tx.select({ id: learningCategories.id })
          .from(learningCategories).where(and(
            eq(learningCategories.tenantId, tenantId),
            eq(learningCategories.slug, "akademik"),
          )).limit(1))[0];
        if (!academicCategory) throw new Error("Kategori pelajaran sekolah gagal disiapkan.");

        const subjectIds = new Map<string, string>();
        for (const name of SUBJECTS) {
          const slug = slugify(name);
          await tx.insert(subjects).values({
            tenantId,
            categoryId: academicCategory.id,
            slug,
            name,
            jenjang: JENJANG,
          }).onConflictDoNothing();
          const subject = (await tx.select({ id: subjects.id }).from(subjects).where(and(
            eq(subjects.tenantId, tenantId),
            eq(subjects.slug, slug),
          )).limit(1))[0];
          if (subject) subjectIds.set(slug, subject.id);
        }

        for (const cls of tenantSeed.classes) {
          const teacherEmail =
            cls.subject === "Matematika"
              ? tenantSeed.accounts.find((a) => a.role === "guru")?.email
              : tenantSeed.accounts.filter((a) => a.role === "guru")[1]?.email;
          const code = `${tenantSeed.code}-${slugify(cls.subject)}-${cls.jenjang.toLowerCase()}`.toUpperCase();
          let savedClass = (await tx.select({
            id: classes.id,
            tenantId: classes.tenantId,
            subjectId: classes.subjectId,
          }).from(classes).where(and(
            eq(classes.tenantId, tenantId),
            eq(classes.name, cls.name),
            eq(classes.subject, cls.subject),
            eq(classes.jenjang, cls.jenjang),
          )).limit(1))[0];
          if (!savedClass) {
            await tx.insert(classes).values({
              tenantId,
              subjectId: subjectIds.get(slugify(cls.subject)) ?? null,
              name: cls.name,
              subject: cls.subject,
              jenjang: cls.jenjang,
              code,
              teacherId: teacherEmail ? created[teacherEmail] : null,
            }).onConflictDoNothing();
            savedClass = (await tx.select({
              id: classes.id,
              tenantId: classes.tenantId,
              subjectId: classes.subjectId,
            }).from(classes).where(eq(classes.code, code)).limit(1))[0];
          } else if (!savedClass.subjectId) {
            await tx.update(classes)
              .set({ subjectId: subjectIds.get(slugify(cls.subject)) ?? null })
              .where(eq(classes.id, savedClass.id));
          }
          if (!savedClass || savedClass.tenantId !== tenantId) {
            throw new Error(`Kelas contoh ${cls.name} gagal disiapkan.`);
          }
          classIds.push({ id: savedClass.id, subject: cls.subject, jenjang: cls.jenjang });

          for (const acc of tenantSeed.accounts.filter((a) => a.role === "siswa")) {
            await tx.insert(enrollments).values({
              tenantId,
              classId: savedClass.id,
              studentId: created[acc.email],
            }).onConflictDoNothing();
          }
        }

        const teacherId = created[tenantSeed.accounts.find((a) => a.role === "guru")!.email];
        const adminId = created[tenantSeed.accounts.find((account) => account.role === "admin")!.email];
        const existingStems = new Set((await tx.select({ stem: questions.stem })
          .from(questions).where(eq(questions.tenantId, tenantId))).map((question) => question.stem));
        const newQuestions = SEED_QUESTIONS.flatMap((q, n) => {
          if (existingStems.has(q.stem)) return [];
            const k = n % q.options.length; // kunci tidak selalu pilihan pertama
            const options = [...q.options.slice(q.options.length - k), ...q.options.slice(0, q.options.length - k)];
            return [{
            tenantId,
            subjectId: subjectIds.get(slugify(q.subject)) ?? null,
            subject: q.subject,
            jenjang: q.jenjang,
            topic: q.topic,
            stem: q.stem,
            options,
            correctIndex: (q.correctIndex + k) % q.options.length,
            hints: q.hints,
            solution: q.solution,
            reviewed: false,
            createdBy: teacherId,
            }];
        });
        if (newQuestions.length) await tx.insert(questions).values(newQuestions);

        for (const mat of tenantSeed.materials) {
          const existingMaterial = (await tx.select({ id: materials.id }).from(materials).where(and(
            eq(materials.tenantId, tenantId),
            eq(materials.title, mat.title),
          )).limit(1))[0];
          if (existingMaterial) continue;
          await tx.insert(materials).values({
            tenantId,
            classId: classIds.find((c) => c.subject === mat.subject)?.id ?? null,
            subjectId: subjectIds.get(slugify(mat.subject)) ?? null,
            title: mat.title,
            subject: mat.subject,
            jenjang: mat.jenjang,
            topic: mat.topic,
            content: mat.content,
            hints: mat.hints,
            solution: mat.solution,
          });
        }

        const assignmentExists = (await tx.select({ id: assignments.id }).from(assignments).where(and(
          eq(assignments.tenantId, tenantId),
          eq(assignments.classId, classIds[0].id),
          eq(assignments.title, "Tugas Latihan Pekan Ini"),
        )).limit(1))[0];
        if (!assignmentExists) {
          await tx.insert(assignments).values({
            tenantId,
            classId: classIds[0].id,
            title: "Tugas Latihan Pekan Ini",
            description: "Kerjakan beberapa soal dari materi pertama, lalu tuliskan langkah pengerjaanmu.",
            dueAt: new Date(Date.now() + 3 * 24 * 3600 * 1000),
          });
        }

        for (const entry of SEED_CULTURE) {
          const exists = (await tx.select({ id: cultureEntries.id }).from(cultureEntries).where(and(
            eq(cultureEntries.tenantId, tenantId),
            eq(cultureEntries.category, entry.category),
            eq(cultureEntries.name, entry.name),
            eq(cultureEntries.province, entry.province),
          )).limit(1))[0];
          if (!exists) {
            await tx.insert(cultureEntries).values({
              tenantId,
              ...entry,
              sourceUrl: null,
              createdBy: teacherId,
              reviewStatus: "approved",
            });
          }
        }

        for (const item of SEED_LIBRARY) {
          const exists = (await tx.select({ id: libraryItems.id }).from(libraryItems).where(and(
            eq(libraryItems.tenantId, tenantId),
            eq(libraryItems.title, item.title),
          )).limit(1))[0];
          if (!exists) {
            await tx.insert(libraryItems).values({
              tenantId,
              ...item,
              entitlementRequired: false,
              originalContent: null,
              rightsConfirmed: false,
              submittedBy: adminId,
              moderationStatus: "approved",
            });
          }
        }

        // Satu ujian terbit per tenant memakai 4 soal bank yang cocok jenjang kelas pertama.
        const primary = classIds[0];
        void teacherId;
        const bank = await tx
          .select()
          .from(questions)
          .where(sql`${questions.subject} = ${primary.subject} and ${questions.jenjang} = ${primary.jenjang}`)
          .limit(2);
        const other = await tx
          .select()
          .from(questions)
          .where(sql`${questions.jenjang} = ${primary.jenjang} and ${questions.subject} <> ${primary.subject}`)
          .limit(2);
        const picked = [...bank, ...other].slice(0, 4);
        if (picked.length) {
          let sampleExam = (await tx.select().from(exams).where(and(
            eq(exams.tenantId, tenantId),
            eq(exams.classId, primary.id),
            eq(exams.title, `Ujian Harian ${primary.subject}`),
          )).limit(1))[0];
          if (!sampleExam) {
            sampleExam = (await tx.insert(exams).values({
              tenantId,
              classId: primary.id,
              title: `Ujian Harian ${primary.subject}`,
              subject: primary.subject,
              jenjang: primary.jenjang,
              durationMinutes: 15,
              published: true,
              questionIds: picked.map((q) => q.id),
            }).returning())[0];
          }
          if (!sampleExam) throw new Error("Contoh ujian gagal disiapkan.");
          const examId = sampleExam.id;

          // Contoh percobaan: siswa pertama masih mengerjakan (bisa dilanjutkan saat demo),
          // siswa kedua sudah selesai agar guru punya data progres dan catatan deteksi.
          const siswaAkun = tenantSeed.accounts.filter((a) => a.role === "siswa");
          const opsiAcak = Object.fromEntries(picked.map((q) => [q.id, q.options.map((_, i) => i)]));

          for (const [idx, akun] of siswaAkun.entries()) {
            if (idx > 1) break;
            const studentId = created[akun.email];
            const answers: Record<string, number> = {};
            for (const [i, q] of picked.entries()) {
              const chosen = i % 3 === 0 ? q.correctIndex : (q.correctIndex + 1) % q.options.length;
              answers[q.id] = chosen;
              await tx.insert(practiceLogs).values({
                tenantId,
                studentId,
                questionId: q.id,
                subject: q.subject,
                jenjang: q.jenjang,
                topic: q.topic,
                selectedIndex: chosen,
                isCorrect: chosen === q.correctIndex,
                source: "latihan",
                clientId: `seed-${tenantId}-${q.id}-${idx}`,
                syncedAt: new Date(),
              }).onConflictDoNothing();
            }
            const selesai = idx === 1;
            let attempt = (await tx.select().from(examAttempts).where(and(
              eq(examAttempts.examId, examId),
              eq(examAttempts.studentId, studentId),
            )).limit(1))[0];
            if (!attempt) {
              await tx.insert(examAttempts).values({
                tenantId,
                examId,
                studentId,
                order: picked.map((q) => q.id),
                optionOrder: opsiAcak,
                answers: selesai ? answers : { [picked[0].id]: answers[picked[0].id] },
                expiresAt: new Date(Date.now() + 15 * 60 * 1000),
                status: selesai ? "selesai" : "berlangsung",
                submittedAt: selesai ? new Date() : null,
                score: selesai ? picked.filter((q) => answers[q.id] === q.correctIndex).length : null,
                total: selesai ? picked.length : null,
              }).onConflictDoNothing();
              attempt = (await tx.select().from(examAttempts).where(and(
                eq(examAttempts.examId, examId),
                eq(examAttempts.studentId, studentId),
              )).limit(1))[0];
            }
            if (!attempt) throw new Error("Percobaan contoh gagal disiapkan.");
            if (selesai) {
              const eventExists = (await tx.select({ id: examEvents.id }).from(examEvents).where(and(
                eq(examEvents.attemptId, attempt.id),
                eq(examEvents.type, "pindah_tab"),
              )).limit(1))[0];
              if (!eventExists) {
                await tx.insert(examEvents).values({
                  tenantId,
                  examId,
                  attemptId: attempt.id,
                  studentId,
                  type: "pindah_tab",
                  detail: "Contoh catatan untuk latihan tinjauan guru.",
                });
              }
            }
            await tx.insert(aiUsageDaily).values({
              tenantId,
              studentId,
              day: new Date().toISOString().slice(0, 10),
              replies: 2,
            }).onConflictDoNothing();
          }
        }
      });
    }
    return { seeded: true };
  })();
  try {
    const result = await seeding;
    seededForProcess = result.seeded;
    return result;
  } finally {
    seeding = null;
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  ensureSeed({ force: true })
    .then(() => console.log(`Data contoh siap. Kata sandi akun demo: ${DEMO_PASSWORD}`))
    .catch((error: unknown) => {
      console.error("Gagal menyiapkan data contoh:", error);
      process.exitCode = 1;
    });
}
