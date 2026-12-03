/* Ghost Files · 页面控制 */
(function (root) {
  'use strict';
  var GF = root.GF;
  var U = GF.util;
  var $ = function (sel) { return document.querySelector(sel); };

  var state = { result: null, folder: '', skipped: [], scanSeconds: 0, view: 'wall', busy: false };
  var wall, timeline, panel;

  /* ---------- 进度 & 提示 ---------- */

  function progress(title, detail, ratio) {
    var p = $('#progress');
    p.hidden = false;
    $('#progress-title').textContent = title;
    $('#progress-detail').textContent = detail || '';
    $('#progress-bar').style.width = ratio === undefined ? '100%' : Math.round(ratio * 100) + '%';
    $('#progress-bar').classList.toggle('indeterminate', ratio === undefined);
  }
  function hideProgress() { $('#progress').hidden = true; }
  var toastTimer;
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 4200);
  }
  function frame() { return new Promise(function (r) { requestAnimationFrame(function () { setTimeout(r, 0); }); }); }

  /* ---------- 分析流程 ---------- */

  async function runAnalysis(scan, folder) {
    if (state.busy) return;
    if (!scan.files.length) { toast('没有找到可分析的文件'); return; }
    state.busy = true;
    var t0 = performance.now();
    try {
      progress('🕯️ 收集线索…', scan.files.length + ' 个文件');
      await frame();
      // 去掉所有文件共享的根文件夹名，卡片上只显示文件夹内部的相对路径
      var root = GF.scanner.rootLabel(scan.files);
      var cut = root ? root.length + 1 : 0;
      var records = scan.files.map(function (e, i) {
        var path = e.path.slice(cut);
        return { id: 'f' + i, path: path, name: path.split('/').pop(), size: e.file.size, mtime: e.file.lastModified, file: e.file };
      });
      records.sort(function (a, b) { return a.path < b.path ? -1 : a.path > b.path ? 1 : 0; });
      records.forEach(function (r, i) { r.id = 'f' + i; });
      GF.analyzer.prepare(records);

      var toHash = GF.analyzer.needsHash(records);
      progress('🔎 采集指纹（SHA-256）…', toHash.length + ' 个同大小文件需要比对', 0);
      var last = 0;
      await GF.scanner.hashAll(toHash, function (done, total) {
        var now = performance.now();
        if (now - last < 80) return;
        last = now;
        progress('🔎 采集指纹（SHA-256）…', U.formatBytes(done) + ' / ' + U.formatBytes(total), total ? done / total : 1);
      });

      progress('🧵 比对版本线索…', '');
      await frame();
      var result = GF.analyzer.index(GF.analyzer.analyze(records));
      state.result = result;
      state.folder = folder || '未命名文件夹';
      state.skipped = scan.skipped;
      state.scanSeconds = (performance.now() - t0) / 1000;

      progress('🧷 钉上线索墙…', '');
      await frame();
      showApp();
      renderAll();
      hideProgress();
      var s = result.stats;
      toast('侦查完成，用时 ' + state.scanSeconds.toFixed(1) + ' 秒：抓到 ' + s.ghostFiles + ' 个幽灵，发现 ' + s.versionGroups + ' 条版本链');
    } catch (err) {
      console.error(err);
      hideProgress();
      toast('分析失败：' + (err && err.message ? err.message : err));
    } finally {
      state.busy = false;
    }
  }

  function showApp() {
    $('#landing').hidden = true;
    $('#app').hidden = false;
    $('#btn-export').disabled = false;
    $('#btn-new').hidden = false;
    $('.tabs').hidden = false;
  }

  function renderAll() {
    var res = state.result;
    $('#folder-name').textContent = '📂 ' + state.folder;
    renderStats(res);
    renderCaseList(res);
    panel.close();
    wall.render(res, { showSingles: $('#toggle-singles').checked });
    timeline.render(res);
    if (!res.cases.length && !$('#toggle-singles').checked && res.singles.length) {
      $('#toggle-singles').checked = true;
      wall.render(res, { showSingles: true });
    }
  }

  function renderStats(res) {
    var s = res.stats;
    var box = $('#stats');
    box.textContent = '';
    [
      ['文件', s.totalFiles, U.formatBytes(s.totalBytes), ''],
      ['幽灵', s.ghostFiles, s.dupGroups + ' 组重复', 'ghost'],
      ['可释放', U.formatBytes(s.wastedBytes), '删掉幽灵后', 'red'],
      ['版本链', s.versionGroups, s.versionFiles + ' 个文件', '']
    ].forEach(function (x) {
      box.appendChild(GF.h('div', { class: 'stat ' + x[3] }, [
        GF.h('span', { text: x[0] }), GF.h('b', { text: String(x[1]) }), GF.h('small', { text: x[2] })
      ]));
    });
    $('#singles-count').textContent = s.singles;
  }

  function renderCaseList(res) {
    var list = $('#case-list');
    list.textContent = '';
    if (!res.cases.length) {
      list.appendChild(GF.h('li', { class: 'muted', text: '没有发现重复或版本关系。' }));
      return;
    }
    res.cases.forEach(function (c) {
      var sub = c.type === 'version'
        ? c.repIds.length + ' 个版本' + (c.ghostCount ? ' · ' + c.ghostCount + ' 幽灵' : '')
        : c.ghostCount + ' 个幽灵';
      var li = GF.h('li', { class: 'case-item', 'data-case': c.id, title: c.title }, [
        GF.h('span', { class: 'case-no ' + c.type, text: ('0' + c.no).slice(-2) }),
        GF.h('span', { class: 'case-text' }, [
          GF.h('b', { text: c.title }),
          GF.h('small', { text: (c.type === 'version' ? '🧵 ' : '👻 ') + sub + (c.fuzzy ? ' · 疑似' : '') })
        ])
      ]);
      li.addEventListener('click', function () { focusCase(c.id); });
      list.appendChild(li);
    });
  }

  function focusCase(caseId) {
    document.querySelectorAll('.case-item.active').forEach(function (e) { e.classList.remove('active'); });
    var li = document.querySelector('.case-item[data-case="' + caseId + '"]');
    if (li) li.classList.add('active');
    if (state.view === 'wall') wall.focusCase(caseId);
    else timeline.scrollTo(caseId);
  }

  /* ---------- 选择 ---------- */

  function selectNode(id) {
    var res = state.result;
    if (!res.byId.has(id)) return;
    wall.select(id);
    panel.showFile(id);
    markCase(res.caseOf.get(id));
  }

  function markCase(caseId) {
    document.querySelectorAll('.case-item.active').forEach(function (e) { e.classList.remove('active'); });
    if (!caseId) return;
    var li = document.querySelector('.case-item[data-case="' + caseId + '"]');
    if (li) { li.classList.add('active'); li.scrollIntoView({ block: 'nearest' }); }
  }

  function selectLink(link) {
    var wl = wall.findLink(link.from, link.to);
    wall.select(null, wl ? wl.idx : null);
    panel.showCompare(link.from, link.to, link.edge || null);
    markCase(state.result.caseOf.get(link.to));
  }

  function compare(a, b) {
    var wl = wall.findLink(a, b);
    wall.select(null, wl ? wl.idx : null);
    panel.showCompare(a, b, wl && wl.edge ? wl.edge : null);
  }

  /* ---------- 导出 ---------- */

  async function computeEdgeStats(res) {
    var stats = new Map();
    var edges = [];
    res.versionGroups.forEach(function (vg) { edges.push.apply(edges, vg.edges); });
    edges = edges.slice(0, 300);
    for (var i = 0; i < edges.length; i++) {
      var e = edges[i];
      var a = res.byId.get(e.from), b = res.byId.get(e.to);
      if (a.size > 2e6 || b.size > 2e6) continue;
      progress('📝 整理报告…', '比对文本差异 ' + (i + 1) + ' / ' + edges.length, (i + 1) / edges.length);
      var texts = await Promise.all([GF.scanner.readText(a), GF.scanner.readText(b)]);
      if (texts[0] === null || texts[1] === null) continue;
      var d = GF.diff.diffText(texts[0], texts[1], { maxD: 1500 });
      if (!d.tooLarge) stats.set(e.from + '>' + e.to, { added: d.added, removed: d.removed, similarity: d.similarity });
    }
    return stats;
  }

  function safeName(s) { return String(s).replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 60) || 'folder'; }

  async function exportReport(fmt) {
    if (!state.result || state.busy) return;
    state.busy = true;
    try {
      var edgeStats = await computeEdgeStats(state.result);
      var model = GF.report.buildModel(state.result, {
        folder: state.folder, skipped: state.skipped, scanSeconds: state.scanSeconds
      }, edgeStats);
      var stamp = U.formatDate(Date.now()).replace(/-/g, '');
      var base = 'GhostFiles报告_' + safeName(state.folder) + '_' + stamp;
      if (fmt === 'md') GF.report.download(base + '.md', GF.report.toMarkdown(model), 'text/markdown');
      else if (fmt === 'json') GF.report.download(base + '.json', GF.report.toJSON(model), 'application/json');
      else GF.report.download(base + '.html', GF.report.toHTML(model, wall.snapshot()), 'text/html');
      toast('报告已导出：' + base + '.' + (fmt || 'html'));
    } catch (err) {
      console.error(err);
      toast('导出失败：' + (err && err.message ? err.message : err));
    } finally {
      hideProgress();
      state.busy = false;
    }
  }

  /* ---------- 输入 ---------- */

  function loadDemo() {
    var entries = GF.demo.files.map(function (f) {
      var file = new File([f.content], f.path.split('/').pop(), { type: f.type, lastModified: f.mtime });
      return { file: file, path: GF.demo.folder + '/' + f.path };
    });
    runAnalysis(GF.scanner.filterEntries(entries), GF.demo.folder);
  }

  function bindInputs() {
    var input = $('#folder-input');
    function pick() { if (!state.busy) input.click(); }
    $('#btn-pick').addEventListener('click', pick);
    $('#btn-pick-2').addEventListener('click', pick);
    $('#btn-demo').addEventListener('click', loadDemo);
    $('#btn-demo-2').addEventListener('click', loadDemo);
    input.addEventListener('change', function () {
      var scan = GF.scanner.fromFileList(input.files);
      var label = GF.scanner.rootLabel(scan.files) || '选中的文件';
      input.value = '';
      runAnalysis(scan, label);
    });

    var depth = 0;
    window.addEventListener('dragenter', function (e) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth++;
      document.body.classList.add('dragover');
    });
    window.addEventListener('dragleave', function () {
      depth = Math.max(0, depth - 1);
      if (!depth) document.body.classList.remove('dragover');
    });
    window.addEventListener('dragover', function (e) { if (hasFiles(e)) e.preventDefault(); });
    window.addEventListener('drop', function (e) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      document.body.classList.remove('dragover');
      if (state.busy) return;
      progress('🕯️ 打开文件夹…', '');
      GF.scanner.fromDataTransfer(e.dataTransfer, function (n) {
        if (n % 50 === 0) progress('🕯️ 打开文件夹…', '已找到 ' + n + ' 个文件');
      }).then(function (scan) {
        hideProgress();
        runAnalysis(scan, GF.scanner.rootLabel(scan.files) || '拖入的文件');
      }, function (err) {
        hideProgress();
        toast('读取失败：' + err);
      });
    });
  }

  function hasFiles(e) {
    var types = e.dataTransfer && e.dataTransfer.types;
    return !!types && Array.prototype.indexOf.call(types, 'Files') >= 0;
  }

  function setView(v) {
    state.view = v;
    document.querySelectorAll('.tab').forEach(function (t) { t.classList.toggle('active', t.getAttribute('data-view') === v); });
    $('#view-wall').hidden = v !== 'wall';
    $('#view-timeline').hidden = v !== 'timeline';
    if (v === 'timeline' && state.result) timeline.render(state.result);
    if (v === 'wall') wall.fit();
  }

  /* ---------- 初始化 ---------- */

  function init() {
    wall = new GF.Wall($('#wall-svg'), {
      onNode: selectNode,
      onLink: selectLink,
      onBackground: function () {
        wall.clearFocus();
        wall.select(null);
        markCase(null);
      }
    });
    timeline = new GF.Timeline($('#timeline'), { onNode: selectNode, onLink: selectLink });
    panel = new GF.Panel($('#panel'), {
      result: function () { return state.result; },
      onSelectNode: selectNode,
      onCompare: compare,
      onClose: function () { wall.select(null); }
    });

    bindInputs();
    $('#zoom-in').addEventListener('click', function () { wall.zoom(1.25); });
    $('#zoom-out').addEventListener('click', function () { wall.zoom(0.8); });
    $('#zoom-fit').addEventListener('click', function () { wall.clearFocus(); wall.fit(); });
    $('#toggle-singles').addEventListener('change', function () {
      if (state.result) wall.render(state.result, { showSingles: this.checked });
    });
    document.querySelectorAll('.tab').forEach(function (t) {
      t.addEventListener('click', function () { setView(t.getAttribute('data-view')); });
    });
    $('#btn-new').addEventListener('click', function () {
      panel.close();
      $('#app').hidden = true;
      $('#landing').hidden = false;
      $('#btn-export').disabled = true;
      $('#btn-new').hidden = true;
      $('.tabs').hidden = true;
      $('#folder-name').textContent = '';
    });

    var menu = $('#export-menu');
    $('#btn-export').addEventListener('click', function (e) {
      e.stopPropagation();
      menu.hidden = !menu.hidden;
    });
    menu.addEventListener('click', function (e) {
      var b = e.target.closest('[data-fmt]');
      if (!b) return;
      menu.hidden = true;
      exportReport(b.getAttribute('data-fmt'));
    });
    document.addEventListener('click', function () { menu.hidden = true; });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { panel.close(); menu.hidden = true; }
    });
    var resizeTimer;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () { if (state.result && state.view === 'timeline') timeline.render(state.result); }, 200);
    });

    if (/[?&]demo\b/.test(location.search)) loadDemo();
  }

  document.addEventListener('DOMContentLoaded', init);
})(typeof globalThis !== 'undefined' ? globalThis : this);
