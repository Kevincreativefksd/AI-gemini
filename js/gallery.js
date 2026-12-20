/* Komponen galeri generik untuk gambar dan audio (folder, cari, ganti nama, pindah, unduh, hapus). */
window.KAS = window.KAS || {};
(function () {
  var EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'audio/wav': 'wav' };

  function mk(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }

  KAS.gallery = {
    /* Menyimpan item baru. Mengembalikan Promise<record>. */
    saveItem: function (kind, o) {
      var rec = { id: KAS.uid(), kind: kind, name: o.name, folderId: o.folderId || '', blob: o.blob, mime: o.mime || o.blob.type, prompt: o.prompt || '', meta: o.meta || {}, created: Date.now() };
      return KAS.db.put('media', rec).then(function () { return rec; }).catch(function (e) {
        throw new Error('Gagal menyimpan ke penyimpanan lokal: ' + (e && e.message || e) + ' (ruang penuh?)');
      });
    },
    loadFolders: function (kind) {
      return KAS.db.getAll('folders').then(function (f) { return f.filter(function (x) { return x.kind === kind; }).sort(function (a, b) { return a.name.localeCompare(b.name); }); });
    },
    fillFolderSelect: function (sel, kind, withNone) {
      return this.loadFolders(kind).then(function (fs) {
        var keep = sel.value; sel.innerHTML = '';
        if (withNone) { var o = mk('option', '', 'Tanpa folder'); o.value = ''; sel.appendChild(o); }
        fs.forEach(function (f) { var op = mk('option', '', f.name); op.value = f.id; sel.appendChild(op); });
        if (keep && Array.prototype.some.call(sel.options, function (o) { return o.value === keep; })) sel.value = keep;
      });
    },

    create: function (kind, root) {
      var urls = [], state = { folder: '__all', q: '' };
      var bar = mk('div', 'gal-bar'), search = mk('input'); search.type = 'search'; search.placeholder = 'Cari nama atau prompt…';
      var fsel = mk('select'), bNew = mk('button', 'btn', 'Folder baru'), bRen = mk('button', 'btn', 'Ganti nama folder');
      bNew.type = bRen.type = 'button';
      var grid = mk('div', 'gal-grid'), empty = mk('p', 'muted', '');
      bar.appendChild(search); bar.appendChild(fsel); bar.appendChild(bNew); bar.appendChild(bRen);
      root.appendChild(bar); root.appendChild(grid); root.appendChild(empty);

      function revokeAll() { urls.forEach(function (u) { URL.revokeObjectURL(u); }); urls = []; }
      function url(b) { var u = URL.createObjectURL(b); urls.push(u); return u; }

      function refreshFolders() {
        return KAS.gallery.loadFolders(kind).then(function (fs) {
          fsel.innerHTML = '';
          [['__all', 'Semua'], ['', 'Tanpa folder']].concat(fs.map(function (f) { return [f.id, f.name]; })).forEach(function (o) {
            var op = mk('option', '', o[1]); op.value = o[0]; fsel.appendChild(op);
          });
          if (!Array.prototype.some.call(fsel.options, function (o) { return o.value === state.folder; })) state.folder = '__all';
          fsel.value = state.folder; bRen.disabled = !state.folder || state.folder === '__all';
          return fs;
        });
      }

      function big(rec) {
        var bg = mk('div', 'modal-bg'), box = mk('div', 'big-view'), u = url(rec.blob);
        var img = mk('img'); img.src = u; img.alt = rec.name;
        var row = mk('div', 'row gap'), dl = mk('button', 'btn primary', 'Unduh'), cl = mk('button', 'btn', 'Tutup');
        dl.onclick = function () { KAS.download(rec.blob, KAS.safeName(rec.name, EXT[rec.mime] || 'png')); };
        cl.onclick = function () { bg.remove(); };
        bg.onclick = function (e) { if (e.target === bg) bg.remove(); };
        row.appendChild(dl); row.appendChild(cl); box.appendChild(img); box.appendChild(mk('p', 'muted small', rec.prompt || '')); box.appendChild(row); bg.appendChild(box); document.body.appendChild(bg);
      }

      function card(rec, folders) {
        var c = mk('div', 'gal-item'), u = url(rec.blob);
        if (kind === 'image') { var im = mk('img'); im.src = u; im.alt = rec.name; im.loading = 'lazy'; im.onclick = function () { big(rec); }; c.appendChild(im); }
        else { var au = mk('audio'); au.controls = true; au.preload = 'none'; au.src = u; c.appendChild(au); }
        c.appendChild(mk('div', 'gal-name', rec.name));
        var meta = mk('div', 'muted small', KAS.formatDate(rec.created) + (rec.prompt ? ' · ' + rec.prompt.slice(0, 70) : '')); c.appendChild(meta);
        var mv = mk('select'); var o0 = mk('option', '', 'Tanpa folder'); o0.value = ''; mv.appendChild(o0);
        folders.forEach(function (f) { var o = mk('option', '', f.name); o.value = f.id; mv.appendChild(o); });
        mv.value = rec.folderId || '';
        mv.onchange = function () { rec.folderId = mv.value; KAS.db.put('media', rec).then(render).catch(function (e) { KAS.toast('Gagal memindahkan: ' + e.message, 'error'); }); };
        c.appendChild(mv);
        var row = mk('div', 'row wrap gap');
        var bRn = mk('button', 'btn', 'Ganti nama'), bDl = mk('button', 'btn', 'Unduh'), bDel = mk('button', 'btn danger', 'Hapus');
        [bRn, bDl, bDel].forEach(function (b) { b.type = 'button'; row.appendChild(b); });
        bRn.onclick = function () { KAS.prompt('Nama baru:', rec.name).then(function (n) { if (!n) return; rec.name = n; KAS.db.put('media', rec).then(render); }); };
        bDl.onclick = function () { KAS.download(rec.blob, KAS.safeName(rec.name, EXT[rec.mime] || (kind === 'image' ? 'png' : 'wav'))); };
        bDel.onclick = function () { KAS.confirm('Hapus "' + rec.name + '" secara permanen?', 'Hapus').then(function (ok) { if (ok) KAS.db.remove('media', rec.id).then(render); }); };
        c.appendChild(row);
        return c;
      }

      function render() {
        return Promise.all([refreshFolders(), KAS.db.getAll('media')]).then(function (r) {
          var folders = r[0], items = r[1].filter(function (m) { return m.kind === kind; });
          if (state.folder !== '__all') items = items.filter(function (m) { return (m.folderId || '') === state.folder; });
          var q = state.q.toLowerCase();
          if (q) items = items.filter(function (m) { return (m.name + ' ' + (m.prompt || '')).toLowerCase().indexOf(q) >= 0; });
          items.sort(function (a, b) { return b.created - a.created; });
          revokeAll(); grid.innerHTML = '';
          items.forEach(function (m) { grid.appendChild(card(m, folders)); });
          empty.textContent = items.length ? '' : 'Belum ada item di galeri ini.';
        }).catch(function (e) { empty.textContent = 'Galeri tidak dapat dibaca: ' + e.message; });
      }

      search.oninput = function () { state.q = search.value.trim(); render(); };
      fsel.onchange = function () { state.folder = fsel.value; render(); };
      bNew.onclick = function () {
        KAS.prompt('Nama folder baru:', '').then(function (n) {
          if (!n) return;
          KAS.db.put('folders', { id: KAS.uid(), kind: kind, name: n, created: Date.now() }).then(function () { document.dispatchEvent(new Event('kas:folders')); render(); }).catch(function (e) { KAS.toast('Gagal membuat folder: ' + e.message, 'error'); });
        });
      };
      bRen.onclick = function () {
        if (!state.folder || state.folder === '__all') return;
        KAS.db.get('folders', state.folder).then(function (f) {
          if (!f) return;
          return KAS.prompt('Nama folder:', f.name).then(function (n) { if (!n) return; f.name = n; return KAS.db.put('folders', f).then(function () { document.dispatchEvent(new Event('kas:folders')); render(); }); });
        });
      };
      document.addEventListener('kas:route', function (e) { if (root.closest('.view') && root.closest('.view').id === 'view-' + e.detail) render(); });
      return { refresh: render };
    }
  };
})();
