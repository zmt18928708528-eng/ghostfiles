/* Ghost Files · 线索墙（SVG） */
(function (root) {
  'use strict';
  var GF = root.GF = root.GF || {};
  var U = GF.util;
  var NS = 'http://www.w3.org/2000/svg';

  var CW = 200, CH = 116;      // 文件卡片
  var GAP = 104;               // 版本卡片间距
  var GW = 48, GH = 58;        // 幽灵
  var GSTEP = 62;              // 幽灵间距
  var GHOST_ZONE = 112;
  var HEADER = 44;
  var PAD = 28;
  var ZONE_GAP = 44;
  var SW = 156, SH = 64;       // 无关文件小卡片
  var MAX_GHOSTS_SHOWN = 3;
  var MAX_SINGLES = 400;

  var CAT_COLORS = {
    image: '#4aa3df', doc: '#3d6fd6', sheet: '#2e9e5b', slide: '#e07b39', pdf: '#d64541', audio: '#9b59b6',
    video: '#8e44ad', archive: '#7f8c8d', text: '#b08d57', code: '#16a085', other: '#95a5a6'
  };

  var WALL_CSS = [
    '.gf-wall text{font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif}',
    '.zone-bg{fill:rgba(255,248,230,.07);stroke:rgba(60,35,15,.45);stroke-width:1.5;stroke-dasharray:7 6}',
    '.zone-title{font-family:"Kaiti SC","STKaiti","KaiTi","Songti SC",serif;font-size:21px;fill:#2b1d12;font-weight:700}',
    '.zone-sub{font-size:12px;fill:#4a3626}',
    '.zone-no{font-size:12px;font-weight:700;fill:#fff}',
    '.zone-no-bg{fill:#2b1d12}',
    '.zone-no-bg.dup{fill:#5b4fa8}',
    '.tape{fill:rgba(255,236,170,.85)}',
    '.paper{fill:#fffdf6;stroke:#d9cfb8;stroke-width:1}',
    '.name{font-size:14px;font-weight:600;fill:#2a2118}',
    '.dir{font-size:11.5px;fill:#8b7b66}',
    '.meta{font-size:11.5px;fill:#5a4b3a}',
    '.tagt{font-size:11px;fill:#a0392b;font-weight:600}',
    '.icon{font-size:22px}',
    '.stamp rect{fill:rgba(255,255,255,.6);stroke:#c0392b;stroke-width:2}',
    '.stamp text{fill:#c0392b;font-size:12px;font-weight:800;letter-spacing:1px}',
    '.stamp.keep rect{stroke:#2e6fb7}.stamp.keep text{fill:#2e6fb7}',
    '.yarn{fill:none;stroke:#c0262d;stroke-width:2.6;stroke-linecap:round}',
    '.yarn.fuzzy{stroke-dasharray:8 6}',
    '.thread{fill:none;stroke:#f4f1ff;stroke-width:1.8;stroke-dasharray:3 4}',
    '.hit{fill:none;stroke:rgba(0,0,0,0);stroke-width:18;cursor:pointer}',
    '.link-label rect{fill:#fff6d8;stroke:#c0262d;stroke-width:1}',
    '.link-label text{font-size:11px;fill:#8b1a1f;font-weight:700}',
    '.link:hover .yarn{stroke-width:4}',
    '.ghost .body{fill:rgba(246,244,255,.93);stroke:#b7b0e6;stroke-width:1.2}',
    '.ghost .eye{fill:#2a2540}',
    '.ghost .blush{fill:#ffb3c7;opacity:.7}',
    '.glabel{font-size:11px;fill:#fbf9ff;paint-order:stroke;stroke:#3a2716;stroke-width:3px;stroke-linejoin:round}',
    '.more .body{fill:rgba(246,244,255,.55)}',
    '.more text{font-size:13px;font-weight:700;fill:#3a2f6b}',
    '.pin{fill:#d63031;stroke:#7d1d1d;stroke-width:1}',
    '.pin-hi{fill:#fff;opacity:.65}',
    '.node{cursor:grab}',
    '.node.selected .paper{stroke:#c0262d;stroke-width:3}',
    '.node.selected .body{stroke:#c0262d;stroke-width:2.5}',
    '.link.selected .yarn{stroke-width:4.5}',
    '.link.selected .thread{stroke:#ffe27a;stroke-width:2.6}',
    '.single .paper{fill:#efe7d6}',
    '.section-title{font-family:"Kaiti SC","STKaiti","KaiTi",serif;font-size:22px;fill:#2b1d12;font-weight:700}',
    '.focusing .zone:not(.focus),.focusing .node:not(.focus),.focusing .link:not(.focus),.focusing .pinwrap:not(.focus){opacity:.16}',
    '@keyframes gf-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}',
    '.float{animation:gf-float 3.4s ease-in-out infinite}',
    '.node:nth-child(3n) .float{animation-delay:-1.1s}.node:nth-child(3n+1) .float{animation-delay:-2.2s}'
  ].join('\n');

  var GHOST_PATH = 'M0,24 A24,24 0 0 1 48,24 L48,56 L40,49 L32,56 L24,49 L16,56 L8,49 L0,56 Z';

  function el(tag, attrs, parent, text) {
    var e = document.createElementNS(NS, tag);
    if (attrs) for (var k in attrs) if (attrs[k] !== undefined && attrs[k] !== null) e.setAttribute(k, attrs[k]);
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }

  function seededRot(id) {
    var h = 0;
    for (var i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
    return ((Math.abs(h) % 1000) / 1000 - 0.5) * 4.4;
  }

  function Wall(svg, handlers) {
    this.svg = svg;
    this.h = handlers || {};
    this.view = { x: 40, y: 40, k: 1 };
    this.nodes = new Map();
    this.links = [];
    this.bounds = { x: 0, y: 0, w: 1000, h: 600 };
    svg.classList.add('gf-wall');
    svg.setAttribute('xmlns', NS);
    var defs = el('defs', null, svg);
    var style = el('style', null, defs);
    style.textContent = WALL_CSS;
    var f = el('filter', { id: 'gf-shadow', x: '-20%', y: '-20%', width: '140%', height: '150%' }, defs);
    el('feDropShadow', { dx: 1.5, dy: 4, stdDeviation: 3.5, 'flood-color': '#2b1608', 'flood-opacity': 0.4 }, f);
    var g = el('filter', { id: 'gf-glow', x: '-40%', y: '-40%', width: '180%', height: '180%' }, defs);
    el('feGaussianBlur', { stdDeviation: 3.2, result: 'b' }, g);
    var m = el('feMerge', null, g);
    el('feMergeNode', { in: 'b' }, m);
    el('feMergeNode', { in: 'SourceGraphic' }, m);
    var pat = el('pattern', { id: 'gf-cork', width: 22, height: 22, patternUnits: 'userSpaceOnUse' }, defs);
    el('rect', { width: 22, height: 22, fill: '#b98a5a' }, pat);
    el('circle', { cx: 4, cy: 5, r: 1.3, fill: '#a77848' }, pat);
    el('circle', { cx: 15, cy: 14, r: 1.6, fill: '#c99a68' }, pat);
    el('circle', { cx: 9, cy: 18, r: 1, fill: '#9c6e40' }, pat);

    this.viewport = el('g', { class: 'viewport' }, svg);
    this.layerZones = el('g', { class: 'layer-zones' }, this.viewport);
    // 线在纸下面：只在卡片之间露出来，图钉画在最上层
    this.layerLinks = el('g', { class: 'layer-links' }, this.viewport);
    this.layerCards = el('g', { class: 'layer-cards' }, this.viewport);
    this.layerGhosts = el('g', { class: 'layer-ghosts' }, this.viewport);
    this.layerPins = el('g', { class: 'layer-pins' }, this.viewport);
    this._bind();
  }

  /* ---------- 布局与绘制 ---------- */

  Wall.prototype.render = function (result, opts) {
    opts = opts || {};
    this.result = result;
    var self = this;
    [this.layerZones, this.layerCards, this.layerLinks, this.layerGhosts, this.layerPins].forEach(function (l) {
      while (l.firstChild) l.removeChild(l.firstChild);
    });
    this.nodes.clear();
    this.links = [];
    this.zones = new Map();
    this.svg.classList.remove('focusing');

    var byId = result.byId;
    var vgById = result.vgById;

    // 1. 每个案件内部布局
    var layouts = result.cases.map(function (c) {
      var reps = c.repIds.map(function (id) { return byId.get(id); });
      var hasGhost = reps.some(function (r) { return result.ghostsByRep.has(r.id); });
      var topY = HEADER + (hasGhost ? GHOST_ZONE : 0);
      var x = 0;
      var items = [];
      reps.forEach(function (r) {
        var ghosts = result.ghostsByRep.get(r.id) || [];
        var shown = ghosts.slice(0, MAX_GHOSTS_SHOWN);
        var extra = ghosts.length - shown.length;
        var gCount = shown.length + (extra > 0 ? 1 : 0);
        var gWidth = gCount ? gCount * GSTEP - (GSTEP - GW) : 0;
        var slotW = Math.max(CW, gWidth);
        var cardX = x + (slotW - CW) / 2;
        items.push({ kind: 'card', id: r.id, x: cardX, y: topY });
        var gx = x + (slotW - gWidth) / 2;
        shown.forEach(function (gid, j) {
          items.push({ kind: 'ghost', id: gid, rep: r.id, x: gx + j * GSTEP, y: HEADER + 6 });
        });
        if (extra > 0) {
          items.push({ kind: 'more', id: 'more:' + r.id, rep: r.id, count: extra, x: gx + shown.length * GSTEP, y: HEADER + 6 });
        }
        x += slotW + GAP;
      });
      var titleW = U.textUnits(c.title) * 21 + 90;
      return { c: c, items: items, w: Math.max(x - GAP, titleW, 240), h: topY + CH };
    });

    // 2. 货架式排版
    var widest = layouts.reduce(function (m, l) { return Math.max(m, l.w); }, 0);
    var maxW = Math.max(1500, widest + PAD * 2);
    var cx = 0, cy = 0, rowH = 0;
    layouts.forEach(function (l) {
      var zw = l.w + PAD * 2, zh = l.h + PAD * 2;
      if (cx > 0 && cx + zw > maxW) { cx = 0; cy += rowH + ZONE_GAP; rowH = 0; }
      l.ox = cx + PAD;
      l.oy = cy + PAD;
      l.zone = { x: cx, y: cy, w: zw, h: zh };
      cx += zw + ZONE_GAP;
      rowH = Math.max(rowH, zh);
    });
    var contentBottom = layouts.length ? cy + rowH : 0;

    // 3. 绘制案件
    layouts.forEach(function (l) {
      var c = l.c;
      self._drawZone(l);
      l.items.forEach(function (it) {
        var x = l.ox + it.x, y = l.oy + it.y;
        if (it.kind === 'card') self._drawCard(byId.get(it.id), x, y, c);
        else if (it.kind === 'ghost') self._drawGhost(byId.get(it.id), x, y, c, it.rep);
        else self._drawMore(it, x, y, c);
      });
      // 版本红线
      if (c.versionGroupId) {
        var vg = vgById.get(c.versionGroupId);
        vg.edges.forEach(function (e) {
          self._addLink({ kind: 'version', from: e.from, to: e.to, edge: e, caseId: c.id, fuzzy: e.fuzzy });
        });
      }
      // 幽灵细线
      l.items.forEach(function (it) {
        if (it.kind === 'ghost' || it.kind === 'more') {
          self._addLink({ kind: 'ghost', from: it.id, to: it.rep, caseId: c.id, more: it.kind === 'more' });
        }
      });
    });

    // 4. 无关文件
    var maxX = layouts.reduce(function (m, l) { return Math.max(m, l.zone.x + l.zone.w); }, 0);
    var bottom = contentBottom;
    if (opts.showSingles && result.singles.length) {
      var sy = contentBottom + (layouts.length ? 70 : 0);
      el('text', { class: 'section-title', x: 0, y: sy }, this.layerZones,
        '无关文件 · ' + result.singles.length + ' 个（没有发现重复或版本关系）');
      var perRow = Math.max(4, Math.floor(Math.max(maxX, 1200) / (SW + 18)));
      var list = result.singles.slice(0, MAX_SINGLES);
      list.forEach(function (id, i) {
        var col = i % perRow, row = Math.floor(i / perRow);
        self._drawSingle(byId.get(id), col * (SW + 18), sy + 24 + row * (SH + 18));
      });
      bottom = sy + 24 + Math.ceil(list.length / perRow) * (SH + 18);
      maxX = Math.max(maxX, perRow * (SW + 18));
    }

    this.bounds = { x: -20, y: -20, w: Math.max(maxX, 400) + 40, h: Math.max(bottom, 200) + 40 };
    this.fit();
  };

  Wall.prototype._drawZone = function (l) {
    var c = l.c;
    var z = el('g', { class: 'zone', 'data-case': c.id }, this.layerZones);
    el('rect', { class: 'zone-bg', x: l.zone.x, y: l.zone.y, width: l.zone.w, height: l.zone.h, rx: 16 }, z);
    var tx = l.zone.x + PAD, ty = l.zone.y + PAD;
    el('rect', { class: 'tape', x: tx - 10, y: ty - 6, width: 46, height: 22, transform: 'rotate(-6 ' + tx + ' ' + ty + ')' }, z);
    el('rect', { class: 'zone-no-bg' + (c.type === 'duplicate' ? ' dup' : ''), x: tx, y: ty - 2, width: 34, height: 20, rx: 4 }, z);
    el('text', { class: 'zone-no', x: tx + 17, y: ty + 12, 'text-anchor': 'middle' }, z, ('0' + c.no).slice(-2));
    el('text', { class: 'zone-title', x: tx + 44, y: ty + 15 }, z, c.title);
    var sub = c.type === 'version'
      ? c.repIds.length + ' 个版本' + (c.ghostCount ? ' · ' + c.ghostCount + ' 个幽灵' : '') + (c.fuzzy ? ' · 疑似（名称相近）' : '')
      : c.ghostCount + ' 个幽灵副本（内容完全相同）';
    el('text', { class: 'zone-sub', x: tx + 44, y: ty + 34 }, z, sub);
    this.zones.set(c.id, { el: z, box: l.zone });
  };

  function cardBase(self, rec, x, y, w, h, cls, caseId) {
    var rot = seededRot(rec.id);
    var g = el('g', { class: 'node ' + cls, 'data-node': rec.id }, self.layerCards);
    if (caseId) g.setAttribute('data-case', caseId);
    var inner = el('g', { transform: 'rotate(' + rot.toFixed(2) + ' ' + w / 2 + ' ' + h / 2 + ')' }, g);
    el('rect', { class: 'paper', width: w, height: h, rx: 3, filter: 'url(#gf-shadow)' }, inner);
    var cat = U.category(rec.ext);
    el('rect', { width: w, height: 5, fill: CAT_COLORS[cat] }, inner);
    var pinWrap = el('g', { class: 'pinwrap', 'data-node': rec.id }, self.layerPins);
    if (caseId) pinWrap.setAttribute('data-case', caseId);
    el('circle', { class: 'pin', cx: 0, cy: 0, r: 7 }, pinWrap);
    el('circle', { class: 'pin-hi', cx: -2.2, cy: -2.4, r: 2.2 }, pinWrap);
    var node = { id: rec.id, kind: cls, x: x, y: y, w: w, h: h, g: g, pin: pinWrap, links: [], caseId: caseId };
    self.nodes.set(rec.id, node);
    placeNode(node);
    return { node: node, inner: inner, cat: cat };
  }

  Wall.prototype._drawCard = function (rec, x, y, c) {
    var r = cardBase(this, rec, x, y, CW, CH, 'card', c.id);
    var inner = r.inner;
    el('title', null, inner, rec.path);
    el('text', { class: 'icon', x: 12, y: 40 }, inner, U.ICONS[r.cat]);
    var lines = splitName(rec.name, 10.5);
    el('text', { class: 'name', x: 44, y: 32 }, inner, lines[0]);
    if (lines[1]) el('text', { class: 'name', x: 44, y: 50 }, inner, lines[1]);
    var dy = lines[1] ? 14 : 0;
    el('text', { class: 'dir', x: 14, y: 56 + dy }, inner, U.truncate(rec.dir || '（根目录）', 15));
    el('text', { class: 'meta', x: 14, y: 76 + dy }, inner, U.formatBytes(rec.size) + ' · ' + U.formatDate(rec.mtime, true));
    if (rec.tag && !lines[1]) el('text', { class: 'tagt', x: 14, y: 100 }, inner, '🏷 ' + U.truncate(rec.tag, 8));
    var vg = c.versionGroupId ? this.result.vgById.get(c.versionGroupId) : null;
    if (vg && vg.latestId === rec.id) stamp(inner, '最新', CW - 50, CH - 26, false);
    else if (this.result.ghostsByRep.has(rec.id)) stamp(inner, '原件', CW - 50, CH - 26, true);
  };

  /** 长文件名拆成两行：优先在分隔符或扩展名前断开，第二行放不下时中间省略 */
  function nameUnits(ch) { return ch.charCodeAt(0) > 0x2e80 ? 1 : 0.64; }
  function splitName(name, units) {
    var total = 0, i;
    for (i = 0; i < name.length; i++) total += nameUnits(name[i]);
    if (total <= units) return [name];
    var fit = 0, u = 0;
    for (i = 0; i < name.length; i++) {
      u += nameUnits(name[i]);
      if (u > units) break;
      fit = i + 1;
    }
    var cut = fit;
    var dot = name.lastIndexOf('.');
    for (i = fit; i > fit * 0.4; i--) {
      var ch = name[i - 1];
      if (ch === '_' || ch === '-' || ch === ' ' || ch === '·') { cut = i; break; }
      if (i === dot && i < fit) { cut = i; break; }
    }
    var rest = name.slice(cut);
    return [name.slice(0, cut), U.truncateMiddle(rest, units * 0.92)];
  }

  function stamp(parent, text, x, y, keep) {
    var s = el('g', { class: 'stamp' + (keep ? ' keep' : ''), transform: 'translate(' + x + ' ' + y + ') rotate(-8)' }, parent);
    el('rect', { width: 40, height: 18, rx: 3 }, s);
    el('text', { x: 20, y: 13.5, 'text-anchor': 'middle' }, s, text);
  }

  Wall.prototype._drawSingle = function (rec, x, y) {
    var r = cardBase(this, rec, x, y, SW, SH, 'card single', null);
    el('title', null, r.inner, rec.path);
    el('text', { class: 'icon', x: 10, y: 38, style: 'font-size:18px' }, r.inner, U.ICONS[r.cat]);
    el('text', { class: 'name', x: 36, y: 30, style: 'font-size:12.5px' }, r.inner, U.truncateMiddle(rec.name, 8.5));
    el('text', { class: 'meta', x: 36, y: 49, style: 'font-size:10.5px' }, r.inner, U.formatBytes(rec.size) + ' · ' + U.formatDate(rec.mtime));
  };

  function ghostShape(parent) {
    var f = el('g', { class: 'float' }, parent);
    el('path', { class: 'body', d: GHOST_PATH, filter: 'url(#gf-glow)' }, f);
    el('ellipse', { class: 'eye', cx: 17, cy: 24, rx: 3.6, ry: 4.6 }, f);
    el('ellipse', { class: 'eye', cx: 31, cy: 24, rx: 3.6, ry: 4.6 }, f);
    el('ellipse', { class: 'blush', cx: 11, cy: 32, rx: 3.5, ry: 2 }, f);
    el('ellipse', { class: 'blush', cx: 37, cy: 32, rx: 3.5, ry: 2 }, f);
    el('ellipse', { class: 'eye', cx: 24, cy: 34, rx: 3, ry: 2.2 }, f);
    return f;
  }

  Wall.prototype._drawGhost = function (rec, x, y, c, repId) {
    var g = el('g', { class: 'node ghost', 'data-node': rec.id, 'data-case': c.id }, this.layerGhosts);
    el('title', null, g, '幽灵副本：' + rec.path);
    ghostShape(g);
    var rep = this.result.byId.get(repId);
    var label = rep && rep.name === rec.name ? (rec.dir || '（根目录）')
      : (rec.tokens && rec.tokens.length ? rec.tokens[rec.tokens.length - 1] : rec.name);
    el('text', { class: 'glabel', x: GW / 2, y: GH + 13, 'text-anchor': 'middle' }, g, U.truncateMiddle(label, 5.6));
    var node = { id: rec.id, kind: 'ghost', x: x, y: y, w: GW, h: GH, g: g, links: [], caseId: c.id };
    this.nodes.set(rec.id, node);
    placeNode(node);
  };

  Wall.prototype._drawMore = function (it, x, y, c) {
    var g = el('g', { class: 'node ghost more', 'data-node': it.id, 'data-case': c.id }, this.layerGhosts);
    var f = el('g', { class: 'float' }, g);
    el('path', { class: 'body', d: GHOST_PATH }, f);
    el('text', { x: GW / 2, y: 33, 'text-anchor': 'middle' }, f, '+' + it.count);
    el('text', { class: 'glabel', x: GW / 2, y: GH + 13, 'text-anchor': 'middle' }, g, '还有幽灵');
    var node = { id: it.id, kind: 'more', rep: it.rep, x: x, y: y, w: GW, h: GH, g: g, links: [], caseId: c.id };
    this.nodes.set(it.id, node);
    placeNode(node);
  };

  function placeNode(n) {
    n.g.setAttribute('transform', 'translate(' + n.x + ' ' + n.y + ')');
    if (n.pin) {
      var a = anchor(n);
      n.pin.setAttribute('transform', 'translate(' + a.x + ' ' + a.y + ')');
    }
  }

  function anchor(n) {
    if (n.kind === 'ghost' || n.kind === 'more') return { x: n.x + GW / 2, y: n.y + GH - 6 };
    return { x: n.x + n.w / 2, y: n.y + 8 };
  }

  Wall.prototype._addLink = function (spec) {
    var a = this.nodes.get(spec.from), b = this.nodes.get(spec.to);
    if (!a || !b) return;
    var g = el('g', { class: 'link link-' + spec.kind, 'data-link': this.links.length, 'data-case': spec.caseId }, this.layerLinks);
    var link = {
      idx: this.links.length, kind: spec.kind, from: spec.from, to: spec.to, edge: spec.edge, more: spec.more,
      caseId: spec.caseId, g: g,
      path: el('path', { class: spec.kind === 'version' ? 'yarn' + (spec.fuzzy ? ' fuzzy' : '') : 'thread' }, g),
      hit: el('path', { class: 'hit' }, g)
    };
    if (spec.kind === 'version') {
      link.label = el('g', { class: 'link-label' }, g);
      var txt = (spec.fuzzy ? '疑似 ' : '相似 ') + Math.round(spec.edge.score * 100) + '%';
      var w = U.textUnits(txt) * 11 + 12;
      el('rect', { x: -w / 2, y: -10, width: w, height: 19, rx: 3 }, link.label);
      el('text', { x: 0, y: 4, 'text-anchor': 'middle' }, link.label, txt);
      el('title', null, g, '点击查看差异');
    } else {
      el('title', null, g, spec.more ? '点击查看全部幽灵' : '内容完全相同 · 点击对比');
    }
    a.links.push(link);
    b.links.push(link);
    this.links.push(link);
    this._routeLink(link);
  };

  Wall.prototype._routeLink = function (link) {
    var a = anchor(this.nodes.get(link.from)), b = anchor(this.nodes.get(link.to));
    var d;
    if (link.kind === 'version') {
      // 三次曲线：线从纸下穿出，在卡片之间自然下垂
      var dx = b.x - a.x;
      var dist = Math.hypot(dx, b.y - a.y);
      var sag = Math.min(110, 40 + dist * 0.18);
      var c1x = a.x + dx * 0.3, c2x = b.x - dx * 0.3;
      var c1y = a.y + sag, c2y = b.y + sag;
      d = 'M' + a.x + ' ' + a.y + ' C' + c1x + ' ' + c1y + ' ' + c2x + ' ' + c2y + ' ' + b.x + ' ' + b.y;
      var lx = 0.125 * a.x + 0.375 * c1x + 0.375 * c2x + 0.125 * b.x;
      var ly = 0.125 * a.y + 0.375 * c1y + 0.375 * c2y + 0.125 * b.y;
      link.label.setAttribute('transform', 'translate(' + lx + ' ' + ly + ')');
    } else {
      var cx = (a.x + b.x) / 2 + (b.x > a.x ? -8 : 8), cy = (a.y + b.y) / 2;
      d = 'M' + a.x + ' ' + a.y + ' Q' + cx + ' ' + cy + ' ' + b.x + ' ' + b.y;
    }
    link.path.setAttribute('d', d);
    link.hit.setAttribute('d', d);
  };

  /* ---------- 视图 ---------- */

  Wall.prototype._apply = function () {
    var v = this.view;
    this.viewport.setAttribute('transform', 'translate(' + v.x + ' ' + v.y + ') scale(' + v.k + ')');
  };

  Wall.prototype.fitBox = function (box, maxK) {
    var r = this.svg.getBoundingClientRect();
    var W = r.width || 1000, H = r.height || 600;
    var k = Math.min(W / box.w, H / box.h, maxK || 1.15) * 0.94;
    k = Math.max(0.08, k);
    this.view = { k: k, x: (W - box.w * k) / 2 - box.x * k, y: (H - box.h * k) / 2 - box.y * k };
    this._apply();
  };

  Wall.prototype.fit = function () { this.fitBox(this.bounds); };

  Wall.prototype.zoom = function (factor, cx, cy) {
    var r = this.svg.getBoundingClientRect();
    if (cx === undefined) { cx = r.width / 2; cy = r.height / 2; }
    var v = this.view;
    var k = Math.min(4, Math.max(0.06, v.k * factor));
    v.x = cx - (cx - v.x) * (k / v.k);
    v.y = cy - (cy - v.y) * (k / v.k);
    v.k = k;
    this._apply();
  };

  Wall.prototype.focusCase = function (caseId) {
    this.clearFocus();
    var z = this.zones && this.zones.get(caseId);
    if (!z) return;
    this.svg.classList.add('focusing');
    this.svg.querySelectorAll('[data-case="' + caseId + '"]').forEach(function (e) { e.classList.add('focus'); });
    this.fitBox(z.box, 1.3);
  };

  Wall.prototype.clearFocus = function () {
    this.svg.classList.remove('focusing');
    this.svg.querySelectorAll('.focus').forEach(function (e) { e.classList.remove('focus'); });
  };

  Wall.prototype.select = function (nodeId, linkIdx) {
    this.svg.querySelectorAll('.selected').forEach(function (e) { e.classList.remove('selected'); });
    if (nodeId) {
      var n = this.nodes.get(nodeId);
      if (n) n.g.classList.add('selected');
    }
    if (linkIdx !== undefined && linkIdx !== null && this.links[linkIdx]) this.links[linkIdx].g.classList.add('selected');
  };

  /** 找到连接 a、b 的线并选中 */
  Wall.prototype.findLink = function (a, b) {
    for (var i = 0; i < this.links.length; i++) {
      var l = this.links[i];
      if ((l.from === a && l.to === b) || (l.from === b && l.to === a)) return l;
    }
    return null;
  };

  /* ---------- 交互 ---------- */

  Wall.prototype._toLocal = function (e) {
    var r = this.svg.getBoundingClientRect();
    return { x: (e.clientX - r.left - this.view.x) / this.view.k, y: (e.clientY - r.top - this.view.y) / this.view.k };
  };

  Wall.prototype._bind = function () {
    var self = this, svg = this.svg;
    var drag = null;

    svg.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      var nodeEl = e.target.closest('[data-node]');
      var linkEl = e.target.closest('[data-link]');
      var p = { x: e.clientX, y: e.clientY };
      if (nodeEl) {
        var n = self.nodes.get(nodeEl.getAttribute('data-node'));
        var loc = self._toLocal(e);
        drag = { type: 'node', node: n, start: p, dx: loc.x - n.x, dy: loc.y - n.y, moved: false };
        n.g.parentNode.appendChild(n.g); // 置顶
      } else if (linkEl) {
        drag = { type: 'link', link: self.links[+linkEl.getAttribute('data-link')], start: p, moved: false };
      } else {
        drag = { type: 'pan', start: p, vx: self.view.x, vy: self.view.y, moved: false };
      }
      svg.setPointerCapture(e.pointerId);
    });

    svg.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var dx = e.clientX - drag.start.x, dy = e.clientY - drag.start.y;
      if (!drag.moved && Math.abs(dx) + Math.abs(dy) > 4) {
        drag.moved = true;
        svg.classList.add('dragging');
      }
      if (!drag.moved) return;
      if (drag.type === 'node') {
        var loc = self._toLocal(e);
        drag.node.x = loc.x - drag.dx;
        drag.node.y = loc.y - drag.dy;
        placeNode(drag.node);
        drag.node.links.forEach(function (l) { self._routeLink(l); });
      } else if (drag.type === 'pan') {
        self.view.x = drag.vx + dx;
        self.view.y = drag.vy + dy;
        self._apply();
      }
    });

    function end(e) {
      if (!drag) return;
      var d = drag;
      drag = null;
      svg.classList.remove('dragging');
      try { svg.releasePointerCapture(e.pointerId); } catch (err) { /* 已释放 */ }
      if (d.moved || e.type === 'pointercancel') return;
      if (d.type === 'node') {
        if (d.node.kind === 'more') { if (self.h.onNode) self.h.onNode(d.node.rep); }
        else if (self.h.onNode) self.h.onNode(d.node.id);
      } else if (d.type === 'link') {
        if (d.link.more) { if (self.h.onNode) self.h.onNode(d.link.to); }
        else if (self.h.onLink) self.h.onLink(d.link);
      } else if (self.h.onBackground) self.h.onBackground();
    }
    svg.addEventListener('pointerup', end);
    svg.addEventListener('pointercancel', end);

    svg.addEventListener('wheel', function (e) {
      e.preventDefault();
      var r = svg.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) {
        self.zoom(Math.exp(-e.deltaY * 0.01), e.clientX - r.left, e.clientY - r.top);
      } else {
        var unit = e.deltaMode === 1 ? 16 : 1;
        self.view.x -= e.deltaX * unit;
        self.view.y -= e.deltaY * unit;
        self._apply();
      }
    }, { passive: false });

    // Safari 触控板捏合
    var gestureK = 1;
    svg.addEventListener('gesturestart', function (e) { e.preventDefault(); gestureK = 1; });
    svg.addEventListener('gesturechange', function (e) {
      e.preventDefault();
      var r = svg.getBoundingClientRect();
      self.zoom(e.scale / gestureK, e.clientX - r.left, e.clientY - r.top);
      gestureK = e.scale;
    });

    svg.addEventListener('dblclick', function (e) {
      if (!e.target.closest('[data-node],[data-link]')) self.fit();
    });
  };

  /** 导出报告用：生成独立的 SVG 字符串 */
  Wall.prototype.snapshot = function () {
    var clone = this.svg.cloneNode(true);
    clone.classList.remove('focusing', 'dragging');
    clone.querySelectorAll('.focus,.selected').forEach(function (e) { e.classList.remove('focus', 'selected'); });
    var b = this.bounds;
    clone.setAttribute('viewBox', b.x + ' ' + b.y + ' ' + b.w + ' ' + b.h);
    clone.setAttribute('width', b.w);
    clone.setAttribute('height', b.h);
    clone.removeAttribute('style');
    var vp = clone.querySelector('.viewport');
    vp.removeAttribute('transform');
    var bg = document.createElementNS(NS, 'rect');
    bg.setAttribute('x', b.x); bg.setAttribute('y', b.y);
    bg.setAttribute('width', b.w); bg.setAttribute('height', b.h);
    bg.setAttribute('fill', 'url(#gf-cork)');
    clone.insertBefore(bg, vp);
    return new XMLSerializer().serializeToString(clone);
  };

  GF.Wall = Wall;
})(typeof globalThis !== 'undefined' ? globalThis : this);
