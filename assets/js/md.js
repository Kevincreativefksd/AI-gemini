/* Markdown -> HTML (aman: semua teks di-escape), sanitizer HTML, dan HTML -> Markdown. Tanpa library eksternal. */
window.KAS = window.KAS || {};
(function () {
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function inline(s) {
    var codes = [];
    s = s.replace(/`([^`\n]+)`/g, function (_, c) { codes.push(c); return '\u0000' + (codes.length - 1) + '\u0000'; });
    s = esc(s);
    s = s.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/__([^_\n]+)__/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    s = s.replace(/(^|[^\w_])_([^_\n]+)_(?=[^\w_]|$)/g, '$1<em>$2</em>');
    s = s.replace(/~~([^~\n]+)~~/g, '<s>$1</s>');
    s = s.replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    s = s.replace(/\u0000(\d+)\u0000/g, function (_, i) { return '<code>' + esc(codes[i]) + '</code>'; });
    return s;
  }

  var LI_RE = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
  function buildList(items) {
    var p = 0;
    function lvl(indent) {
      var ord = items[p].ordered, h = '<' + (ord ? 'ol' : 'ul') + '>';
      while (p < items.length && items[p].indent === indent && items[p].ordered === ord) {
        h += '<li>' + inline(items[p].text); p++;
        if (p < items.length && items[p].indent > indent) h += lvl(items[p].indent);
        h += '</li>';
      }
      return h + '</' + (ord ? 'ol' : 'ul') + '>';
    }
    var out = '';
    while (p < items.length) out += lvl(items[p].indent);
    return out;
  }
  function cells(l) { return l.trim().replace(/^\||\|$/g, '').split('|').map(function (c) { return c.trim(); }); }

  function render(src) {
    var lines = String(src).replace(/\r\n?/g, '\n').split('\n'), out = [], i = 0, m;
    function special(l) { return /^(#{1,6}\s|>|```|\s*([-*+]|\d+[.)])\s+|\s*(-{3,}|\*{3,})\s*$|\|)/.test(l); }
    while (i < lines.length) {
      var l = lines[i];
      if (/^\s*$/.test(l)) { i++; continue; }
      if ((m = l.match(/^```\s*([\w+#.-]*)/))) {
        var code = []; i++;
        while (i < lines.length && !/^```/.test(lines[i])) { code.push(lines[i]); i++; }
        i++;
        out.push('<div class="codeblock"><div class="codehead"><span>' + esc(m[1] || 'kode') + '</span><button type="button" class="copy-code">Salin kode</button></div><pre><code>' + esc(code.join('\n')) + '</code></pre></div>');
        continue;
      }
      if ((m = l.match(/^(#{1,6})\s+(.*)$/))) { out.push('<h' + m[1].length + '>' + inline(m[2]) + '</h' + m[1].length + '>'); i++; continue; }
      if (/^\s*(-{3,}|\*{3,})\s*$/.test(l)) { out.push('<hr>'); i++; continue; }
      if (/^>/.test(l)) {
        var q = [];
        while (i < lines.length && /^>/.test(lines[i])) { q.push(lines[i].replace(/^>\s?/, '')); i++; }
        out.push('<blockquote>' + render(q.join('\n')) + '</blockquote>'); continue;
      }
      if (/^\|.*\|\s*$/.test(l) && i + 1 < lines.length && /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(lines[i + 1])) {
        var head = cells(l), h = '<div class="tablewrap"><table><thead><tr>' + head.map(function (c) { return '<th>' + inline(c) + '</th>'; }).join('') + '</tr></thead><tbody>';
        i += 2;
        while (i < lines.length && /^\|.*\|?\s*$/.test(lines[i]) && lines[i].trim()) { h += '<tr>' + cells(lines[i]).map(function (c) { return '<td>' + inline(c) + '</td>'; }).join('') + '</tr>'; i++; }
        out.push(h + '</tbody></table></div>'); continue;
      }
      if (LI_RE.test(l)) {
        var items = [];
        while (i < lines.length) {
          var mm = lines[i].match(LI_RE);
          if (!mm) {
            if (/^\s*$/.test(lines[i]) && i + 1 < lines.length && LI_RE.test(lines[i + 1])) { i++; continue; }
            break;
          }
          items.push({ indent: mm[1].replace(/\t/g, '    ').length, ordered: /\d/.test(mm[2]), text: mm[3] }); i++;
        }
        out.push(buildList(items)); continue;
      }
      var para = [l]; i++;
      while (i < lines.length && !/^\s*$/.test(lines[i]) && !special(lines[i])) { para.push(lines[i]); i++; }
      out.push('<p>' + inline(para.join(' ')) + '</p>');
    }
    return out.join('\n');
  }

  /* ---------- Sanitizer HTML (whitelist) ---------- */
  var ALLOWED = {}; 'P BR H1 H2 H3 H4 H5 H6 STRONG B EM I U S UL OL LI BLOCKQUOTE DIV SPAN A CODE PRE TABLE THEAD TBODY TR TH TD HR'.split(' ').forEach(function (t) { ALLOWED[t] = 1; });
  var DROP = /^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|NOSCRIPT|TEMPLATE|SVG|MATH|FORM|INPUT|BUTTON|TEXTAREA|SELECT|LINK|META|IMG|VIDEO|AUDIO)$/;
  function clean(src, dst) {
    Array.prototype.slice.call(src.childNodes).forEach(function (n) {
      if (n.nodeType === 3) { dst.appendChild(document.createTextNode(n.nodeValue)); return; }
      if (n.nodeType !== 1) return;
      var t = n.tagName;
      if (DROP.test(t)) return;
      if (!ALLOWED[t]) { clean(n, dst); return; }
      var e = document.createElement(t);
      if (t === 'A') {
        var href = n.getAttribute('href') || '';
        if (/^(https?:|mailto:)/i.test(href)) { e.setAttribute('href', href); e.setAttribute('target', '_blank'); e.setAttribute('rel', 'noopener noreferrer'); }
      }
      var a = (n.getAttribute('style') || '').match(/text-align\s*:\s*(left|right|center|justify)/i);
      var al = n.getAttribute('align');
      if (a) e.style.textAlign = a[1].toLowerCase();
      else if (al && /^(left|right|center|justify)$/i.test(al)) e.style.textAlign = al.toLowerCase();
      clean(n, e); dst.appendChild(e);
    });
  }
  function sanitize(html) {
    var doc = new DOMParser().parseFromString('<body>' + html, 'text/html');
    var out = document.createElement('div'); clean(doc.body, out); return out.innerHTML;
  }

  /* ---------- HTML -> Markdown ---------- */
  function mesc(s) { return s.replace(/([*_`])/g, '\\$1'); }
  function list(n, depth) {
    var ord = n.tagName === 'OL', idx = 0, out = [];
    Array.prototype.slice.call(n.children).forEach(function (li) {
      if (li.tagName !== 'LI') return;
      idx++; var text = '', nested = '';
      Array.prototype.slice.call(li.childNodes).forEach(function (c) {
        if (c.nodeType === 1 && (c.tagName === 'UL' || c.tagName === 'OL')) nested += '\n' + list(c, depth + 1);
        else text += toMd(c);
      });
      out.push(new Array(depth + 1).join('    ') + (ord ? idx + '. ' : '- ') + text.trim().replace(/\n+/g, ' ') + nested);
    });
    return out.join('\n');
  }
  function toMd(n) {
    if (n.nodeType === 3) return mesc(n.nodeValue);
    if (n.nodeType !== 1) return '';
    var t = n.tagName, inner = function () { return Array.prototype.slice.call(n.childNodes).map(toMd).join(''); };
    if (/^H[1-6]$/.test(t)) return '\n\n' + new Array(+t[1] + 1).join('#') + ' ' + inner().trim() + '\n\n';
    switch (t) {
      case 'P': case 'DIV': return '\n\n' + inner().trim() + '\n\n';
      case 'BR': return '  \n';
      case 'STRONG': case 'B': var a = inner(); return a.trim() ? '**' + a + '**' : a;
      case 'EM': case 'I': var b = inner(); return b.trim() ? '*' + b + '*' : b;
      case 'U': return '<u>' + inner() + '</u>';
      case 'S': return '~~' + inner() + '~~';
      case 'CODE': return '`' + n.textContent + '`';
      case 'PRE': return '\n\n```\n' + n.textContent + '\n```\n\n';
      case 'A': return n.getAttribute('href') ? '[' + inner() + '](' + n.getAttribute('href') + ')' : inner();
      case 'UL': case 'OL': return '\n\n' + list(n, 0) + '\n\n';
      case 'BLOCKQUOTE': return '\n\n' + inner().trim().split('\n').map(function (l) { return '> ' + l; }).join('\n') + '\n\n';
      case 'HR': return '\n\n---\n\n';
      case 'TABLE':
        var rows = Array.prototype.slice.call(n.querySelectorAll('tr')).map(function (tr) {
          return '| ' + Array.prototype.slice.call(tr.children).map(function (c) { return c.textContent.trim().replace(/\|/g, '/'); }).join(' | ') + ' |';
        });
        if (rows.length > 1) rows.splice(1, 0, '|' + rows[0].split('|').slice(1, -1).map(function () { return ' --- '; }).join('|') + '|');
        return '\n\n' + rows.join('\n') + '\n\n';
      default: return inner();
    }
  }
  function fromHtml(html) {
    var root = document.createElement('div'); root.innerHTML = sanitize(html);
    return toMd(root).replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }

  KAS.md = { render: render, esc: esc, inline: inline };
  KAS.sanitize = sanitize;
  KAS.htmlToMarkdown = fromHtml;
})();
