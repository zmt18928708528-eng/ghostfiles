/* Ghost Files · 读取拖入的文件夹、计算哈希、读取文本（浏览器端） */
(function (root) {
  'use strict';
  var GF = root.GF = root.GF || {};
  var S = GF.scanner = {};

  var IGNORE_DIRS = {
    '.git': 1, '.svn': 1, '.hg': 1, 'node_modules': 1, '__MACOSX': 1,
    '.Trashes': 1, '.Spotlight-V100': 1, '.fseventsd': 1, '.TemporaryItems': 1
  };
  var IGNORE_FILES = { '.DS_Store': 1, 'Thumbs.db': 1, 'desktop.ini': 1, 'Icon\r': 1, '.localized': 1 };

  S.isIgnoredFile = function (name) {
    return !!IGNORE_FILES[name] || name.indexOf('~$') === 0 || name.indexOf('._') === 0 ||
      name.indexOf('.~lock.') === 0;
  };

  S.isIgnoredPath = function (path) {
    var parts = path.split('/');
    for (var i = 0; i < parts.length - 1; i++) if (IGNORE_DIRS[parts[i]]) return true;
    return S.isIgnoredFile(parts[parts.length - 1]);
  };

  /** entries: [{file, path}] → { files, skipped } */
  S.filterEntries = function (entries) {
    var out = { files: [], skipped: [] };
    entries.forEach(function (e) {
      if (S.isIgnoredPath(e.path)) out.skipped.push(e.path);
      else out.files.push(e);
    });
    return out;
  };

  S.fromFileList = function (fileList) {
    var entries = [];
    for (var i = 0; i < fileList.length; i++) {
      var f = fileList[i];
      entries.push({ file: f, path: f.webkitRelativePath || f.name });
    }
    return S.filterEntries(entries);
  };

  function readAllEntries(reader) {
    return new Promise(function (resolve) {
      var all = [];
      (function next() {
        reader.readEntries(function (batch) {
          if (!batch.length) return resolve(all);
          all.push.apply(all, batch);
          next();
        }, function () { resolve(all); });
      })();
    });
  }

  function walk(entry, out, onProgress) {
    var path = (entry.fullPath || entry.name).replace(/^\/+/, '');
    if (entry.isFile) {
      if (S.isIgnoredFile(entry.name)) { out.skipped.push(path); return Promise.resolve(); }
      return new Promise(function (resolve) {
        entry.file(function (file) {
          out.files.push({ file: file, path: path });
          if (onProgress) onProgress(out.files.length);
          resolve();
        }, function () { out.skipped.push(path); resolve(); });
      });
    }
    if (entry.isDirectory) {
      if (IGNORE_DIRS[entry.name]) { out.skipped.push(path + '/'); return Promise.resolve(); }
      return readAllEntries(entry.createReader()).then(function (children) {
        // 逐个目录推进，避免一次性打开过多文件句柄
        return children.reduce(function (p, c) {
          return p.then(function () { return walk(c, out, onProgress); });
        }, Promise.resolve());
      });
    }
    return Promise.resolve();
  }

  /** 拖放：必须在 drop 事件里同步取出 entry */
  S.fromDataTransfer = function (dt, onProgress) {
    var entries = [];
    var items = dt.items || [];
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (it.kind !== 'file') continue;
      var entry = it.webkitGetAsEntry ? it.webkitGetAsEntry() : null;
      if (entry) entries.push(entry);
    }
    if (!entries.length) return Promise.resolve(S.fromFileList(dt.files || []));
    var out = { files: [], skipped: [] };
    return entries.reduce(function (p, e) {
      return p.then(function () { return walk(e, out, onProgress); });
    }, Promise.resolve()).then(function () { return out; });
  };

  /** 根文件夹名（所有路径共享的第一段） */
  S.rootLabel = function (entries) {
    if (!entries.length) return '';
    var first = entries[0].path.split('/');
    if (first.length < 2) return '';
    var head = first[0];
    for (var i = 1; i < entries.length; i++) {
      if (entries[i].path.split('/')[0] !== head || entries[i].path.indexOf('/') < 0) return '';
    }
    return head;
  };

  /* ---------- 哈希 ---------- */

  function readBuffer(blob) {
    if (blob.arrayBuffer) return blob.arrayBuffer();
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(fr.result); };
      fr.onerror = function () { reject(fr.error); };
      fr.readAsArrayBuffer(blob);
    });
  }
  S.readBuffer = readBuffer;

  var SUBTLE_LIMIT = 64 * 1024 * 1024;
  var CHUNK = 4 * 1024 * 1024;
  var hasSubtle = !!(root.crypto && root.crypto.subtle && root.crypto.subtle.digest);

  function toHex(buf) {
    var b = new Uint8Array(buf), s = '';
    for (var i = 0; i < b.length; i++) s += (b[i] < 16 ? '0' : '') + b[i].toString(16);
    return s;
  }

  /** onBytes(n)：每处理完一段就回调增量字节数 */
  S.hashFile = function (file, onBytes) {
    if (hasSubtle && file.size <= SUBTLE_LIMIT) {
      return readBuffer(file).then(function (buf) {
        return root.crypto.subtle.digest('SHA-256', buf);
      }).then(function (d) {
        if (onBytes) onBytes(file.size);
        return toHex(d);
      });
    }
    var h = new GF.Sha256();
    var pos = 0;
    function step() {
      if (pos >= file.size) return Promise.resolve(h.hex());
      var end = Math.min(pos + CHUNK, file.size);
      return readBuffer(file.slice(pos, end)).then(function (buf) {
        h.update(new Uint8Array(buf));
        if (onBytes) onBytes(end - pos);
        pos = end;
        return step();
      });
    }
    return step();
  };

  /** 并发计算一批文件的哈希 */
  S.hashAll = function (records, onProgress, concurrency) {
    concurrency = concurrency || 4;
    var total = 0, done = 0, idx = 0;
    records.forEach(function (r) { total += r.size; });
    function worker() {
      if (idx >= records.length) return Promise.resolve();
      var r = records[idx++];
      return S.hashFile(r.file, function (n) {
        done += n;
        if (onProgress) onProgress(done, total);
      }).then(function (hex) { r.hash = hex; }, function () { r.hashError = true; })
        .then(worker);
    }
    var ws = [];
    for (var i = 0; i < concurrency; i++) ws.push(worker());
    return Promise.all(ws);
  };

  /* ---------- 文本读取 ---------- */

  var TEXT_LIMIT = 5 * 1024 * 1024;

  /** 返回 Promise<string|null>：二进制或无法解码时为 null */
  S.readText = function (rec) {
    var file = rec.file;
    var ext = rec.ext || '';
    var likelyText = !!GF.util.TEXT_EXT[ext];
    if (!likelyText && GF.util.category(ext) !== 'other') return Promise.resolve(null);
    if (file.size > TEXT_LIMIT) return Promise.resolve(null);
    return readBuffer(file).then(function (buf) {
      var bytes = new Uint8Array(buf);
      var probe = Math.min(bytes.length, 8192);
      for (var i = 0; i < probe; i++) if (bytes[i] === 0) return null;
      try {
        return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, '');
      } catch (e) {
        try { return new TextDecoder('gb18030', { fatal: true }).decode(bytes); } catch (e2) { return null; }
      }
    }, function () { return null; });
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
