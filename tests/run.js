/* Ghost Files 逻辑测试。运行：./tests/run.sh（使用 macOS 自带的 jsc） */
load('js/util.js');
load('js/sha256.js');
load('js/analyzer.js');
load('js/diff.js');
load('js/demo.js');

var failures = 0, passes = 0;
function eq(actual, expected, msg) {
  var a = JSON.stringify(actual), e = JSON.stringify(expected);
  if (a === e) { passes++; return; }
  failures++;
  print('FAIL ' + msg + '\n   期望 ' + e + '\n   实际 ' + a);
}
function ok(cond, msg) { eq(!!cond, true, msg); }

var GF = globalThis.GF;

/* ---- SHA-256 ---- */
function ascii(s) { var u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
eq(GF.sha256Hex(ascii('')), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', 'sha256 空串');
eq(GF.sha256Hex(ascii('abc')), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad', 'sha256 abc');
eq(GF.sha256Hex(ascii('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq')),
  '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1', 'sha256 448 位');
(function () {
  var big = new Uint8Array(1000000);
  for (var i = 0; i < big.length; i++) big[i] = 97;
  eq(GF.sha256Hex(big), 'cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0', 'sha256 一百万个 a');
  var h = new GF.Sha256();
  var pos = 0, step = 1;
  while (pos < big.length) { var n = Math.min(step, big.length - pos); h.update(big.subarray(pos, pos + n)); pos += n; step = (step * 7 + 3) % 9973 + 1; }
  eq(h.hex(), 'cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0', 'sha256 不规则分块');
})();
eq(GF.sha256Hex(GF.util.utf8('幽灵')), GF.sha256Hex(new Uint8Array([0xe5, 0xb9, 0xbd, 0xe7, 0x81, 0xb5])), 'utf8 编码');

/* ---- 文件名主干 ---- */
function base(name) { return GF.analyzer.normalizeStem(GF.analyzer.splitName(name).stem).key; }
[
  ['毕业论文_v1.md', '毕业论文'],
  ['毕业论文_最终版.docx', '毕业论文'],
  ['毕业论文_最终版(1).docx', '毕业论文'],
  ['毕业论文_真的最终版_改.docx', '毕业论文'],
  ['毕业论文（2）.docx', '毕业论文'],
  ['毕业论文 - 副本.docx', '毕业论文'],
  ['Report final v2.docx', 'report'],
  ['report_final_final.docx', 'report'],
  ['report copy 2.txt', 'report'],
  ['Copy of report.txt', 'report'],
  ['report_2.txt', 'report'],
  ['预算_2024-03-01.csv', '预算'],
  ['预算20240301.csv', '预算'],
  ['2024-03-01 预算.csv', '预算'],
  ['app-1.2.3.zip', 'app'],
  ['renew.txt', 'renew'],
  ['dev2.txt', 'dev2'],
  ['chapter 2.md', 'chapter 2'],
  ['第3章.md', '第3章'],
  ['IMG_2041.jpg', 'img 2041'],
  ['meeting-notes.txt', 'meeting notes'],
  ['meeting notes edited.txt', 'meeting notes'],
  ['final.txt', 'final'],
  ['v2.txt', 'v2']
].forEach(function (c) { eq(base(c[0]), c[1], '主干 ' + c[0]); });

ok(GF.analyzer.isGenericKey('img 2041'), 'IMG_2041 是通用名');
ok(GF.analyzer.isGenericKey('screenshot 2024-03-01 at'), '截图是通用名');
ok(!GF.analyzer.isGenericKey('毕业论文'), '毕业论文不是通用名');

/* ---- 演示数据端到端 ---- */
function demoRecords() {
  var recs = GF.demo.files.filter(function (f) { return f.path !== '.DS_Store'; }).map(function (f, i) {
    var bytes = GF.util.utf8(f.content);
    return { id: 'f' + i, path: f.path, name: f.path.split('/').pop(), size: bytes.length, mtime: f.mtime, bytes: bytes };
  });
  GF.analyzer.prepare(recs);
  GF.analyzer.needsHash(recs).forEach(function (r) { r.hash = GF.sha256Hex(r.bytes); });
  return recs;
}
var recs = demoRecords();
var res = GF.analyzer.index(GF.analyzer.analyze(recs));
function names(ids) { return ids.map(function (id) { return res.byId.get(id).path; }); }

eq(res.stats.totalFiles, 27, '演示文件数');
eq(res.stats.emptyFiles, 1, '空文件');
eq(res.dupGroups.length, 4, '重复组数量');
var dupSummary = res.dupGroups.map(function (g) { return [res.byId.get(g.keepId).path, names(g.ghostIds).sort()]; })
  .sort(function (a, b) { return a[0] < b[0] ? -1 : 1; });
eq(dupSummary, [
  ['数据/预算_2024-04-01.csv', ['数据/预算_2024-04-01 copy.csv']],
  ['照片/IMG_2041.svg', ['微信/IMG_2041.svg']],
  ['素材/幽灵吉祥物.svg', ['桌面/幽灵吉祥物.svg', '素材/幽灵吉祥物 副本.svg'].sort()],
  ['论文/毕业论文_最终版.md', ['下载/毕业论文_最终版.md', '论文/毕业论文_最终版(1).md'].sort()]
], '重复组：保留原件，其余是幽灵');

var vSummary = res.versionGroups.map(function (g) { return names(g.memberIds); })
  .sort(function (a, b) { return a[0] < b[0] ? -1 : 1; });
eq(vSummary, [
  ['会议/meeting-notes.txt', '会议/meeting notes edited.txt'],
  ['代码/train_config.json', '备份/train_config.json'],
  ['数据/预算_2024-03-01.csv', '数据/预算_2024-03-15.csv', '数据/预算_2024-04-01.csv'],
  ['素材/幽灵吉祥物.svg', '素材/幽灵吉祥物-new.svg'],
  ['答辩/presentation_outline.txt', '答辩/presentaton_outline.txt'],
  ['论文/毕业论文_v1.md', '论文/毕业论文_v2.md', '论文/毕业论文_最终版.md', '论文/毕业论文_真的最终版.md', '论文/毕业论文_真的最终版_改.md']
].sort(function (a, b) { return a[0] < b[0] ? -1 : 1; }), '版本链按时间排序');

var thesis = res.versionGroups.filter(function (g) { return g.memberIds.length === 5; })[0];
eq(res.byId.get(thesis.latestId).name, '毕业论文_真的最终版_改.md', '最新版本');
ok(!thesis.fuzzy, '论文版本链不是模糊匹配');
var outline = res.versionGroups.filter(function (g) { return /outline/.test(g.title); })[0];
ok(outline && outline.fuzzy, '拼写差异标记为疑似');
var thesisCase = res.cases.filter(function (c) { return c.versionGroupId === thesis.id; })[0];
eq(thesisCase.ghostCount, 2, '论文案件带 2 个幽灵');
eq(res.cases.length, 7, '案件数（6 条版本链 + 1 组单独重复）');
eq(names(res.singles).sort(), ['todo.md', '数据/课程表.csv', '照片/IMG_2042.svg'].sort(), '无关文件');
eq(res.stats.ghostFiles, 6, '幽灵数');

/* ---- 差异 ---- */
function check(aText, bText, label) {
  var d = GF.diff.diffText(aText, bText);
  var ra = [], rb = [];
  d.ops.forEach(function (o) {
    if (o.t !== '+') ra.push(d.a[o.a]);
    if (o.t !== '-') rb.push(d.b[o.b]);
    if (o.t === '=') ok(d.a[o.a] === d.b[o.b], label + ' 相等行一致');
  });
  eq(ra, d.a, label + ' 还原 A');
  eq(rb, d.b, label + ' 还原 B');
  return d;
}
var d1 = check('a\nb\nc\n', 'a\nx\nc\n', '简单替换');
eq([d1.added, d1.removed, d1.same], [1, 1, 2], '简单替换计数');
var d2 = check('', 'a\nb\n', '从空到有');
eq(d2.added, 2, '新增两行');
check('a\nb\n', '', '删除全部');
eq(GF.diff.diffText('same\n', 'same\n').similarity, 1, '相同文本相似度 1');
// 最少编辑：经典例子 ABCABBA → CBABAC 的编辑距离为 5
var d3 = check('A\nB\nC\nA\nB\nB\nA', 'C\nB\nA\nB\nA\nC', '经典 Myers');
eq(d3.added + d3.removed, 5, 'Myers 最短编辑');
// 随机测试
var seed = 7;
function rnd(n) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; }
for (var r = 0; r < 200; r++) {
  var la = rnd(30), lb = rnd(30), A1 = [], B1 = [];
  for (var i = 0; i < la; i++) A1.push('L' + rnd(6));
  for (i = 0; i < lb; i++) B1.push('L' + rnd(6));
  check(A1.join('\n'), B1.join('\n'), '随机 ' + r);
}
var dt = GF.diff.diffText(GF.demo.files[0].content, GF.demo.files[1].content);
var hk = GF.diff.hunks(dt.ops, 3);
ok(hk.length >= 1 && dt.added > 0 && dt.removed > 0, '论文 v1→v2 有差异块');
eq(GF.diff.inlineRange('猫粮,300,', '猫粮,450,增加'), { prefix: 3, suffix: 0 }, '行内差异');

/* ---- 报告 ---- */
load('js/report.js');
(function () {
  var stats = new Map();
  stats.set(thesis.edges[0].from + '>' + thesis.edges[0].to, { added: 5, removed: 3, similarity: 0.7 });
  var model = GF.report.buildModel(res, { folder: '期末<项目>', skipped: ['.DS_Store'] }, stats);
  eq(model.duplicates.length, 4, '报告：重复组');
  eq(model.versions.length, 6, '报告：版本链');
  var tv = model.versions.filter(function (v) { return v.files.length === 5; })[0];
  eq(tv.files.filter(function (f) { return f.latest; }).map(function (f) { return f.path; }), ['论文/毕业论文_真的最终版_改.md'], '报告：最新版本');
  eq(tv.files[2].ghosts.length, 2, '报告：最终版带 2 个幽灵');
  eq([tv.steps[0].added, tv.steps[0].removed, tv.steps[0].similarity], [5, 3, 70], '报告：行差异统计');
  var mdText = GF.report.toMarkdown(model);
  ok(mdText.indexOf('期末\\<项目\\>') > 0, 'Markdown 转义尖括号');
  ok(mdText.indexOf('可删除：`下载/毕业论文_最终版.md`') > 0 || mdText.indexOf('可删除：`论文/毕业论文_最终版(1).md`') > 0, 'Markdown 列出幽灵');
  ok(mdText.indexOf('+5 / −3 行') > 0, 'Markdown 行差异');
  var html = GF.report.toHTML(model, null);
  ok(html.indexOf('期末&lt;项目&gt;') > 0 && html.indexOf('期末<项目>') < 0, 'HTML 转义文件夹名');
  ok(html.indexOf('保留（最新）') > 0, 'HTML 建议保留');
  var parsed = JSON.parse(GF.report.toJSON(model));
  eq(parsed.stats.ghostFiles, 6, 'JSON 可解析');
})();

/* ---- 工具 ---- */
eq(GF.util.formatBytes(1536), '1.50 KB', '字节格式');
eq(GF.util.truncate('一个非常非常非常长的文件名字.docx', 10).slice(-5), '.docx', '截断保留扩展名');

print((failures ? '❌ ' : '✅ ') + passes + ' 项通过，' + failures + ' 项失败');
if (failures) throw new Error('tests failed');
