window.KAS = window.KAS || {};
(function () {
  var ROUTES = [
    { id: 'dashboard', label: 'Beranda' }, { id: 'chat', label: 'AI Chat' }, { id: 'writer', label: 'AI Writer' },
    { id: 'image', label: 'AI Image' }, { id: 'voice', label: 'AI Voice' }, { id: 'settings', label: 'Pengaturan' }
  ];
  function build(box) {
    ROUTES.forEach(function (r) {
      var a = document.createElement('a'); a.href = '#/' + r.id; a.dataset.route = r.id; a.textContent = r.label; box.appendChild(a);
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
  KAS.nav = { init: function () { build(KAS.$('#navSide')); build(KAS.$('#navBottom')); window.addEventListener('hashchange', show); show(); } };
})();
