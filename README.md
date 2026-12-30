# Cendekarya

**Cendekarya** adalah prototipe aplikasi web/PWA pembelajaran digital multi-tenant untuk siswa SD, SMP, dan SMA dengan:
- **Pendampingan AI bertahap** (bukan pemberi jawaban instan; otomatis nonaktif saat ujian berlangsung).
- **Mode belajar & latihan offline** (unduh paket materi dan latihan sekali lewat Wi-Fi, lalu sinkronkan saat kembali online).
- **Ujian terawasi yang transparan** (acak soal dan opsi, timer server, autosave, serta pencatatan pindah tab/keluar layar penuh sebagai bahan tinjauan guru—bukan vonis otomatis).
- **Isolasi data multi-tenant** berbasis PostgreSQL Row-Level Security (`FORCE RLS`) dengan peran non-superuser `cendekarya_app`.

## Stack Teknologi
- **Frontend & API**: Next.js 16 (App Router), React 19, TypeScript (strict), Tailwind CSS v4
- **Database**: PostgreSQL + Drizzle ORM (`drizzle-kit`), Row-Level Security (`src/db/rls.ts`)
- **Validasi**: Zod v4
- **Storage Lampiran**: S3-compatible object storage (`@aws-sdk/client-s3`, presigner)
- **Pengujian**: Vitest

## Cara Menjalankan Lokal
1. Salin environment template:
   ```bash
   cp .env.example .env.local
   ```
   Isi minimal `DATABASE_URL` (PostgreSQL) dan `SESSION_SECRET` (minimal 32 karakter).
2. Install dependency:
   ```bash
   npm install
   ```
3. Push skema & seed data awal:
   ```bash
   npm run setup
   ```
4. Jalankan server pengembangan:
   ```bash
   npm run dev
   ```
5. Cek kualitas kode & tes:
   ```bash
   npm run typecheck
   npm run lint
   npm test
   ```

## Mode AI (Demo vs Model)
- Tanpa `AI_API_KEY` / `OPENAI_API_KEY`, aplikasi berjalan dalam **Mode Demo** lokal dan menampilkan label mode secara jujur di antarmuka.
- Untuk memakai model terbuka (misalnya Cloudflare Workers AI atau endpoint OpenAI-compatible lain), atur `AI_BASE_URL`, `AI_MODEL`, `AI_PROVIDER`, dan `AI_API_KEY` di environment server.
- Kunci API hanya dibaca di sisi server (`src/lib/ai/adapter.ts`).

## Keamanan & Batasan Prototipe
- `DEMO_MODE=true` otomatis **ditolak saat boot** jika `NODE_ENV=production` (`src/lib/env.ts`).
- Kunci jawaban ujian **tidak pernah dikirim** ke perangkat siswa sebelum ujian diselesaikan; pada `GET /api/ujian/ikuti`, query hanya menarik kolom `id`, `stem`, dan `options`.
- Service Worker (`public/sw.js`) hanya meng-cache rute publik/shell (`/`, `/login`, `/offline.html`) dan aset statis agar halaman terautentikasi tidak tersimpan di cache perangkat bersama.
- Deteksi pindah tab / keluar layar penuh bersifat **deteksi dan bahan tinjauan guru**, bukan penguncian perangkat tingkat OS.
- Rate limit percobaan login (`src/lib/batas.ts`) saat ini memakai `Map` in-memory untuk satu instance server.
