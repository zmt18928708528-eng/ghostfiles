/* 界面模块冒烟测试：在 DOM 替身上渲染线索墙、时间线、档案面板和报告 */
load('tests/dom-shim.js');
load('js/util.js');
load('js/sha256.js');
load('js/analyzer.js');
load('js/diff.js');
load('js/demo.js');
load('js/scanner.js');
load('js/wall.js');
load('js/timeline.js');
load('js/panel.js');
load('js/report.js');

var GF = globalThis.GF;
var failures = 0, passes = 0;
function ok(c, msg) { if (c) passes++; else { failures++; print('FAIL ' + msg); } }

function allNodes(n, out) { out = out || []; n.children.forEach(function (c) { out.push(c); allNodes(c, out); }); return out; }
function noBadNumbers(root, label) {
  var bad = allNodes(root).filter(function (n) {
    return Object.keys(n.attrs).some(function (k) { return /NaN|undefined|Infinity/.test(n.attrs[k]); });
  });
  ok(bad.length === 0, label + ' 没有 NaN/undefined 属性' + (bad.length ? '：' + JSON.stringify(bad[0].attrs) : ''));
}

// 用演示数据构造记录（与 app.js 相同的流程）
var scan = GF.scanner.filterEntries(GF.demo.files.map(function (f) {
  return { file: new FakeFile(GF.util.utf8(f.content), f.path.split('/').pop(), f.mtime), path: f.path };
}));
ok(scan.skipped.length === 1 && scan.skipped[0] === '.DS_Store', '过滤 .DS_Store');
var records = scan.files.map(function (e, i) {
  return { id: 'f' + i, path: e.path, name: e.path.split('/').pop(), size: e.file.size, mtime: e.file.lastModified, file: e.file };
});
GF.analyzer.prepare(records);

var hashed = GF.analyzer.needsHash(records);
GF.scanner.hashAll(hashed).then(function () {
  ok(hashed.every(function (r) { return /^[0-9a-f]{64}$/.test(r.hash); }), '分块哈希全部完成');
  var res = GF.analyzer.index(GF.analyzer.analyze(records));

  /* 线索墙 */
  var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  document.body.appendChild(svg);
  var events = [];
  var wall = new GF.Wall(svg, {
    onNode: function (id) { events.push(['node', id]); },
    onLink: function (l) { events.push(['link', l.kind, l.from, l.to]); },
    onBackground: function () { events.push(['bg']); }
  });
  wall.render(res, { showSingles: true });
  var reps = 0, ghostsShown = 0, edges = 0;
  res.cases.forEach(function (c) {
    reps += c.repIds.length;
    c.repIds.forEach(function (id) { ghostsShown += Math.min(3, (res.ghostsByRep.get(id) || []).length); });
  });
  res.versionGroups.forEach(function (v) { edges += v.edges.length; });
  ok(svg.querySelectorAll('.card').length === reps + res.singles.length, '卡片数量 = 版本/原件 + 无关文件');
  ok(svg.querySelectorAll('.ghost').length === ghostsShown, '幽灵数量');
  ok(svg.querySelectorAll('.link-version').length === edges, '红线数量 = 版本边');
  ok(svg.querySelectorAll('.link-ghost').length === ghostsShown, '幽灵细线数量');
  ok(svg.querySelectorAll('.zone').length === res.cases.length, '案件区域数量');
  noBadNumbers(svg, '线索墙');

  // 点击卡片、连线、空白
  var card = svg.querySelector('.card');
  card.dispatch('pointerdown', { button: 0, clientX: 10, clientY: 10, pointerId: 1, target: card.firstChild });
  card.dispatch('pointerup', { button: 0, clientX: 11, clientY: 10, pointerId: 1, target: card.firstChild });
  ok(events.length === 1 && events[0][0] === 'node' && events[0][1] === card.getAttribute('data-node'), '点击卡片');
  var link = svg.querySelector('.link-version');
  var hit = link.querySelector('.hit');
  link.dispatch('pointerdown', { button: 0, clientX: 10, clientY: 10, pointerId: 1, target: hit });
  link.dispatch('pointerup', { button: 0, clientX: 10, clientY: 10, pointerId: 1, target: hit });
  ok(events[1] && events[1][0] === 'link' && events[1][1] === 'version', '点击红线');
  // 拖动卡片：位置改变、连线重算
  var before = card.getAttribute('transform');
  card.dispatch('pointerdown', { button: 0, clientX: 10, clientY: 10, pointerId: 1, target: card.firstChild });
  svg.dispatch('pointermove', { clientX: 80, clientY: 60, pointerId: 1, target: svg });
  svg.dispatch('pointerup', { clientX: 80, clientY: 60, pointerId: 1, target: svg });
  ok(card.getAttribute('transform') !== before && events.length === 2, '拖动卡片不触发点击');
  noBadNumbers(svg, '拖动后');
  svg.dispatch('pointerdown', { button: 0, clientX: 5, clientY: 5, pointerId: 1, target: svg });
  svg.dispatch('pointerup', { button: 0, clientX: 5, clientY: 5, pointerId: 1, target: svg });
  ok(events[2] && events[2][0] === 'bg', '点击空白');

  wall.focusCase(res.cases[0].id);
  ok(svg.classList.contains('focusing') && svg.querySelectorAll('.focus').length > 0, '聚焦案件');
  wall.zoom(1.5);
  noBadNumbers(svg, '缩放后');
  var snap = wall.snapshot();
  ok(snap.indexOf('<svg') === 0 && snap.indexOf('viewBox') > 0 && !/NaN/.test(snap), '线索墙快照');
  ok(!/class="[^"]*\b(focusing|focus|selected)\b/.test(snap), '快照不带聚焦/选中状态');

  /* 时间线 */
  var tlBox = document.createElement('div');
  document.body.appendChild(tlBox);
  var tl = new GF.Timeline(tlBox, { onNode: function () {}, onLink: function () {} });
  tl.render(res);
  ok(tlBox.querySelectorAll('.tl-row').length === res.cases.length, '时间线行数');
  ok(tlBox.querySelectorAll('.tl-node').length === reps, '时间线版本节点');
  ok(tlBox.querySelectorAll('.tl-ghost').length === res.stats.ghostFiles, '时间线幽灵');
  noBadNumbers(tlBox, '时间线');

  /* 档案面板 */
  var panelEl = document.createElement('aside');
  var close = document.createElement('button'); close.className = 'panel-close';
  var body = document.createElement('div'); body.className = 'panel-body';
  panelEl.appendChild(close); panelEl.appendChild(body);
  var compared = [];
  var panel = new GF.Panel(panelEl, {
    result: function () { return res; }, onSelectNode: function () {}, onCompare: function (a, b) { compared.push([a, b]); }
  });
  var thesis = res.versionGroups.filter(function (v) { return v.memberIds.length === 5; })[0];
  var ghostId = res.dupGroups[0].ghostIds[0];

  panel.showFile(ghostId);
  ok(body.textContent.indexOf('幽灵副本') >= 0, '幽灵详情');
  var btn = body.querySelector('button');
  btn.click();
  ok(compared.length === 1, '详情里的“对比”按钮');

  var e0 = thesis.edges[0];
  panel.showCompare(e0.to, e0.from, e0);
  return new Promise(function (r) { setTimeout(r, 20); }).then(function () {
    ok(body.querySelectorAll('tr.add').length > 0 && body.querySelectorAll('tr.del').length > 0, '论文 v1→v2 显示逐行差异');
    ok(body.querySelector('.diff-stats') !== null, '差异统计');
    ok(body.querySelectorAll('mark').length > 0, '行内高亮');
    var cmpCells = body.querySelector('.cmp').querySelectorAll('td');
    ok(cmpCells[0].textContent === res.byId.get(e0.from).path, '对比时较早的放在 A');

    panel.showCompare(ghostId, res.dupGroups[0].keepId);
    ok(body.textContent.indexOf('逐字节相同') >= 0, '幽灵对质结论');

    panel.showFile(thesis.memberIds[0]);
    return new Promise(function (r) { setTimeout(r, 20); });
  }).then(function () {
    ok(body.querySelector('pre') && body.querySelector('pre').textContent.indexOf('流浪猫') >= 0, '文本预览');

    /* 报告 */
    var model = GF.report.buildModel(res, { folder: GF.demo.folder, skipped: scan.skipped });
    var html = GF.report.toHTML(model, snap);
    ok(html.indexOf('<svg') > 0 && html.indexOf('线索墙快照') > 0, 'HTML 报告嵌入线索墙');
  });
}).then(function () {
  print((failures ? '❌ ' : '✅ ') + '界面冒烟测试：' + passes + ' 项通过，' + failures + ' 项失败');
  if (failures) fail('ui smoke failed');
}, function (err) {
  print('❌ 异常：' + err + '\n' + (err && err.stack));
  fail(err);
});
// jsc 只有在定时器里抛出的异常才会让进程以非零状态退出
function fail(err) { setTimeout(function () { throw new Error(String(err)); }, 0); }
