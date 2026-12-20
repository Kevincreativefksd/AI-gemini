window.KAS = window.KAS || {};
(function () {
  var P = 'kas.';
  var MODULES = ['chat', 'writer', 'image', 'voice'];
  var LABELS = { chat: 'AI Chat', writer: 'AI Writer', image: 'AI Image', voice: 'AI Voice' };
  KAS.MODULES = MODULES; KAS.MODULE_LABELS = LABELS;

  function validateKey(v) {
    if (!v) return 'API Key masih kosong.';
    if (/\s/.test(v)) return 'API Key tidak boleh mengandung spasi.';
    if (v.length < 20 || v.length > 200) return 'Panjang API Key tidak wajar. Periksa lagi salinan Anda.';
    return '';
  }

  KAS.settings = {
    get: function (k, d) { try { var v = localStorage.getItem(P + k); return v === null ? d : v; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(P + k, v); return true; } catch (e) { KAS.toast('Gagal menyimpan pengaturan: ' + e.message, 'error'); return false; } },
    remove: function (k) { try { localStorage.removeItem(P + k); } catch (e) {} },
    getJSON: function (k, d) { try { var v = this.get(k, null); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    setJSON: function (k, v) { return this.set(k, JSON.stringify(v)); },
    getApiKey: function () { return this.get('apiKey', ''); },
    setApiKey: function (v) { return this.set('apiKey', v); },
    deleteApiKey: function () { this.remove('apiKey'); },
    getModelPrefs: function () {
      var saved = this.getJSON('modelPrefs', {}), out = {};
      MODULES.forEach(function (m) { out[m] = Object.assign({ mode: 'auto', model: '' }, saved[m] || {}); });
      return out;
    },
    setModelPref: function (m, pref) { var all = this.getModelPrefs(); all[m] = pref; this.setJSON('modelPrefs', all); },

    /* ---------- UI Pengaturan ---------- */
    initUI: function () {
      var self = this, input = KAS.$('#apiKeyInput'), tog = KAS.$('#btnToggleKey');
      input.value = this.getApiKey();
      tog.onclick = function () {
        var show = input.type === 'password';
        input.type = show ? 'text' : 'password'; tog.textContent = show ? 'Sembunyikan' : 'Tampilkan';
      };
      KAS.$('#btnSaveKey').onclick = function () {
        var v = input.value.trim(), err = validateKey(v);
        if (err) { KAS.toast(err, 'error'); return; }
        if (self.setApiKey(v)) { KAS.toast('API Key disimpan di browser.'); KAS.app.runConnectionTest(); }
      };
      KAS.$('#btnTestConn').onclick = function () { KAS.app.runConnectionTest(); };
      KAS.$('#btnDeleteKey').onclick = function () {
        if (!self.getApiKey() && !input.value) { KAS.toast('Tidak ada API Key untuk dihapus.', 'error'); return; }
        KAS.confirm('Hapus API Key dari browser ini?', 'Hapus').then(function (ok) {
          if (!ok) return;
          self.deleteApiKey(); input.value = ''; KAS.modelManager.clearCache();
          KAS.setStatus('warn', 'API Key belum diisi', 'API Key sudah dihapus.');
          self.renderModelRows(); document.dispatchEvent(new Event('kas:models'));
        });
      };
      KAS.$('#btnLoadModels').onclick = function () { KAS.app.runConnectionTest(); };
      this.renderModelRows();
    },

    renderModelRows: function () {
      var self = this, box = KAS.$('#modelRows'), prefs = this.getModelPrefs();
      box.innerHTML = '';
      var cache = KAS.modelManager.getCache();
      KAS.$('#modelsInfo').textContent = cache
        ? 'Daftar model dari API dimuat ' + KAS.formatDate(cache.at) + ' (' + cache.models.length + ' model).'
        : 'Daftar model dari API belum dimuat. Kemampuan model belum bisa diverifikasi.';
      MODULES.forEach(function (m) {
        var row = document.createElement('div'); row.className = 'model-row';
        var title = document.createElement('div'); title.className = 'model-title'; title.textContent = LABELS[m];
        var grid = document.createElement('div'); grid.className = 'model-grid';
        var selMode = document.createElement('select');
        [['auto', 'Otomatis'], ['manual', 'Manual']].forEach(function (o) {
          var op = document.createElement('option'); op.value = o[0]; op.textContent = o[1]; selMode.appendChild(op);
        });
        selMode.value = prefs[m].mode;
        var selModel = document.createElement('select');
        var list = KAS.modelManager.listForModule(m);
        if (!list.length) { var e = document.createElement('option'); e.value = ''; e.textContent = '(tidak ada model tersedia)'; selModel.appendChild(e); }
        list.forEach(function (it) {
          var op = document.createElement('option'); op.value = it.id;
          op.textContent = it.label + (it.free ? ' · gratis*' : (it.source === 'api' ? ' · dari API' : ''));
          selModel.appendChild(op);
        });
        if (prefs[m].model && list.some(function (x) { return x.id === prefs[m].model; })) selModel.value = prefs[m].model;
        selModel.disabled = selMode.value !== 'manual';
        var info = document.createElement('div'); info.className = 'model-info';
        function refresh() { KAS.modelManager.renderInfo(m, info); }
        function save() {
          self.setModelPref(m, { mode: selMode.value, model: selModel.value });
          selModel.disabled = selMode.value !== 'manual'; refresh(); KAS.app.renderModuleStatus(); document.dispatchEvent(new Event('kas:models'));
        }
        selMode.onchange = save; selModel.onchange = save;
        grid.appendChild(selMode); grid.appendChild(selModel);
        row.appendChild(title); row.appendChild(grid); row.appendChild(info); box.appendChild(row);
        refresh();
      });
      var note = document.createElement('p'); note.className = 'muted small';
      note.textContent = '* Label "gratis" berasal dari daftar konfigurasi (rangkuman pihak ketiga), bukan dari API. Cek kuota Anda di Google AI Studio.';
      box.appendChild(note);
    }
  };
})();
