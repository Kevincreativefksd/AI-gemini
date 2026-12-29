window.KAS = window.KAS || {};
(function () {
  var STORES = ['conversations', 'documents', 'folders', 'activity', 'media', 'scripts', 'threads'];
  var SETTINGS_KEYS = ['modelPrefs', 'utasPrefs']; /* API Key dan cache model TIDAK pernah dimasukkan */
  function $(s) { return KAS.$(s); }

  function exportAll() {
    return Promise.all(STORES.map(function (s) { return KAS.db.getAll(s); })).then(function (r) {
      var d = {}; STORES.forEach(function (s, i) { d[s] = r[i]; });
      var mediaIdx = d.media.map(function (m) { var c = Object.assign({}, m); delete c.blob; c.file = 'media/' + m.id + '.bin'; c.size = m.blob ? m.blob.size : 0; return c; });
      var settings = {}; SETTINGS_KEYS.forEach(function (k) { var v = KAS.settings.get(k, null); if (v !== null) settings[k] = v; });
      var manifest = { app: 'kevin-ai-studio', format: 1, created: new Date().toISOString(),
        counts: { conversations: d.conversations.length, documents: d.documents.length, scripts: d.scripts.length, threads: d.threads.length, folders: d.folders.length, media: d.media.length } };
      var entries = [
        { name: 'manifest.json', data: JSON.stringify(manifest, null, 2) },
        { name: 'conversations.json', data: JSON.stringify(d.conversations) },
        { name: 'documents.json', data: JSON.stringify(d.documents) },
        { name: 'folders.json', data: JSON.stringify(d.folders) },
        { name: 'scripts.json', data: JSON.stringify(d.scripts) },
        { name: 'threads.json', data: JSON.stringify(d.threads) },
        { name: 'activity.json', data: JSON.stringify(d.activity) },
        { name: 'settings.json', data: JSON.stringify(settings) },
        { name: 'media/index.json', data: JSON.stringify(mediaIdx) }
      ];
      d.media.forEach(function (m) { entries.push({ name: 'media/' + m.id + '.bin', data: m.blob || new Uint8Array(0) }); });
      return KAS.zip.build(entries).then(function (blob) { return { blob: blob, manifest: manifest }; });
    });
  }

  function isArr(a) { return Array.isArray(a); }
  function validate(zip) {
    return zip.getText('manifest.json').then(function (t) {
      var mf; try { mf = JSON.parse(t); } catch (e) { throw new Error('manifest.json rusak.'); }
      if (!mf || mf.app !== 'kevin-ai-studio') throw new Error('Ini bukan file cadangan Kevin AI Studio.');
      if (mf.format !== 1) throw new Error('Versi format cadangan (' + mf.format + ') tidak didukung.');
      var names = ['conversations', 'documents', 'folders', 'activity'], data = {};
      return Promise.all(names.map(function (n) {
        return zip.getText(n + '.json').then(function (x) { var v = JSON.parse(x); if (!isArr(v)) throw new Error(n + '.json tidak valid.'); data[n] = v; });
      })).then(function () { return zip.getText('media/index.json'); }).then(function (x) {
        var idx = JSON.parse(x); if (!isArr(idx)) throw new Error('media/index.json tidak valid.');
        idx.forEach(function (m) {
          if (!m || !m.id || !m.kind || !m.file) throw new Error('Entri media rusak.');
          if (!zip.has(m.file)) throw new Error('Berkas media hilang di cadangan: ' + m.file);
        });
        data.mediaIdx = idx;
        data.conversations.forEach(function (c) { if (!c.id || !isArr(c.messages)) throw new Error('Data percakapan rusak.'); });
        data.documents.forEach(function (c) { if (!c.id || typeof c.title !== 'string') throw new Error('Data dokumen rusak.'); });
        var scripts = zip.has('scripts.json') ? zip.getText('scripts.json').then(function (x) {
          var v = JSON.parse(x);
          if (!isArr(v) || !v.every(function (s) { return s && s.id && s.input && s.data && isArr(s.data.scenes) && s.data.scenes.length && isArr(s.data.hooks) && isArr(s.data.hashtags) && isArr(s.data.tips); })) throw new Error('Data naskah rusak.');
          data.scripts = v;
        }) : Promise.resolve();
        var threads = zip.has('threads.json') ? zip.getText('threads.json').then(function (x) {
          var v = JSON.parse(x);
          if (!isArr(v) || !v.every(function (t) { return t && t.id && isArr(t.bagian) && t.bagian.length && t.bagian.every(isArr); })) throw new Error('Data utas rusak.');
          data.threads = v;
        }) : Promise.resolve();
        return Promise.all([scripts, threads]).then(function () { return zip.getText('settings.json'); }).then(function (s) { try { data.settings = JSON.parse(s); } catch (e) { data.settings = {}; } return { manifest: mf, data: data }; });
      });
    });
  }

  function restore(zip, v) {
    var d = v.data;
    /* Cadangan lama tanpa naskah: naskah yang ada dibiarkan */
    var clear = STORES.filter(function (s) { return (s !== 'scripts' || d.scripts) && (s !== 'threads' || d.threads); });
    return Promise.all(clear.map(function (s) { return KAS.db.clear(s); })).then(function () {
      var jobs = [];
      d.conversations.forEach(function (c) { jobs.push(KAS.db.put('conversations', c)); });
      d.documents.forEach(function (c) { jobs.push(KAS.db.put('documents', c)); });
      d.folders.forEach(function (c) { jobs.push(KAS.db.put('folders', c)); });
      (d.scripts || []).forEach(function (c) { jobs.push(KAS.db.put('scripts', c)); });
      (d.threads || []).forEach(function (c) { jobs.push(KAS.db.put('threads', c)); });
      d.activity.forEach(function (c) { jobs.push(KAS.db.put('activity', c)); });
      return Promise.all(jobs);
    }).then(function () {
      return d.mediaIdx.reduce(function (chain, m) {
        return chain.then(function () {
          return zip.getBlob(m.file, m.mime).then(function (b) { var rec = Object.assign({}, m); delete rec.file; delete rec.size; rec.blob = b; return KAS.db.put('media', rec); });
        });
      }, Promise.resolve());
    }).then(function () {
      Object.keys(d.settings || {}).forEach(function (k) { if (SETTINGS_KEYS.indexOf(k) >= 0 && typeof d.settings[k] === 'string') KAS.settings.set(k, d.settings[k]); });
    });
  }

  function doImport(file) {
    var info = $('#backupInfo'), touched = false; info.className = 'muted small'; info.textContent = 'Memeriksa file cadangan…';
    if (!/\.zip$/i.test(file.name)) { info.className = 'small err'; info.textContent = 'File harus berekstensi .zip.'; return; }
    KAS.zip.read(file).then(function (zip) {
      return validate(zip).then(function (v) {
        var c = v.manifest.counts || {};
        return KAS.confirm('Impor akan MENGHAPUS semua data lokal saat ini dan menggantinya dengan cadangan ini (' + (c.conversations || 0) + ' percakapan, ' + (c.documents || 0) + ' dokumen, ' + (c.scripts || 0) + ' naskah Reels, ' + (c.threads || 0) + ' utas, ' + (c.media || 0) + ' berkas media, dibuat ' + (v.manifest.created || '?') + '). API Key tidak diubah. Sebaiknya ekspor data saat ini dulu. Lanjutkan?', 'Timpa data').then(function (ok) {
          if (!ok) { info.textContent = 'Impor dibatalkan.'; return; }
          info.textContent = 'Memulihkan data…'; touched = true;
          return restore(zip, v).then(function () { info.textContent = 'Pemulihan berhasil. Memuat ulang aplikasi…'; KAS.toast('Pemulihan berhasil.'); setTimeout(function () { location.reload(); }, 1200); });
        });
      });
    }).catch(function (e) { info.className = 'small err'; info.textContent = 'Impor gagal: ' + e.message + (touched ? ' Data lama mungkin sebagian terhapus; impor ulang file yang benar.' : ' Data Anda tidak diubah.'); });
  }

  KAS.backup = {
    init: function () {
      $('#btnExport').onclick = function () {
        var b = this, info = $('#backupInfo'); b.disabled = true; info.className = 'muted small'; info.textContent = 'Menyusun cadangan…';
        exportAll().then(function (r) {
          var d = new Date(), n = 'kevin-ai-studio-backup-' + d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2) + '.zip';
          KAS.download(r.blob, n); info.textContent = 'Cadangan dibuat (' + (r.blob.size / 1048576).toFixed(2) + ' MB). API Key tidak disertakan.';
        }).catch(function (e) { info.className = 'small err'; info.textContent = 'Ekspor gagal: ' + e.message; }).then(function () { b.disabled = false; });
      };
      $('#btnImport').onclick = function () { $('#importFile').click(); };
      $('#importFile').onchange = function (e) { var f = e.target.files[0]; e.target.value = ''; if (f) doImport(f); };
    }
  };
})();
