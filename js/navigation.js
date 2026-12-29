window.KAS = window.KAS || {};
(function () {
  var ROUTES = [
    { id: 'dashboard', label: 'Beranda', main: 1 },
    { id: 'chat', label: 'AI Chat', short: 'Chat', main: 1, group: 'Buat' }, { id: 'writer', label: 'AI Writer', group: 'Buat' },
    { id: 'utas', label: 'Utas Cuan', short: 'Utas', main: 1, group: 'Konten sosial' }, { id: 'reels', label: 'Naskah Reels', short: 'Reels', main: 1, group: 'Konten sosial' },
    { id: 'image', label: 'AI Image', group: 'Media' }, { id: 'voice', label: 'AI Voice', group: 'Media' },
    { id: 'settings', label: 'Pengaturan', group: 'Aplikasi' }
  ];
  function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; }
  function link(r, short) { var a = el('a', '', short && r.short || r.label); a.href = '#/' + r.id; a.dataset.route = r.id; return a; }
  function build(box) {
    var last;
    ROUTES.forEach(function (r) { if (r.group && r.group !== last) box.appendChild(el('span', 'nav-group', r.group)); last = r.group; box.appendChild(link(r)); });
  }
  function current() {
    var id = (location.hash || '').replace(/^#\/?/, '');
    return ROUTES.some(function (r) { return r.id === id; }) ? id : 'dashboard';
  }
  var sheet, more;
  function menu(open) { sheet.hidden = !open; more.setAttribute('aria-expanded', open); }
  function show() {
    var id = current(), route = ROUTES.filter(function (r) { return r.id === id; })[0];
    KAS.$$('.view').forEach(function (v) { v.classList.toggle('active', v.id === 'view-' + id); });
    KAS.$$('[data-route]').forEach(function (a) { var on = a.dataset.route === id; a.classList.toggle('active', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    more.classList.toggle('active', !route.main);
    menu(false); document.title = route.label + ' · Kevin AI Studio'; window.scrollTo(0, 0);
    document.dispatchEvent(new CustomEvent('kas:route', { detail: id }));
  }
  KAS.nav = { init: function () {
    var bottom = KAS.$('#navBottom');
    build(KAS.$('#navSide'));
    ROUTES.filter(function (r) { return r.main; }).forEach(function (r) { bottom.appendChild(link(r, true)); });
    more = el('button', '', 'Menu'); more.type = 'button'; bottom.appendChild(more);
    sheet = el('nav', 'sheet nav'); sheet.setAttribute('aria-label', 'Semua menu'); sheet.hidden = true; build(sheet); document.body.appendChild(sheet);
    more.onclick = function () { menu(sheet.hidden); };
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') menu(false); });
    document.addEventListener('click', function (e) { if (!sheet.contains(e.target) && e.target !== more) menu(false); });
    KAS.$$('.status-chip').forEach(function (c) { c.style.cursor = 'pointer'; c.title = 'Buka Pengaturan'; c.onclick = function () { location.hash = '#/settings'; }; });
    window.addEventListener('hashchange', show); show();
  } };
})();
