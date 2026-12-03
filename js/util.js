/* Ghost Files · 通用工具（无 DOM 依赖，可在 jsc 中测试） */
(function (root) {
  'use strict';
  var GF = root.GF = root.GF || {};
  var U = GF.util = {};

  function set(list) {
    var o = Object.create(null);
    list.split(/\s+/).forEach(function (k) { if (k) o[k] = true; });
    return o;
  }

  U.TEXT_EXT = set(
    'txt md markdown csv tsv json jsonl xml html htm css scss less js mjs cjs ts tsx jsx vue svelte ' +
    'py rb go rs java kt swift c h cc cpp hpp cs php sh zsh bash fish ps1 bat yml yaml toml ini cfg conf ' +
    'log sql svg tex bib srt vtt lrc env properties gradle lua r pl dart ipynb rtf org adoc rst'
  );
  U.IMAGE_EXT = set('png jpg jpeg gif webp bmp svg ico avif heic tif tiff');
  U.PREVIEWABLE_IMAGE = set('png jpg jpeg gif webp bmp svg ico avif');

  var CATS = {
    code: set('js mjs cjs ts tsx jsx vue svelte py rb go rs java kt swift c h cc cpp hpp cs php sh zsh bash fish ps1 bat sql lua r pl dart ipynb css scss less html htm json jsonl xml yml yaml toml ini cfg conf env properties gradle'),
    image: U.IMAGE_EXT,
    doc: set('doc docx pages wps odt rtf'),
    sheet: set('xls xlsx numbers et ods csv tsv'),
    slide: set('ppt pptx key dps odp'),
    pdf: set('pdf'),
    audio: set('mp3 wav flac m4a aac ogg aiff'),
    video: set('mp4 mov avi mkv webm m4v wmv flv'),
    archive: set('zip rar 7z tar gz tgz bz2 xz dmg iso'),
    text: set('txt md markdown log tex bib srt vtt lrc org adoc rst')
  };
  var CAT_ORDER = ['image', 'doc', 'sheet', 'slide', 'pdf', 'audio', 'video', 'archive', 'text', 'code'];

  U.category = function (ext) {
    for (var i = 0; i < CAT_ORDER.length; i++) {
      if (CATS[CAT_ORDER[i]][ext]) return CAT_ORDER[i];
    }
    return 'other';
  };

  U.ICONS = {
    image: '🖼️', doc: '📝', sheet: '📊', slide: '📽️', pdf: '📕', audio: '🎵',
    video: '🎬', archive: '📦', text: '📄', code: '💻', other: '📁'
  };
  U.CAT_NAMES = {
    image: '图片', doc: '文档', sheet: '表格', slide: '演示文稿', pdf: 'PDF', audio: '音频',
    video: '视频', archive: '压缩包', text: '文本', code: '代码', other: '其他'
  };

  U.formatBytes = function (n) {
    if (!isFinite(n)) return '-';
    if (n < 1024) return n + ' B';
    var units = ['KB', 'MB', 'GB', 'TB'];
    var i = -1;
    do { n /= 1024; i++; } while (n >= 1024 && i < units.length - 1);
    return (n >= 100 ? n.toFixed(0) : n >= 10 ? n.toFixed(1) : n.toFixed(2)) + ' ' + units[i];
  };

  function pad2(n) { return n < 10 ? '0' + n : '' + n; }

  U.formatDate = function (ms, withTime) {
    if (!ms) return '未知时间';
    var d = new Date(ms);
    var s = d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
    if (withTime) s += ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    return s;
  };

  U.formatDuration = function (ms) {
    ms = Math.abs(ms);
    var min = ms / 60000;
    if (min < 1) return '不到 1 分钟';
    if (min < 60) return Math.round(min) + ' 分钟';
    var h = min / 60;
    if (h < 24) return Math.round(h) + ' 小时';
    var d = h / 24;
    if (d < 60) return Math.round(d) + ' 天';
    var mo = d / 30.44;
    if (mo < 24) return Math.round(mo) + ' 个月';
    return (d / 365.25).toFixed(1) + ' 年';
  };

  U.escapeHtml = function (s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  /** 估算显示宽度：CJK/全角按 1，其余按 0.58 */
  U.textUnits = function (s) {
    var u = 0;
    for (var i = 0; i < s.length; i++) u += s.charCodeAt(i) > 0x2e80 ? 1 : 0.58;
    return u;
  };

  /** 按显示宽度截断，保留扩展名尾部 */
  U.truncate = function (s, maxUnits) {
    if (U.textUnits(s) <= maxUnits) return s;
    var tail = '';
    var dot = s.lastIndexOf('.');
    if (dot > 0 && s.length - dot <= 6) { tail = s.slice(dot); s = s.slice(0, dot); }
    var budget = maxUnits - U.textUnits(tail) - 1;
    var out = '';
    var u = 0;
    for (var i = 0; i < s.length; i++) {
      var w = s.charCodeAt(i) > 0x2e80 ? 1 : 0.58;
      if (u + w > budget) break;
      out += s[i];
      u += w;
    }
    return out + '…' + tail;
  };

  /** 中间省略：保留开头和结尾（文件名的版本记号通常在结尾） */
  U.truncateMiddle = function (s, maxUnits) {
    if (U.textUnits(s) <= maxUnits) return s;
    var budget = maxUnits - 1;
    var headBudget = budget * 0.45, tailBudget = budget - headBudget;
    var head = '', tail = '', u = 0, i, w;
    for (i = 0; i < s.length; i++) {
      w = s.charCodeAt(i) > 0x2e80 ? 1 : 0.58;
      if (u + w > headBudget) break;
      head += s[i]; u += w;
    }
    u = 0;
    for (var j = s.length - 1; j >= i; j--) {
      w = s.charCodeAt(j) > 0x2e80 ? 1 : 0.58;
      if (u + w > tailBudget) break;
      tail = s[j] + tail; u += w;
    }
    return head + '…' + tail;
  };

  /** UTF-8 编码（jsc 没有 TextEncoder 时使用） */
  U.utf8 = function (str) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str);
    var out = [];
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c >= 0xd800 && c < 0xdc00 && i + 1 < str.length) {
        var c2 = str.charCodeAt(i + 1);
        if (c2 >= 0xdc00 && c2 < 0xe000) { c = 0x10000 + ((c - 0xd800) << 10) + (c2 - 0xdc00); i++; }
      }
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return new Uint8Array(out);
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
