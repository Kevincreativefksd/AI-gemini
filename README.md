# Kevin AI Studio — semua tahap (1–7) + hasil uji

Aplikasi web pribadi berbasis Gemini API. Frontend murni: tanpa backend, tanpa Node.js, tanpa library eksternal (Markdown, ZIP, DOCX, dan PDF ditulis sendiri).

## Menjalankan di SPCK
1. Salin folder `kevin-ai-studio` ke SPCK Editor, buka `index.html`, jalankan **Live Preview**.
2. **Pengaturan** → tempel API Key → Simpan → Tes Koneksi → Muat daftar model dari API.
3. Jalankan **diagnostik** dan **uji streaming nyata** untuk memastikan SPCK mendukung semuanya.

## Modul
- **Utas Cuan**: utas jualan dari link Shopee + screenshot, utas tanpa jualan, saran balasan, riwayat (ikut backup), kalkulator target. Memakai API Key dan model AI Writer.
- **AI Chat**: streaming, tombol Berhenti (hasil sebagian disimpan), riwayat, ganti model manual/otomatis, unggah gambar (PNG/JPG/WEBP/HEIC) dan dokumen (PDF/TXT/MD/CSV/JSON/HTML/XML, maks 10 MB), Markdown, salin jawaban/kode.
- **AI Writer**: editor rich text, Studio AI (umum, SEO, advertorial, ebook), Editor AI untuk teks terpilih (pratinjau atau edit langsung), simpan otomatis, ekspor TXT/MD/PDF/DOCX.
- **AI Image**: rasio, gaya, galeri + folder. Generasi gambar NONAKTIF kecuali ada model gambar (tidak ada yang gratis menurut sumber yang diperiksa).
- **AI Voice**: TTS, pilih suara, gaya/kecepatan lewat instruksi teks, pemutar, unduh WAV, galeri + folder.
- **Backup**: ekspor/impor ZIP (termasuk file media), validasi, konfirmasi sebelum menimpa. API Key tidak pernah ikut.

- **Naskah Reels**: brief (topik, platform, durasi 15-90 detik, format, hook, gaya), storyboard per adegan dengan linimasa dan peringatan narasi terlalu padat, pilihan hook, tulis ulang per adegan, edit langsung + simpan otomatis, teleprompter, kirim ke AI Voice/Writer, ekspor DOCX/PDF/SRT/MD/TXT. Memakai model AI Writer. Waktu subtitle SRT adalah perkiraan; sesuaikan dengan rekaman.

## Humanizer
Utas Cuan, Naskah Reels, dan AI Writer (Studio AI dan Editor AI) menyertakan aturan gaya dari `js/humanizer.js` di setiap prompt. Edit file itu untuk mengubah aturannya. Sumber: humanizer 5.0.2, lisensi MIT (`LICENSE-humanizer.txt`).

## Catatan jujur
- API Key di LocalStorage tidak rahasia; hanya untuk pemakaian pribadi.
- Data terikat pada alamat Live Preview. Ekspor cadangan secara berkala.
- ID model di `js/models-config.js` belum terverifikasi ke akun Anda; gunakan "Muat daftar model dari API".
- Editor memakai `contentEditable` + `execCommand` (didukung Chrome Android, tetapi API ini berstatus deprecated).
- PDF: teks saja (Helvetica/Courier), tanpa garis bawah dan tanpa karakter di luar Latin-1/WinAnsi (emoji menjadi "?"). DOCX: daftar berupa paragraf berawalan butir, tabel diratakan menjadi baris teks.
