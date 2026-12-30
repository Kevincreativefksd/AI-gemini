/* Aturan humanizer untuk Utas Cuan, Naskah Reels, dan AI Writer.
   Diadaptasi ke Bahasa Indonesia dari humanizer 5.0.2 (lisensi MIT, lihat LICENSE-humanizer.txt). */
window.KAS = window.KAS || {};
(function () {
  var INTI = [
    'ATURAN GAYA MANUSIAWI. Terapkan saat menulis, lalu periksa sekali lagi secara diam-diam sebelum menjawab. Keluarkan hanya hasil akhirnya.',
    '- Langsung ke isi. Hindari pengantar seperti "Di era digital ini", "Tahukah kamu", "Yuk simak", "Jujur ya", "Faktanya", "Nah, ini dia".',
    '- Hindari pola "bukan sekadar X, tapi Y", "bukan cuma X, melainkan Y", atau menyangkal hal yang tidak dikatakan siapa pun.',
    '- Jangan menutup paragraf dengan kalimat mutiara atau rangkuman ulang ("Intinya", "Kesimpulannya", "Itulah kuncinya"), kecuali bagian kesimpulan memang diminta.',
    '- Jangan memaksakan daftar tiga hal. Tulis sebanyak yang memang ada.',
    '- Variasikan awal dan panjang kalimat. Hindari deretan potongan kalimat dramatis.',
    '- Jangan memakai tanda pisah panjang (—) sebagai penyambung. Pakai titik, koma, atau kata hubung.',
    '- Hindari kata pengisi dan pembesar-besaran: "selain itu" berulang, "sangat penting", "krusial", "revolusioner", "solusi terbaik", "tak perlu diragukan", "memukau", "game changer".',
    '- Ganti pujian kosong dengan detail nyata dari data. Jika tidak ada detailnya, tulis lebih sederhana dan jangan mengarang.',
    '- Pakai "adalah", "punya", "ada" daripada "hadir sebagai", "menjadi bukti", "menawarkan".',
    '- Jangan menumpuk keraguan ("mungkin bisa saja"), tetapi pertahankan tingkat kepastian aslinya.',
    '- Tanpa sapaan asisten, pujian kepada pengguna, atau tawaran bantuan lanjutan.',
    '- Aturan gaya tidak boleh mengubah fakta, angka, nama, kutipan langsung, tautan, atau makna. Format, batas panjang, dan gaya bahasa yang diminta tetap diutamakan.'
  ].join('\n');
  var KHUSUS = {
    utas: 'Untuk Threads: tulis seperti orang bercerita ke teman, sesuai tone yang dipilih. Kata sehari-hari dan partikel wajar boleh dipakai, jangan dipaksakan di tiap kalimat. Pembuka tetap memancing balasan lewat situasi atau pertanyaan yang konkret.',
    reels: 'Untuk video: narasi harus enak diucapkan keras-keras. Hook memakai situasi, masalah, atau pertanyaan yang konkret, tanpa "Stop scroll". Aturan ini berlaku untuk narasi, hook, teks layar, cover, dan caption.',
    writer: 'Untuk tulisan: ikuti ragam bahasa sesuai jenisnya. Jika ada teks sumber, pertahankan suara penulisnya, termasuk humor dan keraguannya, dan biarkan bagian yang sudah baik. Heading dan daftar dipakai hanya bila diminta tugas atau membantu pembaca, tanpa huruf tebal hiasan atau emoji di judul.'
  };
  KAS.humanizer = { aturan: function (fitur) { return INTI + '\n' + (KHUSUS[fitur] || ''); } };
})();
