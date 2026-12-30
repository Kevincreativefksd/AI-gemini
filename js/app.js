window.KAS = window.KAS || {};
(function () {
  var testing = false;

  KAS.setStatus = function (state, text, detail) {
    KAS.$$('.status-chip').forEach(function (c) { c.dataset.status = state; c.textContent = text; });
    if (detail !== undefined) KAS.$('#connDetail').textContent = detail;
  };

  function errorStatus(e) {
    switch (e.kind) {
      case 'nokey': return ['warn', 'API Key belum diisi'];
      case 'quota': return ['warn', 'Kuota habis'];
      case 'model': return ['bad', 'Model tidak tersedia'];
      case 'network': return ['bad', 'Gangguan jaringan'];
      case 'invalid_key': case 'forbidden': return ['bad', 'Tidak terhubung'];
      default: return ['bad', 'Kesalahan API'];
    }
  }

  var app = KAS.app = {
    runConnectionTest: function () {
      if (testing) return Promise.resolve();
      if (!KAS.settings.getApiKey()) { KAS.setStatus('warn', 'API Key belum diisi', 'Isi API Key lalu klik Tes Koneksi.'); return Promise.resolve(); }
      testing = true;
      var btn = KAS.$('#btnTestConn'); btn.disabled = true;
      KAS.setStatus('idle', 'Memeriksa…', 'Memeriksa koneksi (hanya mengambil daftar model, tidak memakai kuota generasi)…');
      return KAS.gemini.testConnection().then(function (models) {
        KAS.setStatus('ok', 'Terhubung', 'Terhubung. ' + models.length + ' model terlihat oleh API Key ini. Diperiksa ' + KAS.formatDate(Date.now()) + '.');
      }).catch(function (e) {
        var s = errorStatus(e); KAS.setStatus(s[0], s[1], e.message);
      }).then(function () {
        testing = false; btn.disabled = false;
        try { sessionStorage.setItem('kas.checked', '1'); } catch (e) {}
        KAS.settings.renderModelRows(); app.renderModuleStatus();
        document.dispatchEvent(new Event('kas:models'));
      });
    },

    renderModuleStatus: function () {
      KAS.$$('.module-status').forEach(function (el) { KAS.modelManager.renderInfo(el.dataset.module, el); });
    },

    renderActivities: function () {
      KAS.db.getActivities().then(function (acts) {
        KAS.$$('[data-activity]').forEach(function (el) {
          var a = acts[el.dataset.activity];
          el.textContent = a ? a.title + ' · ' + KAS.formatDate(a.at) : 'Belum ada aktivitas.';
        });
      }).catch(function () {
        KAS.$$('[data-activity]').forEach(function (el) { el.textContent = 'Aktivitas tidak dapat dibaca (IndexedDB bermasalah).'; });
      });
    },

    runDiagnostics: function () {
      var ul = KAS.$('#diagOut'); ul.innerHTML = '';
      function add(state, name, detail) {
        var li = document.createElement('li'), b = document.createElement('span');
        b.className = state; b.textContent = state === 'ok' ? 'OK' : (state === 'bad' ? 'GAGAL' : 'CATATAN');
        li.appendChild(b); li.appendChild(document.createTextNode(' ' + name + (detail ? ': ' + detail : ''))); ul.appendChild(li);
      }
      add('ok', 'Alamat halaman (origin)', location.protocol + '//' + location.host + ' — data lokal terikat pada alamat ini');
      if (location.protocol === 'file:') add('warn', 'Protokol file://', 'IndexedDB dan fetch bisa dibatasi. Gunakan Live Preview.');
      try { localStorage.setItem('kas.__t', '1'); localStorage.removeItem('kas.__t'); add('ok', 'LocalStorage', 'bisa tulis dan baca'); }
      catch (e) { add('bad', 'LocalStorage', e.message); }
      add(typeof fetch === 'function' ? 'ok' : 'bad', 'fetch');
      add(typeof AbortController === 'function' ? 'ok' : 'bad', 'AbortController', 'dibutuhkan tombol Berhenti');
      add(window.ReadableStream && window.Response && 'body' in Response.prototype ? 'ok' : 'bad', 'Streaming (ReadableStream)');
      add(typeof URL.createObjectURL === 'function' ? 'ok' : 'bad', 'URL Blob');
      add(typeof TextDecoder === 'function' ? 'ok' : 'bad', 'TextDecoder');
      add(window.isSecureContext ? 'ok' : 'warn', 'Secure context', window.isSecureContext ? 'ya' : 'tidak (clipboard dan fitur tertentu bisa terbatas)');
      KAS.db.selfTest().then(function () { add('ok', 'IndexedDB', 'tulis, baca, dan hapus berhasil'); })
        .catch(function (e) { add('bad', 'IndexedDB', e.message); });
      if (navigator.storage && navigator.storage.estimate) {
        navigator.storage.estimate().then(function (s) {
          var mb = function (n) { return (n / 1048576).toFixed(1) + ' MB'; };
          add('ok', 'Perkiraan penyimpanan', 'terpakai ' + mb(s.usage || 0) + ' dari kuota ' + mb(s.quota || 0));
        }).catch(function () {});
      } else add('warn', 'Perkiraan penyimpanan', 'tidak didukung');
      if (navigator.storage && navigator.storage.persisted) {
        navigator.storage.persisted().then(function (p) { add(p ? 'ok' : 'warn', 'Penyimpanan persisten', p ? 'aktif' : 'belum aktif; browser boleh menghapus data saat ruang menipis'); });
      }
    },

    runStreamTest: function () {
      var out = KAS.$('#streamOut'), btn = KAS.$('#btnStreamTest');
      var r = KAS.modelManager.resolve('chat');
      if (!r.id) { KAS.toast(r.reason || 'Tidak ada model Chat.', 'error'); return; }
      if (!KAS.settings.getApiKey()) { KAS.toast('API Key belum diisi.', 'error'); return; }
      out.hidden = false; out.textContent = 'Model: ' + r.id + '\nMengirim…\n\n'; btn.disabled = true;
      var t0 = performance.now(), first = 0;
      KAS.gemini.streamText(r.id, 'Jawab dalam satu kalimat singkat berbahasa Indonesia: apa itu streaming?', {
        onChunk: function (t, full) { if (!first) first = performance.now() - t0; out.textContent = 'Model: ' + r.id + '\n\n' + full; }
      }).then(function (res) {
        out.textContent += '\n\n— Selesai. Potongan stream: ' + res.chunks + ', potongan pertama setelah ' + Math.round(first) + ' ms.' +
          (res.chunks > 1 ? ' Streaming bertahap BERFUNGSI.' : ' Hanya 1 potongan: respons mungkin tidak dikirim bertahap.');
      }).catch(function (e) {
        var s = e.kind ? errorStatus(e) : null;
        out.textContent += '\n\nGAGAL: ' + e.message;
        if (e.kind === 'quota' || e.kind === 'model') KAS.setStatus(s[0], s[1]);
      }).then(function () { btn.disabled = false; });
    },

    init: function () {
      KAS.nav.init();
      KAS.settings.initUI();
      ['chat', 'writer', 'reels', 'image', 'voice', 'utas', 'backup'].forEach(function (m) {
        try { KAS[m].init(); } catch (e) { console.error('Init ' + m + ' gagal', e); KAS.toast('Modul ' + m + ' gagal dimuat: ' + e.message, 'error'); }
      });
      KAS.$('#btnDiag').onclick = app.runDiagnostics;
      KAS.$('#btnStreamTest').onclick = app.runStreamTest;
      app.renderModuleStatus(); app.renderActivities();
      document.addEventListener('kas:route', function (e) { if (e.detail === 'dashboard') app.renderActivities(); });
      window.addEventListener('beforeunload', KAS.blob.revokeAll);

      var key = KAS.settings.getApiKey(), checked = false;
      try { checked = sessionStorage.getItem('kas.checked') === '1'; } catch (e) {}
      if (!key) KAS.setStatus('warn', 'API Key belum diisi', 'Isi API Key lalu klik Tes Koneksi.');
      else if (!checked) app.runConnectionTest();
      else KAS.setStatus('idle', 'Belum diperiksa ulang', 'Sesi ini sudah pernah diperiksa. Klik Tes Koneksi untuk memeriksa lagi.');
    }
  };

  document.addEventListener('DOMContentLoaded', app.init);
})();
