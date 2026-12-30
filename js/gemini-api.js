window.KAS = window.KAS || {};
(function () {
  var BASE = 'https://generativelanguage.googleapis.com/v1beta';

  function GeminiError(kind, message, status) {
    this.name = 'GeminiError'; this.kind = kind; this.message = message; this.status = status || 0;
  }
  GeminiError.prototype = Object.create(Error.prototype);

  function toError(res) {
    return res.text().then(function (txt) {
      var msg = '';
      try { var body = JSON.parse(txt); msg = body && body.error && body.error.message || ''; } catch (e) { msg = txt.slice(0, 200); }
      var s = res.status, kind = 'api', text;
      if (s === 429) { kind = 'quota'; text = 'Kuota habis atau terlalu banyak permintaan. Permintaan dihentikan; coba lagi nanti (kuota harian direset tengah malam waktu Pasifik).'; }
      else if (s === 404) { kind = 'model'; text = 'Model tidak tersedia untuk akun/kunci ini.'; }
      else if (s === 400 && /api key/i.test(msg)) { kind = 'invalid_key'; text = 'API Key tidak valid.'; }
      else if (s === 401 || s === 403) { kind = 'forbidden'; text = 'Akses ditolak: API Key salah, dibatasi, model tidak diizinkan pada akun ini, atau layanan tidak tersedia di wilayah Anda.'; }
      else if (s === 400) { text = 'Permintaan ditolak API (400): parameter atau isi permintaan tidak valid untuk model ini.'; }
      else { text = 'Kesalahan API (' + s + ').'; }
      return new GeminiError(kind, text + (msg ? ' Detail: ' + msg : ''), s);
    });
  }

  function call(path, opts) {
    opts = opts || {};
    var key = KAS.settings.getApiKey();
    if (!key) return Promise.reject(new GeminiError('nokey', 'API Key belum diisi. Isi di Pengaturan.'));
    var headers = { 'x-goog-api-key': key };
    if (opts.body) headers['Content-Type'] = 'application/json';
    return fetch(BASE + path, {
      method: opts.method || 'GET', headers: headers, signal: opts.signal,
      body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (res) {
      if (!res.ok) return toError(res).then(function (e) { throw e; });
      return res;
    }, function (e) {
      if (e && e.name === 'AbortError') throw e;
      throw new GeminiError('network', 'Gangguan jaringan atau permintaan diblokir browser (CORS). ' + (e && e.message || ''));
    });
  }

  function listModelsPage(token, acc, page) {
    var q = '/models?pageSize=200' + (token ? '&pageToken=' + encodeURIComponent(token) : '');
    return call(q).then(function (r) { return r.json(); }).then(function (d) {
      acc = acc.concat(d.models || []);
      if (d.nextPageToken && page < 5) return listModelsPage(d.nextPageToken, acc, page + 1);
      return acc;
    });
  }

  function partsOf(o) { return o && o.candidates && o.candidates[0] && o.candidates[0].content && o.candidates[0].content.parts || []; }
  function textOf(o) { return partsOf(o).filter(function (p) { return !p.thought; }).map(function (p) { return p.text || ''; }).join(''); }
  function finishOf(o) { return o && o.candidates && o.candidates[0] && o.candidates[0].finishReason || ''; }
  function blockOf(o) { return o && o.promptFeedback && o.promptFeedback.blockReason || ''; }
  function inline(p) { return p.inlineData || p.inline_data || null; }

  var STYLE = {
    realistis: 'Gaya visual: fotografi realistis, pencahayaan alami, detail tajam.',
    ilustrasi: 'Gaya visual: ilustrasi digital yang bersih dan berwarna.',
    anime: 'Gaya visual: anime / manga berkualitas tinggi.',
    '3d': 'Gaya visual: render 3D, bahan dan pencahayaan realistis.',
    sinematik: 'Gaya visual: sinematik, pencahayaan dramatis, komposisi film.'
  };
  var TTS_STYLE = {
    netral: '', ramah: 'warm and friendly tone', santai: 'relaxed, casual tone', profesional: 'clear, professional narrator tone',
    semangat: 'energetic and enthusiastic tone', tenang: 'calm and soothing tone'
  };
  var TTS_SPEED = { lambat: 'slowly', normal: '', cepat: 'quickly' };

  KAS.gemini = {
    BASE: BASE, GeminiError: GeminiError, STYLE: STYLE,

    /* Daftar model tidak memakai kuota generasi. */
    testConnection: function () {
      return listModelsPage('', [], 0).then(function (models) { KAS.modelManager.saveCache(models); return models; });
    },

    generate: function (model, body, signal) {
      return call('/models/' + encodeURIComponent(model) + ':generateContent', { method: 'POST', body: body, signal: signal })
        .then(function (r) { return r.json(); });
    },

    /* Streaming SSE. body = {contents:[...]}. Mengembalikan {text, chunks, finishReason, blockReason}. */
    streamContents: function (model, body, opts) {
      opts = opts || {};
      return call('/models/' + encodeURIComponent(model) + ':streamGenerateContent?alt=sse', { method: 'POST', body: body, signal: opts.signal })
        .then(function (res) {
          if (!res.body || !res.body.getReader) throw new GeminiError('api', 'Browser tidak mendukung pembacaan stream.');
          var reader = res.body.getReader(), dec = new TextDecoder(), buf = '', full = '', chunks = 0, fin = '', blk = '';
          function line(l) {
            l = l.trim();
            if (l.indexOf('data:') !== 0) return;
            var j = l.slice(5).trim(); if (!j || j === '[DONE]') return;
            try {
              var o = JSON.parse(j), t = textOf(o);
              fin = finishOf(o) || fin; blk = blockOf(o) || blk;
              if (t) { full += t; chunks++; if (opts.onChunk) opts.onChunk(t, full); }
            } catch (e) {}
          }
          function pump() {
            return reader.read().then(function (r) {
              if (r.done) { if (buf) line(buf); return { text: full, chunks: chunks, finishReason: fin, blockReason: blk }; }
              buf += dec.decode(r.value, { stream: true });
              var idx;
              while ((idx = buf.indexOf('\n')) >= 0) { line(buf.slice(0, idx)); buf = buf.slice(idx + 1); }
              return pump();
            });
          }
          return pump();
        });
    },
    streamText: function (model, prompt, opts) {
      return this.streamContents(model, { contents: [{ role: 'user', parts: [{ text: prompt }] }] }, opts);
    },

    /* Gambar: model Gemini (generateContent) atau Imagen (predict). Mengembalikan {blob, mime, text}. */
    generateImage: function (model, o, signal) {
      var prompt = (STYLE[o.style] ? STYLE[o.style] + '\n' : '') + o.prompt;
      if (/imagen/i.test(model)) {
        return call('/models/' + encodeURIComponent(model) + ':predict', { method: 'POST', signal: signal,
          body: { instances: [{ prompt: prompt }], parameters: { sampleCount: 1, aspectRatio: o.ratio } } })
          .then(function (r) { return r.json(); }).then(function (d) {
            var p = d.predictions && d.predictions[0];
            if (!p || !p.bytesBase64Encoded) throw new GeminiError('api', 'Model tidak mengembalikan gambar (mungkin diblokir filter keamanan).');
            var mime = p.mimeType || 'image/png';
            return { blob: new Blob([KAS.audio.b64ToU8(p.bytesBase64Encoded)], { type: mime }), mime: mime, text: '' };
          });
      }
      var body = {
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio: o.ratio } }
      };
      return this.generate(model, body, signal).then(function (d) {
        var parts = partsOf(d), img = null, txt = '';
        parts.forEach(function (p) { var i = inline(p); if (i && i.data && /^image\//.test(i.mimeType || i.mime_type || '')) img = i; if (p.text) txt += p.text; });
        if (!img) throw new GeminiError('api', 'Model tidak mengembalikan gambar.' + (blockOf(d) ? ' Diblokir: ' + blockOf(d) + '.' : '') + (finishOf(d) && finishOf(d) !== 'STOP' ? ' Alasan berhenti: ' + finishOf(d) + '.' : '') + (txt ? ' Balasan model: ' + txt.slice(0, 300) : ''));
        var mime = img.mimeType || img.mime_type;
        return { blob: new Blob([KAS.audio.b64ToU8(img.data)], { type: mime }), mime: mime, text: txt };
      });
    },

    /* TTS: mengembalikan {blob (WAV), rate}. Gaya/kecepatan dikendalikan lewat instruksi teks. */
    generateSpeech: function (model, o, signal) {
      var instr = [];
      if (TTS_STYLE[o.style]) instr.push(TTS_STYLE[o.style]);
      if (TTS_SPEED[o.speed]) instr.push(TTS_SPEED[o.speed]);
      var text = instr.length ? 'Say in a ' + (TTS_STYLE[o.style] || 'natural tone') + (TTS_SPEED[o.speed] ? ', speaking ' + TTS_SPEED[o.speed] : '') + ': ' + o.text : o.text;
      var body = {
        contents: [{ parts: [{ text: text }] }],
        generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: o.voice } } } }
      };
      return this.generate(model, body, signal).then(function (d) {
        var a = null; partsOf(d).forEach(function (p) { var i = inline(p); if (i && i.data) a = i; });
        if (!a) throw new GeminiError('api', 'Model tidak mengembalikan audio.' + (blockOf(d) ? ' Diblokir: ' + blockOf(d) + '.' : '') + (finishOf(d) && finishOf(d) !== 'STOP' ? ' Alasan berhenti: ' + finishOf(d) + '.' : ''));
        var mime = a.mimeType || a.mime_type || '', rm = mime.match(/rate=(\d+)/), rate = rm ? +rm[1] : 24000;
        var raw = KAS.audio.b64ToU8(a.data);
        if (/wav/i.test(mime)) return { blob: new Blob([raw], { type: 'audio/wav' }), rate: rate };
        if (!/L16|pcm|audio\/l/i.test(mime) && mime) throw new GeminiError('api', 'Format audio dari model tidak dikenali: ' + mime);
        return { blob: KAS.audio.pcmToWav(raw, rate), rate: rate };
      });
    }
  };
})();
