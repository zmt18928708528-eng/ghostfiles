/* Ghost Files · 整理报告（HTML / Markdown / JSON）。只给建议，不改动任何文件。 */
(function (root) {
  'use strict';
  var GF = root.GF = root.GF || {};
  var U = GF.util;
  var R = GF.report = {};

  function fileInfo(r) {
    return { path: r.path, size: r.size, mtime: r.mtime, modified: U.formatDate(r.mtime, true), tag: r.tag || '' };
  }

  /** edgeStats：Map<'fromId>toId', {added, removed, similarity}>，可选 */
  R.buildModel = function (res, meta, edgeStats) {
    edgeStats = edgeStats || new Map();
    var byId = res.byId;
    var duplicates = res.dupGroups.map(function (g) {
      return {
        hash: g.hash,
        size: g.size,
        wasted: g.wasted,
        keep: fileInfo(byId.get(g.keepId)),
        ghosts: g.ghostIds.map(function (id) { return fileInfo(byId.get(id)); })
      };
    });
    var versions = res.versionGroups.map(function (vg) {
      var files = vg.memberIds.map(function (id) {
        var f = fileInfo(byId.get(id));
        f.latest = id === vg.latestId;
        f.ghosts = (res.ghostsByRep.get(id) || []).map(function (g) { return byId.get(g).path; });
        return f;
      });
      var steps = vg.edges.map(function (e) {
        var a = byId.get(e.from), b = byId.get(e.to);
        var st = edgeStats.get(e.from + '>' + e.to) || null;
        return {
          from: a.path, to: b.path,
          sizeDelta: b.size - a.size,
          interval: U.formatDuration(b.mtime - a.mtime),
          confidence: Math.round(e.score * 100),
          fuzzy: e.fuzzy,
          added: st ? st.added : null,
          removed: st ? st.removed : null,
          similarity: st ? Math.round(st.similarity * 100) : null
        };
      });
      return {
        title: vg.title, fuzzy: vg.fuzzy, files: files, steps: steps,
        start: U.formatDate(vg.start, true), end: U.formatDate(vg.end, true),
        span: U.formatDuration(vg.end - vg.start)
      };
    });
    return {
      app: 'Ghost Files 幽灵文件侦探',
      folder: meta.folder || '未命名文件夹',
      generatedAt: U.formatDate(Date.now(), true),
      scanSeconds: meta.scanSeconds,
      stats: res.stats,
      duplicates: duplicates,
      versions: versions,
      empty: res.empty.map(function (id) { return byId.get(id).path; }),
      skipped: meta.skipped || []
    };
  };

  /* ---------- Markdown ---------- */

  function md(s) { return String(s).replace(/([\\|`*_[\]<>])/g, '\\$1'); }
  function code(s) { return '`' + String(s).replace(/`/g, "'") + '`'; }
  function signed(n) { return (n >= 0 ? '+' : '−') + U.formatBytes(Math.abs(n)); }
  function lineChange(s) {
    if (s.added === null) return '';
    return '+' + s.added + ' / −' + s.removed + ' 行，相似 ' + s.similarity + '%';
  }

  R.toMarkdown = function (m) {
    var s = m.stats, out = [];
    out.push('# 👻 Ghost Files 侦查报告：' + md(m.folder), '');
    out.push('> 生成于 ' + m.generatedAt + '。本报告只是整理建议，Ghost Files 没有修改、移动或删除任何文件。', '');
    out.push('## 案情摘要', '');
    out.push('| 指标 | 数值 |', '| --- | --- |');
    out.push('| 文件总数 | ' + s.totalFiles + '（' + U.formatBytes(s.totalBytes) + '） |');
    out.push('| 幽灵副本（完全重复） | ' + s.ghostFiles + ' 个，分布在 ' + s.dupGroups + ' 组 |');
    out.push('| 可释放空间 | ' + U.formatBytes(s.wastedBytes) + ' |');
    out.push('| 版本链 | ' + s.versionGroups + ' 条，涉及 ' + s.versionFiles + ' 个文件 |');
    out.push('| 空文件 | ' + s.emptyFiles + ' |');
    out.push('| 无关文件 | ' + s.singles + ' |', '');

    out.push('## 👻 幽灵副本（内容完全相同）', '');
    if (!m.duplicates.length) out.push('没有发现完全重复的文件。', '');
    m.duplicates.forEach(function (d, i) {
      out.push('### ' + (i + 1) + '. ' + md(d.keep.path.split('/').pop()) + ' · 可释放 ' + U.formatBytes(d.wasted), '');
      out.push('- 建议保留：' + code(d.keep.path) + '（' + d.keep.modified + '）');
      d.ghosts.forEach(function (g) { out.push('- 可删除：' + code(g.path) + '（' + g.modified + '）'); });
      out.push('- 大小 ' + U.formatBytes(d.size) + ' · SHA-256 `' + d.hash.slice(0, 16) + '…`', '');
    });

    out.push('## 🧵 版本演变', '');
    if (!m.versions.length) out.push('没有发现疑似的多版本文件。', '');
    m.versions.forEach(function (v, i) {
      out.push('### ' + (i + 1) + '. ' + md(v.title) + (v.fuzzy ? '（疑似：名称相近）' : ''), '');
      out.push(v.files.length + ' 个版本，' + v.start + ' → ' + v.end + '，跨度 ' + v.span + '。', '');
      out.push('| # | 文件 | 修改时间 | 大小 | 版本记号 | 建议 |', '| --- | --- | --- | --- | --- | --- |');
      v.files.forEach(function (f, k) {
        var advice = f.latest ? '**保留（最新）**' : '可归档';
        if (f.ghosts.length) advice += '；另有 ' + f.ghosts.length + ' 个幽灵副本';
        out.push('| ' + (k + 1) + ' | ' + md(f.path) + ' | ' + f.modified + ' | ' + U.formatBytes(f.size) + ' | ' +
          md(f.tag || '—') + ' | ' + advice + ' |');
      });
      out.push('');
      v.steps.forEach(function (st) {
        out.push('- ' + md(st.from.split('/').pop()) + ' → ' + md(st.to.split('/').pop()) + '：间隔 ' + st.interval +
          '，大小 ' + signed(st.sizeDelta) + (lineChange(st) ? '，' + lineChange(st) : '') + '，可信度 ' + st.confidence + '%');
      });
      out.push('');
    });

    if (m.empty.length) {
      out.push('## 🫥 空文件', '');
      m.empty.forEach(function (p) { out.push('- ' + code(p)); });
      out.push('');
    }
    if (m.skipped.length) out.push('_已忽略 ' + m.skipped.length + ' 个系统文件（如 .DS_Store、.git）。_', '');
    out.push('---', '由 Ghost Files 幽灵文件侦探在本地浏览器中生成，文件内容未上传。', '');
    return out.join('\n');
  };

  /* ---------- HTML ---------- */

  var e = U.escapeHtml;

  var REPORT_CSS = [
    ':root{--ink:#2a2118;--paper:#fffaf0;--red:#c0262d;--ghost:#5b4fa8}',
    'body{margin:0;background:#1d1a2b;color:var(--ink);font:15px/1.6 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif}',
    '.wrap{max-width:1080px;margin:0 auto;padding:32px 20px 60px}',
    'header{color:#f4f0ff;margin-bottom:24px}header h1{margin:0;font-size:30px}header p{margin:6px 0 0;color:#b9b1d9}',
    '.sheet{background:var(--paper);border-radius:10px;padding:24px 28px;margin:18px 0;box-shadow:0 8px 30px rgba(0,0,0,.35)}',
    'h2{margin:0 0 14px;font-size:21px}h3{margin:20px 0 8px;font-size:16px}',
    '.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}',
    '.stat{background:#fff;border:1px solid #eadfca;border-radius:8px;padding:12px 14px}.stat b{display:block;font-size:24px}.stat span{color:#7a6a55;font-size:13px}',
    '.stat.ghost b{color:var(--ghost)}.stat.red b{color:var(--red)}',
    'table{width:100%;border-collapse:collapse;font-size:13.5px;margin:6px 0}th,td{text-align:left;padding:6px 8px;border-bottom:1px solid #eee3cf;vertical-align:top}',
    'th{color:#7a6a55;font-weight:600}td.path{word-break:break-all}',
    '.keep{color:#2e6fb7;font-weight:700}.del{color:var(--red)}.latest{color:var(--red);font-weight:700}',
    '.tag{display:inline-block;padding:0 6px;border-radius:4px;background:#f6e9e6;color:#a0392b;font-size:12px}',
    '.fuzzy{display:inline-block;padding:0 6px;border-radius:4px;background:#ece9ff;color:var(--ghost);font-size:12px;margin-left:6px}',
    '.steps{margin:6px 0 0;padding-left:18px;color:#5a4b3a;font-size:13.5px}',
    '.tl{display:flex;align-items:center;gap:0;margin:10px 0 4px;overflow-x:auto;padding-bottom:4px}',
    '.tl .dot{flex:none;background:#fff;border:2px solid var(--red);border-radius:8px;padding:4px 8px;font-size:12px;white-space:nowrap}',
    '.tl .dot.latest{background:var(--red);color:#fff}.tl .bar{flex:1 0 24px;height:3px;background:var(--red);min-width:24px}',
    '.wall{overflow:auto;background:#b98a5a;border-radius:8px;max-height:720px}.wall svg{display:block;width:100%;height:auto;min-width:900px}',
    '.note{color:#7a6a55;font-size:13px}code{font-family:ui-monospace,Menlo,monospace;font-size:12px}',
    'footer{color:#8f86b5;text-align:center;font-size:13px;margin-top:30px}',
    '@media print{body{background:#fff}.sheet{box-shadow:none;border:1px solid #ddd}header{color:#000}.wall{max-height:none}}'
  ].join('\n');

  R.toHTML = function (m, wallSvg) {
    var s = m.stats;
    var h = [];
    h.push('<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">',
      '<meta name="viewport" content="width=device-width,initial-scale=1">',
      '<title>Ghost Files 侦查报告 · ' + e(m.folder) + '</title><style>' + REPORT_CSS + '</style></head><body><div class="wrap">');
    h.push('<header><h1>👻 Ghost Files 侦查报告</h1><p>' + e(m.folder) + ' · 生成于 ' + e(m.generatedAt) +
      ' · 本报告只是整理建议，没有修改任何文件</p></header>');

    h.push('<section class="sheet"><h2>案情摘要</h2><div class="stats">',
      stat('文件总数', s.totalFiles, U.formatBytes(s.totalBytes)),
      stat('幽灵副本', s.ghostFiles, s.dupGroups + ' 组完全重复', 'ghost'),
      stat('可释放空间', U.formatBytes(s.wastedBytes), '删除幽灵后', 'red'),
      stat('版本链', s.versionGroups, '涉及 ' + s.versionFiles + ' 个文件'),
      stat('空文件', s.emptyFiles, '0 字节'),
      stat('无关文件', s.singles, '未发现关系'),
      '</div></section>');

    if (wallSvg) {
      h.push('<section class="sheet"><h2>🧷 线索墙快照</h2><div class="wall">' + wallSvg + '</div>',
        '<p class="note">红线：同一文件的不同版本（虚线表示名称相近、疑似）。白色虚线连着的幽灵：内容完全相同的副本。</p></section>');
    }

    h.push('<section class="sheet"><h2>👻 幽灵副本（内容完全相同）</h2>');
    if (!m.duplicates.length) h.push('<p>没有发现完全重复的文件。</p>');
    else {
      h.push('<table><tr><th>#</th><th>建议保留</th><th>可删除的幽灵</th><th>大小</th><th>可释放</th></tr>');
      m.duplicates.forEach(function (d, i) {
        h.push('<tr><td>' + (i + 1) + '</td><td class="path"><span class="keep">' + e(d.keep.path) + '</span><br><span class="note">' +
          e(d.keep.modified) + '</span></td><td class="path">' +
          d.ghosts.map(function (g) { return '<span class="del">' + e(g.path) + '</span> <span class="note">' + e(g.modified) + '</span>'; }).join('<br>') +
          '</td><td>' + U.formatBytes(d.size) + '</td><td>' + U.formatBytes(d.wasted) + '</td></tr>');
      });
      h.push('</table>');
    }
    h.push('</section>');

    h.push('<section class="sheet"><h2>🧵 版本演变</h2>');
    if (!m.versions.length) h.push('<p>没有发现疑似的多版本文件。</p>');
    m.versions.forEach(function (v, i) {
      h.push('<h3>' + (i + 1) + '. ' + e(v.title) + (v.fuzzy ? '<span class="fuzzy">疑似 · 名称相近</span>' : '') + '</h3>');
      h.push('<div class="note">' + v.files.length + ' 个版本 · ' + e(v.start) + ' → ' + e(v.end) + ' · 跨度 ' + e(v.span) + '</div>');
      h.push('<div class="tl">' + v.files.map(function (f) {
        return '<span class="dot' + (f.latest ? ' latest' : '') + '" title="' + e(f.path) + '">' +
          e(f.tag || '初版') + ' · ' + e(f.modified.slice(5)) + '</span>';
      }).join('<span class="bar"></span>') + '</div>');
      h.push('<table><tr><th>#</th><th>文件</th><th>修改时间</th><th>大小</th><th>记号</th><th>建议</th></tr>');
      v.files.forEach(function (f, k) {
        h.push('<tr><td>' + (k + 1) + '</td><td class="path">' + e(f.path) + '</td><td>' + e(f.modified) + '</td><td>' +
          U.formatBytes(f.size) + '</td><td>' + (f.tag ? '<span class="tag">' + e(f.tag) + '</span>' : '—') + '</td><td>' +
          (f.latest ? '<span class="latest">保留（最新）</span>' : '可归档') +
          (f.ghosts.length ? '<br><span class="note">另有 ' + f.ghosts.length + ' 个幽灵</span>' : '') + '</td></tr>');
      });
      h.push('</table><ul class="steps">');
      v.steps.forEach(function (st) {
        h.push('<li>' + e(st.from.split('/').pop()) + ' → ' + e(st.to.split('/').pop()) + '：间隔 ' + e(st.interval) +
          '，大小 ' + signed(st.sizeDelta) + (lineChange(st) ? '，' + lineChange(st) : '') + '，可信度 ' + st.confidence + '%</li>');
      });
      h.push('</ul>');
    });
    h.push('</section>');

    if (m.empty.length) {
      h.push('<section class="sheet"><h2>🫥 空文件</h2><ul>' +
        m.empty.map(function (p) { return '<li>' + e(p) + '</li>'; }).join('') + '</ul></section>');
    }
    h.push('<footer>由 Ghost Files 幽灵文件侦探在本地浏览器中生成，文件内容未上传' +
      (m.skipped.length ? ' · 已忽略 ' + m.skipped.length + ' 个系统文件' : '') + '</footer>');
    h.push('</div></body></html>');
    return h.join('\n');
  };

  function stat(label, value, sub, cls) {
    return '<div class="stat ' + (cls || '') + '"><span>' + e(label) + '</span><b>' + e(value) + '</b><span>' + e(sub) + '</span></div>';
  }

  R.toJSON = function (m) { return JSON.stringify(m, null, 2); };

  R.download = function (filename, text, mime) {
    var blob = new Blob([text], { type: mime + ';charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
