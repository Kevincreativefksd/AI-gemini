/* Naskah Reels: pembuat naskah video pendek (Reels / TikTok / Shorts). */
window.KAS = window.KAS || {};
(function () {
  function $(s) { return KAS.$(s); }
  function mk(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; }
  function btn(label, cls, fn) { var b = mk('button', 'btn' + (cls ? ' ' + cls : ''), label); b.type = 'button'; b.onclick = fn; return b; }

  var WPS_MAX = 3; /* batas wajar kata per detik untuk narasi Bahasa Indonesia */
  var FIELDS = ['rTopic', 'rDetail', 'rAudience', 'rPlatform', 'rDuration', 'rGoal', 'rFormat', 'rHook', 'rTone', 'rCta'];
  var OPTIONS = {
    rPlatform: ['Instagram Reels', 'TikTok', 'YouTube Shorts', 'Facebook Reels'],
    rDuration: ['15', '30', '45', '60', '90'],
    rGoal: ['Menjual produk/jasa', 'Edukasi', 'Menghibur', 'Membangun personal branding', 'Memancing interaksi'],
    rFormat: ['Bicara ke kamera', 'Voice over + B-roll', 'Tutorial langkah demi langkah', 'POV', 'Sebelum dan sesudah', 'Storytelling', 'Teks di layar tanpa suara'],
    rHook: ['Pilihkan yang paling cocok', 'Pertanyaan yang mengena', 'Kesalahan yang sering terjadi', 'Pernyataan berani', 'Cerita pribadi', 'Janji hasil yang spesifik', 'Rasa penasaran'],
    rTone: ['Santai dan akrab', 'Profesional', 'Enerjik', 'Lucu', 'Inspiratif', 'Tegas dan lugas']
  };

  var st = { cur: null, timer: 0, dirty: false, abort: null, busy: false, deleted: {} };

  /* ---------- skema keluaran ---------- */
  var S = { type: 'STRING' };
  var SCENE = {
    type: 'OBJECT',
    properties: { durasi: { type: 'INTEGER' }, shot: S, visual: S, narasi: S, teks_layar: S, audio: S },
    required: ['durasi', 'shot', 'visual', 'narasi', 'teks_layar', 'audio']
  };
  var SCRIPT = {
    type: 'OBJECT',
    properties: {
      judul: S, hooks: { type: 'ARRAY', items: S }, cover: S, scenes: { type: 'ARRAY', items: SCENE },
      caption: S, hashtags: { type: 'ARRAY', items: S }, musik: S, tips: { type: 'ARRAY', items: S }
    },
    required: ['judul', 'hooks', 'cover', 'scenes', 'caption', 'hashtags', 'musik', 'tips']
  };
  var ROLE = 'Kamu adalah penulis naskah video pendek profesional berbahasa Indonesia. Hindari bahasa yang terdengar seperti AI gunakan bahasa manusia sehari-hari (human language) ' +
    'Jangan mengarang statistik, testimoni, harga, diskon, atau klaim hasil yang tidak diberikan pengguna. ' +
    'Jika informasi kurang, tulis penanda dalam kurung siku, misalnya [harga]. ' +
    'Jangan mengklaim tahu tren atau lagu yang sedang viral. Tulis teks biasa tanpa format Markdown.';

  function brief(i) {
    return 'Topik/produk: ' + i.rTopic + '\nFakta dan detail: ' + (i.rDetail || '-') + '\nTarget penonton: ' + (i.rAudience || 'umum') +
      '\nPlatform: ' + i.rPlatform + '\nDurasi total: ' + i.rDuration + ' detik\nTujuan: ' + i.rGoal + '\nFormat: ' + i.rFormat +
      '\nJenis hook: ' + i.rHook + '\nGaya bahasa: ' + i.rTone + '\nAjakan bertindak: ' + (i.rCta || 'sesuaikan dengan tujuan');
  }

  function ask(prompt, schema) {
    var r = KAS.modelManager.resolve('writer');
    if (!r.id) return Promise.reject(new Error(r.reason || 'Tidak ada model Writer.'));
    if (!KAS.settings.getApiKey()) return Promise.reject(new Error('API Key belum diisi. Isi di Pengaturan.'));
    st.abort = new AbortController();
    return KAS.gemini.generate(r.id, {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json', responseSchema: schema }
    }, st.abort.signal).then(function (d) {
      var c = d && d.candidates && d.candidates[0];
      var text = (c && c.content && c.content.parts || []).filter(function (p) { return !p.thought; }).map(function (p) { return p.text || ''; }).join('').trim();
      if (!text) throw new Error('Model tidak mengembalikan naskah' + (d.promptFeedback && d.promptFeedback.blockReason ? ' (diblokir: ' + d.promptFeedback.blockReason + ')' : '') + '.');
      try { return JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, '')); }
      catch (e) { throw new Error(c.finishReason === 'MAX_TOKENS' ? 'Jawaban model terpotong. Coba durasi lebih pendek.' : 'Format jawaban model tidak terbaca. Coba buat ulang.'); }
    });
  }

  function str(v) { return typeof v === 'string' ? v.trim() : ''; }
  function scene(s) {
    s = s || {};
    return { durasi: Math.max(1, Math.round(+s.durasi) || 3), shot: str(s.shot), visual: str(s.visual), narasi: str(s.narasi), teks_layar: str(s.teks_layar), audio: str(s.audio) };
  }
  /* Menyamakan jumlah durasi adegan dengan durasi target (minimal 1 detik per adegan) */
  function fitDurations(scenes, target) {
    var sum = scenes.reduce(function (a, s) { return a + s.durasi; }, 0), acc = 0, prev = 0;
    scenes.forEach(function (s, i) {
      acc += s.durasi;
      var end = Math.max(prev + 1, Math.round(acc * target / sum));
      end = Math.min(end, target - (scenes.length - 1 - i));
      s.durasi = end - prev; prev = end;
    });
  }
  function normalize(d, target) {
    var scenes = (Array.isArray(d.scenes) ? d.scenes : []).slice(0, Math.min(20, target)).map(scene);
    if (!scenes.length) throw new Error('Model tidak menghasilkan adegan. Coba buat ulang.');
    fitDurations(scenes, target);
    var list = function (a) { return (Array.isArray(a) ? a : []).map(str).filter(Boolean); };
    return {
      judul: str(d.judul) || 'Naskah tanpa judul', hooks: list(d.hooks).slice(0, 5), cover: str(d.cover), scenes: scenes,
      caption: str(d.caption), hashtags: list(d.hashtags).map(function (h) { return '#' + h.replace(/^#+/, '').replace(/\s+/g, ''); }),
      musik: str(d.musik), tips: list(d.tips)
    };
  }

  /* ---------- penyimpanan ---------- */
  function setSave(t) { $('#rSaveState').textContent = t; }
  function persist(item) {
    if (st.deleted[item.id]) return Promise.resolve();
    item.updated = Date.now();
    return KAS.db.put('scripts', item).then(function () { if (st.cur === item) setSave('Tersimpan'); })
      .catch(function (e) { if (st.cur === item) st.dirty = true; setSave('GAGAL menyimpan'); KAS.toast('Naskah gagal disimpan: ' + e.message, 'error'); });
  }
  function flush() {
    clearTimeout(st.timer);
    if (!st.cur || !st.dirty) return Promise.resolve();
    st.dirty = false; return persist(st.cur);
  }
  function changed() { st.dirty = true; setSave('Belum tersimpan…'); clearTimeout(st.timer); st.timer = setTimeout(flush, 900); }
  function refreshList() {
    return KAS.db.getAll('scripts').then(function (all) {
      all.sort(function (a, b) { return b.updated - a.updated; });
      var sel = $('#rHistory'); sel.innerHTML = '';
      var first = mk('option', '', all.length ? 'Buka naskah tersimpan…' : 'Belum ada naskah tersimpan'); first.value = ''; sel.appendChild(first);
      all.forEach(function (x) { var o = mk('option', '', x.data.judul + ' (' + x.input.rDuration + ' dtk)'); o.value = x.id; sel.appendChild(o); });
      sel.value = st.cur ? st.cur.id : '';
      return all;
    });
  }
  function readInput() { var o = {}; FIELDS.forEach(function (f) { o[f] = $('#' + f).value.trim(); }); return o; }
  function fillInput(i) { FIELDS.forEach(function (f) { if (i[f] !== undefined) $('#' + f).value = i[f]; }); }
  function open(item) {
    st.cur = item; st.dirty = false;
    if (item) { fillInput(item.input); KAS.settings.set('reels.current', item.id); }
    else KAS.settings.remove('reels.current');
    $('#rHistory').value = item ? item.id : ''; setSave(''); render();
  }

  /* ---------- teks turunan ---------- */
  function timeline(scenes) { var t = 0; return scenes.map(function (s) { var r = { from: t, to: t + s.durasi }; t = r.to; return r; }); }
  function words(t) { t = String(t).trim(); return t ? t.split(/\s+/).length : 0; }
  function narration(d) { return d.scenes.map(function (s) { return s.narasi; }).filter(Boolean).join('\n\n'); }
  function captionText(d) { return d.caption + (d.hashtags.length ? '\n\n' + d.hashtags.join(' ') : ''); }
  function toHtml(item) {
    var d = item.data, e = KAS.md.esc, tl = timeline(d.scenes);
    function p(label, v) { return v ? '<p><strong>' + label + ':</strong> ' + e(v).replace(/\n/g, '<br>') + '</p>' : ''; }
    var h = '<h1>' + e(d.judul) + '</h1>' + p('Platform', item.input.rPlatform + ', ' + tl[tl.length - 1].to + ' detik') + p('Format', item.input.rFormat) + p('Teks cover', d.cover);
    if (d.hooks.length) h += '<h2>Alternatif hook</h2><ul>' + d.hooks.map(function (x) { return '<li>' + e(x) + '</li>'; }).join('') + '</ul>';
    h += '<h2>Storyboard</h2>';
    d.scenes.forEach(function (s, i) {
      h += '<h3>Adegan ' + (i + 1) + ' (detik ' + tl[i].from + '-' + tl[i].to + ')</h3>' + p('Shot', s.shot) + p('Visual', s.visual) + p('Narasi', s.narasi) + p('Teks di layar', s.teks_layar) + p('Audio/efek', s.audio);
    });
    h += '<h2>Publikasi</h2>' + p('Caption', d.caption) + p('Hashtag', d.hashtags.join(' ')) + p('Saran musik', d.musik);
    if (d.tips.length) h += '<h2>Tips produksi</h2><ul>' + d.tips.map(function (x) { return '<li>' + e(x) + '</li>'; }).join('') + '</ul>';
    return h;
  }
  function srtTime(sec) {
    var ms = Math.round(sec * 1000), p = function (n, l) { return ('00' + n).slice(-(l || 2)); };
    return p(Math.floor(ms / 3600000)) + ':' + p(Math.floor(ms / 60000) % 60) + ':' + p(Math.floor(ms / 1000) % 60) + ',' + p(ms % 1000, 3);
  }
  /* Subtitle: narasi tiap adegan dipecah maks 7 kata, waktunya dibagi sebanding jumlah kata */
  function toSrt(d) {
    var out = [], n = 0, tl = timeline(d.scenes);
    d.scenes.forEach(function (s, i) {
      var w = s.narasi.trim().split(/\s+/).filter(Boolean); if (!w.length) return;
      for (var k = 0; k < w.length; k += 7) {
        var part = w.slice(k, k + 7);
        var a = tl[i].from + s.durasi * k / w.length, b = tl[i].from + s.durasi * (k + part.length) / w.length;
        out.push(++n + '\n' + srtTime(a) + ' --> ' + srtTime(b) + '\n' + part.join(' ') + '\n');
      }
    });
    return out.join('\n');
  }

  /* ---------- tampilan hasil ---------- */
  function field(label, value, onInput, rows) {
    var w = mk('label', 'r-field'); w.appendChild(mk('span', 'lbl', label));
    var t = mk('textarea'); t.rows = rows || 2; t.value = value;
    t.oninput = function () { onInput(t.value); changed(); };
    w.appendChild(t); return w;
  }

  function render() {
    var box = $('#rResult'); box.innerHTML = '';
    var item = st.cur; $('#rResultWrap').hidden = !item; if (!item) return;
    var d = item.data, tl = timeline(d.scenes), total = tl[tl.length - 1].to;

    var head = mk('div', 'card');
    head.appendChild(field('Judul', d.judul, function (v) { d.judul = v; }, 1));
    var strip = mk('div', 'r-strip'); strip.setAttribute('aria-label', 'Linimasa adegan');
    var meta = mk('p', 'muted small'), counters = [];
    function updateMeta() {
      var n = words(narration(d));
      meta.textContent = d.scenes.length + ' adegan, ' + total + ' detik, ' + n + ' kata narasi. Lebar balok mengikuti durasi; merah berarti narasi terlalu padat.';
      counters.forEach(function (f) { f(); });
    }
    head.appendChild(strip); head.appendChild(meta);
    if (d.hooks.length) {
      head.appendChild(mk('h3', '', 'Pilih hook pembuka'));
      var hl = mk('div', 'r-hooks');
      d.hooks.forEach(function (h) {
        var b = mk('button', 'r-hook' + (d.scenes[0].narasi === h ? ' on' : ''), h); b.type = 'button';
        b.setAttribute('aria-pressed', d.scenes[0].narasi === h ? 'true' : 'false');
        b.onclick = function () { d.scenes[0].narasi = h; changed(); render(); };
        hl.appendChild(b);
      });
      head.appendChild(hl);
    }
    box.appendChild(head);

    d.scenes.forEach(function (s, i) {
      var card = mk('article', 'card r-scene');
      var seg = mk('button', 'r-seg', String(i + 1)); seg.type = 'button'; seg.style.flexGrow = s.durasi;
      seg.title = 'Adegan ' + (i + 1) + ': detik ' + tl[i].from + '-' + tl[i].to;
      seg.onclick = function () { card.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
      strip.appendChild(seg);

      var phone = mk('div', 'r-phone');
      phone.appendChild(mk('span', 'r-time', tl[i].from + '–' + tl[i].to + ' dtk'));
      var overlay = mk('strong', 'r-overlay', s.teks_layar); phone.appendChild(overlay);
      phone.appendChild(mk('span', 'r-shot', s.shot));
      card.appendChild(phone);

      var body = mk('div', 'r-body');
      var title = mk('div', 'r-title'); title.appendChild(mk('h3', '', 'Adegan ' + (i + 1) + (i === 0 ? ' (hook)' : '')));
      var redo = btn('Tulis ulang adegan', 'small', function () { rewrite(item, i); }); redo.classList.add('r-redo'); redo.disabled = st.busy;
      title.appendChild(redo); body.appendChild(title);
      var pace = mk('p', 'small');
      function count() {
        var n = words(s.narasi), bad = n > s.durasi * WPS_MAX;
        pace.className = 'small ' + (bad ? 'err' : 'muted');
        pace.textContent = n + ' kata dalam ' + s.durasi + ' detik' + (bad ? ': terlalu padat, pangkas jadi sekitar ' + s.durasi * WPS_MAX + ' kata.' : '.');
        seg.classList.toggle('dense', bad);
      }
      counters.push(count);
      body.appendChild(field('Narasi', s.narasi, function (v) { s.narasi = v; updateMeta(); }, 3));
      body.appendChild(pace);
      body.appendChild(field('Visual', s.visual, function (v) { s.visual = v; }));
      body.appendChild(field('Teks di layar', s.teks_layar, function (v) { s.teks_layar = v; overlay.textContent = v; }, 1));
      body.appendChild(field('Audio dan efek', s.audio, function (v) { s.audio = v; }, 1));
      card.appendChild(body); box.appendChild(card);
    });
    updateMeta();

    var pub = mk('div', 'card'); pub.appendChild(mk('h2', '', 'Publikasi'));
    pub.appendChild(field('Teks cover', d.cover, function (v) { d.cover = v; }, 1));
    pub.appendChild(field('Caption', d.caption, function (v) { d.caption = v; }, 4));
    pub.appendChild(field('Hashtag', d.hashtags.join(' '), function (v) { d.hashtags = v.split(/\s+/).filter(Boolean); }));
    pub.appendChild(field('Saran musik', d.musik, function (v) { d.musik = v; }));
    if (d.tips.length) {
      pub.appendChild(mk('h3', '', 'Tips produksi'));
      var ul = mk('ul'); d.tips.forEach(function (t) { ul.appendChild(mk('li', '', t)); }); pub.appendChild(ul);
    }
    box.appendChild(pub);
  }

  /* ---------- aksi AI ---------- */
  function setBusy(b, msg) {
    st.busy = b; $('#rGo').disabled = b; $('#rStop').hidden = !b;
    KAS.$$('.r-redo').forEach(function (x) { x.disabled = b; });
    var s = $('#rStatus'); s.className = 'muted small'; s.textContent = msg || '';
  }
  function fail(e) {
    var s = $('#rStatus');
    if (e && e.name === 'AbortError') { s.textContent = 'Dihentikan.'; return; }
    s.className = 'small err'; s.textContent = (e && e.message) || String(e);
    KAS.toast(s.textContent, 'error');
    if (e && e.kind === 'quota') KAS.setStatus('warn', 'Kuota habis');
  }
  function generate() {
    if (st.busy) return;
    var input = readInput();
    if (!input.rTopic) { KAS.toast('Isi topik atau produk terlebih dahulu.', 'error'); $('#rTopic').focus(); return; }
    var target = +input.rDuration;
    var prompt = ROLE + '\n\nBuat naskah video vertikal 9:16 berdasarkan brief berikut.\n' + brief(input) +
      '\n\nAturan:\n- Adegan pertama adalah hook maksimal 3 detik yang langsung menghentikan guliran.\n- Jumlah durasi semua adegan tepat ' + target + ' detik.' +
      '\n- Narasi paling banyak 2,5 kata per detik durasi adegan.\n- visual: arahan yang bisa direkam dengan ponsel. shot: jenis pengambilan gambar. audio: musik atau efek suara.' +
      '\n- teks_layar maksimal 7 kata.\n- Adegan terakhir berisi ajakan bertindak.\n- hooks: 3 alternatif kalimat pembuka; yang pertama sama persis dengan narasi adegan 1.' +
      '\n- cover: maksimal 6 kata. hashtags: 5 sampai 8. tips: 3 tips produksi singkat.';
    setBusy(true, 'Menyusun naskah…');
    ask(prompt, SCRIPT).then(function (raw) {
      var item = { id: KAS.uid(), created: Date.now(), updated: Date.now(), input: input, data: normalize(raw, target) };
      return flush().then(function () { return KAS.db.put('scripts', item); })
        .then(function () { return true; }, function (e) { KAS.toast('Naskah jadi, tetapi gagal disimpan: ' + e.message, 'error'); return false; })
        .then(function (saved) {
          open(item); if (!saved) st.dirty = true;
          setBusy(false, 'Naskah siap. Semua teks bisa diedit langsung.');
          KAS.db.recordActivity('reels', 'Naskah: ' + item.data.judul.slice(0, 40)).catch(function () {});
          $('#rResultWrap').scrollIntoView({ behavior: 'smooth' });
          return refreshList();
        });
    }).catch(function (e) { setBusy(false); fail(e); });
  }
  function rewrite(item, i) {
    if (st.busy) return;
    var s = item.data.scenes[i];
    var prompt = ROLE + '\n\nBrief:\n' + brief(item.input) + '\n\nNaskah saat ini (JSON):\n' + JSON.stringify(item.data.scenes) +
      '\n\nTulis ulang HANYA adegan nomor ' + (i + 1) + ' dengan pendekatan yang lebih kuat dan tetap menyambung dengan adegan lain. Durasi ' + s.durasi + ' detik, narasi maksimal ' + Math.floor(s.durasi * 2.5) + ' kata.';
    setBusy(true, 'Menulis ulang adegan ' + (i + 1) + '…');
    ask(prompt, SCENE).then(function (raw) {
      var n = scene(raw); n.durasi = s.durasi;
      if (!n.narasi && !n.visual) throw new Error('Model mengembalikan adegan kosong. Coba lagi.');
      item.data.scenes[i] = n;
      setBusy(false, 'Adegan ' + (i + 1) + ' diperbarui.');
      if (st.cur === item) render();
      return persist(item);
    }).catch(function (e) { setBusy(false); fail(e); });
  }

  /* ---------- teleprompter ---------- */
  var tp = null;
  function closePrompter() {
    if (!tp) return;
    cancelAnimationFrame(tp.raf); document.removeEventListener('keydown', tp.key); tp.el.remove(); document.body.style.overflow = ''; tp = null;
  }
  function openPrompter() {
    closePrompter();
    var d = st.cur.data, total = d.scenes.reduce(function (a, s) { return a + s.durasi; }, 0);
    var el = mk('div', 'r-tp'); el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Teleprompter');
    var scroll = mk('div', 'r-tp-scroll'); scroll.appendChild(mk('div', 'r-tp-text', narration(d)));
    var bar = mk('div', 'r-tp-bar');
    var speed = mk('input'); speed.type = 'range'; speed.min = '0.5'; speed.max = '2'; speed.step = '0.1'; speed.value = '1'; speed.setAttribute('aria-label', 'Kecepatan gulir');
    var playing = false, last = 0, pos = 0;
    function stop() { playing = false; play.textContent = 'Mulai'; cancelAnimationFrame(tp.raf); }
    function step(t) {
      var max = scroll.scrollHeight - scroll.clientHeight;
      if (last) pos += max / total * +speed.value * (t - last) / 1000;
      last = t; scroll.scrollTop = pos;
      if (pos >= max) { stop(); return; }
      tp.raf = requestAnimationFrame(step);
    }
    var play = btn('Mulai', 'primary', function () {
      if (playing) { stop(); return; }
      playing = true; play.textContent = 'Jeda'; last = 0; pos = scroll.scrollTop;
      tp.raf = requestAnimationFrame(step);
    });
    bar.appendChild(play);
    bar.appendChild(btn('Ulang dari awal', '', function () { stop(); scroll.scrollTop = 0; }));
    bar.appendChild(speed);
    bar.appendChild(btn('Tutup', '', closePrompter));
    el.appendChild(scroll); el.appendChild(bar); document.body.appendChild(el); document.body.style.overflow = 'hidden';
    tp = { el: el, raf: 0, key: function (e) { if (e.key === 'Escape') closePrompter(); } };
    document.addEventListener('keydown', tp.key); play.focus();
  }

  /* ---------- aksi hasil ---------- */
  function exportScript() {
    var item = st.cur, fmt = $('#rExportSel').value, name = item.data.judul;
    var job = fmt === 'srt'
      ? Promise.resolve({ blob: new Blob([toSrt(item.data)], { type: 'application/x-subrip;charset=utf-8' }), ext: 'srt' })
      : KAS.exporter.exportHtml(toHtml(item), name, fmt);
    flush().then(function () { return job; }).then(function (r) { KAS.download(r.blob, KAS.safeName(name, r.ext)); KAS.toast('Diekspor: ' + r.ext.toUpperCase()); })
      .catch(function (e) { KAS.toast('Ekspor gagal: ' + e.message, 'error'); });
  }

  KAS.reels = {
    init: function () {
      Object.keys(OPTIONS).forEach(function (id) {
        OPTIONS[id].forEach(function (v) { var o = mk('option', '', id === 'rDuration' ? v + ' detik' : v); o.value = v; $('#' + id).appendChild(o); });
      });
      $('#rDuration').value = '30';
      $('#rGo').onclick = generate;
      $('#rStop').onclick = function () { if (st.abort) st.abort.abort(); };
      $('#rNew').onclick = function () { flush().then(function () { FIELDS.forEach(function (f) { if (!OPTIONS[f]) $('#' + f).value = ''; }); open(null); $('#rTopic').focus(); }); };
      $('#rHistory').onchange = function () {
        var id = this.value; if (!id) return;
        flush().then(function () { return KAS.db.get('scripts', id); }).then(function (x) { if (x) open(x); });
      };
      $('#rCopyAll').onclick = function () { var box = mk('div'); box.innerHTML = toHtml(st.cur); KAS.copyText(KAS.htmlToMarkdown(box.innerHTML)); };
      $('#rCopyNarration').onclick = function () { KAS.copyText(narration(st.cur.data)); };
      $('#rCopyCaption').onclick = function () { KAS.copyText(captionText(st.cur.data)); };
      $('#rPrompter').onclick = openPrompter;
      $('#rVoice').onclick = function () {
        var t = $('#vcText'); t.value = narration(st.cur.data); if (t.oninput) t.oninput(); location.hash = '#/voice';
      };
      $('#rWriter').onclick = function () {
        KAS.writer.importDoc(st.cur.data.judul, toHtml(st.cur)).then(function () { KAS.toast('Naskah disalin ke AI Writer.'); })
          .catch(function (e) { KAS.toast('Gagal mengirim ke Writer: ' + e.message, 'error'); });
      };
      $('#rExport').onclick = exportScript;
      $('#rDelete').onclick = function () {
        var item = st.cur;
        KAS.confirm('Hapus naskah "' + item.data.judul + '" secara permanen?', 'Hapus').then(function (ok) {
          if (!ok) return;
          clearTimeout(st.timer); st.dirty = false; st.deleted[item.id] = true;
          return KAS.db.remove('scripts', item.id).then(function () { open(null); return refreshList(); });
        });
      };
      document.addEventListener('visibilitychange', function () { if (document.hidden) flush(); });
      window.addEventListener('beforeunload', flush);
      document.addEventListener('kas:route', closePrompter);
      function info() { KAS.modelManager.renderInfo('writer', $('#rModelInfo')); }
      document.addEventListener('kas:models', info); info();
      render();
      refreshList().then(function (all) {
        var id = KAS.settings.get('reels.current', ''), x = all.filter(function (a) { return a.id === id; })[0];
        if (x && !st.cur) open(x);
      }).catch(function (e) { setSave('IndexedDB bermasalah: ' + e.message); });
    }
  };
})();
