/* Ghost Files · 行级差异（Myers O(ND)，无 DOM 依赖） */
(function (root) {
  'use strict';
  var GF = root.GF = root.GF || {};
  var D = GF.diff = {};

  D.splitLines = function (text) {
    var lines = text.replace(/\r\n?/g, '\n').split('\n');
    if (lines.length && lines[lines.length - 1] === '') lines.pop();
    return lines;
  };

  // 返回 [[op, ai, bi]]，op 为 '=' '-' '+'，索引从 0 开始，-1 表示不存在；超过 maxD 返回 null
  function myers(A, B, maxD) {
    var n = A.length, m = B.length, max = n + m;
    if (max === 0) return [];
    var off = max + 1;
    var v = new Int32Array(2 * max + 3);
    var trace = [];
    for (var d = 0; d <= max; d++) {
      if (d > maxD) return null;
      trace.push(v.slice(off - d - 1, off + d + 2));
      for (var k = -d; k <= d; k += 2) {
        var x;
        if (k === -d || (k !== d && v[off + k - 1] < v[off + k + 1])) x = v[off + k + 1];
        else x = v[off + k - 1] + 1;
        var y = x - k;
        while (x < n && y < m && A[x] === B[y]) { x++; y++; }
        v[off + k] = x;
        if (x >= n && y >= m) return backtrack(trace, n, m);
      }
    }
    return null;
  }

  function backtrack(trace, n, m) {
    var ops = [];
    var x = n, y = m;
    for (var d = trace.length - 1; d >= 0; d--) {
      var vs = trace[d];
      var k = x - y;
      var prevK;
      if (k === -d || (k !== d && vs[k - 1 + d + 1] < vs[k + 1 + d + 1])) prevK = k + 1;
      else prevK = k - 1;
      var prevX = vs[prevK + d + 1];
      var prevY = prevX - prevK;
      while (x > prevX && y > prevY) { ops.push(['=', x - 1, y - 1]); x--; y--; }
      if (d > 0) {
        if (x === prevX) ops.push(['+', -1, y - 1]);
        else ops.push(['-', x - 1, -1]);
      }
      x = prevX; y = prevY;
    }
    return ops.reverse();
  }

  /**
   * 比较两段文本。返回
   * { a, b, ops:[{t,a,b}], added, removed, same, similarity, tooLarge }
   * 其中 a/b 是行数组，ops 中的 a/b 是行号（从 0 开始，-1 表示无）。
   */
  D.diffText = function (aText, bText, opts) {
    opts = opts || {};
    var maxD = opts.maxD || 4000;
    var a = D.splitLines(aText), b = D.splitLines(bText);
    var res = { a: a, b: b, ops: [], added: 0, removed: 0, same: 0, similarity: 1, tooLarge: false };
    if (a.length + b.length > (opts.maxLines || 200000)) { res.tooLarge = true; return res; }

    var ids = new Map();
    function intern(s) {
      var id = ids.get(s);
      if (id === undefined) { id = ids.size; ids.set(s, id); }
      return id;
    }
    var A = a.map(intern), B = b.map(intern);

    var pre = 0;
    while (pre < A.length && pre < B.length && A[pre] === B[pre]) pre++;
    var suf = 0;
    while (suf < A.length - pre && suf < B.length - pre &&
           A[A.length - 1 - suf] === B[B.length - 1 - suf]) suf++;

    var midA = A.slice(pre, A.length - suf), midB = B.slice(pre, B.length - suf);
    var mid = myers(midA, midB, maxD);
    if (mid === null) { res.tooLarge = true; return res; }

    var ops = [];
    for (var i = 0; i < pre; i++) ops.push({ t: '=', a: i, b: i });
    mid.forEach(function (o) {
      ops.push({ t: o[0], a: o[1] < 0 ? -1 : o[1] + pre, b: o[2] < 0 ? -1 : o[2] + pre });
    });
    for (i = 0; i < suf; i++) {
      ops.push({ t: '=', a: A.length - suf + i, b: B.length - suf + i });
    }
    ops.forEach(function (o) {
      if (o.t === '=') res.same++;
      else if (o.t === '+') res.added++;
      else res.removed++;
    });
    res.ops = ops;
    var total = a.length + b.length;
    res.similarity = total ? (2 * res.same) / total : 1;
    return res;
  };

  /** 把 ops 切成带上下文的块 */
  D.hunks = function (ops, context) {
    if (context === undefined) context = 3;
    var hunks = [];
    var n = ops.length;
    var keep = new Uint8Array(n);
    var any = false;
    for (var i = 0; i < n; i++) {
      if (ops[i].t !== '=') {
        any = true;
        for (var j = Math.max(0, i - context); j <= Math.min(n - 1, i + context); j++) keep[j] = 1;
      }
    }
    if (!any) return hunks;
    var cur = null;
    for (i = 0; i < n; i++) {
      if (!keep[i]) { cur = null; continue; }
      if (!cur) { cur = { ops: [] }; hunks.push(cur); }
      cur.ops.push(ops[i]);
    }
    return hunks;
  };

  /** 两行之间的公共前后缀，用于行内高亮 */
  D.inlineRange = function (a, b) {
    var p = 0;
    var max = Math.min(a.length, b.length);
    while (p < max && a.charCodeAt(p) === b.charCodeAt(p)) p++;
    var s = 0;
    while (s < max - p && a.charCodeAt(a.length - 1 - s) === b.charCodeAt(b.length - 1 - s)) s++;
    return { prefix: p, suffix: s };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
