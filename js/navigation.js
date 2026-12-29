window.KAS = window.KAS || {};
(function () {
  var ROUTES = [
    { id: 'dashboard', label: 'Beranda' }, { id: 'chat', label: 'AI Chat', short: 'Chat' }, { id: 'writer', label: 'AI Writer', short: 'Tulis' },
    { id: 'reels', label: 'Naskah Reels', short: 'Reels' }, { id: 'image', label: 'AI Image', short: 'Gambar' }, { id: 'voice', label: 'AI Voice', short: 'Suara' },
    { id: 'settings', label: 'Pengaturan', short: 'Atur' }
  ];
  function build(box, compact) {
    ROUTES.forEach(function (r) {
      var a = document.createElement('a'); a.href = '#/' + r.id; a.dataset.route = r.id; a.textContent = compact && r.short || r.label; box.appendChild(a);
    });
  }
  function current() {
    var id = (location.hash || '').replace(/^#\/?/, '');
    return ROUTES.some(function (r) { return r.id === id; }) ? id : 'dashboard';
  }
  function show() {
    var id = current();
    KAS.$$('.view').forEach(function (v) { v.classList.toggle('active', v.id === 'view-' + id); });
    KAS.$$('[data-route]').forEach(function (a) { a.classList.toggle('active', a.dataset.route === id); });
    window.scrollTo(0, 0);
    document.dispatchEvent(new CustomEvent('kas:route', { detail: id }));
  }
  KAS.nav = { init: function () { build(KAS.$('#navSide')); build(KAS.$('#navBottom'), true); window.addEventListener('hashchange', show); show(); } };
})();
