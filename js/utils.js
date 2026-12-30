window.KAS = window.KAS || {};
(function () {
  KAS.$ = function (s, r) { return (r || document).querySelector(s); };
  KAS.$$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  KAS.escapeHtml = function (s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  KAS.toast = function (msg, type) {
    var box = KAS.$('#toasts'); if (!box) return;
    var t = document.createElement('div');
    t.className = 'toast' + (type === 'error' ? ' error' : '');
    t.textContent = msg; box.appendChild(t);
    setTimeout(function () { t.remove(); }, type === 'error' ? 6000 : 3000);
  };
  KAS.confirm = function (message, okLabel) {
    return new Promise(function (resolve) {
      var bg = document.createElement('div'); bg.className = 'modal-bg';
      var m = document.createElement('div'); m.className = 'modal';
      var p = document.createElement('p'); p.textContent = message;
      var row = document.createElement('div'); row.className = 'row';
      var no = document.createElement('button'); no.className = 'btn'; no.textContent = 'Batal';
      var yes = document.createElement('button'); yes.className = 'btn danger'; yes.textContent = okLabel || 'Ya, lanjutkan';
      function done(v) { bg.remove(); resolve(v); }
      no.onclick = function () { done(false); }; yes.onclick = function () { done(true); };
      bg.onclick = function (e) { if (e.target === bg) done(false); };
      row.appendChild(no); row.appendChild(yes); m.appendChild(p); m.appendChild(row); bg.appendChild(m);
      document.body.appendChild(bg);
    });
  };
  KAS.formatDate = function (ts) {
    try { return new Date(ts).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
    catch (e) { return String(ts); }
  };
  KAS.uid = function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); };
  /* Pengelolaan URL Blob agar tidak bocor memori */
  var urls = [];
  KAS.blob = {
    create: function (blob) { var u = URL.createObjectURL(blob); urls.push(u); return u; },
    revoke: function (u) { URL.revokeObjectURL(u); urls = urls.filter(function (x) { return x !== u; }); },
    revokeAll: function () { urls.forEach(function (u) { URL.revokeObjectURL(u); }); urls = []; }
  };
})();

/* ---------- Utilitas tambahan (tahap 3-7) ---------- */
(function () {
  KAS.prompt = function (message, def) {
    return new Promise(function (resolve) {
      var bg = document.createElement('div'); bg.className = 'modal-bg';
      var m = document.createElement('div'); m.className = 'modal';
      var p = document.createElement('p'); p.textContent = message;
      var inp = document.createElement('input'); inp.type = 'text'; inp.value = def || ''; inp.maxLength = 120; inp.style.marginBottom = '14px';
      var row = document.createElement('div'); row.className = 'row';
      var no = document.createElement('button'); no.className = 'btn'; no.textContent = 'Batal';
      var yes = document.createElement('button'); yes.className = 'btn primary'; yes.textContent = 'Simpan';
      function done(v) { bg.remove(); resolve(v); }
      no.onclick = function () { done(null); };
      yes.onclick = function () { var v = inp.value.trim(); if (!v) { inp.focus(); return; } done(v); };
      inp.onkeydown = function (e) { if (e.key === 'Enter') yes.onclick(); };
      bg.onclick = function (e) { if (e.target === bg) done(null); };
      row.appendChild(no); row.appendChild(yes); m.appendChild(p); m.appendChild(inp); m.appendChild(row); bg.appendChild(m);
      document.body.appendChild(bg); setTimeout(function () { inp.focus(); inp.select(); }, 30);
    });
  };
  KAS.copyText = function (text) {
    function fallback() {
      var ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) {}
      ta.remove(); KAS.toast(ok ? 'Tersalin.' : 'Gagal menyalin. Salin manual.', ok ? '' : 'error');
    }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(function () { KAS.toast('Tersalin.'); }, fallback);
    else fallback();
  };
  KAS.download = function (blob, name) {
    var u = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
  };
  KAS.safeName = function (s, ext) {
    var n = String(s || 'dokumen').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').trim().replace(/\s+/g, '-').slice(0, 60) || 'dokumen';
    return n + (ext ? '.' + ext : '');
  };
  KAS.audio = {
    b64ToU8: function (b64) { var bin = atob(b64), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; },
    blobToB64: function (blob) {
      return new Promise(function (res, rej) {
        var r = new FileReader();
        r.onload = function () { res(String(r.result).split(',')[1] || ''); };
        r.onerror = function () { rej(new Error('Gagal membaca berkas.')); };
        r.readAsDataURL(blob);
      });
    },
    /* PCM 16-bit little-endian mono -> WAV */
    pcmToWav: function (pcm, rate) {
      var h = new DataView(new ArrayBuffer(44)), n = pcm.length;
      function s(o, t) { for (var i = 0; i < t.length; i++) h.setUint8(o + i, t.charCodeAt(i)); }
      s(0, 'RIFF'); h.setUint32(4, 36 + n, true); s(8, 'WAVE'); s(12, 'fmt '); h.setUint32(16, 16, true);
      h.setUint16(20, 1, true); h.setUint16(22, 1, true); h.setUint32(24, rate, true); h.setUint32(28, rate * 2, true);
      h.setUint16(32, 2, true); h.setUint16(34, 16, true); s(36, 'data'); h.setUint32(40, n, true);
      return new Blob([h.buffer, pcm], { type: 'audio/wav' });
    }
  };
})();
