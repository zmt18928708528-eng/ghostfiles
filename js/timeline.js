/* Ghost Files · 时间线视图：每个案件一条时间轴，展示版本演变和幽灵出现的时间 */
(function (root) {
  'use strict';
  var GF = root.GF = root.GF || {};
  var U = GF.util;
  var NS = 'http://www.w3.org/2000/svg';

  function el(tag, attrs, parent, text) {
    var e = document.createElementNS(NS, tag);
    if (attrs) for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function div(cls, parent, text) {
    var d = document.createElement('div');
    d.className = cls;
    if (text !== undefined) d.textContent = text;
    if (parent) parent.appendChild(d);
    return d;
  }

  var H = 200, AXIS = 104, L = 70, R = 70;

  function Timeline(container, handlers) {
    this.c = container;
    this.h = handlers || {};
    this.rows = new Map();
  }

  Timeline.prototype.render = function (result) {
    this.result = result;
    this.c.textContent = '';
    this.rows.clear();
    if (!result.cases.length) {
      div('tl-empty', this.c, '没有发现版本或重复关系，这个文件夹很整洁 ✨');
      return;
    }
    var width = Math.max(640, this.c.clientWidth - 48);
    var self = this;
    result.cases.forEach(function (c) { self._row(c, width); });
  };

  Timeline.prototype._row = function (c, W) {
    var res = this.result, self = this;
    var row = div('tl-row', this.c);
    row.setAttribute('data-case', c.id);
    var head = div('tl-head', row);
    var no = div('tl-no' + (c.type === 'duplicate' ? ' dup' : ''), head, ('0' + c.no).slice(-2));
    no.title = c.type === 'version' ? '版本案件' : '重复案件';
    div('tl-title', head, c.title);

    var reps = c.repIds.map(function (id) { return res.byId.get(id); });
    var ghosts = [];
    reps.forEach(function (r) {
      (res.ghostsByRep.get(r.id) || []).forEach(function (g) { ghosts.push({ g: res.byId.get(g), rep: r }); });
    });
    var times = reps.map(function (r) { return r.mtime; }).concat(ghosts.map(function (x) { return x.g.mtime; }));
    var t0 = Math.min.apply(null, times), t1 = Math.max.apply(null, times);
    var span = t1 - t0;
    var sub = (c.type === 'version' ? reps.length + ' 个版本' : '1 份原件') +
      (ghosts.length ? ' · ' + ghosts.length + ' 个幽灵' : '') + ' · 跨度 ' + (span ? U.formatDuration(span) : '同一时刻');
    div('tl-sub', head, sub);

    var svg = el('svg', { width: W, height: H, class: 'tl-svg' });
    row.appendChild(svg);
    var inner = W - L - R;
    // 所有事件按时间排序后统一定位；时间相同或跨度为 0 时均匀分布
    var events = reps.map(function (r, i) { return { kind: 'rep', rec: r, i: i }; })
      .concat(ghosts.map(function (x) { return { kind: 'ghost', rec: x.g, rep: x.rep }; }));
    events.sort(function (a, b) { return a.rec.mtime - b.rec.mtime; });
    events.forEach(function (e, i) {
      e.x = span ? L + ((e.rec.mtime - t0) / span) * inner : L + (events.length > 1 ? (i / (events.length - 1)) * inner : inner / 2);
    });
    // 防止重叠：相邻点至少隔 26px
    for (var i = 1; i < events.length; i++) {
      if (events[i].x - events[i - 1].x < 26) events[i].x = events[i - 1].x + 26;
    }

    // 超出右边界时从右往左推回；实在放不下才加宽
    var MIN_GAP = 26;
    if (events.length && events[events.length - 1].x > W - R) {
      events[events.length - 1].x = W - R;
      for (var j = events.length - 2; j >= 0; j--) {
        events[j].x = Math.min(events[j].x, events[j + 1].x - MIN_GAP);
      }
      if (events[0].x < L) {
        var shift = L - events[0].x;
        events.forEach(function (ev) { ev.x += shift; });
        W += shift;
        svg.setAttribute('width', W);
      }
    }
    var pos = new Map();
    events.forEach(function (e) { pos.set(e.rec.id, e.x); });

    el('line', { class: 'tl-axis', x1: L - 30, y1: AXIS, x2: W - R + 30, y2: AXIS }, svg);
    el('text', { class: 'tl-date', x: L, y: H - 6, 'text-anchor': 'middle' }, svg, U.formatDate(t0));
    if (span) el('text', { class: 'tl-date', x: W - R, y: H - 6, 'text-anchor': 'middle' }, svg, U.formatDate(t1));

    // 版本之间的红线（可点击查看差异）
    if (c.versionGroupId) {
      var vg = res.vgById.get(c.versionGroupId);
      vg.edges.forEach(function (e) {
        var x1 = pos.get(e.from), x2 = pos.get(e.to);
        var g = el('g', { class: 'tl-seg' + (e.fuzzy ? ' fuzzy' : '') }, svg);
        el('line', { class: 'tl-seg-line', x1: x1, y1: AXIS, x2: x2, y2: AXIS }, g);
        el('line', { class: 'tl-seg-hit', x1: x1, y1: AXIS, x2: x2, y2: AXIS }, g);
        el('title', null, g, '点击查看差异');
        g.addEventListener('click', function () { if (self.h.onLink) self.h.onLink({ kind: 'version', from: e.from, to: e.to, edge: e }); });
      });
    }

    // 版本节点：标签上下交替，离上一个同侧标签太近时换到外层
    var lastX = { up: [-1e9, -1e9], down: [-1e9, -1e9] };
    var side = 'up';
    var vgLatest = c.versionGroupId ? res.vgById.get(c.versionGroupId).latestId : null;
    events.forEach(function (e) {
      if (e.kind !== 'rep') return;
      var lane = 0;
      if (e.x - lastX[side][0] < 120) {
        if (e.x - lastX[side][1] >= 120) lane = 1;
        else { side = side === 'up' ? 'down' : 'up'; lane = (e.x - lastX[side][0] < 120) ? 1 : 0; }
      }
      lastX[side][lane] = e.x;
      var g = el('g', { class: 'tl-node' + (e.rec.id === vgLatest ? ' latest' : ''), 'data-id': e.rec.id }, svg);
      var dy = side === 'up' ? -(40 + lane * 32) : (34 + lane * 32);
      el('line', { class: 'tl-stem', x1: e.x, y1: AXIS, x2: e.x, y2: AXIS + dy + (side === 'up' ? 6 : -14) }, g);
      el('circle', { class: 'tl-dot', cx: e.x, cy: AXIS, r: 8 }, g);
      var label = e.rec.tag || (c.type === 'version' ? '初版' : '原件');
      if (c.type === 'version' && e.rec.id === vgLatest) label += ' ★';
      el('text', { class: 'tl-label', x: e.x, y: AXIS + dy, 'text-anchor': 'middle' }, g, U.truncate(label, 9));
      el('text', { class: 'tl-when', x: e.x, y: AXIS + dy + 13, 'text-anchor': 'middle' }, g, U.formatDate(e.rec.mtime, true));
      el('title', null, g, e.rec.path);
      g.addEventListener('click', function () { if (self.h.onNode) self.h.onNode(e.rec.id); });
      side = side === 'up' ? 'down' : 'up';
    });

    // 幽灵：轴上的小幽灵，用虚线弧连回原件
    events.forEach(function (e) {
      if (e.kind !== 'ghost') return;
      var rx = pos.get(e.rep.id);
      var g = el('g', { class: 'tl-ghost', 'data-id': e.rec.id }, svg);
      var mid = (rx + e.x) / 2;
      el('path', { class: 'tl-ghost-arc', d: 'M' + rx + ' ' + AXIS + ' Q' + mid + ' ' + (AXIS - 26) + ' ' + e.x + ' ' + (AXIS - 8) }, g);
      el('path', {
        class: 'tl-ghost-body',
        d: 'M' + (e.x - 9) + ' ' + (AXIS + 2) + ' a9 9 0 0 1 18 0 v11 l-3-3 -3 3 -3-3 -3 3 -3-3 -3 3 z'
      }, g);
      el('circle', { class: 'tl-ghost-eye', cx: e.x - 3, cy: AXIS + 2, r: 1.4 }, g);
      el('circle', { class: 'tl-ghost-eye', cx: e.x + 3, cy: AXIS + 2, r: 1.4 }, g);
      el('title', null, g, '幽灵副本：' + e.rec.path + '\n' + U.formatDate(e.rec.mtime, true));
      g.addEventListener('click', function () { if (self.h.onNode) self.h.onNode(e.rec.id); });
    });

    this.rows.set(c.id, row);
  };

  Timeline.prototype.scrollTo = function (caseId) {
    var row = this.rows.get(caseId);
    if (!row) return;
    this.c.querySelectorAll('.tl-row.focus').forEach(function (r) { r.classList.remove('focus'); });
    row.classList.add('focus');
    row.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  GF.Timeline = Timeline;
})(typeof globalThis !== 'undefined' ? globalThis : this);
