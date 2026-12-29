window.KAS = window.KAS || {};
(function () {
  var MAX_FILE = 10 * 1024 * 1024, MAX_FILES = 5, HISTORY = 20, ATT_RECENT = 6;
  var IMG = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', heic: 'image/heic', heif: 'image/heif' };
  var DOC = { pdf: 'application/pdf', txt: 'text/plain', md: 'text/plain', csv: 'text/plain', json: 'text/plain', html: 'text/plain', xml: 'text/plain' };
  var st = { conv: null, busy: false, abort: null, pending: [], raf: 0 };
  function $(s) { return KAS.$(s); }
  function mk(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; }

  /* ---------- model ---------- */
  function fillModels() {
    var sel = $('#chatModelSel'), pref = KAS.settings.getModelPrefs().chat; sel.innerHTML = '';
    var a = mk('option', '', 'Otomatis'); a.value = 'auto'; sel.appendChild(a);
    KAS.modelManager.listForModule('chat').forEach(function (m) { var o = mk('option', '', m.label); o.value = m.id; sel.appendChild(o); });
    sel.value = pref.mode === 'manual' && pref.model ? pref.model : 'auto';
    if (sel.value !== (pref.mode === 'manual' && pref.model ? pref.model : 'auto')) sel.value = 'auto';
    var r = KAS.modelManager.resolve('chat');
    $('#chatModelInfo').textContent = r.id ? 'Model aktif: ' + r.id + (r.unverified ? ' (belum diverifikasi)' : '') : (r.reason || 'Tidak ada model.');
  }

  /* ---------- riwayat ---------- */
  function newConv() { st.conv = { id: KAS.uid(), title: 'Percakapan baru', messages: [], created: Date.now(), updated: Date.now() }; renderMsgs(); loadList(); }
  function saveConv() {
    st.conv.updated = Date.now();
    var copy = Object.assign({}, st.conv, { messages: st.conv.messages.filter(function (m) { return m.role !== 'error'; }).map(function (m) { return { role: m.role, text: m.text, att: m.att, at: m.at, stopped: m.stopped }; }) });
    return KAS.db.put('conversations', copy).catch(function (e) { KAS.toast('Gagal menyimpan percakapan: ' + e.message, 'error'); });
  }
  function loadList() {
    return KAS.db.getAll('conversations').then(function (rows) {
      rows.sort(function (a, b) { return b.updated - a.updated; });
      var box = $('#chatItems'); box.innerHTML = '';
      if (!rows.length) box.appendChild(mk('p', 'muted small', 'Belum ada riwayat.'));
      rows.forEach(function (c) {
        var row = mk('div', 'chat-item' + (st.conv && st.conv.id === c.id ? ' active' : ''));
        var b = mk('button', 'chat-open', c.title); b.type = 'button';
        var d = mk('button', 'chat-del', 'Hapus'); d.type = 'button';
        b.onclick = function () { if (st.busy) { KAS.toast('Tunggu proses selesai atau tekan Berhenti.', 'error'); return; } st.conv = c; renderMsgs(); loadList(); $('#chatList').classList.remove('open'); };
        d.onclick = function () {
          if (st.busy) { KAS.toast('Tunggu proses selesai atau tekan Berhenti.', 'error'); return; }
          KAS.confirm('Hapus percakapan "' + c.title + '"?', 'Hapus').then(function (ok) {
            if (!ok) return;
            KAS.db.getAll('media').then(function (all) {
              return Promise.all(all.filter(function (m) { return m.kind === 'chat' && m.convId === c.id; }).map(function (m) { return KAS.db.remove('media', m.id); }));
            }).then(function () { return KAS.db.remove('conversations', c.id); }).then(function () { if (st.conv && st.conv.id === c.id) newConv(); else loadList(); });
          });
        };
        row.appendChild(b); row.appendChild(d); box.appendChild(row);
      });
    }).catch(function (e) { $('#chatItems').textContent = 'Riwayat tidak dapat dibaca: ' + e.message; });
  }

  /* ---------- render ---------- */
  function msgEl(m) {
    var w = mk('div', 'msg ' + (m.role === 'user' ? 'user' : (m.role === 'error' ? 'err' : 'ai')));
    var bub = mk('div', 'bubble');
    if (m.role === 'user') {
      if (m.att && m.att.length) { var cs = mk('div', 'chips'); m.att.forEach(function (a) { cs.appendChild(mk('span', 'chip', a.name)); }); bub.appendChild(cs); }
      if (m.text) bub.appendChild(mk('div', 'ut', m.text));
    } else if (m.role === 'error') { bub.textContent = m.text; }
    else {
      var body = mk('div', 'md'); body.innerHTML = KAS.md.render(m.text || ''); bub.appendChild(body);
      if (!m.text && m.pending) { body.innerHTML = '<span class="typing"><i></i><i></i><i></i></span>'; }
      if (m.stopped) bub.appendChild(mk('div', 'muted small', '(dihentikan — hasil sebagian)'));
      if (m.text && !m.pending) { var cp = mk('button', 'btn small', 'Salin jawaban'); cp.type = 'button'; cp.onclick = function () { KAS.copyText(m.text); }; bub.appendChild(cp); }
    }
    w.appendChild(bub); return w;
  }
  function renderMsgs() {
    var box = $('#chatMsgs'); box.innerHTML = '';
    if (!st.conv.messages.length) box.appendChild(mk('p', 'muted center', 'Mulai percakapan dengan menulis pesan di bawah.'));
    st.conv.messages.forEach(function (m) { box.appendChild(msgEl(m)); });
    box.scrollTop = box.scrollHeight;
  }
  function nearBottom(box) { return box.scrollHeight - box.scrollTop - box.clientHeight < 120; }
  function renderLast() {
    if (st.raf) return;
    st.raf = requestAnimationFrame(function () {
      st.raf = 0; var box = $('#chatMsgs'), stick = nearBottom(box), last = box.lastElementChild;
      if (last) { var m = st.conv.messages[st.conv.messages.length - 1]; box.replaceChild(msgEl(m), last); }
      if (stick) box.scrollTop = box.scrollHeight;
    });
  }

  /* ---------- lampiran ---------- */
  function renderPending() {
    var box = $('#chatPending'); box.innerHTML = '';
    st.pending.forEach(function (f, i) {
      var c = mk('span', 'chip', f.name + ' (' + Math.round(f.size / 1024) + ' KB) ×'); c.title = 'Hapus lampiran';
      c.onclick = function () { st.pending.splice(i, 1); renderPending(); }; box.appendChild(c);
    });
  }
  function addFiles(files) {
    Array.prototype.forEach.call(files, function (f) {
      var ext = (f.name.split('.').pop() || '').toLowerCase(), mime = IMG[ext] || DOC[ext] || (IMG[(f.type || '').split('/')[1]] ? f.type : '');
      if (!mime) { KAS.toast('"' + f.name + '": format tidak didukung API (mis. DOCX/GIF). Gunakan gambar PNG/JPG/WEBP, PDF, atau teks.', 'error'); return; }
      if (f.size > MAX_FILE) { KAS.toast('"' + f.name + '" melebihi batas 10 MB.', 'error'); return; }
      if (st.pending.length >= MAX_FILES) { KAS.toast('Maksimal ' + MAX_FILES + ' lampiran per pesan.', 'error'); return; }
      st.pending.push({ name: f.name, size: f.size, mime: mime, blob: f });
    });
    renderPending();
  }

  /* ---------- kirim ---------- */
  function buildContents() {
    var msgs = st.conv.messages.filter(function (m) { return (m.role === 'user' || m.role === 'model') && (m.text || (m.att && m.att.length)); }).slice(-HISTORY);
    var recentFrom = Math.max(0, msgs.length - ATT_RECENT);
    return Promise.all(msgs.map(function (m, idx) {
      var parts = [], jobs = [];
      (m.att || []).forEach(function (a) {
        if (idx >= recentFrom) {
          jobs.push(KAS.db.get('media', a.mediaId).then(function (rec) {
            if (!rec) { parts.push({ text: '[lampiran tidak ditemukan: ' + a.name + ']' }); return; }
            return KAS.audio.blobToB64(rec.blob).then(function (b64) { parts.push({ inlineData: { mimeType: a.mime, data: b64 } }); });
          }));
        } else parts.push({ text: '[lampiran sebelumnya: ' + a.name + ']' });
      });
      return Promise.all(jobs).then(function () { if (m.text) parts.push({ text: m.text }); return { role: m.role === 'user' ? 'user' : 'model', parts: parts }; });
    }));
  }

  function setBusy(b) {
    st.busy = b; $('#chatSend').hidden = b; $('#chatStop').hidden = !b; $('#chatText').disabled = b; $('#chatAttach').disabled = b;
  }

  function send() {
    if (st.busy) return;
    var text = $('#chatText').value.trim();
    if (!text && !st.pending.length) return;
    var r = KAS.modelManager.resolve('chat');
    if (!r.id) { KAS.toast(r.reason || 'Tidak ada model Chat.', 'error'); return; }
    if (!KAS.settings.getApiKey()) { KAS.toast('API Key belum diisi. Isi di Pengaturan.', 'error'); return; }
    var files = st.pending.slice(), conv = st.conv, firstMsg = !conv.messages.length;
    setBusy(true);
    var saveAtt = Promise.all(files.map(function (f) {
      var rec = { id: KAS.uid(), kind: 'chat', convId: conv.id, name: f.name, mime: f.mime, blob: f.blob, created: Date.now() };
      return KAS.db.put('media', rec).then(function () { return { mediaId: rec.id, name: f.name, mime: f.mime, size: f.size }; });
    }));
    saveAtt.then(function (att) {
      conv.messages.push({ role: 'user', text: text, att: att, at: Date.now() });
      if (firstMsg) conv.title = (text || (att[0] && att[0].name) || 'Percakapan').slice(0, 50);
      var ai = { role: 'model', text: '', pending: true, at: Date.now() }; conv.messages.push(ai);
      $('#chatText').value = ''; autosize(); st.pending = []; renderPending(); renderMsgs(); setBusy(true);
      st.abort = new AbortController();
      return buildContents().then(function (contents) {
        return KAS.gemini.streamContents(r.id, { contents: contents }, { signal: st.abort.signal, onChunk: function (t, full) { ai.text = full; renderLast(); } });
      }).then(function (res) {
        ai.pending = false;
        if (!res.text) {
          conv.messages.pop();
          var why = res.blockReason ? 'Diblokir oleh filter keamanan model (' + res.blockReason + ').' : 'Model tidak mengembalikan teks' + (res.finishReason ? ' (alasan: ' + res.finishReason + ')' : '') + '.';
          conv.messages.push({ role: 'error', text: why });
        } else if (res.finishReason && res.finishReason !== 'STOP') {
          conv.messages.push({ role: 'error', text: 'Jawaban berhenti lebih awal. Alasan: ' + res.finishReason + '.' });
        }
      }).catch(function (e) {
        ai.pending = false;
        if (e && e.name === 'AbortError') { ai.stopped = true; if (!ai.text) conv.messages.pop(); return; }
        if (!ai.text) conv.messages.pop(); else ai.stopped = true;
        conv.messages.push({ role: 'error', text: (e && e.message) || String(e) });
        if (e && e.kind === 'quota') KAS.setStatus('warn', 'Kuota habis');
      });
    }).catch(function (e) {
      KAS.toast('Gagal menyiapkan pesan: ' + e.message, 'error');
    }).then(function () {
      setBusy(false); renderMsgs();
      if (conv.messages.some(function (m) { return m.role === 'user'; })) saveConv().then(loadList).then(function () { return KAS.db.recordActivity('chat', conv.title); });
    });
  }

  function autosize() { var t = $('#chatText'); t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 160) + 'px'; }

  KAS.chat = {
    init: function () {
      newConv(); fillModels();
      $('#chatNew').onclick = function () { if (st.busy) return; newConv(); $('#chatList').classList.remove('open'); };
      $('#chatToggleList').onclick = function () { $('#chatList').classList.toggle('open'); };
      $('#chatSend').onclick = send;
      $('#chatStop').onclick = function () { if (st.abort) st.abort.abort(); };
      $('#chatAttach').onclick = function () { $('#chatFile').click(); };
      $('#chatFile').onchange = function (e) { addFiles(e.target.files); e.target.value = ''; };
      $('#chatText').oninput = autosize;
      $('#chatText').onkeydown = function (e) { if (e.key === 'Enter' && !e.shiftKey && window.innerWidth > 768) { e.preventDefault(); send(); } };
      $('#chatModelSel').onchange = function () {
        var v = this.value; KAS.settings.setModelPref('chat', v === 'auto' ? { mode: 'auto', model: '' } : { mode: 'manual', model: v });
        fillModels(); KAS.settings.renderModelRows(); document.dispatchEvent(new Event('kas:models'));
      };
      $('#chatMsgs').addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('.copy-code');
        if (b) { var c = b.closest('.codeblock').querySelector('code'); KAS.copyText(c.textContent); }
      });
      document.addEventListener('kas:models', fillModels);
      loadList();
    }
  };
})();
