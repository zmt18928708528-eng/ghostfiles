/* Ghost Files · 右侧侦查档案：文件详情与差异对比 */
(function (root) {
  'use strict';
  var GF = root.GF = root.GF || {};
  var U = GF.util;

  /** 安全地构造 DOM：文本一律走 textContent */
  function h(tag, attrs, children) {
    var e = document.createElement(tag);
    if (attrs) {
      for (var k in attrs) {
        if (attrs[k] === undefined || attrs[k] === null || attrs[k] === false) continue;
        if (k === 'class') e.className = attrs[k];
        else if (k === 'text') e.textContent = attrs[k];
        else if (k.indexOf('on') === 0) e.addEventListener(k.slice(2), attrs[k]);
        else e.setAttribute(k, attrs[k]);
      }
    }
    (children || []).forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return e;
  }
  GF.h = h;

  var MAX_DIFF_ROWS = 4000;

  function Panel(el, ctx) {
    this.el = el;
    this.ctx = ctx; // { result(), onSelectNode(id), onCompare(a,b), onClose() }
    this.urls = [];
    this.token = 0;
    var self = this;
    el.querySelector('.panel-close').addEventListener('click', function () { self.close(); });
    this.body = el.querySelector('.panel-body');
  }

  Panel.prototype._reset = function () {
    this.urls.forEach(function (u) { URL.revokeObjectURL(u); });
    this.urls = [];
    this.body.textContent = '';
    this.body.scrollTop = 0;
    this.el.classList.add('open');
    return ++this.token;
  };

  Panel.prototype.close = function () {
    this._reset();
    this.el.classList.remove('open');
    if (this.ctx.onClose) this.ctx.onClose();
  };

  Panel.prototype._url = function (file) {
    var u = URL.createObjectURL(file);
    this.urls.push(u);
    return u;
  };

  function kv(rows) {
    return h('table', { class: 'kv' }, rows.map(function (r) {
      return h('tr', null, [h('th', { text: r[0] }), h('td', null, [typeof r[1] === 'string' ? r[1] : r[1]])]);
    }));
  }

  function roleOf(res, id) {
    var rec = res.byId.get(id);
    var caseId = res.caseOf.get(id);
    var c = caseId ? res.caseById.get(caseId) : null;
    if (res.ghostOf.has(id)) {
      return { kind: 'ghost', text: '👻 幽灵副本 · 与原件内容完全相同（SHA-256 一致）', keep: res.ghostOf.get(id), c: c };
    }
    if (c && c.versionGroupId) {
      var vg = res.vgById.get(c.versionGroupId);
      var idx = vg.memberIds.indexOf(id);
      var t = '🧵 版本 ' + (idx + 1) + ' / ' + vg.memberIds.length + (vg.latestId === id ? ' · 最新，建议保留' : ' · 旧版本，可归档');
      return { kind: 'version', text: t, c: c, vg: vg, idx: idx };
    }
    if (c) return { kind: 'keep', text: '📌 原件 · 有 ' + c.ghostCount + ' 个幽灵副本', c: c };
    if (rec.size <= 0) return { kind: 'empty', text: '🫥 空文件（0 字节）', c: null };
    return { kind: 'single', text: '没有发现重复或版本关系', c: null };
  }

  Panel.prototype.showFile = function (id) {
    var token = this._reset();
    var res = this.ctx.result(), self = this;
    var rec = res.byId.get(id);
    var role = roleOf(res, id);
    var cat = U.category(rec.ext);

    this.body.appendChild(h('div', { class: 'p-head' }, [
      h('div', { class: 'p-icon', text: role.kind === 'ghost' ? '👻' : U.ICONS[cat] }),
      h('div', null, [h('h2', { text: rec.name }), h('div', { class: 'p-path', text: rec.path })])
    ]));
    this.body.appendChild(h('div', { class: 'p-role role-' + role.kind, text: role.text }));
    this.body.appendChild(kv([
      ['大小', U.formatBytes(rec.size) + '（' + rec.size.toLocaleString() + ' 字节）'],
      ['修改时间', U.formatDate(rec.mtime, true)],
      ['类型', U.CAT_NAMES[cat] + (rec.ext ? ' · .' + rec.ext : '')],
      ['版本记号', rec.tag || '—'],
      ['所属案件', role.c ? '#' + ('0' + role.c.no).slice(-2) + ' ' + role.c.title : '—'],
      ['SHA-256', rec.hash ? h('code', { class: 'hash', text: rec.hash }) : '未计算：没有其他同样大小的文件，因此不可能重复']
    ]));

    // 相关文件：可一键对比
    var related = [];
    if (role.c) {
      role.c.repIds.forEach(function (rid) {
        if (rid !== id) related.push({ id: rid, label: '版本' });
        (res.ghostsByRep.get(rid) || []).forEach(function (g) { if (g !== id) related.push({ id: g, label: '幽灵' }); });
      });
      if (role.kind === 'ghost') {
        related.sort(function (a, b) { return (b.id === role.keep) - (a.id === role.keep); });
      }
    }
    if (related.length) {
      this.body.appendChild(h('h3', { text: '同案件的其他文件' }));
      var list = h('ul', { class: 'related' });
      related.forEach(function (r) {
        var o = res.byId.get(r.id);
        var isKeep = role.kind === 'ghost' && r.id === role.keep;
        list.appendChild(h('li', null, [
          h('span', { class: 'rel-tag ' + (res.ghostOf.has(r.id) ? 'g' : 'v'), text: res.ghostOf.has(r.id) ? '幽灵' : (isKeep ? '原件' : '版本') }),
          h('a', { href: '#', text: o.path, onclick: function (e) { e.preventDefault(); self.ctx.onSelectNode(r.id); } }),
          h('button', { class: 'btn tiny', text: '对比', onclick: function () { self.ctx.onCompare(id, r.id); } })
        ]));
      });
      this.body.appendChild(list);
    }

    // 预览
    var prev = h('div', { class: 'preview' });
    this.body.appendChild(h('h3', { text: '内容预览' }));
    this.body.appendChild(prev);
    if (U.PREVIEWABLE_IMAGE[rec.ext]) {
      prev.appendChild(h('img', { src: this._url(rec.file), alt: rec.name }));
    } else {
      prev.appendChild(h('div', { class: 'muted', text: '读取中…' }));
      GF.scanner.readText(rec).then(function (text) {
        if (token !== self.token) return;
        prev.textContent = '';
        if (text === null) { prev.appendChild(h('div', { class: 'muted', text: '这种文件无法在浏览器里预览。' })); return; }
        var lines = GF.diff.splitLines(text);
        var shown = lines.slice(0, 80).join('\n');
        prev.appendChild(h('pre', { class: 'code', text: shown || '（空）' }));
        if (lines.length > 80) prev.appendChild(h('div', { class: 'muted', text: '… 共 ' + lines.length + ' 行，仅显示前 80 行' }));
      });
    }
  };

  /** 对比两份文件；a 为较早的一份 */
  Panel.prototype.showCompare = function (aId, bId, edge) {
    var token = this._reset();
    var res = this.ctx.result(), self = this;
    var a = res.byId.get(aId), b = res.byId.get(bId);
    if (a.mtime > b.mtime) { var t = a; a = b; b = t; }
    var identical = !!(a.hash && b.hash && a.hash === b.hash && a.size === b.size);

    this.body.appendChild(h('div', { class: 'p-head' }, [
      h('div', { class: 'p-icon', text: identical ? '👻' : '🔍' }),
      h('div', null, [h('h2', { text: identical ? '幽灵对质：内容完全相同' : '版本对比' }),
        h('div', { class: 'p-path', text: '较早 → 较新（按修改时间）' })])
    ]));

    var sizeDelta = b.size - a.size;
    var nameSim = GF.analyzer.nameSimilarity(a.baseKey, b.baseKey);
    var cmp = h('table', { class: 'cmp' }, [
      h('tr', null, [h('th'), h('th', { text: 'A · 较早' }), h('th', { text: 'B · 较新' })]),
      h('tr', null, [h('th', { text: '文件' }), h('td', { text: a.path }), h('td', { text: b.path })]),
      h('tr', null, [h('th', { text: '大小' }), h('td', { text: U.formatBytes(a.size) }), h('td', { text: U.formatBytes(b.size) })]),
      h('tr', null, [h('th', { text: '修改时间' }), h('td', { text: U.formatDate(a.mtime, true) }), h('td', { text: U.formatDate(b.mtime, true) })])
    ]);
    this.body.appendChild(cmp);

    var chips = h('div', { class: 'chips' });
    chips.appendChild(chip('大小变化', (sizeDelta >= 0 ? '+' : '−') + U.formatBytes(Math.abs(sizeDelta))));
    chips.appendChild(chip('时间间隔', U.formatDuration(b.mtime - a.mtime)));
    chips.appendChild(chip('名称相似', Math.round(nameSim * 100) + '%'));
    if (edge) chips.appendChild(chip('综合可信度', Math.round(edge.score * 100) + '%'));
    chips.appendChild(chip('内容', identical ? '完全相同' : (a.size !== b.size || (a.hash && b.hash)) ? '不同' : '待比较'));
    this.body.appendChild(chips);

    if (identical) {
      this.body.appendChild(h('div', { class: 'verdict ghost-verdict' }, [
        h('strong', { text: '结论：' }),
        '这两份文件逐字节相同（SHA-256 ' + a.hash.slice(0, 12) + '…）。保留一份即可，可释放 ' + U.formatBytes(a.size) + '。'
      ]));
    }

    var statsSlot = h('div');
    var content = h('div', { class: 'diff-wrap' });
    this.body.appendChild(statsSlot);
    this.body.appendChild(content);

    if (U.PREVIEWABLE_IMAGE[a.ext] && U.PREVIEWABLE_IMAGE[b.ext]) {
      content.appendChild(h('div', { class: 'img-cmp' }, [
        figure(this._url(a.file), 'A · ' + a.name),
        figure(this._url(b.file), 'B · ' + b.name)
      ]));
    }
    if (identical) return;

    var loading = h('div', { class: 'muted', text: '正在比对内容…' });
    content.appendChild(loading);
    Promise.all([GF.scanner.readText(a), GF.scanner.readText(b)]).then(function (texts) {
      if (token !== self.token) return;
      loading.remove();
      if (texts[0] === null || texts[1] === null) {
        if (!content.querySelector('.img-cmp')) {
          content.appendChild(h('div', { class: 'muted', text: '这种文件格式暂不支持内容对比（第一版支持文本、代码、CSV、SVG 和图片）。上面的大小和时间信息可帮助判断。' }));
        }
        return;
      }
      var d = GF.diff.diffText(texts[0], texts[1]);
      if (d.tooLarge) {
        content.appendChild(h('div', { class: 'muted', text: '两份文件差异太大，无法逐行展示。' }));
        return;
      }
      statsSlot.appendChild(h('div', { class: 'diff-stats' }, [
        h('span', { class: 'add', text: '+' + d.added + ' 行' }),
        h('span', { class: 'del', text: '−' + d.removed + ' 行' }),
        h('span', { text: '内容相似度 ' + Math.round(d.similarity * 100) + '%' })
      ]));
      content.appendChild(renderDiff(d));
    });
  };

  function chip(k, v) { return h('div', { class: 'chip' }, [h('span', { text: k }), h('b', { text: v })]); }
  function figure(src, cap) {
    return h('figure', null, [h('img', { src: src, alt: cap }), h('figcaption', { text: cap })]);
  }

  function renderDiff(d) {
    var hunks = GF.diff.hunks(d.ops, 3);
    if (!hunks.length) return h('div', { class: 'muted', text: '文本内容相同（可能只是换行符或编码不同）。' });
    var table = h('table', { class: 'diff' });
    var rows = 0;
    for (var hi = 0; hi < hunks.length && rows < MAX_DIFF_ROWS; hi++) {
      var ops = hunks[hi].ops;
      var aStart = firstLine(ops, 'a'), bStart = firstLine(ops, 'b');
      table.appendChild(h('tr', { class: 'hunk' }, [h('td', { colspan: 4, text: '@@ A 第 ' + aStart + ' 行 · B 第 ' + bStart + ' 行 @@' })]));
      var i = 0;
      while (i < ops.length && rows < MAX_DIFF_ROWS) {
        var o = ops[i];
        if (o.t === '=') { table.appendChild(line(' ', o.a + 1, o.b + 1, d.a[o.a])); i++; rows++; continue; }
        // 收集连续的删除和新增，成对做行内高亮
        var dels = [], adds = [];
        while (i < ops.length && ops[i].t === '-') dels.push(ops[i++]);
        while (i < ops.length && ops[i].t === '+') adds.push(ops[i++]);
        var pair = dels.length === adds.length;
        dels.forEach(function (x, k) {
          table.appendChild(line('-', x.a + 1, '', d.a[x.a], pair ? GF.diff.inlineRange(d.a[x.a], d.b[adds[k].b]) : null));
        });
        adds.forEach(function (x, k) {
          table.appendChild(line('+', '', x.b + 1, d.b[x.b], pair ? GF.diff.inlineRange(d.a[dels[k].a], d.b[x.b]) : null));
        });
        rows += dels.length + adds.length;
      }
    }
    var wrap = h('div', { class: 'diff-scroll' }, [table]);
    if (rows >= MAX_DIFF_ROWS) wrap.appendChild(h('div', { class: 'muted', text: '差异过多，仅显示前 ' + MAX_DIFF_ROWS + ' 行。' }));
    return wrap;
  }

  function firstLine(ops, side) {
    for (var i = 0; i < ops.length; i++) if (ops[i][side] >= 0) return ops[i][side] + 1;
    return 0;
  }

  function line(sign, la, lb, text, range) {
    var cls = sign === '+' ? 'add' : sign === '-' ? 'del' : 'ctx';
    var code = h('td', { class: 'code' });
    if (range && (range.prefix || range.suffix)) {
      var end = text.length - range.suffix;
      code.appendChild(document.createTextNode(text.slice(0, range.prefix)));
      if (end > range.prefix) code.appendChild(h('mark', { text: text.slice(range.prefix, end) }));
      code.appendChild(document.createTextNode(text.slice(Math.max(end, range.prefix))));
    } else {
      code.textContent = text;
    }
    return h('tr', { class: cls }, [
      h('td', { class: 'ln', text: String(la) }), h('td', { class: 'ln', text: String(lb) }),
      h('td', { class: 'sign', text: sign }), code
    ]);
  }

  GF.Panel = Panel;
})(typeof globalThis !== 'undefined' ? globalThis : this);
