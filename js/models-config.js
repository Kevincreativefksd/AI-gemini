/* Daftar model yang dapat diperbarui tanpa mengubah file lain.
   PENTING: ID di bawah berasal dari rangkuman pihak ketiga (Desember 2026) dan
   BELUM diverifikasi langsung ke akun Anda. Klik "Muat daftar model dari API"
   di Pengaturan untuk mencocokkannya dengan daftar resmi yang dikembalikan Google. */
window.KAS = window.KAS || {};
KAS.MODELS_CONFIG = {
  version: '2026-12-20',
  chat: [
    { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash', free: true },
    { id: 'gemini-3.6-flash', label: 'Gemini 3.6 Flash', free: true },
    { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite', free: true },
    { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash-Lite', free: true },
    { id: 'gemini-flash-latest', label: 'Gemini Flash (alias terbaru)', free: true }
  ],
  writer: [
    { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash', free: true },
    { id: 'gemini-3.6-flash', label: 'Gemini 3.6 Flash', free: true },
    { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite', free: true },
    { id: 'gemini-flash-latest', label: 'Gemini Flash (alias terbaru)', free: true }
  ],
  image: [
    /* Sengaja kosong: model gambar Gemini tidak tersedia di tier gratis menurut sumber yang diperiksa.
       Jika Anda mengaktifkan billing sendiri, tambahkan model di sini atau pilih manual di Pengaturan. */
  ],
  voice: [
    { id: 'gemini-3.8-flash-tts', label: 'Gemini 3.8 Flash TTS', free: true }
  ]
};
