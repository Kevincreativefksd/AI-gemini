window.KAS = window.KAS || {};
(function () {
  function $(s) { return KAS.$(s); }
  function mk(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; }

  /* [id, label, sumber ('none'|'opt'|'src'), instruksi] */
  var TASKS = {
    umum: ['Penulisan umum', [
      ['buat', 'Membuat tulisan', 'none', 'Tulis sebuah tulisan lengkap berdasarkan instruksi pengguna.'],
      ['perbaiki', 'Memperbaiki tulisan', 'src', 'Perbaiki ejaan (PUEBI), tanda baca, tata bahasa, dan kejelasan kalimat pada teks sumber tanpa mengubah maknanya.'],
      ['kembangkan', 'Mengembangkan tulisan', 'src', 'Kembangkan teks sumber menjadi lebih lengkap dan mendalam. Pertahankan gagasan awal; jangan mengarang fakta atau angka spesifik.'],
      ['ringkas', 'Meringkas tulisan', 'src', 'Ringkas teks sumber menjadi versi yang jauh lebih singkat dengan poin-poin utama tetap terjaga.'],
      ['ulang', 'Menulis ulang', 'src', 'Tulis ulang teks sumber dengan kata-kata berbeda, makna tetap sama, alur lebih enak dibaca.'],
      ['lanjut', 'Melanjutkan tulisan', 'src', 'Lanjutkan teks sumber secara natural dengan gaya yang sama. Tulis hanya kelanjutannya, jangan mengulang teks sumber.']
    ]],
    seo: ['Artikel SEO', [
      ['judul', 'Membuat judul SEO', 'opt', 'Buat 5 opsi judul SEO (sekitar 60 karakter) yang menarik dan memuat kata kunci utama. Tampilkan sebagai daftar bernomor.'],
      ['meta', 'Membuat meta description', 'opt', 'Buat 3 opsi meta description (120-155 karakter) yang memuat kata kunci dan ajakan bertindak. Tulis jumlah karakter di tiap opsi.'],
      ['outline', 'Membuat outline artikel', 'opt', 'Buat outline artikel SEO yang terstruktur dan mencakup maksud pencarian pembaca.'],
      ['heading', 'Struktur heading H1/H2/H3', 'opt', 'Susun struktur heading artikel: tepat satu H1, beberapa H2, dan H3 bila perlu. Gunakan format heading Markdown.'],
      ['artikel', 'Menulis artikel', 'none', 'Tulis artikel SEO lengkap: satu H1, H2/H3 yang logis, paragraf pendek, kata kunci dipakai natural (tidak dijejalkan), dan kesimpulan. Jangan mengklaim hasil riset internet dan jangan mengarang statistik, kutipan, atau sumber.'],
      ['kembangkan', 'Mengembangkan artikel', 'src', 'Kembangkan artikel sumber: tambahkan bagian yang kurang, perdalam penjelasan, pertahankan struktur heading.'],
      ['optimasi', 'Optimasi keterbacaan & kata kunci', 'src', 'Optimalkan teks sumber untuk keterbacaan (kalimat pendek, paragraf ringkas, transisi) dan penggunaan kata kunci yang natural. Setelah artikel, beri bagian "Catatan optimasi" berisi daftar perubahan utama.']
    ]],
    advertorial: ['Advertorial', [
      ['artikel', 'Membuat artikel advertorial', 'none', 'Tulis artikel advertorial yang informatif dan menarik, dengan promosi yang halus dan natural. Jangan membuat klaim berlebihan, testimoni palsu, atau data yang tidak diberikan pengguna.'],
      ['gaya', 'Menyesuaikan gaya promosi', 'src', 'Ubah teks sumber menjadi bergaya advertorial: promosi yang halus, persuasif, tetap informatif.'],
      ['komersial', 'Mengembangkan artikel komersial', 'src', 'Kembangkan teks sumber menjadi artikel komersial yang lebih lengkap dengan manfaat produk/jasa dan ajakan bertindak.'],
      ['natural', 'Tulisan promosi natural', 'opt', 'Tulis teks promosi singkat yang terdengar natural, tidak memaksa, dan tidak berlebihan.']
    ]],
    ebook: ['Ebook', [
      ['konsep', 'Membuat konsep ebook', 'none', 'Buat konsep ebook: judul kerja, target pembaca, masalah yang diselesaikan, ide besar, dan manfaat utama.'],
      ['kerangka', 'Menyusun kerangka', 'opt', 'Susun kerangka ebook lengkap: bagian, bab, dan poin utama tiap bab.'],
      ['toc', 'Membuat daftar isi', 'opt', 'Buat daftar isi ebook yang rapi (bab dan subbab) tanpa nomor halaman.'],
      ['bab', 'Menulis bab', 'opt', 'Tulis satu bab ebook secara lengkap sesuai instruksi (judul bab dan poin-poinnya diberikan pengguna).'],
      ['subbab', 'Mengembangkan subbab', 'opt', 'Kembangkan subbab sesuai instruksi menjadi uraian yang utuh dan mudah diikuti.'],
      ['sunting', 'Menyunting naskah', 'src', 'Sunting naskah sumber: perbaiki ejaan, tata bahasa, konsistensi gaya, dan alur. Tampilkan naskah hasil suntingan.']
    ]]
  };
  var EDIT = { perbaiki: 'Perbaiki ejaan, tata bahasa, dan kejelasan teks.', ulang: 'Tulis ulang teks dengan kata-kata berbeda, makna tetap.', kembangkan: 'Kembangkan teks menjadi lebih lengkap tanpa mengarang fakta.', ringkas: 'Ringkas teks menjadi lebih singkat.', lanjut: 'Lanjutkan teks secara natural. Tulis hanya kelanjutannya.', gaya: 'Ubah gaya bahasa teks sesuai gaya yang diminta.' };
  var SYS = 'Kamu adalah penulis dan editor profesional berbahasa Indonesia. Tulis dalam Markdown sederhana. Jangan mengklaim melakukan riset internet dan jangan mengarang statistik, kutipan, atau sumber. Keluarkan hanya hasil tulisan, tanpa kalimat pembuka atau penutup seperti "Tentu".';

  var st = { doc: null, timer: 0, dirty: false, range: null, rangeText: '', ai: null, result: null, raf: 0 };
  var ed;

  /* ---------- dokumen ---------- */
  function setState(t) { $('#wSaveState').textContent = t; }
  function curHtml() { return KAS.sanitize(ed.innerHTML); }
  function save() {
    if (!st.doc || !st.dirty) return Promise.resolve();
    clearTimeout(st.timer); setState('Menyimpan…');
    st.doc.html = curHtml(); st.doc.updated = Date.now(); st.dirty = false;
    return KAS.db.put('documents', st.doc).then(function () { setState('Tersimpan ' + new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })); KAS.db.recordActivity('writer', st.doc.title).catch(function () {}); })
      .catch(function (e) { st.dirty = true; setState('GAGAL menyimpan'); KAS.toast('Dokumen gagal disimpan: ' + e.message, 'error'); });
  }
  function changed() { st.dirty = true; setState('Belum tersimpan…'); clearTimeout(st.timer); st.timer = setTimeout(save, 1200); count(); }
  function count() { var t = (ed.innerText || '').trim(); $('#wCount').textContent = (t ? t.split(/\s+/).length : 0) + ' kata · ' + t.length + ' karakter'; }
  function refreshList(selectId) {
    return KAS.db.getAll('documents').then(function (docs) {
      docs.sort(function (a, b) { return b.updated - a.updated; });
      var sel = $('#wDocSel'); sel.innerHTML = '';
      docs.forEach(function (d) { var o = mk('option', '', d.title); o.value = d.id; sel.appendChild(o); });
      if (selectId) sel.value = selectId; return docs;
    });
  }
  function open(doc) {
    if (st.result) { if (st.ai) st.ai.abort(); st.result.range = null; resultUI(false); }
    st.doc = doc; ed.innerHTML = KAS.sanitize(doc.html || '') || '<p><br></p>'; st.dirty = false; st.range = null; st.rangeText = '';
    KAS.settings.set('writer.current', doc.id); $('#wDocSel').value = doc.id; setState('Dokumen dibuka'); count();
  }
  function create(title) {
    var d = { id: KAS.uid(), title: title || 'Dokumen tanpa judul', html: '<p><br></p>', created: Date.now(), updated: Date.now() };
    return KAS.db.put('documents', d).then(function () { return refreshList(d.id); }).then(function () { open(d); });
  }

  /* ---------- seleksi & penyisipan ---------- */
  function track() {
    var s = getSelection();
    if (s.rangeCount && ed.contains(s.anchorNode)) { st.range = s.getRangeAt(0).cloneRange(); st.rangeText = s.toString(); }
  }
  function selText() { return st.range && !st.range.collapsed ? st.rangeText : ''; }
  function restore(range) {
    ed.focus(); var s = getSelection(); s.removeAllRanges();
    if (range && ed.contains(range.commonAncestorContainer)) s.addRange(range);
    else { var r = document.createRange(); r.selectNodeContents(ed); r.collapse(false); s.addRange(r); }
  }
  function mdHtml(md) {
    var h = KAS.md.render(md).replace(/<div class="codeblock"><div class="codehead">[\s\S]*?<\/div><pre><code>([\s\S]*?)<\/code><\/pre><\/div>/g, '<pre>$1</pre>');
    var m = h.match(/^<p>([\s\S]*)<\/p>$/); if (m && m[1].indexOf('<p>') < 0) h = m[1];
    return h;
  }
  function putHtml(html, mode) {
    var range = st.range ? st.range.cloneRange() : null;
    if (range && mode === 'insert') range.collapse(false);
    restore(range);
    var clean = KAS.sanitize(html);
    if (!document.execCommand('insertHTML', false, clean)) {
      var s = getSelection();
      if (s.rangeCount) { var r = s.getRangeAt(0); r.deleteContents(); var tmp = mk('div'); tmp.innerHTML = clean; var f = document.createDocumentFragment(); while (tmp.firstChild) f.appendChild(tmp.firstChild); r.insertNode(f); }
    }
    track(); changed();
  }

  /* ---------- AI ---------- */
  function resultUI(show) { $('#wResultBox').hidden = !show; }
  function setBusy(b) { $('#wGo').disabled = b; $('#wEditGo').disabled = b; $('#wStop').hidden = !b; }
  function renderResult(final) {
    if (st.raf && !final) return;
    var f = function () { st.raf = 0; $('#wResultBody').innerHTML = KAS.md.render(st.result.text || '') || '<span class="typing"><i></i><i></i><i></i></span>'; };
    if (final) f(); else st.raf = requestAnimationFrame(f);
  }
  function runAI(prompt, opts) {
    var r = KAS.modelManager.resolve('writer');
    if (!r.id) { KAS.toast(r.reason || 'Tidak ada model Writer.', 'error'); return; }
    if (!KAS.settings.getApiKey()) { KAS.toast('API Key belum diisi. Isi di Pengaturan.', 'error'); return; }
    st.result = { text: '', kind: opts.kind, hadSel: !!opts.hadSel, range: st.range ? st.range.cloneRange() : null };
    st.ai = new AbortController(); setBusy(true); resultUI(true);
    $('#wResultInfo').textContent = 'Model: ' + r.id; $('#wResultActions').hidden = true; $('#wResultErr').textContent = ''; renderResult(true);
    KAS.gemini.streamContents(r.id, { contents: [{ role: 'user', parts: [{ text: prompt }] }] }, {
      signal: st.ai.signal, onChunk: function (t, full) { st.result.text = full; renderResult(false); }
    }).then(function (res) {
      st.result.text = res.text; renderResult(true);
      if (!res.text) $('#wResultErr').textContent = res.blockReason ? 'Diblokir filter keamanan: ' + res.blockReason : 'Model tidak mengembalikan teks.';
      else if (opts.direct) { putHtml(mdHtml(res.text), 'replace'); KAS.toast('Teks terpilih diganti oleh AI. Gunakan Undo (Ctrl+Z) untuk membatalkan.'); }
    }).catch(function (e) {
      renderResult(true);
      if (e && e.name === 'AbortError') { $('#wResultErr').textContent = st.result.text ? 'Dihentikan. Hasil sebagian dipertahankan di panel (tidak diterapkan otomatis).' : 'Dihentikan.'; return; }
      $('#wResultErr').textContent = (e && e.message) || String(e);
      if (e && e.kind === 'quota') KAS.setStatus('warn', 'Kuota habis');
    }).then(function () { setBusy(false); $('#wResultActions').hidden = !st.result.text; $('#wReplace').hidden = !st.result.range || st.result.range.collapsed; });
  }

  function studioGo() {
    var cat = $('#wCat').value, id = $('#wTask').value, t = TASKS[cat][1].filter(function (x) { return x[0] === id; })[0];
    var instr = $('#wInstr').value.trim(), kw = $('#wKw').value.trim(), sel = selText(), src = sel || (ed.innerText || '').trim();
    if (t[2] === 'src' && !src) { KAS.toast('Tugas ini butuh teks sumber. Pilih teks atau isi dokumen terlebih dahulu.', 'error'); return; }
    if (t[2] === 'none' && !instr) { KAS.toast('Tulis instruksi terlebih dahulu.', 'error'); return; }
    if (t[2] === 'opt' && !instr && !src) { KAS.toast('Tulis instruksi atau isi dokumen terlebih dahulu.', 'error'); return; }
    var p = SYS + '\n\n' + KAS.humanizer.aturan('writer') + '\n\nTugas: ' + t[3];
    if (instr) p += '\n\nInstruksi pengguna: ' + instr;
    if (kw) p += '\n\nKata kunci: ' + kw;
    if (t[2] !== 'none' && src) p += '\n\nTeks sumber' + (sel ? ' (bagian terpilih)' : ' (seluruh dokumen)') + ':\n---\n' + src.slice(0, 30000) + '\n---';
    runAI(p, { kind: 'studio', hadSel: !!sel });
  }
  function editGo() {
    var act = $('#wEditAct').value, sel = selText(), style = $('#wEditStyle').value.trim();
    if (!sel) { KAS.toast('Pilih (blok) sebagian teks di editor terlebih dahulu.', 'error'); return; }
    if (act === 'gaya' && !style) { KAS.toast('Isi gaya bahasa yang diinginkan.', 'error'); return; }
    var p = 'Kamu adalah editor profesional berbahasa Indonesia. ' + EDIT[act] + (act === 'gaya' ? ' Gaya yang diminta: ' + style + '.' : '') +
      ' Keluarkan HANYA teks hasilnya (tanpa penjelasan, tanpa tanda kutip pembuka, tanpa kalimat pembuka). Jangan mengarang fakta.\n\n' + KAS.humanizer.aturan('writer') + '\n\nTeks:\n---\n' + sel.slice(0, 20000) + '\n---';
    var direct = $('#wEditMode').value === 'direct' && act !== 'lanjut';
    runAI(p, { kind: 'edit', hadSel: true, direct: direct });
  }

  /* ---------- ekspor ---------- */
  function doExport() {
    var fmt = $('#wExportSel').value, btn = $('#wExport'); btn.disabled = true;
    save().then(function () { return KAS.exporter.exportHtml(curHtml(), st.doc.title, fmt); }).then(function (r) {
      KAS.download(r.blob, KAS.safeName(st.doc.title, r.ext)); KAS.toast('Diekspor: ' + r.ext.toUpperCase());
    }).catch(function (e) { KAS.toast('Ekspor gagal: ' + e.message, 'error'); }).then(function () { btn.disabled = false; });
  }

  KAS.writer = {
    /* Membuat dokumen baru dari modul lain lalu membukanya */
    importDoc: function (title, html) {
      var d = { id: KAS.uid(), title: title, html: KAS.sanitize(html), created: Date.now(), updated: Date.now() };
      return save().then(function () { return KAS.db.put('documents', d); })
        .then(function () { return refreshList(d.id); }).then(function () { open(d); location.hash = '#/writer'; });
    },
    init: function () {
      ed = $('#wEditor');
      try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch (e) {}
      var cat = $('#wCat');
      Object.keys(TASKS).forEach(function (k) { var o = mk('option', '', TASKS[k][0]); o.value = k; cat.appendChild(o); });
      function fillTasks() { var s = $('#wTask'); s.innerHTML = ''; TASKS[cat.value][1].forEach(function (t) { var o = mk('option', '', t[1]); o.value = t[0]; s.appendChild(o); }); hint(); }
      function hint() {
        var t = TASKS[cat.value][1].filter(function (x) { return x[0] === $('#wTask').value; })[0];
        $('#wTaskHint').textContent = t ? ({ none: 'Tidak memakai teks dokumen.', opt: 'Memakai teks terpilih/dokumen bila ada (opsional).', src: 'Butuh teks sumber: teks terpilih, atau seluruh dokumen bila tidak ada yang dipilih.' }[t[2]]) : '';
      }
      cat.onchange = fillTasks; $('#wTask').onchange = hint; fillTasks();

      $('#wToolbar').addEventListener('mousedown', function (e) { if (e.target.tagName !== 'SELECT') e.preventDefault(); });
      $('#wToolbar').addEventListener('click', function (e) {
        var b = e.target.closest('[data-cmd]'); if (!b) return;
        ed.focus(); restore(st.range); document.execCommand(b.dataset.cmd, false, b.dataset.val || null); track(); changed();
      });
      $('#wBlock').onchange = function () { ed.focus(); restore(st.range); document.execCommand('formatBlock', false, this.value); track(); changed(); };
      ed.addEventListener('input', changed);
      ed.addEventListener('blur', function () { save(); });
      ed.addEventListener('paste', function (e) {
        e.preventDefault();
        var h = e.clipboardData.getData('text/html'), t = e.clipboardData.getData('text/plain');
        var html = h ? KAS.sanitize(h) : KAS.md.esc(t).replace(/\n/g, '<br>');
        document.execCommand('insertHTML', false, html);
      });
      document.addEventListener('selectionchange', track);
      document.addEventListener('visibilitychange', function () { if (document.hidden) save(); });
      window.addEventListener('beforeunload', function () { if (st.dirty) save(); });

      $('#wGo').onclick = studioGo; $('#wEditGo').onclick = editGo;
      $('#wStop').onclick = function () { if (st.ai) st.ai.abort(); };
      $('#wInsert').onclick = function () { if (st.result && st.result.text) { st.range = st.result.range || st.range; putHtml(mdHtml(st.result.text), 'insert'); KAS.toast('Disisipkan.'); } };
      $('#wReplace').onclick = function () { if (st.result && st.result.text) { st.range = st.result.range || st.range; putHtml(mdHtml(st.result.text), 'replace'); KAS.toast('Teks terpilih diganti.'); } };
      $('#wCopy').onclick = function () { if (st.result) KAS.copyText(st.result.text); };
      $('#wDiscard').onclick = function () { st.result = null; resultUI(false); };

      $('#wNew').onclick = function () { save().then(function () { return create(); }); };
      $('#wRename').onclick = function () {
        KAS.prompt('Nama dokumen:', st.doc.title).then(function (n) { if (!n) return; st.doc.title = n; st.dirty = true; return save().then(function () { return refreshList(st.doc.id); }); });
      };
      $('#wDelete').onclick = function () {
        KAS.confirm('Hapus dokumen "' + st.doc.title + '" secara permanen?', 'Hapus').then(function (ok) {
          if (!ok) return; var id = st.doc.id; st.dirty = false;
          KAS.db.remove('documents', id).then(function () { return refreshList(); }).then(function (docs) { return docs.length ? open(docs[0]) : create(); });
        });
      };
      $('#wDocSel').onchange = function () { var id = this.value; save().then(function () { return KAS.db.get('documents', id); }).then(function (d) { if (d) open(d); }); };
      $('#wExport').onclick = doExport;

      refreshList().then(function (docs) {
        if (!docs.length) return create();
        var cur = KAS.settings.get('writer.current', ''), d = docs.filter(function (x) { return x.id === cur; })[0] || docs[0];
        $('#wDocSel').value = d.id; open(d);
      }).catch(function (e) { setState('IndexedDB bermasalah: ' + e.message); });
      document.addEventListener('kas:models', function () { KAS.modelManager.renderInfo('writer', $('#wModelInfo')); });
      KAS.modelManager.renderInfo('writer', $('#wModelInfo'));
    }
  };
})();
