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

/** 18 soal contoh (3 mapel x 3 jenjang x 2), semua ditandai "belum diperiksa guru". */
export const SEED_QUESTIONS: SeedQuestion[] = [
  {
    subject: "Matematika", jenjang: "SD", topic: "Pecahan",
    stem: "Bu Ani membeli 3/4 kg gula. Ia memakai 1/4 kg untuk membuat kue. Berapa kg gula yang tersisa?",
    options: ["1/2 kg", "1/3 kg", "2/4 kg", "1 kg"], correctIndex: 0,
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
    stem: "\"Kata-katanya seperti pisau tajam menyayat hati.\" Gaya bahasa dalam kalimat ini adalah ...",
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
    hints: ["Antonym adalah lawan kata.", "Akarha -less berarti tanpa.", "'Carefully' adalah adverb, bukan lawan makna."],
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
