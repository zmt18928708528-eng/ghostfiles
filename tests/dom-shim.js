/* 极简 DOM 替身：只实现 Ghost Files 界面代码用到的部分，用于在 jsc 里做冒烟测试 */
(function (g) {
  'use strict';

  function ClassList(node) { this.n = node; }
  ClassList.prototype._get = function () { return (this.n.getAttribute('class') || '').split(/\s+/).filter(Boolean); };
  ClassList.prototype._set = function (l) { this.n.setAttribute('class', l.join(' ')); };
  ClassList.prototype.add = function () { var l = this._get(); for (var i = 0; i < arguments.length; i++) if (l.indexOf(arguments[i]) < 0) l.push(arguments[i]); this._set(l); };
  ClassList.prototype.remove = function () { var a = Array.prototype.slice.call(arguments); this._set(this._get().filter(function (c) { return a.indexOf(c) < 0; })); };
  ClassList.prototype.contains = function (c) { return this._get().indexOf(c) >= 0; };
  ClassList.prototype.toggle = function (c, force) { var on = force === undefined ? !this.contains(c) : force; if (on) this.add(c); else this.remove(c); return on; };

  function Node(tag, ns) {
    this.tagName = this.nodeName = tag;
    this.namespaceURI = ns || null;
    this.attrs = {};
    this.children = [];
    this.parentNode = null;
    this._text = '';
    this.listeners = {};
    this.style = {};
    this.classList = new ClassList(this);
    this.scrollTop = 0;
    this.clientWidth = 1000;
  }
  var P = Node.prototype;
  Object.defineProperty(P, 'firstChild', { get: function () { return this.children[0] || null; } });
  Object.defineProperty(P, 'nextSibling', { get: function () { var s = this.parentNode && this.parentNode.children; return s ? s[s.indexOf(this) + 1] || null : null; } });
  Object.defineProperty(P, 'className', { get: function () { return this.attrs['class'] || ''; }, set: function (v) { this.attrs['class'] = v; } });
  Object.defineProperty(P, 'textContent', {
    get: function () { return this.tagName === '#text' ? this._text : this.children.map(function (c) { return c.textContent; }).join(''); },
    set: function (v) {
      this.children.forEach(function (c) { c.parentNode = null; });
      this.children = [];
      if (this.tagName === '#text') { this._text = String(v); return; }
      if (v !== '' && v !== null && v !== undefined) this.appendChild(g.document.createTextNode(String(v)));
    }
  });
  Object.defineProperty(P, 'hidden', { get: function () { return 'hidden' in this.attrs; }, set: function (v) { if (v) this.attrs.hidden = ''; else delete this.attrs.hidden; } });
  P.setAttribute = function (k, v) { this.attrs[k] = String(v); };
  P.getAttribute = function (k) { return k in this.attrs ? this.attrs[k] : null; };
  P.removeAttribute = function (k) { delete this.attrs[k]; };
  P.hasAttribute = function (k) { return k in this.attrs; };
  P.appendChild = function (c) { if (c.parentNode) c.parentNode.removeChild(c); this.children.push(c); c.parentNode = this; return c; };
  P.insertBefore = function (c, ref) {
    if (!ref) return this.appendChild(c);
    if (c.parentNode) c.parentNode.removeChild(c);
    this.children.splice(this.children.indexOf(ref), 0, c);
    c.parentNode = this;
    return c;
  };
  P.removeChild = function (c) { var i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parentNode = null; return c; };
  P.remove = function () { if (this.parentNode) this.parentNode.removeChild(this); };
  P.addEventListener = function (t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); };
  P.dispatch = function (t, ev) {
    ev = ev || {};
    ev.type = t;
    if (!ev.target) ev.target = this;
    ev.preventDefault = ev.preventDefault || function () {};
    ev.stopPropagation = ev.stopPropagation || function () {};
    for (var n = this; n; n = n.parentNode) (n.listeners[t] || []).forEach(function (fn) { fn.call(n, ev); });
  };
  P.click = function () { this.dispatch('click'); };
  P.getBoundingClientRect = function () { return { left: 0, top: 0, width: 1200, height: 800 }; };
  P.setPointerCapture = P.releasePointerCapture = P.scrollIntoView = function () {};
  P.cloneNode = function (deep) {
    var n = new Node(this.tagName, this.namespaceURI);
    n._text = this._text;
    for (var k in this.attrs) n.attrs[k] = this.attrs[k];
    if (deep) this.children.forEach(function (c) { n.appendChild(c.cloneNode(true)); });
    return n;
  };

  // 选择器：支持 tag、.class、[attr]、[attr="v"] 的组合，以及逗号分隔
  function parse(sel) {
    return sel.split(',').map(function (s) {
      s = s.trim();
      var m, out = { tag: null, cls: [], attrs: [] };
      var re = /^([a-zA-Z][\w-]*)|\.([\w-]+)|\[([\w-]+)(?:="([^"]*)")?\]/g;
      while ((m = re.exec(s))) {
        if (m[1]) out.tag = m[1];
        else if (m[2]) out.cls.push(m[2]);
        else out.attrs.push([m[3], m[4]]);
      }
      return out;
    });
  }
  function matches(n, sels) {
    if (n.tagName === '#text') return false;
    return sels.some(function (s) {
      if (s.tag && s.tag !== n.tagName) return false;
      for (var i = 0; i < s.cls.length; i++) if (!n.classList.contains(s.cls[i])) return false;
      for (i = 0; i < s.attrs.length; i++) {
        var a = s.attrs[i];
        if (!(a[0] in n.attrs)) return false;
        if (a[1] !== undefined && n.attrs[a[0]] !== a[1]) return false;
      }
      return true;
    });
  }
  P.querySelectorAll = function (sel) {
    var sels = parse(sel), out = [];
    (function walk(n) { n.children.forEach(function (c) { if (matches(c, sels)) out.push(c); walk(c); }); })(this);
    return out;
  };
  P.querySelector = function (sel) { return this.querySelectorAll(sel)[0] || null; };
  P.closest = function (sel) {
    var sels = parse(sel);
    for (var n = this; n; n = n.parentNode) if (n.attrs && matches(n, sels)) return n;
    return null;
  };

  var body = new Node('body');
  g.document = {
    body: body,
    createElementNS: function (ns, tag) { return new Node(tag, ns); },
    createElement: function (tag) { return new Node(tag); },
    createTextNode: function (t) { var n = new Node('#text'); n._text = String(t); return n; },
    querySelector: function (s) { return body.querySelector(s); },
    querySelectorAll: function (s) { return body.querySelectorAll(s); },
    addEventListener: function () {}
  };

  function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  g.XMLSerializer = function () {};
  g.XMLSerializer.prototype.serializeToString = function ser(n) {
    if (n.tagName === '#text') return esc(n._text);
    var a = Object.keys(n.attrs).map(function (k) { return ' ' + k + '="' + esc(n.attrs[k]) + '"'; }).join('');
    return '<' + n.tagName + a + '>' + n.children.map(ser).join('') + '</' + n.tagName + '>';
  };
  g.URL = { createObjectURL: function () { return 'blob:fake'; }, revokeObjectURL: function () {} };
  g.requestAnimationFrame = function (fn) { setTimeout(fn, 0); };

  // jsc 没有 TextDecoder：实现严格 UTF-8 解码
  g.TextDecoder = function (label, opts) {
    this.label = label;
    this.fatal = opts && opts.fatal;
  };
  g.TextDecoder.prototype.decode = function (b) {
    if (this.label !== 'utf-8') throw new Error('unsupported');
    var s = '', i = 0;
    while (i < b.length) {
      var c = b[i++], cp;
      if (c < 0x80) cp = c;
      else if (c >> 5 === 6) cp = ((c & 31) << 6) | (b[i++] & 63);
      else if (c >> 4 === 14) cp = ((c & 15) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63);
      else if (c >> 3 === 30) cp = ((c & 7) << 18) | ((b[i++] & 63) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63);
      else throw new TypeError('invalid utf-8');
      s += String.fromCodePoint(cp);
    }
    return s;
  };

  g.FakeFile = function (bytes, name, mtime) {
    this.bytes = bytes;
    this.name = name;
    this.size = bytes.length;
    this.lastModified = mtime;
  };
  g.FakeFile.prototype.arrayBuffer = function () {
    return Promise.resolve(this.bytes.buffer.slice(this.bytes.byteOffset, this.bytes.byteOffset + this.bytes.length));
  };
  g.FakeFile.prototype.slice = function (a, b) { return new g.FakeFile(this.bytes.subarray(a, b), this.name, this.lastModified); };
})(globalThis);
