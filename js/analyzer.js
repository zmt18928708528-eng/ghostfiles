/* Ghost Files · 关系分析（纯逻辑，无 DOM 依赖）
 *
 * 输入记录：{ id, path, name, size, mtime, hash? }
 * 流程：prepare() → needsHash() 选出需要算哈希的文件 → 外部计算 hash → analyze()
 */
(function (root) {
  'use strict';
  var GF = root.GF = root.GF || {};
  var A = GF.analyzer = {};

  /* ---------- 文件名拆解 ---------- */

  var EXT_FAMILY = {
    jpeg: 'jpg', jfif: 'jpg', tif: 'tiff', htm: 'html', docx: 'doc', wps: 'doc', xlsx: 'xls', et: 'xls',
    pptx: 'ppt', dps: 'ppt', markdown: 'md', yml: 'yaml', mpeg: 'mpg'
  };
  A.extFamily = function (ext) { return EXT_FAMILY[ext] || ext; };

  A.splitName = function (name) {
    var i = name.lastIndexOf('.');
    if (i <= 0 || i === name.length - 1) return { stem: name, ext: '' };
    return { stem: name.slice(0, i), ext: name.slice(i + 1).toLowerCase() };
  };

  var SEP = '[\\s_\\-.·,，、]';
  // 后缀规则：分组 1 是保留的前缀，分组 2 是被剥离的“版本记号”
  var SUFFIX_RULES = [
    // file (1) / file[2]
    new RegExp('^(.*?)' + SEP + '*(\\(\\d{1,3}\\)|\\[\\d{1,3}\\])$', 'i'),
    // 中文副本记号
    new RegExp('^(.*?)' + SEP + '*((?:的)?(?:副本|拷贝|复制件?)(?:\\s*\\d{1,3})?)$', 'i'),
    // 英文记号需要前面是分隔符/非字母数字，避免误伤 renew、dev2 之类
    new RegExp('^(.*?[^a-z0-9]|)' + SEP + '*(copy(?:\\s*\\d{1,3})?)$', 'i'),
    new RegExp('^(.*?[^a-z0-9]|)' + SEP + '*(v(?:er(?:sion)?)?\\s*\\d+(?:[._]\\d+)*[a-z]?)$', 'i'),
    new RegExp('^(.*?[^a-z0-9]|)' + SEP + '*(final|new|old|draft|backup|bak|latest|edited|edit|revised|' +
      'rev\\d*|r\\d{1,2}|updated|update|fixed|orig|original|tmp|temp|wip)$', 'i'),
    // 中文版本记号（不要求分隔符）
    new RegExp('^(.*?)' + SEP + '*((?:真的|真·|真正的?|绝对|最最)?(?:最终版?|最后一?版|终版|终稿|定稿|' +
      '修改版?|修订版?|修正版?|更新版?|确认版?|新版|旧版|最新版?|草稿|初稿|二稿|三稿|备份|改版?|' +
      '第?[一二三四五六七八九十\\d]+(?:版|稿|次修改)))$', 'i'),
    // 日期（可带时间）：_2024-03-01、20240301、2024年3月1日
    new RegExp('^(.*?[^0-9]|)' + SEP + '*((?:19|20)\\d{2}[\\-_.年]?[01]?\\d[\\-_.月]?[0-3]?\\d日?' +
      '(?:[\\s_\\-t]*\\d{1,2}[:\\-_.时h]?\\d{2}(?:[:\\-_.分m]?\\d{2}秒?)?)?)$', 'i'),
    // 点分版本号 1.2 / 2.0.1
    new RegExp('^(.*?[^a-z0-9.]|)' + SEP + '*(\\d+(?:\\.\\d+){1,3})$', 'i')
  ];
  // “report_2” 这类小编号：前面是章节/系列词时不剥离（第 2 章不是第 1 章的新版本）
  var TRAILING_NUM = new RegExp('^(.*?[^\\s_\\-.])' + SEP + '+(\\d{1,2})$', 'i');
  var SERIES_WORD = /(chapter|part|lesson|episode|ep|page|section|sec|unit|week|day|lecture|lec|ch|no|step|level|第|章|节|课|周|集|讲|篇|期|单元)\s*$/i;

  var PREFIX_RULES = [
    new RegExp('^(copy of|副本|新建|final|最终版?|new|old|draft)' + SEP + '+(.+)$', 'i'),
    new RegExp('^((?:19|20)\\d{2}[\\-_.年]?[01]?\\d[\\-_.月]?[0-3]?\\d日?)' + SEP + '+(.+)$', 'i')
  ];

  var COPY_TOKEN = /^(\(\d+\)|\[\d+\]|(的)?(副本|拷贝|复制件?)|copy)/i;

  /** 去掉版本/副本/日期记号，得到“文件主干”。返回 { base, key, tokens } */
  A.normalizeStem = function (stem) {
    var s = stem.normalize ? stem.normalize('NFKC') : stem;
    s = s.trim();
    var tokens = [];
    var guard = 0;
    var changed = true;
    while (changed && guard++ < 12) {
      changed = false;
      for (var i = 0; i < SUFFIX_RULES.length; i++) {
        var m = SUFFIX_RULES[i].exec(s);
        if (m && trimSep(m[1])) {
          tokens.unshift(m[2]);
          s = trimSep(m[1]);
          changed = true;
          break;
        }
      }
      if (changed) continue;
      var t = TRAILING_NUM.exec(s);
      if (t && !SERIES_WORD.test(t[1])) {
        tokens.unshift(t[2]);
        s = trimSep(t[1]);
        changed = true;
        continue;
      }
      for (var j = 0; j < PREFIX_RULES.length; j++) {
        var p = PREFIX_RULES[j].exec(s);
        if (p && trimSep(p[2])) {
          tokens.unshift(p[1]);
          s = trimSep(p[2]);
          changed = true;
          break;
        }
      }
    }
    var base = s.replace(new RegExp(SEP + '+', 'g'), ' ').trim();
    return { base: base, key: base.toLowerCase(), tokens: tokens };
  };

  function trimSep(s) {
    return s.replace(new RegExp('^' + SEP + '+|' + SEP + '+$', 'g'), '');
  }

  // 这些主干太常见，同名不代表同一份文件的不同版本
  var GENERIC = {};
  ('screenshot screen shot screen shot at screenshot at 截屏 截图 屏幕截图 屏幕快照 img image photo pic picture ' +
   'dsc dscn dcim scan 扫描 扫描件 untitled 未命名 未命名文件 未标题 新建文本文档 新建文件夹 新建 microsoft word 文档 ' +
   'document doc file 文件 文档 new document index readme main init __init__ package package-lock license ' +
   'makefile dockerfile style styles app test tests spec utils util mod lib default data output out temp tmp ' +
   'log logs cover thumb thumbnail wechat mmexport 微信图片 lqlog setup install changelog contributing notes note ' +
   'favicon logo icon bg background banner avatar').split(' ').forEach(function (w) { GENERIC[w] = true; });
  GENERIC['screen shot at'] = true;
  GENERIC['新建 microsoft word 文档'] = true;
  GENERIC['新建 microsoft excel 工作表'] = true;

  A.isGenericKey = function (key) {
    if (!key || key.length < 2) return true;
    if (GENERIC[key]) return true;
    var stripped = key.replace(/[0-9\-_.·,，、]+/g, ' ').replace(/\b(at|of|am|pm)\b/g, ' ').replace(/\s+/g, ' ').trim();
    if (!stripped || stripped.length < 2) return true;
    return !!GENERIC[stripped];
  };

  /* ---------- 相似度 ---------- */

  A.levenshtein = function (a, b) {
    if (a === b) return 0;
    var n = a.length, m = b.length;
    if (!n) return m;
    if (!m) return n;
    var prev = new Array(m + 1), cur = new Array(m + 1);
    for (var j = 0; j <= m; j++) prev[j] = j;
    for (var i = 1; i <= n; i++) {
      cur[0] = i;
      var ca = a.charCodeAt(i - 1);
      for (j = 1; j <= m; j++) {
        var cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
        var v = prev[j - 1] + cost;
        if (prev[j] + 1 < v) v = prev[j] + 1;
        if (cur[j - 1] + 1 < v) v = cur[j - 1] + 1;
        cur[j] = v;
      }
      var t = prev; prev = cur; cur = t;
    }
    return prev[m];
  };

  A.nameSimilarity = function (a, b) {
    if (a === b) return 1;
    var max = Math.max(a.length, b.length);
    if (!max) return 1;
    return 1 - A.levenshtein(a, b) / max;
  };

  /** 两个主干只差数字（IMG_2041 vs IMG_2042）→ 是编号序列，不是版本 */
  function digitsOnlyDiff(a, b) {
    var sa = a.replace(/[0-9]+/g, '#'), sb = b.replace(/[0-9]+/g, '#');
    return sa === sb;
  }

  var DAY = 86400000;
  A.scorePair = function (a, b, nameScore) {
    var sizeScore = (a.size === 0 && b.size === 0) ? 1 :
      Math.min(a.size, b.size) / Math.max(a.size, b.size, 1);
    var days = Math.abs(a.mtime - b.mtime) / DAY;
    var timeScore = 1 / (1 + days / 30);
    var score = 0.55 * nameScore + 0.25 * sizeScore + 0.2 * timeScore;
    return { score: score, nameScore: nameScore, sizeScore: sizeScore, timeScore: timeScore };
  };
  A.PAIR_THRESHOLD = 0.62;
  A.FUZZY_NAME_THRESHOLD = 0.8;

  /* ---------- 准备 ---------- */

  A.prepare = function (records) {
    records.forEach(function (r) {
      var sp = A.splitName(r.name);
      var norm = A.normalizeStem(sp.stem);
      r.stem = sp.stem;
      r.ext = sp.ext;
      r.family = A.extFamily(sp.ext);
      r.base = norm.base;
      r.baseKey = norm.key;
      r.tokens = norm.tokens;
      r.tag = norm.tokens.join(' ');
      r.hasCopyMark = norm.tokens.some(function (t) { return COPY_TOKEN.test(t); });
      r.depth = r.path.split('/').length;
      var slash = r.path.lastIndexOf('/');
      r.dir = slash >= 0 ? r.path.slice(0, slash + 1) : '';
    });
    return records;
  };

  /** 只有大小相同的非空文件才可能重复，只给它们算哈希 */
  A.needsHash = function (records) {
    var bySize = new Map();
    records.forEach(function (r) {
      if (r.size <= 0) return;
      var list = bySize.get(r.size);
      if (!list) bySize.set(r.size, list = []);
      list.push(r);
    });
    var out = [];
    bySize.forEach(function (list) { if (list.length > 1) out.push.apply(out, list); });
    return out;
  };

  /* ---------- 重复文件（幽灵） ---------- */

  function keepOrder(a, b) {
    return (a.hasCopyMark - b.hasCopyMark) || (a.mtime - b.mtime) || (a.depth - b.depth) ||
      (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  }

  A.findDuplicates = function (records) {
    var byHash = new Map();
    records.forEach(function (r) {
      if (!r.hash || r.size <= 0) return;
      var k = r.size + ':' + r.hash;
      var list = byHash.get(k);
      if (!list) byHash.set(k, list = []);
      list.push(r);
    });
    var groups = [];
    byHash.forEach(function (list) {
      if (list.length < 2) return;
      list.sort(keepOrder);
      var keep = list[0];
      groups.push({
        id: 'd' + groups.length,
        hash: keep.hash,
        size: keep.size,
        keepId: keep.id,
        ghostIds: list.slice(1).map(function (r) { return r.id; }),
        fileIds: list.map(function (r) { return r.id; }),
        wasted: keep.size * (list.length - 1)
      });
    });
    groups.sort(function (a, b) { return b.wasted - a.wasted; });
    groups.forEach(function (g, i) { g.id = 'd' + i; });
    return groups;
  };

  /* ---------- 疑似版本 ---------- */

  function UnionFind() { this.p = new Map(); }
  UnionFind.prototype.find = function (x) {
    var p = this.p;
    if (!p.has(x)) { p.set(x, x); return x; }
    var r = x;
    while (p.get(r) !== r) r = p.get(r);
    while (p.get(x) !== r) { var n = p.get(x); p.set(x, r); x = n; }
    return r;
  };
  UnionFind.prototype.union = function (a, b) {
    var ra = this.find(a), rb = this.find(b);
    if (ra !== rb) this.p.set(ra, rb);
  };

  var MAX_FUZZY_KEYS = 1500;
  var MAX_CLUSTER = 300;

  /** reps：每份“不同内容”只保留一个代表（重复文件已折叠为幽灵） */
  A.findVersions = function (reps) {
    // 1. 按扩展名家族 + 主干分桶
    var families = new Map();
    reps.forEach(function (r) {
      if (r.size <= 0 || A.isGenericKey(r.baseKey)) return;
      var fam = families.get(r.family);
      if (!fam) families.set(r.family, fam = new Map());
      var list = fam.get(r.baseKey);
      if (!list) fam.set(r.baseKey, list = []);
      list.push(r);
    });

    var groups = [];
    families.forEach(function (byKey, family) {
      // 2. 主干模糊匹配（拼写差异），只在不同主干之间比较
      var keys = Array.from(byKey.keys());
      var uf = new UnionFind();
      keys.forEach(function (k) { uf.find(k); });
      if (keys.length <= MAX_FUZZY_KEYS) {
        for (var i = 0; i < keys.length; i++) {
          var a = keys[i];
          if (a.length < 4) continue;
          for (var j = i + 1; j < keys.length; j++) {
            var b = keys[j];
            if (b.length < 4) continue;
            var la = a.length, lb = b.length;
            if (Math.abs(la - lb) / Math.max(la, lb) > 1 - A.FUZZY_NAME_THRESHOLD) continue;
            if (digitsOnlyDiff(a, b)) continue;
            if (A.nameSimilarity(a, b) >= A.FUZZY_NAME_THRESHOLD) {
              uf.union(a, b);
            }
          }
        }
      }
      var clusters = new Map();
      keys.forEach(function (k) {
        var root = uf.find(k);
        var c = clusters.get(root);
        if (!c) clusters.set(root, c = []);
        c.push.apply(c, byKey.get(k));
      });

      // 3. 簇内两两打分，超过阈值才连成同一版本链
      clusters.forEach(function (files) {
        if (files.length < 2) return;
        if (files.length > MAX_CLUSTER) files = files.slice(0, MAX_CLUSTER);
        var fuf = new UnionFind();
        for (var i = 0; i < files.length; i++) {
          fuf.find(files[i].id);
          for (var j = i + 1; j < files.length; j++) {
            var fa = files[i], fb = files[j];
            var ns = fa.baseKey === fb.baseKey ? 1 : A.nameSimilarity(fa.baseKey, fb.baseKey);
            if (A.scorePair(fa, fb, ns).score >= A.PAIR_THRESHOLD) fuf.union(fa.id, fb.id);
          }
        }
        var comps = new Map();
        files.forEach(function (f) {
          var r = fuf.find(f.id);
          var c = comps.get(r);
          if (!c) comps.set(r, c = []);
          c.push(f);
        });
        comps.forEach(function (members) {
          if (members.length < 2) return;
          members.sort(function (a, b) { return (a.mtime - b.mtime) || (a.path < b.path ? -1 : 1); });
          var edges = [];
          var isFuzzy = false;
          for (var k = 1; k < members.length; k++) {
            var p = members[k - 1], q = members[k];
            var ns = p.baseKey === q.baseKey ? 1 : A.nameSimilarity(p.baseKey, q.baseKey);
            var sc = A.scorePair(p, q, ns);
            sc.from = p.id;
            sc.to = q.id;
            sc.fuzzy = ns < 1;
            if (sc.fuzzy) isFuzzy = true;
            edges.push(sc);
          }
          var latest = members[members.length - 1];
          groups.push({
            id: '',
            family: family,
            title: pickTitle(members),
            memberIds: members.map(function (m) { return m.id; }),
            edges: edges,
            latestId: latest.id,
            fuzzy: isFuzzy,
            start: members[0].mtime,
            end: latest.mtime
          });
        });
      });
    });
    groups.sort(function (a, b) { return (b.memberIds.length - a.memberIds.length) || (a.start - b.start); });
    groups.forEach(function (g, i) { g.id = 'v' + i; });
    return groups;
  };

  function pickTitle(members) {
    var count = new Map();
    members.forEach(function (m) {
      var key = m.base + (m.ext ? '.' + m.ext : '');
      count.set(key, (count.get(key) || 0) + 1);
    });
    var best = null, bestN = 0;
    count.forEach(function (n, k) { if (n > bestN) { best = k; bestN = n; } });
    return best;
  }

  /* ---------- 汇总 ---------- */

  A.analyze = function (records, opts) {
    opts = opts || {};
    var byId = new Map();
    records.forEach(function (r) { byId.set(r.id, r); });

    var empty = records.filter(function (r) { return r.size <= 0; });
    var dupGroups = A.findDuplicates(records);
    var ghostOf = new Map();   // ghostId -> keepId
    var ghostsByRep = new Map(); // keepId -> [ghostIds]
    var dupByRep = new Map();
    dupGroups.forEach(function (g) {
      ghostsByRep.set(g.keepId, g.ghostIds.slice());
      dupByRep.set(g.keepId, g);
      g.ghostIds.forEach(function (gid) { ghostOf.set(gid, g.keepId); });
    });

    var reps = records.filter(function (r) { return r.size > 0 && !ghostOf.has(r.id); });
    var versionGroups = A.findVersions(reps);

    // 组装“案件”：版本链（附带幽灵）优先，其次是单独的重复组
    var cases = [];
    var inCase = new Set();
    versionGroups.forEach(function (vg) {
      var ghostCount = 0;
      var dupIds = [];
      vg.memberIds.forEach(function (id) {
        inCase.add(id);
        if (ghostsByRep.has(id)) {
          ghostCount += ghostsByRep.get(id).length;
          dupIds.push(dupByRep.get(id).id);
          ghostsByRep.get(id).forEach(function (g) { inCase.add(g); });
        }
      });
      cases.push({
        type: 'version', title: vg.title, repIds: vg.memberIds.slice(), versionGroupId: vg.id,
        dupGroupIds: dupIds, ghostCount: ghostCount, fuzzy: vg.fuzzy
      });
    });
    dupGroups.forEach(function (g) {
      if (inCase.has(g.keepId)) return;
      g.fileIds.forEach(function (id) { inCase.add(id); });
      var keep = byId.get(g.keepId);
      cases.push({
        type: 'duplicate', title: keep.name, repIds: [g.keepId], versionGroupId: null,
        dupGroupIds: [g.id], ghostCount: g.ghostIds.length, fuzzy: false
      });
    });
    cases.forEach(function (c, i) {
      c.id = 'c' + i;
      c.no = i + 1;
    });

    var singles = records.filter(function (r) { return r.size > 0 && !inCase.has(r.id); })
      .map(function (r) { return r.id; });

    var totalBytes = 0;
    records.forEach(function (r) { totalBytes += r.size; });
    var wasted = 0, ghostFiles = 0;
    dupGroups.forEach(function (g) { wasted += g.wasted; ghostFiles += g.ghostIds.length; });
    var versionFiles = 0;
    versionGroups.forEach(function (g) { versionFiles += g.memberIds.length; });

    return {
      files: records,
      byId: byId,
      dupGroups: dupGroups,
      versionGroups: versionGroups,
      cases: cases,
      singles: singles,
      empty: empty.map(function (r) { return r.id; }),
      ghostOf: ghostOf,
      ghostsByRep: ghostsByRep,
      stats: {
        totalFiles: records.length,
        totalBytes: totalBytes,
        dupGroups: dupGroups.length,
        ghostFiles: ghostFiles,
        wastedBytes: wasted,
        versionGroups: versionGroups.length,
        versionFiles: versionFiles,
        singles: singles.length,
        emptyFiles: empty.length,
        hashedFiles: records.filter(function (r) { return !!r.hash; }).length
      }
    };
  };

  /** 根据 id 查找版本组 / 重复组 */
  A.index = function (result) {
    result.vgById = new Map();
    result.versionGroups.forEach(function (g) { result.vgById.set(g.id, g); });
    result.dgById = new Map();
    result.dupGroups.forEach(function (g) { result.dgById.set(g.id, g); });
    result.caseOf = new Map();
    result.cases.forEach(function (c) {
      c.repIds.forEach(function (id) {
        result.caseOf.set(id, c.id);
        (result.ghostsByRep.get(id) || []).forEach(function (g) { result.caseOf.set(g, c.id); });
      });
    });
    result.caseById = new Map();
    result.cases.forEach(function (c) { result.caseById.set(c.id, c); });
    return result;
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
