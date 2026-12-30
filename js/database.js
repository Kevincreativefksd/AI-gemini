window.KAS = window.KAS || {};
(function () {
  var NAME = 'kevin-ai-studio', VER = 3;
  var STORES = {
    conversations: { keyPath: 'id' },
    documents: { keyPath: 'id' },
    media: { keyPath: 'id', indexes: ['kind', 'folderId'] },
    folders: { keyPath: 'id', indexes: ['kind'] },
    activity: { keyPath: 'module' },
    meta: { keyPath: 'key' },
    scripts: { keyPath: 'id' },
    threads: { keyPath: 'id' }
  };
  var dbp = null;

  function open() {
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) {
      if (!window.indexedDB) { rej(new Error('IndexedDB tidak tersedia di browser ini.')); return; }
      var r = indexedDB.open(NAME, VER);
      r.onupgradeneeded = function () {
        var db = r.result;
        Object.keys(STORES).forEach(function (n) {
          if (!db.objectStoreNames.contains(n)) {
            var s = db.createObjectStore(n, { keyPath: STORES[n].keyPath });
            (STORES[n].indexes || []).forEach(function (i) { s.createIndex(i, i); });
          }
        });
      };
      r.onsuccess = function () {
        r.result.onversionchange = function () { r.result.close(); dbp = null; };
        res(r.result);
      };
      r.onerror = function () { rej(r.error || new Error('Gagal membuka IndexedDB.')); };
      r.onblocked = function () { rej(new Error('IndexedDB diblokir oleh tab lain. Tutup tab aplikasi lain lalu muat ulang.')); };
    });
    dbp.catch(function () { dbp = null; });
    return dbp;
  }

  function tx(store, mode, fn) {
    return open().then(function (db) {
      return new Promise(function (res, rej) {
        var t = db.transaction(store, mode), s = t.objectStore(store), out;
        try { out = fn(s); } catch (e) { rej(e); return; }
        t.oncomplete = function () { res(out && out.result !== undefined ? out.result : out); };
        t.onerror = function () { rej(t.error); };
        t.onabort = function () { rej(t.error || new Error('Penyimpanan dibatalkan (ruang penuh atau dibatasi browser).')); };
      });
    });
  }

  KAS.db = {
    open: open,
    put: function (store, obj) { return tx(store, 'readwrite', function (s) { return s.put(obj); }); },
    get: function (store, key) { return tx(store, 'readonly', function (s) { return s.get(key); }); },
    getAll: function (store) { return tx(store, 'readonly', function (s) { return s.getAll(); }); },
    remove: function (store, key) { return tx(store, 'readwrite', function (s) { return s.delete(key); }); },
    count: function (store) { return tx(store, 'readonly', function (s) { return s.count(); }); },
    clear: function (store) { return tx(store, 'readwrite', function (s) { return s.clear(); }); },
    recordActivity: function (module, title) {
      return this.put('activity', { module: module, title: title, at: Date.now() });
    },
    getActivities: function () {
      return this.getAll('activity').then(function (rows) {
        var o = {}; rows.forEach(function (r) { o[r.module] = r; }); return o;
      });
    },
    selfTest: function () {
      var k = '__selftest__', val = Date.now();
      var self = this;
      return self.put('meta', { key: k, v: val })
        .then(function () { return self.get('meta', k); })
        .then(function (r) { if (!r || r.v !== val) throw new Error('Data yang dibaca tidak sama dengan yang ditulis.'); return self.remove('meta', k); });
    }
  };
})();
