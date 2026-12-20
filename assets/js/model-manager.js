window.KAS = window.KAS || {};
(function () {
  var CK = 'modelCache';
  function strip(n) { return String(n || '').replace(/^models\//, ''); }
  function isSpecial(id) { return /embed|tts|image|imagen|live|audio|transcribe|veo|lyria|aqa|robotics|computer-use/i.test(id); }

  function fromApi(module, models) {
    return models.map(function (m) { return { id: strip(m.name), raw: m }; }).filter(function (x) {
      var methods = x.raw.supportedGenerationMethods || [];
      if (module === 'chat' || module === 'writer') return methods.indexOf('generateContent') >= 0 && !isSpecial(x.id);
      if (module === 'voice') return /tts/i.test(x.id);
      if (module === 'image') return /image|imagen/i.test(x.id);
      return false;
    }).map(function (x) { return { id: x.id, label: x.raw.displayName || x.id, free: false, source: 'api' }; });
  }

  KAS.modelManager = {
    getCache: function () { var c = KAS.settings.getJSON(CK, null); return c && c.models ? c : null; },
    saveCache: function (models) {
      var slim = models.map(function (m) {
        return { name: m.name, displayName: m.displayName, inputTokenLimit: m.inputTokenLimit,
                 outputTokenLimit: m.outputTokenLimit, supportedGenerationMethods: m.supportedGenerationMethods };
      });
      KAS.settings.setJSON(CK, { at: Date.now(), models: slim });
    },
    clearCache: function () { KAS.settings.remove(CK); },

    listForModule: function (module) {
      var out = [], seen = {}, cfg = (KAS.MODELS_CONFIG[module] || []);
      cfg.forEach(function (c) { if (!seen[c.id]) { seen[c.id] = 1; out.push({ id: c.id, label: c.label, free: !!c.free, source: 'config' }); } });
      var cache = this.getCache();
      if (cache) fromApi(module, cache.models).forEach(function (a) { if (!seen[a.id]) { seen[a.id] = 1; out.push(a); } });
      return out;
    },

    /* Mengembalikan {id, reason}. id null bila tidak ada model yang bisa dipakai. */
    resolve: function (module) {
      var pref = KAS.settings.getModelPrefs()[module], cache = this.getCache();
      if (pref.mode === 'manual' && pref.model) return { id: pref.model, manual: true };
      var cfg = KAS.MODELS_CONFIG[module] || [];
      if (!cfg.length) return { id: null, reason: module === 'image'
        ? 'Tidak ada model gambar gratis terverifikasi. Pilih manual hanya jika Anda sengaja memakai model berbayar.'
        : 'Tidak ada model pada daftar konfigurasi.' };
      if (cache) {
        var known = {}; cache.models.forEach(function (m) { known[strip(m.name)] = m; });
        for (var i = 0; i < cfg.length; i++) if (known[cfg[i].id]) return { id: cfg[i].id };
        return { id: null, reason: 'Tidak satu pun model di daftar konfigurasi ditemukan pada daftar API Anda. Perbarui models-config.js atau pilih manual.' };
      }
      return { id: cfg[0].id, unverified: true };
    },

    capabilities: function (id) {
      var c = this.getCache(); if (!c) return null;
      for (var i = 0; i < c.models.length; i++) if (strip(c.models[i].name) === id) return c.models[i];
      return null;
    },

    validate: function (module, id) {
      var c = this.getCache(); if (!c) return { ok: null, text: 'Belum diverifikasi (muat daftar model dari API).' };
      var m = this.capabilities(id);
      if (!m) return { ok: false, text: 'Model tidak ada di daftar API untuk kunci Anda.' };
      var methods = m.supportedGenerationMethods || [];
      if ((module === 'chat' || module === 'writer' || module === 'voice') && methods.indexOf('generateContent') < 0 && methods.indexOf('streamGenerateContent') < 0)
        return { ok: false, text: 'Model tidak mendukung generateContent.' };
      return { ok: true, text: 'Tersedia di daftar API.' };
    },

    renderInfo: function (module, el) {
      var r = this.resolve(module); el.innerHTML = '';
      function line(cls, txt) { var d = document.createElement('div'); if (cls) d.className = cls; d.textContent = txt; el.appendChild(d); }
      if (!r.id) { line('bad', r.reason); return; }
      line('', 'Model aktif: ' + r.id + (r.manual ? ' (manual)' : ' (otomatis)'));
      var v = this.validate(module, r.id);
      line(v.ok === true ? 'ok' : (v.ok === false ? 'bad' : ''), v.text);
      var cap = this.capabilities(r.id);
      if (cap) {
        var bits = [];
        if (cap.supportedGenerationMethods) bits.push('metode: ' + cap.supportedGenerationMethods.join(', '));
        if (cap.inputTokenLimit) bits.push('input maks ' + cap.inputTokenLimit + ' token');
        if (cap.outputTokenLimit) bits.push('output maks ' + cap.outputTokenLimit + ' token');
        if (bits.length) line('', bits.join(' · '));
      }
      if (r.manual) {
        var inCfgFree = (KAS.MODELS_CONFIG[module] || []).some(function (c) { return c.id === r.id && c.free; });
        if (!inCfgFree) line('bad', 'Model ini tidak ada di daftar gratis. Permintaan bisa ditolak atau berbiaya bila billing aktif.');
      }
    }
  };
})();
