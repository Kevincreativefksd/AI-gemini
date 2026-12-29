window.KAS = window.KAS || {};
(function () {
  var st = { busy: false, abort: null, last: null }, gal;
  var VOICES = ['Kore', 'Puck', 'Charon', 'Zephyr', 'Fenrir', 'Leda', 'Aoede', 'Orus', 'Callirrhoe', 'Enceladus'];
  var MAX = 4000;
  function $(s) { return KAS.$(s); }

  function modelLine() {
    KAS.modelManager.renderInfo('voice', $('#vcModelInfo'));
    $('#vcGo').disabled = !KAS.modelManager.resolve('voice').id || st.busy;
  }
  function count() { $('#vcCount').textContent = $('#vcText').value.length + ' / ' + MAX + ' karakter'; }

  function showResult(res, text, meta) {
    var box = $('#vcResult'); box.innerHTML = '';
    if (st.last && st.last.url) URL.revokeObjectURL(st.last.url);
    var url = URL.createObjectURL(res.blob); st.last = { url: url };
    var au = document.createElement('audio'); au.controls = true; au.src = url; box.appendChild(au);
    var row = document.createElement('div'); row.className = 'row wrap gap';
    var dl = document.createElement('button'); dl.className = 'btn'; dl.type = 'button'; dl.textContent = 'Unduh';
    var fs = document.createElement('select'); fs.id = 'vcSaveFolder'; var sv = document.createElement('button'); sv.className = 'btn primary'; sv.type = 'button'; sv.textContent = 'Simpan ke galeri';
    dl.onclick = function () { KAS.download(res.blob, KAS.safeName(text.slice(0, 30), 'wav')); };
    sv.onclick = function () {
      sv.disabled = true;
      KAS.gallery.saveItem('audio', { name: text.slice(0, 40) || 'Audio', blob: res.blob, mime: 'audio/wav', folderId: fs.value, prompt: text, meta: meta })
        .then(function () { KAS.toast('Disimpan ke galeri.'); gal.refresh(); }).catch(function (e) { KAS.toast(e.message, 'error'); sv.disabled = false; });
    };
    row.appendChild(dl); row.appendChild(fs); row.appendChild(sv); box.appendChild(row);
    KAS.gallery.fillFolderSelect(fs, 'audio', true);
  }

  function generate() {
    if (st.busy) return;
    var text = $('#vcText').value.trim();
    if (!text) { KAS.toast('Tulis teks narasi terlebih dahulu.', 'error'); return; }
    if (text.length > MAX) { KAS.toast('Teks terlalu panjang (maks ' + MAX + ' karakter; batas konservatif aplikasi).', 'error'); return; }
    var r = KAS.modelManager.resolve('voice');
    if (!r.id) { KAS.toast(r.reason || 'Tidak ada model suara.', 'error'); return; }
    var o = { text: text, voice: $('#vcVoice').value, style: $('#vcStyle').value, speed: $('#vcSpeed').value }, out = $('#vcStatus');
    st.busy = true; st.abort = new AbortController(); $('#vcGo').disabled = true; $('#vcStop').hidden = false;
    out.className = 'muted small'; out.textContent = 'Membuat suara dengan ' + r.id + '…';
    KAS.gemini.generateSpeech(r.id, o, st.abort.signal).then(function (res) {
      out.textContent = 'Selesai.'; showResult(res, text, { model: r.id, voice: o.voice, style: o.style, speed: o.speed });
      KAS.db.recordActivity('voice', 'Membuat audio: ' + text.slice(0, 40)).catch(function () {});
    }).catch(function (e) {
      if (e.name === 'AbortError') { out.textContent = 'Dihentikan.'; return; }
      out.className = 'small err'; out.textContent = e.message || String(e);
    }).then(function () { st.busy = false; $('#vcStop').hidden = true; modelLine(); });
  }

  KAS.voice = {
    init: function () {
      var sel = $('#vcVoice'); VOICES.forEach(function (v) { var o = document.createElement('option'); o.value = v; o.textContent = v; sel.appendChild(o); });
      gal = KAS.gallery.create('audio', $('#vcGallery'));
      $('#vcGo').onclick = generate; $('#vcText').oninput = count; count();
      $('#vcStop').onclick = function () { if (st.abort) st.abort.abort(); };
      document.addEventListener('kas:models', modelLine);
      modelLine(); gal.refresh();
      document.addEventListener('kas:folders', function () { var s = $('#vcSaveFolder'); if (s) KAS.gallery.fillFolderSelect(s, 'audio', true); });
    }
  };
})();
