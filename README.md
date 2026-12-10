# Bot balas chat gaya Rilo (v0.1)

Bot ini membuat **draf** balasan dengan gaya Rilo memakai Claude. Belum ada yang terkirim tanpa persetujuan:

| Platform | Cara kerja | Status |
| --- | --- | --- |
| Komentar Threads | Webhook Threads API → draf → tombol Kirim/Edit/Abaikan di Telegram → dikirim lewat API | Siap diuji |
| Pesan (DM) Threads | Ekstensi Chrome di threads.com mengisi draf di kotak ketik, Rilo yang menekan Kirim | Siap diuji, selector mungkin perlu disesuaikan |
| WhatsApp | Ekspor chat dipakai sebagai contoh gaya. Membalas WhatsApp menyusul | Hanya impor data |

## Kebutuhan

- Node.js 22.13 atau lebih baru
- Akun Claude Console (API) — `ant auth login` atau isi `ANTHROPIC_API_KEY`
- Bot Telegram (gratis, dari @BotFather)
- Aplikasi di [Meta for Developers](https://developers.facebook.com/) dengan use case Threads API
- Server dengan URL HTTPS publik untuk webhook (Railway, Fly.io, VPS, atau `cloudflared tunnel` saat uji coba)

## Langkah 1 — Pasang dan isi `.env`

```bash
npm install
cp .env.example .env   # lalu isi
```

## Langkah 2 — Ajari gaya balasanmu

1. Di WhatsApp: buka chat → ⋮ → Lainnya → **Ekspor chat** → **Tanpa media**. Ulangi untuk 5–20 chat yang paling sering kamu balas (teman, klien, dll).
2. Taruh file `.txt` di `data/raw/` (folder ini tidak ikut ke git).
3. Pastikan `MY_WA_NAME` di `.env` sama persis dengan namamu di file ekspor.

```bash
npm run import:wa -- data/raw/*.txt   # nomor HP, email, link disamarkan otomatis
npm run profile                       # membuat data/style-profile.md
```

4. **Baca dan koreksi `data/style-profile.md`.** File ini dipakai di setiap draf.
5. Coba dari terminal:

```bash
npm run try -- "bang jasa bikin aplikasi flutter berapaan?" threads_comment
```

## Langkah 3 — Persetujuan draf (pilih salah satu)

**Mode n8n (disarankan):** lihat bagian [Mode n8n](#mode-n8n-hybrid) di bawah.

**Mode Node saja:**

1. Buat bot di @BotFather, isi `TELEGRAM_BOT_TOKEN`.
2. `npm start`, kirim `/start` ke bot, salin id yang muncul ke `TELEGRAM_OWNER_ID`, jalankan ulang.

## Langkah 4 — Komentar Threads

1. Di Meta for Developers: buat aplikasi, pilih use case **Access the Threads API**, tambahkan akun Threads-mu sebagai **Threads Tester** lalu terima undangannya di Threads (Pengaturan → Akun → Situs web).
2. Izin: `threads_basic`, `threads_content_publish`, `threads_manage_replies`, `threads_read_replies`.
3. Buat long-lived access token, isi `THREADS_ACCESS_TOKEN`, `THREADS_USER_ID`, `THREADS_USERNAME`, `THREADS_APP_SECRET`.
4. Webhooks → Threads → callback URL `https://<server-kamu>/webhooks/threads`, verify token = `THREADS_WEBHOOK_VERIFY_TOKEN`, subscribe field **replies**.
5. Balas komentar di post-mu dari akun lain untuk mengetes. Draf muncul di Telegram.

Catatan: Meta menyarankan jeda ~30 detik antara membuat dan mem-publish balasan, jadi balasan muncul ±30 detik setelah kamu menekan Kirim.

## Langkah 5 — Pesan Threads (ekstensi Chrome)

1. Isi `EXTENSION_TOKEN` di `.env` dengan string acak panjang, jalankan server.
2. Chrome → `chrome://extensions` → aktifkan **Developer mode** → **Load unpacked** → pilih folder `extension/`.
3. Buka **Options** ekstensi, isi alamat server dan token, Simpan.
4. Buka pesan di threads.com. Klik **✍️ Draf Rilo** (pojok kanan bawah). Kalau mau lebih tepat, sorot dulu pesan yang mau dibalas.
5. Draf masuk ke kotak ketik. Edit kalau perlu lalu tekan Enter. Teks final dikirim ke server sebagai contoh baru.

Ekstensi membaca tampilan halaman karena Threads tidak punya API untuk pesan. Kalau tombol tidak muncul atau draf tidak masuk ke kotak ketik, selector di `extension/content.js` perlu disesuaikan dengan halaman Threads saat ini.

## Mode n8n (hybrid)

Node tetap jadi "otak gaya" (draf, contoh balasan, cek tanda tangan webhook Meta, kirim ke Threads). n8n memegang alur dan tombol Telegram, jadi alurnya bisa diubah secara visual.

```
Threads ──webhook──▶ Node (cek tanda tangan, buat draf) ──POST──▶ n8n ──▶ Telegram (Kirim / Abaikan / reply = edit)
                                    ▲                                         │
                                    └──── POST /api/drafts/:id/send|skip ◀────┘
```

1. Di `.env` bot, isi `API_TOKEN` (string acak panjang).
2. Di n8n: **Import from file** → `n8n/rilo-reply-bot-workflow.json`.
3. Buka node **Kirim draf ke Telegram** dan **Proses keputusan**, isi konstanta di baris paling atas (token bot Telegram, chat id, alamat server bot, `API_TOKEN`).
4. Node **Telegram masuk** butuh credential Telegram API (token bot yang sama).
5. Aktifkan workflow, salin URL **Production** dari node **Draf baru dari bot** ke `N8N_DRAFT_WEBHOOK_URL` di `.env`, lalu jalankan ulang bot. Di mode ini Node tidak menjalankan bot Telegram sendiri.

Di Telegram: tekan **Kirim** atau **Abaikan**. Untuk mengedit, balas (reply) pesan draf dengan versimu; teks itu yang dikirim dan disimpan sebagai contoh baru.

API untuk workflow n8n lain (semua pakai header `Authorization: Bearer <API_TOKEN>`):

| Endpoint | Fungsi |
| --- | --- |
| `POST /api/draft` | Buat draf dari `{platform, incoming, context?, author?, target_id?}`. Balikan `{id, reply, category, needs_rilo, note}` |
| `GET /api/drafts/:id` | Lihat draf |
| `POST /api/drafts/:id/send` | Kirim draf, opsional `{text}` untuk versi editan |
| `POST /api/drafts/:id/skip` | Abaikan draf |

`platform` = `threads_comment`, `threads_dm`, atau `whatsapp`. Pengiriman saat ini baru tersedia untuk `threads_comment`.

## Struktur

```
src/
  server.js              Fastify: webhook Threads, endpoint ekstensi, API n8n
  api.js                 API /api/* untuk n8n
  drafter.js             prompt + panggilan Claude (output JSON: reply, category, needs_rilo, note)
  claude.js              klien Anthropic (claude-opus-5-5, fallback server-side)
  db.js                  SQLite bawaan Node: contoh balasan dan draf
  importers/whatsapp.js  parser ekspor chat WhatsApp (Android & iOS) + penyamaran data
  style/retrieve.js      pencarian contoh mirip (BM25)
  style/profile.js       ringkasan gaya dari contoh
  approval/actions.js    kirim / abaikan draf + simpan contoh (dipakai Telegram dan API)
  approval/notify.js     draf baru → n8n atau Telegram
  approval/telegram.js   persetujuan draf langsung dari Node (mode tanpa n8n)
  platforms/threads.js   webhook + kirim balasan komentar Threads
  platforms/threads-dm.js endpoint untuk ekstensi Chrome
extension/               ekstensi Chrome (Manifest V3)
n8n/                     workflow n8n siap impor
test/                    `npm test`
```

## Belum ada (berikutnya)

- Mode otomatis per kategori (setelah draf jarang diedit)
- Balasan WhatsApp (menunggu keputusan: WhatsApp Business Cloud API atau tetap draf)
- Batas balasan per jam dan perintah `/stop` di Telegram
