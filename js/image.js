window.KAS = window.KAS || {};
(function () {
  var st = { busy: false, abort: null, last: null }, gal;
  function $(s) { return KAS.$(s); }

  function modelLine() {
    var el = $('#imgModelInfo'), r = KAS.modelManager.resolve('image');
    KAS.modelManager.renderInfo('image', el);
    $('#imgGo').disabled = !r.id || st.busy;
    if (!r.id) {
      var d = document.createElement('div'); d.className = 'warn'; d.style.marginTop = '8px';
      d.textContent = 'Pembuatan gambar dinonaktifkan: menurut sumber yang diperiksa, API Gemini tidak menyediakan generasi gambar di kuota gratis. Aplikasi tidak akan memakai model berbayar secara otomatis. Anda bisa memilih model gambar secara manual di Pengaturan bila sengaja ingin memakainya (risiko biaya ditanggung Anda).';
      el.appendChild(d);
    }
  }

  function showResult(res, prompt, ratio, style, model) {
    var box = $('#imgResult'); box.innerHTML = '';
    if (st.last && st.last.url) URL.revokeObjectURL(st.last.url);
    var url = URL.createObjectURL(res.blob);
    st.last = { blob: res.blob, mime: res.mime, prompt: prompt, url: url, meta: { model: model, ratio: ratio, style: style } };
    var img = document.createElement('img'); img.src = url; img.alt = 'Hasil gambar'; img.className = 'img-result'; box.appendChild(img);
    if (res.text) { var p = document.createElement('p'); p.className = 'muted small'; p.textContent = res.text; box.appendChild(p); }
    var row = document.createElement('div'); row.className = 'row wrap gap';
    var dl = document.createElement('button'); dl.className = 'btn'; dl.type = 'button'; dl.textContent = 'Unduh';
    var fs = document.createElement('select'); fs.id = 'imgSaveFolder';
    var sv = document.createElement('button'); sv.className = 'btn primary'; sv.type = 'button'; sv.textContent = 'Simpan ke galeri';
    dl.onclick = function () { KAS.download(res.blob, KAS.safeName(prompt.slice(0, 30), res.mime === 'image/jpeg' ? 'jpg' : 'png')); };
    sv.onclick = function () {
      sv.disabled = true;
      KAS.gallery.saveItem('image', { name: prompt.slice(0, 40) || 'Gambar', blob: res.blob, mime: res.mime, folderId: fs.value, prompt: prompt, meta: st.last.meta })
        .then(function () { KAS.toast('Disimpan ke galeri.'); gal.refresh(); }).catch(function (e) { KAS.toast(e.message, 'error'); sv.disabled = false; });
    };
    row.appendChild(dl); row.appendChild(fs); row.appendChild(sv); box.appendChild(row);
    KAS.gallery.fillFolderSelect(fs, 'image', true);
  }

  function generate() {
    if (st.busy) return;
    var prompt = $('#imgPrompt').value.trim();
    if (prompt.length < 3) { KAS.toast('Tulis deskripsi gambar terlebih dahulu.', 'error'); return; }
    if (prompt.length > 2000) { KAS.toast('Prompt terlalu panjang (maks 2000 karakter).', 'error'); return; }
    var r = KAS.modelManager.resolve('image');
    if (!r.id) { KAS.toast(r.reason || 'Tidak ada model gambar.', 'error'); return; }
    var ratio = $('#imgRatio').value, style = $('#imgStyle').value, out = $('#imgStatus');
    st.busy = true; st.abort = new AbortController(); $('#imgGo').disabled = true; $('#imgStop').hidden = false;
    out.className = 'muted small'; out.textContent = 'Membuat gambar dengan ' + r.id + '…';
    KAS.gemini.generateImage(r.id, { prompt: prompt, ratio: ratio, style: style }, st.abort.signal).then(function (res) {
      out.textContent = 'Selesai.'; showResult(res, prompt, ratio, style, r.id);
      KAS.db.recordActivity('image', 'Membuat gambar: ' + prompt.slice(0, 40)).catch(function () {});
    }).catch(function (e) {
      if (e.name === 'AbortError') { out.textContent = 'Dihentikan.'; return; }
      out.className = 'small err'; out.textContent = e.message || String(e);
    }).then(function () { st.busy = false; $('#imgStop').hidden = true; modelLine(); });
  }

  KAS.image = {
    init: function () {
      gal = KAS.gallery.create('image', $('#imgGallery'));
      $('#imgGo').onclick = generate;
      $('#imgStop').onclick = function () { if (st.abort) st.abort.abort(); };
      document.addEventListener('kas:models', modelLine);
      modelLine(); gal.refresh();
      document.addEventListener('kas:folders', function () { var s = $('#imgSaveFolder'); if (s) KAS.gallery.fillFolderSelect(s, 'image', true); });
    }
  };
})();
