/* Ekspor dokumen: TXT, Markdown, PDF, DOCX. Tanpa library eksternal.
   Model perantara "blocks": {type:'h'|'p'|'li'|'quote'|'code'|'hr', runs:[{t,b,i,u}], level, align, ordered, index, depth, text} */
window.KAS = window.KAS || {};
(function () {
  /* ---------- HTML -> blocks (butuh DOM) ---------- */
  function htmlToBlocks(html) {
    var root = document.createElement('div'); root.innerHTML = KAS.sanitize(html);
    var blocks = [], BLOCK = /^(P|H[1-6]|UL|OL|LI|BLOCKQUOTE|DIV|PRE|TABLE|HR)$/;
    function inl(n, st, runs) {
      if (n.nodeType === 3) { if (n.nodeValue) runs.push({ t: n.nodeValue.replace(/\s+/g, ' '), b: st.b, i: st.i, u: st.u }); return; }
      if (n.nodeType !== 1) return;
      var t = n.tagName;
      if (t === 'BR') { runs.push({ t: '\n' }); return; }
      var s = { b: st.b || t === 'STRONG' || t === 'B', i: st.i || t === 'EM' || t === 'I', u: st.u || t === 'U' };
      Array.prototype.forEach.call(n.childNodes, function (c) { inl(c, s, runs); });
      if (/^(LI|P|DIV)$/.test(t)) runs.push({ t: ' ' });
    }
    function trim(runs) {
      runs = runs.filter(function (r) { return r.t.length; });
      if (runs.length) runs[0].t = runs[0].t.replace(/^\s+/, '');
      if (runs.length) runs[runs.length - 1].t = runs[runs.length - 1].t.replace(/\s+$/, '');
      return runs.filter(function (r) { return r.t.length; });
    }
    function inlineRuns(n) { var r = []; Array.prototype.forEach.call(n.childNodes, function (c) { inl(c, {}, r); }); return trim(r); }
    function walk(parent, ctx) {
      var runs = [];
      function fl() { var r = trim(runs); if (r.length) blocks.push({ type: ctx.quote ? 'quote' : 'p', runs: r, align: ctx.align }); runs = []; }
      Array.prototype.forEach.call(parent.childNodes, function (n) {
        if (n.nodeType === 1 && BLOCK.test(n.tagName)) { fl(); block(n, ctx); } else inl(n, {}, runs);
      });
      fl();
    }
    function listBlocks(n, depth, ctx) {
      var ord = n.tagName === 'OL', idx = 0;
      Array.prototype.forEach.call(n.children, function (li) {
        if (li.tagName !== 'LI') return;
        idx++; var runs = [], nested = [];
        Array.prototype.forEach.call(li.childNodes, function (c) {
          if (c.nodeType === 1 && (c.tagName === 'UL' || c.tagName === 'OL')) nested.push(c); else inl(c, {}, runs);
        });
        blocks.push({ type: 'li', ordered: ord, index: idx, depth: depth, runs: trim(runs), align: ctx.align });
        nested.forEach(function (c) { listBlocks(c, depth + 1, ctx); });
      });
    }
    function block(n, ctx) {
      var t = n.tagName, al = (n.style && n.style.textAlign) || ctx.align || '';
      if (/^H[1-6]$/.test(t)) { blocks.push({ type: 'h', level: +t[1], runs: inlineRuns(n), align: al }); return; }
      if (t === 'UL' || t === 'OL') { listBlocks(n, 0, { align: al }); return; }
      if (t === 'LI') { walk(n, { align: al, quote: ctx.quote }); return; }
      if (t === 'BLOCKQUOTE') { walk(n, { align: al, quote: true }); return; }
      if (t === 'PRE') { blocks.push({ type: 'code', text: n.textContent }); return; }
      if (t === 'HR') { blocks.push({ type: 'hr' }); return; }
      if (t === 'TABLE') {
        Array.prototype.forEach.call(n.querySelectorAll('tr'), function (tr) {
          var txt = Array.prototype.map.call(tr.children, function (c) { return c.textContent.trim(); }).join('  |  ');
          if (txt.trim()) blocks.push({ type: 'p', runs: [{ t: txt }], align: '' });
        });
        return;
      }
      walk(n, { align: al, quote: ctx.quote });
    }
    walk(root, {});
    return blocks;
  }

  function runsText(runs) { return (runs || []).map(function (r) { return r.t; }).join(''); }
  function blocksToText(blocks) {
    return blocks.map(function (b) {
      switch (b.type) {
        case 'h': return runsText(b.runs).toUpperCase() === runsText(b.runs) ? runsText(b.runs) : runsText(b.runs);
        case 'li': return new Array(b.depth + 1).join('   ') + (b.ordered ? b.index + '. ' : '- ') + runsText(b.runs);
        case 'quote': return '> ' + runsText(b.runs);
        case 'code': return b.text;
        case 'hr': return '----------';
        default: return runsText(b.runs);
      }
    }).join('\n\n').replace(/\n{3,}/g, '\n\n') + '\n';
  }

  /* ---------- DOCX ---------- */
  function x(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ''); }
  function runXml(r, force) {
    if (r.t === '\n') return '<w:r><w:br/></w:r>';
    var pr = '';
    if (force && force.font) pr += '<w:rFonts w:ascii="' + force.font + '" w:hAnsi="' + force.font + '" w:cs="' + force.font + '"/>';
    if (r.b || (force && force.b)) pr += '<w:b/>';
    if (r.i || (force && force.i)) pr += '<w:i/>';
    if (r.u) pr += '<w:u w:val="single"/>';
    if (force && force.sz) pr += '<w:sz w:val="' + force.sz + '"/>';
    return '<w:r>' + (pr ? '<w:rPr>' + pr + '</w:rPr>' : '') + '<w:t xml:space="preserve">' + x(r.t) + '</w:t></w:r>';
  }
  var JC = { left: 'left', center: 'center', right: 'right', justify: 'both' };
  function paraXml(b) {
    var ppr = '', body = '', jc = JC[b.align] ? '<w:jc w:val="' + JC[b.align] + '"/>' : '';
    switch (b.type) {
      case 'h': ppr = '<w:pStyle w:val="Heading' + Math.min(b.level, 3) + '"/>' + jc; body = b.runs.map(function (r) { return runXml(r); }).join(''); break;
      case 'li':
        var left = 360 * (b.depth + 1) + 360;
        ppr = '<w:ind w:left="' + left + '" w:hanging="360"/>' + jc;
        body = runXml({ t: (b.ordered ? b.index + '.' : '\u2022') + '\t' }) + b.runs.map(function (r) { return runXml(r); }).join('');
        ppr = '<w:tabs><w:tab w:val="left" w:pos="' + left + '"/></w:tabs>' + ppr; break;
      case 'quote': ppr = '<w:pStyle w:val="Quote"/>' + jc; body = b.runs.map(function (r) { return runXml(r); }).join(''); break;
      case 'code':
        return b.text.split('\n').map(function (l) { return '<w:p><w:pPr><w:spacing w:after="0"/></w:pPr>' + runXml({ t: l || ' ' }, { font: 'Courier New', sz: 20 }) + '</w:p>'; }).join('');
      case 'hr': return '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="999999"/></w:pBdr></w:pPr></w:p>';
      default: ppr = jc; body = b.runs.map(function (r) { return runXml(r); }).join('');
    }
    return '<w:p>' + (ppr ? '<w:pPr>' + ppr + '</w:pPr>' : '') + body + '</w:p>';
  }
  function buildDocx(blocks, title) {
    var W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
    var head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    var doc = head + '<w:document ' + W + '><w:body>' + blocks.map(paraXml).join('') +
      '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>';
    function hs(id, name, sz, before, after) {
      return '<w:style w:type="paragraph" w:styleId="' + id + '"><w:name w:val="' + name + '"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="' + before + '" w:after="' + after + '"/></w:pPr><w:rPr><w:b/><w:sz w:val="' + sz + '"/></w:rPr></w:style>';
    }
    var styles = head + '<w:styles ' + W + '><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:lang w:val="id-ID"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="140" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
      hs('Heading1', 'heading 1', 40, 360, 160) + hs('Heading2', 'heading 2', 32, 280, 120) + hs('Heading3', 'heading 3', 26, 240, 100) +
      '<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="BBBBBB"/></w:pBdr><w:ind w:left="567"/></w:pPr><w:rPr><w:i/><w:color w:val="555555"/></w:rPr></w:style></w:styles>';
    var ct = head + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>';
    var rels = head + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>';
    var drels = head + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>';
    var core = head + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>' + x(title || '') + '</dc:title><dc:creator>Kevin AI Studio</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">' + new Date().toISOString() + '</dcterms:created></cp:coreProperties>';
    return KAS.zip.build([
      { name: '[Content_Types].xml', data: ct }, { name: '_rels/.rels', data: rels },
      { name: 'word/document.xml', data: doc }, { name: 'word/styles.xml', data: styles },
      { name: 'word/_rels/document.xml.rels', data: drels }, { name: 'docProps/core.xml', data: core }
    ]).then(function (b) { return new Blob([b], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }); });
  }

  /* ---------- PDF (teks, Helvetica/Courier, A4) ---------- */
  var CP = { 0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02C6: 0x88, 0x2030: 0x89, 0x0160: 0x8A, 0x2039: 0x8B, 0x0152: 0x8C, 0x017D: 0x8E, 0x2018: 0x91, 0x2019: 0x92, 0x201C: 0x93, 0x201D: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02DC: 0x98, 0x2122: 0x99, 0x0161: 0x9A, 0x203A: 0x9B, 0x0153: 0x9C, 0x017E: 0x9E, 0x0178: 0x9F };
  function pdfStr(s) {
    var o = '';
    for (var ch of String(s)) {
      var c = ch.codePointAt(0), b;
      if (c === 9) b = 32; else if (c < 32) continue;
      else if (c < 128 || (c >= 160 && c < 256)) b = c; else if (CP[c]) b = CP[c]; else b = 63;
      if (b === 40 || b === 41 || b === 92) o += '\\' + String.fromCharCode(b);
      else if (b >= 32 && b < 127) o += String.fromCharCode(b);
      else o += '\\' + ('00' + b.toString(8)).slice(-3);
    }
    return o;
  }
  var measureCtx = null;
  function measure(text, font, size) {
    if (font === 'F5') return text.length * size * 0.6;
    if (typeof document !== 'undefined' && document.createElement) {
      if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d');
      measureCtx.font = (font === 'F3' || font === 'F4' ? 'italic ' : '') + (font === 'F2' || font === 'F4' ? 'bold ' : '') + size + 'px Helvetica, Arial, sans-serif';
      return measureCtx.measureText(text).width;
    }
    return text.length * size * (font === 'F2' || font === 'F4' ? 0.56 : 0.5);
  }
  function fontOf(r, forceB, forceI) { var b = r.b || forceB, i = r.i || forceI; return b ? (i ? 'F4' : 'F2') : (i ? 'F3' : 'F1'); }

  function buildPdf(blocks, title, measureFn) {
    var m = measureFn || measure, PW = 595.28, PH = 841.89, M = 56, pages = [[]], y = M;
    function ensure(h) { if (y + h > PH - M) { pages.push([]); y = M; } }
    function op(s) { pages[pages.length - 1].push(s); }
    function layout(runs, size, maxW, forceB, forceI) {
      var toks = [];
      runs.forEach(function (r) {
        if (r.t === '\n') { toks.push({ nl: 1 }); return; }
        var f = fontOf(r, forceB, forceI);
        r.t.split(/(\s+)/).forEach(function (p) {
          if (!p) return;
          if (/^\s+$/.test(p)) toks.push({ sp: 1, text: ' ', font: f, w: m(' ', f, size) });
          else toks.push({ text: p, font: f, w: m(p, f, size) });
        });
      });
      var lines = [], cur = { segs: [], w: 0 }, pend = null;
      function add(text, font, w) {
        var last = cur.segs[cur.segs.length - 1];
        if (last && last.font === font) { last.text += text; last.w += w; } else cur.segs.push({ text: text, font: font, w: w });
        cur.w += w;
      }
      function nl() { lines.push(cur); cur = { segs: [], w: 0 }; pend = null; }
      toks.forEach(function (t) {
        if (t.nl) { nl(); return; }
        if (t.sp) { if (cur.w > 0) pend = t; return; }
        if (t.w > maxW) {
          var chars = Array.from(t.text), buf = '';
          chars.forEach(function (c) {
            var w = m(buf + c, t.font, size);
            if (w > maxW - cur.w && buf) { add(buf, t.font, m(buf, t.font, size)); nl(); buf = c; } else buf += c;
          });
          if (buf) add(buf, t.font, m(buf, t.font, size));
          return;
        }
        var need = cur.w + (pend ? pend.w : 0) + t.w;
        if (need > maxW && cur.w > 0) { nl(); add(t.text, t.font, t.w); }
        else { if (pend) add(pend.text, pend.font, pend.w); add(t.text, t.font, t.w); }
        pend = null;
      });
      if (cur.segs.length || !lines.length) lines.push(cur);
      return lines;
    }
    function drawLines(lines, o) {
      var lead = o.size * 1.4;
      lines.forEach(function (ln, idx) {
        ensure(lead);
        var x0 = M + o.indent, avail = PW - 2 * M - o.indent, x = x0;
        if (o.align === 'center') x = x0 + (avail - ln.w) / 2; else if (o.align === 'right') x = x0 + avail - ln.w;
        var base = PH - (y + o.size);
        if (idx === 0 && o.marker) op('BT /F1 ' + o.size + ' Tf 1 0 0 1 ' + (x0 - o.markerW).toFixed(2) + ' ' + base.toFixed(2) + ' Tm (' + pdfStr(o.marker) + ') Tj ET');
        ln.segs.forEach(function (s) {
          op('BT /' + s.font + ' ' + o.size + ' Tf 1 0 0 1 ' + x.toFixed(2) + ' ' + base.toFixed(2) + ' Tm (' + pdfStr(s.text) + ') Tj ET');
          x += s.w;
        });
        y += lead;
      });
    }
    blocks.forEach(function (b) {
      var W = PW - 2 * M;
      if (b.type === 'h') {
        var sz = [0, 22, 18, 15, 13, 12, 12][b.level] || 12; y += sz * 0.5; ensure(sz * 2.8);
        drawLines(layout(b.runs, sz, W, true, false), { size: sz, indent: 0, align: b.align }); y += sz * 0.3;
      } else if (b.type === 'li') {
        var ind = 22 + b.depth * 18, mk = b.ordered ? b.index + '.' : '\u2022';
        drawLines(layout(b.runs, 11, W - ind, false, false), { size: 11, indent: ind, align: b.align === 'center' || b.align === 'right' ? b.align : '', marker: mk, markerW: 14 }); y += 3;
      } else if (b.type === 'quote') {
        drawLines(layout(b.runs, 11, W - 28, false, true), { size: 11, indent: 28, align: b.align }); y += 8;
      } else if (b.type === 'code') {
        var per = Math.max(10, Math.floor((W - 12) / (9.5 * 0.6)));
        b.text.split('\n').forEach(function (l) {
          var chunks = l.length ? l.match(new RegExp('.{1,' + per + '}', 'g')) : [' '];
          chunks.forEach(function (c) { drawLines([{ segs: [{ text: c, font: 'F5', w: c.length * 9.5 * 0.6 }], w: c.length * 9.5 * 0.6 }], { size: 9.5, indent: 6 }); });
        });
        y += 8;
      } else if (b.type === 'hr') {
        ensure(14); y += 6; op('0.6 G 0.8 w ' + M + ' ' + (PH - y).toFixed(2) + ' m ' + (PW - M) + ' ' + (PH - y).toFixed(2) + ' l S 0 G'); y += 8;
      } else {
        drawLines(layout(b.runs, 11, W, false, false), { size: 11, indent: 0, align: b.align }); y += 8;
      }
    });

    var objs = [], n = 0;
    function add(s) { objs.push(s); return ++n; }
    add('<< /Type /Catalog /Pages 2 0 R >>'); add('PLACEHOLDER');
    ['Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique', 'Courier'].forEach(function (f) { add('<< /Type /Font /Subtype /Type1 /BaseFont /' + f + ' /Encoding /WinAnsiEncoding >>'); });
    var kids = [], res = '<< /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R /F4 6 0 R /F5 7 0 R >> >>';
    pages.forEach(function (ops) {
      var pageNo = n + 1, contentNo = n + 2, stream = ops.join('\n');
      add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PW + ' ' + PH + '] /Resources ' + res + ' /Contents ' + contentNo + ' 0 R >>');
      add('<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream');
      kids.push(pageNo + ' 0 R');
    });
    objs[1] = '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + kids.length + ' >>';
    var infoNo = add('<< /Title (' + pdfStr(title || 'Dokumen') + ') /Producer (Kevin AI Studio) >>');
    var out = '%PDF-1.4\n', offs = [];
    objs.forEach(function (o, i) { offs.push(out.length); out += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
    var xref = out.length;
    out += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n';
    offs.forEach(function (o) { out += ('0000000000' + o).slice(-10) + ' 00000 n \n'; });
    out += 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R /Info ' + infoNo + ' 0 R >>\nstartxref\n' + xref + '\n%%EOF';
    var u8 = new Uint8Array(out.length); for (var i = 0; i < out.length; i++) u8[i] = out.charCodeAt(i) & 255;
    return new Blob([u8], { type: 'application/pdf' });
  }

  KAS.exporter = {
    htmlToBlocks: htmlToBlocks, blocksToText: blocksToText, buildDocx: buildDocx, buildPdf: buildPdf,
    /* html -> Promise<{blob,ext}> */
    exportHtml: function (html, title, fmt) {
      if (fmt === 'md') return Promise.resolve({ blob: new Blob([KAS.htmlToMarkdown(html)], { type: 'text/markdown;charset=utf-8' }), ext: 'md' });
      var blocks = htmlToBlocks(html);
      if (fmt === 'txt') return Promise.resolve({ blob: new Blob([blocksToText(blocks)], { type: 'text/plain;charset=utf-8' }), ext: 'txt' });
      if (fmt === 'pdf') return Promise.resolve({ blob: buildPdf(blocks, title), ext: 'pdf' });
      if (fmt === 'docx') return buildDocx(blocks, title).then(function (b) { return { blob: b, ext: 'docx' }; });
      return Promise.reject(new Error('Format ekspor tidak dikenal.'));
    }
  };
})();
