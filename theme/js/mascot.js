/* Sudomagus mascot: one rig, twenty states, every state flows into every other.
   Plain script, no dependencies.  const m = SudomagusMascot.mount(el, {state:'idle', tone:'light'});  m.set('coding') */
(function (root) {
  'use strict';
  // Stage: 24 x 20 mascot pixels, drawn on a grid of quarter pixels. One mascot pixel is 17 x 20 units.
  var S = 4, COLS = 24, ROWS = 20, BW = COLS * S, BH = ROWS * S;
  var KEYS = ['shadow', 'blue', 'navy', 'red', 'white', 'black', 'paper', 'mid', 'green', 'alert', 'ink', 'drop', 'spark'];
  var ID = {}; KEYS.forEach(function (k, i) { ID[k] = i + 1; });
  var COLORS = {
    light: { shadow: '#E2E4EA', blue: '#3B84F5', navy: '#0000A6', red: '#E93423', white: '#FFFFFF', black: '#000000', paper: '#EDEDEE', mid: '#8B8F9C', green: '#34C77B', alert: '#FF6B57', ink: '#121213', drop: '#7CC0FF', spark: '#F59B23' },
    dark: { shadow: '#242426', blue: '#3B84F5', navy: '#2B2BD6', red: '#E93423', white: '#FFFFFF', black: '#000000', paper: '#EDEDEE', mid: '#8B8F9C', green: '#34C77B', alert: '#FF6B57', ink: '#EDEDEE', drop: '#9AD0FF', spark: '#FFC93C' }
  };
  // ---------- small helpers
  var PI = Math.PI;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, u) { return a + (b - a) * u; }
  function seg(u, a, b) { return clamp((u - a) / (b - a), 0, 1); }
  function ease(u) { return u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; }
  function back(u) { var c = 1.2; u = ease(u); return u + c * .12 * Math.sin(u * PI) * u; }
  function wave(t, per, ph) { return Math.sin(2 * PI * (t / per + (ph || 0))); }
  function mod(a, n) { return ((a % n) + n) % n; }
  // ---------- pixel buffer
  function Buffer() { this.a = new Uint8Array(BW * BH); }
  Buffer.prototype.rect = function (x, y, w, h, key) {
    var x0 = Math.round(x * S), y0 = Math.round(y * S), x1 = Math.round((x + w) * S), y1 = Math.round((y + h) * S), id = ID[key];
    x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(BW, x1); y1 = Math.min(BH, y1);
    for (var j = y0; j < y1; j++) for (var i = x0; i < x1; i++) this.a[j * BW + i] = id;
  };
  Buffer.prototype.paths = function () {          // one path per colour, rectangles merged
    var out = {}, open = {}, a = this.a, j, i, k;
    KEYS.forEach(function (q) { out[q] = ''; });
    function close(k) { var r = open[k]; out[KEYS[r.c - 1]] += 'M' + r.x + ' ' + r.y + 'h' + r.w + 'v' + r.h + 'h-' + r.w + 'z'; delete open[k]; }
    for (j = 0; j <= BH; j++) {
      var seen = {};
      if (j < BH) for (i = 0; i < BW;) {
        var c = a[j * BW + i], s = i; while (i < BW && a[j * BW + i] === c) i++;
        if (c) { k = c + ':' + s + ':' + (i - s); seen[k] = 1; if (open[k]) open[k].h++; else open[k] = { c: c, x: s, y: j, w: i - s, h: 1 }; }
      }
      for (k in open) if (!seen[k]) close(k);
    }
    return out;
  };
  // ---------- poses. Hands are relative to the body, the pointer is on the stage.
  function rest() {
    return { x: 6.5, y: 8, top: 0, tx: 0, ll: 0, lr: 0, lx: 0, lid: 0, hap: 0,
      lhx: 0, lhy: 8, rhx: 10, rhy: 8, eL: .6, eR: .6, ptr: 0, ptx: 18, pty: 13, book: 0, hat: 0, pod: 0, act: null };
  }
  function make(o) { var p = rest(); for (var k in o) p[k] = o[k]; return p; }
  function breathe(t) { return .25 + .25 * wave(t, 7 / 3); }
  // standing still, nothing going on: not a state, only the pose that the loops start from
  var POSE = {
    rest: function (t) {
      var c = mod(t, 7), look = ease(seg(c, 1.4, 1.7)) - 2 * ease(seg(c, 3, 3.4)) + ease(seg(c, 4.6, 4.9));
      return make({ top: breathe(t), lx: look * .75 });
    }
  };
  // ---------- the first ten states. Forty sparks rearrange themselves, he works with body and hands.
  var N = 40, WALL = 1.9;
  function gate(t, per, a, b, soft) { var c = mod(t, per); return ease(seg(c, a, a + soft)) * (1 - ease(seg(c, b, b + soft))); }
  function bump(t) {                              // walks into the wall, bounces off, tries again
    var c = mod(t, WALL), go = ease(seg(c, .25, .85)), off = ease(seg(c, .9, 1.35)), hit = seg(c, .85, .9) * (1 - seg(c, .95, 1.3));
    return { x: 3.4 + 3.4 * go - 3.4 * off, hit: hit, after: c > .88 ? (c - .88) : 9, step: (c > .25 && c < .85) || (c > .95 && c < 1.35) ? 1 : 0 };
  }
  var TEN = 6.4, SUM = [[.9, '.#.##..#..#.###'], [4.7, '....#.###.#....'], [8.5, '.#.##..#..#.###'], [1.6, '...###...###...'], [6.2, '###..#####..###']];
  function sumAt(k) { return .35 + k * .6; }
  var SIDE = function (t) { return 2 * gate(t, 3.2, 1.45, 3.05, .3) - 1; };
  POSE.idle = function (t) { var a = 2 * PI * t / 3.5; return make({ top: breathe(t), lx: .85 * Math.cos(a), tx: .25 * Math.cos(a) }); };
  POSE.listening = function (t) {
    var n = Math.abs(wave(t, 1.4)); return make({ top: .2 + .7 * n, lhx: -.4, lhy: 5.1 + .5 * n, rhx: 10.4, rhy: 5.1 + .5 * n, lr: Math.max(0, wave(t, .7)) * .5, tx: .3 * wave(t, 2.8) });
  };
  POSE.thinking = function (t) {
    var v = Math.cos(2 * PI * t / 5), s = wave(t, .62), m = Math.min(1, Math.abs(v) * 1.8);
    return make({ x: 6.5 + 2.4 * wave(t, 5), lx: clamp(v * 1.6, -1, 1), tx: .35 * v, ll: Math.max(0, s) * .8 * m, lr: Math.max(0, -s) * .8 * m, top: .3 * Math.abs(s) * m });
  };
  POSE.researching = function (t) {
    return make({ top: .5 + .2 * wave(t, 2.4), lx: .85 * (2 * ease(.5 + .5 * wave(t, 1.5)) - 1), lhx: -.75, lhy: 8 + .15 * wave(t, 2.4), rhx: 10.75, rhy: 8 - .9 * gate(t, 2.4, 1.1, 1.5, .25), eL: .3, eR: .3, book: 1 });
  };
  POSE.coding = function (t) {
    var a = wave(t, .85); return make({ top: .25 + .25 * wave(t, .85, .25), tx: .3 * a, lx: .5 * wave(t, 3.4), lhx: -1, lhy: 5.4 + 1.1 * a, rhx: 11, rhy: 5.4 - 1.1 * a });
  };
  POSE.teaching = function (t) {
    var c = mod(t, TEN), k = clamp(Math.floor((c - .35) / .6), 0, 4), q = SUM[k], g = SUM[Math.max(0, k - 1)], u = ease(seg(c - sumAt(k), 0, .3)), face = gate(t, TEN, 3.5, 5.5, .35);
    var X = function (z) { return 12.2 + z[0] + 1.4; }, Y = function (z) { return (z === SUM[3] || z === SUM[4] ? 10.9 : 5.2) + 1.5; };
    var tx = lerp(X(g), X(q), u), ty = lerp(Y(g), Y(q), u); tx = lerp(tx, 15, face); ty = lerp(ty, 10 + .4 * wave(t, .8), face); var z = ease(seg(c, TEN - .35, TEN)); tx = lerp(tx, X(SUM[0]), z); ty = lerp(ty, Y(SUM[0]), z);
    return make({ x: 1, top: .25 + .25 * wave(t, 1.6), tx: .4 * (1 - face), lx: 1 - face, hap: c > 3.75 && c < 5.65 ? 1 : 0, rhx: 10.9, rhy: 5.2 + .25 * wave(t, 1.6), lhx: -.5 * face, lhy: lerp(8, 4.8 + .5 * wave(t, .8), face), eL: .4, ptr: 1, ptx: tx, pty: ty });
  };
  POSE.asking = function (t) {
    var s = SIDE(t); return make({ top: .25 + .2 * wave(t, 1.6), tx: .5 * s, lx: .9 * s, lhx: -1.1, lhy: 6.2 + 1.2 * s, rhx: 11.1, rhy: 6.2 - 1.2 * s });
  };
  POSE.done = function (t) {
    var s = wave(t, 1.2), h = Math.abs(wave(t, 1.2, .25)); return make({ x: 6.5 + 1.3 * s, y: 8 - 1.1 * h, top: h < .2 ? .5 - h * 2.5 : 0, tx: .5 * s, hap: 1, lhx: -1, lhy: 5.5 + .7 * s, rhx: 11, rhy: 5.5 - .7 * s, ll: Math.max(0, -s) * .5, lr: Math.max(0, s) * .5 });
  };
  POSE.stuck = function (t) {
    var b = bump(t), s = wave(t, .3); return make({ x: b.x, top: .9 * b.hit + .2, tx: .5 * b.step - 1.2 * b.hit, lx: .75, lid: b.after < .3 ? 1 : 0, ll: Math.max(0, s) * .7 * b.step, lr: Math.max(0, -s) * .7 * b.step });
  };
  POSE.sleeping = function (t) { return make({ top: 1.1 + .35 * wave(t, 3.4), tx: .3, lid: 1 }); };
  function cells(rows, u, x, y, key) { var o = []; rows.forEach(function (q, j) { for (var i = 0; i < q.length; i++) if (q[i] === '#') o.push([x + (i + .5) * u, y + (j + .5) * u, u, key]); }); return o; }
  var GLYPHS = [
    cells(['..#', '.#.', '#..', '.#.', '..#'], .9, 6, 1.4, 'blue').concat(cells(['..#', '..#', '.#.', '#..', '#..'], .9, 10.65, 1.4, 'spark'), cells(['#..', '.#.', '..#', '.#.', '#..'], .9, 15.3, 1.4, 'blue')),
    cells(['.##', '.#.', '#..', '.#.', '.##'], .9, 6, 1.4, 'green').concat(cells(['.....', '.....', '#.#.#', '.....', '.....'], .9, 9.75, 1.4, 'ink'), cells(['##.', '.#.', '..#', '.#.', '##.'], .9, 15.3, 1.4, 'green')),
    cells(['#..', '.#.', '..#', '.#.', '#..'], .9, 7.6, 1.4, 'spark').concat(cells(['.....', '.....', '.....', '.....', '#####'], .9, 11.6, 1.4, 'ink'))];
  var YES = cells(['......#', '.....##', '#...##.', '##.##..', '.###...', '..#....'], .75, 0, 0, 'green'), NO = cells(['#...#', '##.##', '.###.', '##.##', '#...#'], .8, 0, 0, 'alert');
  var STAR = [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1], [-2, 0], [2, 0], [0, -2], [0, 2]];
  var MOON = cells(['..###..', '.##....', '##.....', '##.....', '##....#', '.#####.', '..###..'], .7, 17.6, 1.2, 'spark');
  // spark i at time t: x, y, size, colour, in front of him or behind
  var FORM = {
    idle: function (i, t, p) {
      var k = i - STAR.length, a = 2 * PI * t / 3.5 - Math.max(0, k + 2) * .13, x = p.x + 5.5 + 8 * Math.cos(a), y = 11.3 + 5.6 * Math.sin(a);
      if (k < 0) return [Math.round(x * 4) / 4 + STAR[i][0] * .5, Math.round(y * 4) / 4 + STAR[i][1] * .5, .5, i ? 'spark' : 'paper', Math.sin(a) > 0];
      return [x, y, k < 9 ? .7 - k * .055 : 0, 'spark', Math.sin(a) > 0];
    },
    listening: function (i, t, p) {
      var s = i % 2 ? 1 : -1, k = Math.floor(i / 2), wv = Math.floor(k / 10), f = mod(t / 1.4 + wv * .5, 1), th = (k % 10 - 4.5) * .2, rr = 5 * (1 - f) + 1.3;
      return [p.x + 5.5 + s * (5.2 + rr * Math.cos(th)), p.y + 5.3 + rr * 1.1 * Math.sin(th), .7 * Math.min(1, f * 5) * (1 - seg(f, .85, 1)), wv ? 'blue' : 'spark', 1];
    },
    thinking: function (i, t, p) {
      var a = 2 * PI * (t / 3 + i / 12), d = Math.sin(a), lead = i % 12 === 0;
      return [p.x + 5.5 + 5.2 * Math.cos(a), p.y - 2.9 + 1.5 * d + .2 * wave(t, 1.5), i < 12 ? (lead ? 1.1 : .75) + .12 * d : 0, i % 4 === 0 ? 'blue' : 'spark', d > 0];
    },
    researching: function (i, t, p) {
      var s = i % 2 ? 1 : -1, f = mod(t / 3.2 + i / N, 1), q = s * (6.1 + 2.6 * Math.sqrt(f) + .6 * Math.sin(f * 8 + i));
      return [p.x + 5.5 + q, p.y + 7 - f * 12.5, (i % 4 ? .5 : .8) * Math.min(1, f * 6) * (1 - seg(f, .8, 1)), ['spark', 'blue', 'spark', 'mid'][Math.floor(i / 2) % 4], 1];
    },
    coding: function (i, t) {
      var c = t / 1.7, n = Math.floor(c), u = ease(seg(c - n, .7 + .1 * (i / N), .9 + .1 * (i / N))), A = GLYPHS[mod(n, 3)], B = GLYPHS[mod(n + 1, 3)], a = A[i % A.length], b = B[i % B.length], sw = Math.sin(PI * u);
      return [lerp(a[0], b[0], u) + sw * .8 * Math.sin(i * 1.7), lerp(a[1], b[1], u) + .2 * wave(t, 1.7) + sw * 1.1 * Math.cos(i * 2.3), a[2] * (1 - .35 * sw), u < .5 ? a[3] : b[3], 1];
    },
    teaching: function (i, t, p) {
      var c = mod(t, TEN), n = 0, k, m, q; for (k = 0; k < 5; k++) { q = []; for (m = 0; m < 15; m++) if (SUM[k][1][m] === '#') q.push(m); if (i < n + q.length) break; n += q.length; }
      var hx = p.ptx, hy = p.pty; if (k === 5) return [hx, hy, 0, 'spark', 1];
      var z = q[i - n], lo = k > 2, x = 12.2 + SUM[k][0] + (z % 3 + .5) * .95, y = (lo ? 10.9 : 5.2) + (Math.floor(z / 3) + .5) * .95, u = ease(seg(c, sumAt(k) + .12 + (i - n) * .015, sumAt(k) + .45 + (i - n) * .015)) * (1 - ease(seg(c, TEN - .55 + i * .004, TEN - .15)));
      return [lerp(hx, x, u), lerp(hy, y, u), .95 * Math.min(1, u * 1.5), k === 4 ? 'spark' : k % 2 ? 'mid' : 'blue', 1];
    },
    asking: function (i, t) {
      var s = SIDE(t), L = i % 2 === 0, A = L ? YES : NO, a = A[Math.floor(i / 2) % A.length], on = L ? -s : s, g = 1 + .12 * on, cx = L ? 3.7 : 20.6, hx = L ? 2.6 : 2, hy = L ? 2.25 : 2;
      return [cx + (a[0] - hx) * g, 5.2 - .9 * on + (a[1] - hy) * g, a[2] * g, a[3], 1];
    },
    done: function (i, t) {
      var g = i % 4, k = Math.floor(i / 4), f = mod(t / 2.2 + g * .25, 1), cx = [3.2, 20.6, 7.6, 16.6][g], cy = [6, 5.2, 2.9, 2.6][g], key = ['spark', 'blue', 'alert', 'green'][g];
      if (f < .3) { var v = ease(f / .3); return [cx, lerp(17, cy, v) + k * .22 * (1 - v), .55 - k * .03, 'spark', 0]; }
      var e = 1 - Math.pow(1 - seg(f, .3, .75), 3), th = 2 * PI * k / 10; return [cx + 3 * e * Math.cos(th), cy + 2.8 * e * Math.sin(th) + 1.6 * Math.pow(seg(f, .3, 1), 2), .75 * (1 - seg(f, .7, 1)), key, 0];
    },
    stuck: function (i, t) {
      var b = bump(t), c = i % 4, w = Math.floor(i / 4), q = b.after < .5 ? Math.sin(b.after * 45) * .3 * (1 - b.after / .5) : 0, hop = b.after < .45 && w === 9 ? Math.sin(PI * b.after / .45) * (.6 + .3 * (c % 2)) : 0;
      return [18.75 + c + q, 17.5 - w - hop, .75, 'alert', 1];
    },
    sleeping: function (i, t, p) {
      if (i < MOON.length) return [MOON[i][0], MOON[i][1] + .25 * wave(t, 3.4), .7, 'spark', 0];
      var c = mod(t, 6.8) / 6.8, pop = seg(c, .9, .94), g = pop >= 1 ? 0 : .35 + 1.9 * (c < .5 ? .5 - .5 * Math.cos(c * 4 * PI) : ease(seg(c, .5, .88))), k = i - MOON.length, a = 2 * PI * k / 20, rr = g * (1 + pop * .6);
      return [p.x + 9.6 + g + rr * Math.cos(a), p.y + p.top + 5.6 - g * .5 + rr * .85 * Math.sin(a), g ? .5 * (1 - pop) : 0, 'drop', 1];
        }
  };
  // ---------- more states. Same rules: forty sparks, one body, two hands.
  function hide(x, y) { return [x, y, 0, 'spark', 1]; }
  function rise(c, a, b) { return ease(seg(c, a, b)); }
  function glyph(rows, u, keys) { var o = [], w = rows[0].length; rows.forEach(function (q, j) { for (var i = 0; i < q.length; i++) if (keys[q[i]]) o.push([(i - (w - 1) / 2) * u, (j - (rows.length - 1) / 2) * u, u, keys[q[i]]]); }); return o; }
  // planning: a route is laid out step by step, up to the flag
  var PLAN = 5.6, STOPS = [[1.7, 6.1], [6.4, 2.4], [11.6, 5.1], [16.4, 2], [20.3, 6.3]], ROUTE = [];
  STOPS.forEach(function (a, k) { var b = STOPS[k + 1], m; if (!b) return; ROUTE.push([a[0], a[1], 1.35, 'blue', k]); for (m = 1; m < 5; m++) ROUTE.push([lerp(a[0], b[0], m / 5), lerp(a[1], b[1], m / 5), .55, 'mid', k + m / 5]); });
  var FLAG = [[0, 0], [0, -.75], [0, -1.5], [0, -2.25], [0, -3], [0, -3.75], [0, -4.5]].map(function (q) { return [q[0], q[1], .75, 'ink']; }).concat([[.75, -4.5], [1.5, -4.5], [2.25, -4.5], [.75, -3.75], [1.5, -3.75], [2.25, -3.75], [.75, -3], [1.5, -3], [2.25, -3]].map(function (q) { return [q[0], q[1], .75, 'red']; }));
  function planAt(c) { return 4 * seg(c, .3, 2.3); }
  POSE.planning = function (t) {
    var c = mod(t, PLAN), s = lerp(planAt(c), 0, rise(c, PLAN - .5, PLAN)), v = s / 2 - 1, set = gate(t, PLAN, 2.5, 4.9, .25);
    return make({ x: 6.5 + .5 * v, top: .2 + .2 * wave(t, 1.4), tx: .4 * v, lx: .9 * v * (1 - set), hap: c > 2.6 && c < 5 ? 1 : 0,
      lhx: -1, lhy: lerp(lerp(4.4, 7.4, seg(s, 1, 3)), 5 + .5 * wave(t, .7), set), rhx: 11, rhy: lerp(lerp(7.4, 4.4, seg(s, 1, 3)), 5 - .5 * wave(t, .7), set) });
  };
  // using tools: plug meets socket, the line goes live
  var PLUG = 4.2;
  function plugGap(c) { return 2.5 * (1 - rise(c, .5, 1.15)) + 2.5 * rise(c, 3.6, 4.1) + .5 * Math.sin(PI * seg(c, 0, .5)); }
  POSE.connecting = function (t) {
    var c = mod(t, PLUG), g = plugGap(c) / 2.5, on = c > 1.2 && c < 3.7, j = Math.max(0, 1 - Math.abs(c - 1.25) / .2);
    return make({ y: 8 - .5 * j, top: .2 + .2 * wave(t, 1.4) + .3 * (1 - Math.min(1, g)), lx: .3 * wave(t, 2.1), hap: on ? 1 : 0, lhx: -.5 - .6 * g, lhy: 5.1, rhx: 10.5 + .6 * g, rhy: 5.1 });
  };
  // testing: the lights go green one by one, one fails, it is run again
  var TEST = 5.2, FAIL = 13;
  function lit(i) { return .3 + i * .075; }
  POSE.testing = function (t) {
    var c = mod(t, TEST), y = lerp(4.2, 8.6, seg(c, .3, 2.2)), no = gate(t, TEST, 2.2, 2.95, .15), ok = gate(t, TEST, 3.25, 4.6, .35); y = lerp(y, 7.6, no); y = lerp(y, 4.6 + .4 * wave(t, .7), ok); y = lerp(y, 4.2, rise(c, TEST - .35, TEST));
    return make({ x: 1, top: .25 + .2 * wave(t, 1.5) + .5 * no, tx: .5 - .9 * no, lx: .9, lid: c > 2.25 && c < 2.45 ? 1 : 0, hap: c > 3.4 && c < 4.8 ? 1 : 0, rhx: 11, rhy: y, lhx: -.4 * (ok + no), lhy: lerp(8, 5, Math.max(ok, no)), eL: .4 });
  };
  // debugging: a bug sits low, flies up, and is caught under the glass
  var HUNT = 5.4, BUG = glyph(['.a.a.', '.aaa.', 'akaka', '.aaa.', 'a.a.a'], .75, { a: 'alert', k: 'ink' }), TICK = glyph(['....#', '...##', '#.##.', '###..', '.#...'], .75, { '#': 'green' });
  function bugAt(t) { var c = mod(t, HUNT), u = rise(c, 1.5, 2), z = rise(c, HUNT - .35, HUNT), w = c < 2.8 ? .25 : .1; return [20 - .6 * u + .6 * z + w * wave(t, .23), lerp(lerp(15.9, 8.2, u), 15.9, z) - 1.2 * Math.sin(PI * u) + w * wave(t, .31, .2)]; }
  POSE.debugging = function (t) {
    var c = mod(t, HUNT), a = rise(c, .4, 1.3), b = rise(c, 2, 2.75), z = rise(c, HUNT - .5, HUNT), got = c > 3.5 && c < 5 ? 1 : 0;
    var lx = lerp(lerp(lerp(16.6, 19.2, a), 19.4, b), 16.6, z), ly = lerp(lerp(lerp(12.4, 14.6, a), 8.2, b), 12.4, z), x = lx - 15.4, hy = lerp(lerp(lerp(7, 7.8, a), 4.3, b), 7, z), d = Math.hypot(lx - x - 11.4, ly - 8 - hy - .5), s = wave(t, .4) * (seg(c, .4, .6) * (1 - seg(c, 1.1, 1.3)) + z * (1 - z) * 4);
    return make({ x: x, top: .3 + .6 * a * (1 - b) * (1 - z), tx: .5, lx: .9, hap: got, ll: Math.max(0, s) * .7, lr: Math.max(0, -s) * .7, rhx: 10.9, rhy: hy, lhx: -.4, lhy: 7, eL: .4, ptr: clamp((d - 2.9) / d, .1, .85), ptx: lx, pty: ly });
  };
  // shipping: countdown, lift-off, the next one rolls in
  var SHIP = 5, ROCKET = glyph(['..r..', '.rrr.', '.bbb.', '.bsb.', '.bbb.', 'nbbbn', 'n.b.n'], 1, { r: 'red', b: 'blue', s: 'spark', n: 'navy' });
  function lift(c) { return 12.5 * Math.pow(seg(c, .8, 3.3), 2); }
  POSE.shipping = function (t) {
    var c = mod(t, SHIP), sh = gate(t, SHIP, .3, 1, .2), up = gate(t, SHIP, 1.1, 3.6, .35);
    return make({ x: 12, top: .25 + .2 * wave(t, 1.25) + .7 * sh, tx: -.5 * sh - .2 * up, lx: -.9, hap: c > 1.8 && c < 4 ? 1 : 0, lhx: -1 * Math.max(up, .2), lhy: lerp(7.6, 4.6 + .5 * wave(t, .625), up), rhx: 10 + up, rhy: lerp(7.8, 4.9 - .5 * wave(t, .625), up) });
  };
  // memorizing: the cap opens like a lid, the page goes into his head piece by piece, the cap snaps shut
  var MEMO = 6, PAGE = glyph(['sss.bbbbb', 's.s......', 'sss.mmmm.', '.........', 'mmmmmmmmm', '.........', 'mmmmmm...'], .9, { s: 'spark', b: 'blue', m: 'mid' });
  POSE.memorizing = function (t) {
    var c = mod(t, MEMO), read = gate(t, MEMO, .05, .8, .2), open = rise(c, .75, 1.15) * (1 - rise(c, 3.35, 3.6)), shut = Math.max(0, 1 - Math.abs(c - 3.65) / .22), ok = gate(t, MEMO, 3.95, 5.1, .25), gulp = open * Math.abs(wave(t, .5));
    return make({ x: 3.4, top: .25 + .2 * wave(t, 1.5) + .3 * gulp + .9 * shut, tx: .35 * open, lx: .85 + .1 * read * wave(t, .4), hat: open, lid: c > 3.5 && c < 3.95 ? 1 : 0, hap: c >= 3.95 && c < 5.2 ? 1 : 0,
      lhx: -.9 * Math.max(open, ok), lhy: lerp(lerp(8, 4.6, open), 5 + .4 * wave(t, .75), ok), rhx: 10 + Math.max(open, ok), rhy: lerp(lerp(7.8, 5 - .7 * wave(t, .5), open), 5 - .4 * wave(t, .75), ok), eL: .4 });
  };
  // waiting: the sand runs, the foot taps, the glass is turned
  var SAND = 5.6, GLASS = [], HEAP = [];
  (function () { var i; [-1, 1].forEach(function (s) { for (i = -2; i <= 2; i++) GLASS.push([i * 1.15, s * 4.35, 1.15, 'mid']); [[2.45, 3.4], [2.05, 2.45], [1.35, 1.5]].forEach(function (q) { GLASS.push([-q[0], s * q[1], .7, 'drop'], [q[0], s * q[1], .7, 'drop']); }); });
    [[3.3, 5], [2.5, 4], [1.7, 2], [.9, 1]].forEach(function (r) { for (i = 0; i < r[1]; i++) HEAP.push([(i - (r[1] - 1) / 2) * .8, r[0]]); }); })();
  POSE.waiting = function (t) {
    var c = mod(t, SAND), away = gate(t, SAND, 1.9, 3.3, .2), turn = gate(t, SAND, 4.75, 5.2, .25), tap = Math.max(0, wave(t, .4)) * (1 - turn);
    return make({ x: 12.3, top: .5 + .2 * wave(t, 2.8) + .5 * away, tx: -.3 + .5 * away, lx: -.9 + 1.7 * away, lid: .45 * (1 - turn), lr: .6 * tap, lhx: -.5 - .6 * turn, lhy: lerp(7, 4.6, turn), rhx: 10.5, rhy: 7 });
  };
  // needs access: the lock holds, the key that would open it is missing
  var GATE = 5, LOCK = glyph(['.mmm.', 'm...m', 'm...m', 'sssss', 'sskss', 'sskss', 'sssss'], 1.25, { m: 'mid', s: 'spark', k: 'black' }), KEY = glyph(['bbb...', 'b.bbbb', 'bbb..b'], .85, { b: 'blue' });
  POSE.locked = function (t) {
    var c = mod(t, GATE), go = gate(t, GATE, .35, 1.9, .3), tug = go * wave(t, .3), up = gate(t, GATE, 2.5, 4.4, .25);
    return make({ x: 1 + 2.3 * go + .25 * tug, top: .25 + .2 * wave(t, 1.25) + .35 * go, tx: .5 * go, lx: .85 - .75 * up, ll: Math.max(0, wave(t, .3)) * .6 * go * (1 - go) * 4, lr: Math.max(0, -wave(t, .3)) * .6 * go * (1 - go) * 4, lhx: -.9 * up, lhy: lerp(7.6, 5.4, up), rhx: lerp(10.6, 11.1, Math.max(go, up)), rhy: lerp(7.4, 5.6, Math.max(go, up)) });
  };
  // offline: walks about with one hand up, looking for a signal
  var LOST = 4.4, BARS = [];
  ['..33333..', '.3.....3.', '3..222..3', '..2...2..', '....1....'].forEach(function (q, j) { for (var i = 0; i < 9; i++) if (q[i] !== '.') BARS.push([i - 4, j - 4, +q[i]]); });
  var CROSS = glyph(['#...#', '##.##', '.###.', '##.##', '#...#'], .75, { '#': 'alert' });
  POSE.offline = function (t) {
    var c = mod(t, LOST), no = gate(t, LOST, 1.75, 3.7, .25), v = Math.cos(2 * PI * t / (LOST * 2)), w = Math.abs(Math.sin(2 * PI * t / (LOST * 2))) * (1 - no), s = wave(t, .5);
    return make({ x: 6.5 + 1.8 * v, top: .2 + .2 * wave(t, 1.1) + .8 * no, tx: .3 * (1 - no), lx: .5 * wave(t, 2.2) * (1 - no), lid: c > 1.75 && c < 1.95 ? 1 : .3 * no, ll: Math.max(0, s) * .7 * w, lr: Math.max(0, -s) * .7 * w, rhx: lerp(11, 10.2, no), rhy: lerp(4.3 + .4 * wave(t, 1.1), 8, no), lhx: -.2, lhy: 8 });
  };
  // orchestrating: he cues the agents, they work side by side, and what each one makes is put together above him
  var CREW = 6, SHADE = ['green', 'spark', 'alert', 'drop'], SPOT = [3, 9, 15, 21], CUE = [.45, 1.75, 2.4, 1.1], WORK = 1.5;
  function onCue(t) { return gate(t, CREW, 4.7, 5.25, .25); }
  POSE.orchestrating = function (t) {
    var c = mod(t, CREW), lift = onCue(t), y = [0, 0], x = [0, 0], w = [0, 0], s = 0, sum = 0, k;
    for (k = 0; k < 4; k++) {                     // a cue: the hand goes up, then strikes down towards the agent
      var h = k > 1 ? 1 : 0, a = rise(c, CUE[k] - .4, CUE[k] - .12), hit = rise(c, CUE[k] - .08, CUE[k] + .08), z = 1 - rise(c, CUE[k] + .3, CUE[k] + .6), on = a * z;
      if (on > w[h]) { w[h] = on; y[h] = lerp(3.9, 7.9, hit); x[h] = lerp(.6, 1.5, hit); }
      s += on * (SPOT[k] - 12) / 9; sum += on;
    }
    s = clamp(s / Math.max(1, sum), -1, 1) * (1 - lift); var idle = .5 * wave(t, 3) * (1 - Math.min(1, sum)) * (1 - lift), sway = wave(t, .75);
    var act = SPOT.map(function (q, k) {
      var go = CUE[k] + .28, end = go + WORK, busy = seg(c, go, go + .1) * (1 - seg(c, end, end + .1)), nod = Math.sin(PI * seg(c, go - .05, go + .25)), send = Math.sin(PI * seg(c, end, end + .35));
      return { x: q, y: 18, g: 1, hop: .5 * nod + .7 * send, top: .5 * busy * Math.abs(wave(t, .375, k * .2)), look: busy ? .7 * (Math.sin(2 * PI * t / .75 + k) > 0 ? 1 : -1) : (12 - q) / 10, gaze: busy ? 0 : 1, ul: Math.max(send, busy * (.15 + .4 * Math.max(0, wave(t, .375, k * .2)))), ur: Math.max(send, busy * (.15 + .4 * Math.max(0, -wave(t, .375, k * .2)))), body: SHADE[k], front: 1 };
    });
    return make({ x: 6.5, y: 4, pod: 4, top: .25 + .12 * wave(t, 1.5) + .35 * Math.max(w[0], w[1]) * (1 - lift), tx: .5 * s, lx: .95 * clamp(s + idle, -1, 1),
      lhx: -lerp(lerp(.8, x[0], w[0]), .9, lift), lhy: lerp(lerp(5.8 + sway, y[0], w[0]), 3.9, lift), rhx: 10 + lerp(lerp(.8, x[1], w[1]), .9, lift), rhy: lerp(lerp(5.8 - sway, y[1], w[1]), 3.9, lift), act: act });
  };
  var MORE = {
    planning: function (i, t) {
      var c = mod(t, PLAN), s = planAt(c), out = 1 - rise(c, PLAN - .5, PLAN - .1), q, d;
      if (i < ROUTE.length) { q = ROUTE[i]; d = mod((c - 3) * 2.6, 5); var on = seg(s, q[4] - .05, q[4] + .25) * out, hit = c > 3 ? Math.max(0, 1 - Math.abs(d - q[4]) * 2) : 0; return [q[0], q[1], (q[2] + .5 * hit) * on, hit > .3 ? 'spark' : q[3], 1]; }
      q = FLAG[i - ROUTE.length]; if (!q) return hide(20, 6);
      var up = rise(c, 2.2 + (i - ROUTE.length) * .02, 2.5 + (i - ROUTE.length) * .02) * out; return [20.3 + q[0], 6.9 + q[1] * up + (q[0] ? .2 * wave(t, .8, -q[0] * .25) : 0), q[2] * Math.min(1, up * 2), q[3], 1];
    },
    connecting: function (i, t, p) {
      var c = mod(t, PLUG), g = plugGap(c), on = c > 1.15 && c < 3.6, L = i < 20, j = i % 20, s = L ? -1 : 1, key = on ? 'green' : L ? 'blue' : 'spark', cy = 3.7, x0 = 12 + s * (.3 + g), run = on ? Math.max(0, 1 - Math.abs(mod((c - 1.2) * 2.2, 2.2) - 1.1 - s * (j < 9 ? 1.05 - j * .09 : .15)) * 5) : 0;
      if (j < 9) {                                // the cable, from the hand up to the plug
        var hx = p.x + (L ? p.lhx : p.rhx) + .5, hy = p.y + (L ? p.lhy : p.rhy) + .2, u = j / 9, v = 1 - u, mx = 12 + s * 11.4, ex = x0 + s * 2.6;
        return [v * v * hx + 2 * u * v * mx + u * u * ex, v * v * hy + 2 * u * v * (cy + 2.6) + u * u * cy, .7 + .5 * run, run > .4 ? 'spark' : key, 1];
      }
      if (j < 15) { var a = j - 9, far = a > 2; return [x0 + s * (far ? 1.6 : .6), cy + (a % 3 - 1) * (far ? .75 : 1.25), far ? 1 : 1.25, key, 1]; }
      if (L && j < 19) { var b = j - 15; return [x0 + .45 + (b % 2) * .7, cy + (b < 2 ? -.75 : .75), .7, 'ink', on ? 0 : 1]; }
      var f = seg(c, 1.15, 1.65), th = 2 * PI * (L ? 5 : j - 15) / 6 + .5; return [12 + (2.6 + 1.6 * f) * Math.cos(th), cy + (2.3 + .9 * f) * Math.sin(th), f > 0 && f < 1 ? .8 * (1 - f * .6) : 0, 'spark', 1];
    },
    testing: function (i, t) {
      if (i > 24) return hide(18.4, 9);
      var c = mod(t, TEST), a = i % 5, b = Math.floor(i / 5), x = 14.7 + a * 1.9, y = 5.4 + b * 1.9, go = lit(i), u = seg(c, go, go + .2), key = c < go + .06 ? 'mid' : 'green', size = .75 + .65 * u + .4 * Math.sin(PI * u), out = rise(c, TEST - .4, TEST);
      if (i === FAIL) { if (c > go + .06 && c < 3.05) key = 'alert'; else if (c >= 3.05 && c < 3.25) key = 'mid'; if (c > 2.2 && c < 2.95) { x += .3 * wave(t, .12); size += .35; } size += .9 * Math.sin(PI * seg(c, 3.2, 3.5)); }
      var w = seg(c, 3.5 + (a + b) * .07, 3.8 + (a + b) * .07); size += .45 * Math.sin(PI * w); if (c > TEST - .25) key = 'mid';
      return [x, y - .5 * Math.sin(PI * w), lerp(size, .75, out), key, 1];
    },
    debugging: function (i, t, p) {
      var c = mod(t, HUNT), q;
      if (i < 18) { var a = 2 * PI * i / 18; return [p.ptx + 2.9 * Math.cos(a), p.pty + 2.9 * Math.sin(a), 1, 'ink', 1]; }
      i -= 18; if (!BUG[i]) return hide(p.ptx, p.pty);
      var b = bugAt(t), pop = seg(c, 3.4, 3.65), fix = rise(c, 3.65, 3.95), z = rise(c, HUNT - .4, HUNT); q = BUG[i];
      if (c < 3.4 || c > HUNT - .2) { var leg = Math.abs(q[1]) > 1.2 ? .25 * wave(t, .16, i * .5) : 0, bx = c > HUNT - .2 ? seg(c, HUNT - .2, HUNT) : 1; return [b[0] + q[0] * bx + leg, b[1] + q[1] * bx, q[2] * bx, q[3], 1]; }
      var k = TICK[i % TICK.length], e = 1 + 1.1 * Math.sin(PI * .5 * pop); return [p.ptx + lerp(q[0] * e, k[0], fix), p.pty + lerp(q[1] * e, k[1], fix), lerp(q[2] * (1 - .4 * pop), k[2], fix) * (1 - z), fix > .3 ? 'green' : q[3], 1];
    },
    shipping: function (i, t) {
      var c = mod(t, SHIP), h = lift(c), cx = 5.5, shake = c > .3 && c < 1.6 ? .15 * wave(t, .09) : 0, n = ROCKET.length, g = c > 3.7 ? back(seg(c, 3.8, 4.5)) : 1 - rise(c, 2.5, 3.5);
      if (i < n) { var q = ROCKET[i]; return [cx + q[0] * g + shake, 14.5 + q[1] * g + (c > 3.7 ? (1 - Math.min(1, g)) * 3 : -h), q[2] * Math.min(1, g), q[3], 1]; }
      var k = i - n, f, burn = seg(c, .3, .7) * (c < 3.6 ? g : 0);
      if (k < 8) { f = mod(t / .36 + k / 8, 1); return [cx + ((k % 3 - 1) * .8 * (1 - f * .6)) * g + shake, Math.min(18, 14.5 - h + (3.5 + f * (1 + 2.2 * seg(c, .8, 1.3))) * g), (1.1 - .7 * f) * burn, k % 4 === 3 ? 'alert' : 'spark', 1]; }
      k -= 8; f = seg(c, .5 + k * .05, 2.9 + k * .08); var s = k % 2 ? 1 : -1, e = 1 - Math.pow(1 - f, 2.4);
      return [cx + s * (.6 + (1.2 + k * .33) * e), 17.5 - (k % 3) * .8 * e, f > 0 ? (k % 3 ? 1.15 : .8) * Math.sin(PI * Math.min(1, f * 1.02)) : 0, 'mid', k % 2];
    },
    orchestrating: function (i, t, p) {
      var c = mod(t, CREW), k = Math.floor(i / 10), m = i % 10, cx = SPOT[k], go = CUE[k] + .28, end = go + WORK, join = rise(c, 4.5, 4.7), slot = 12 + (k - 1.5) * lerp(2.5, 2, join), gone = rise(c, 5.1, 5.45);
      if (m < 4) {                                // the piece this agent makes: four pixels, one after the other
        var put = seg(c, go + .15 + m * .34, go + .3 + m * .34), u = rise(c, end + .05, end + .55), bow = Math.sin(PI * u), x = lerp(cx, slot, u) + (k === 1 ? -4.2 : k === 2 ? 4.2 : k ? .6 : -.6) * bow, y = lerp(11.5, 2, u) - .9 * gone, g = put + .4 * Math.sin(PI * put) + .15 * Math.sin(PI * seg(c, 4.5, 4.85));
        return [x + (m % 2 ? .5 : -.5) * (1 - gone), y + (m > 1 ? -.5 : .5) * (1 - gone), g * (1 - gone), SHADE[k], 1];
      }
      if (m < 9) {                                // the cue, on its way from his hand to the antenna
        if (m > 6) return hide(cx, 12.5);
        var f = seg(c, CUE[k] + .02 + (m - 4) * .05, CUE[k] + .3 + (m - 4) * .05), hx = p.x + (k > 1 ? p.rhx : p.lhx) + .5, hy = p.y + (k > 1 ? p.rhy : p.lhy) + .5;
        return [lerp(hx, cx, f), lerp(hy, 13.25, f) - 2.2 * Math.sin(PI * f), f > 0 && f < 1 ? [1.25, .8, .5][m - 4] : 0, SHADE[k], 1];
      }
      return [slot, 2, .5 * (1 - seg(c, end + .4, end + .5) + seg(c, 5.5, 5.75)), 'mid', 0];   // where the piece will go
    },
    memorizing: function (i, t, p) {
      var c = mod(t, MEMO), q = PAGE[i], n = PAGE.length;
      if (!q) {                                   // a few sparks fly off when the cap shuts
        var k = i - n, m = 40 - n, f = seg(c, 3.62, 4.3), a = PI * (1.08 + .84 * k / (m - 1)), e = 1 - Math.pow(1 - f, 2.5); return [p.x + 5.5 + (4.2 + 2.6 * e) * Math.cos(a), p.y + 1.5 + (2 + 3.6 * e) * Math.sin(a), f > 0 && f < 1 ? .95 * (1 - f * .75) : 0, k % 2 ? 'blue' : 'spark', 1];
      }
      var x = 18.4 + q[0], y = 4.3 + q[1] + .15 * wave(t, 2), go = 1.1 + i * .058, u = seg(c, go, go + .55), back2 = seg(c, 5.1 + i * .02, 5.25 + i * .02);
      if (c > 4.9) return [x, y, .9 * back2, q[3], 1];
      var v = ease(u), hx = p.x + 7 + (i % 3 - 1) * .6, hy = p.y + p.top + 3;
      return [lerp(x, hx, v), lerp(y, hy, Math.pow(u, 2)) - 1.6 * Math.sin(PI * u), u < 1 ? .9 - .1 * v : 0, q[3], u < .4];
    },
    waiting: function (i, t) {
      var c = mod(t, SAND), a = PI * rise(c, 4.8, 5.4), cx = 5.4, cy = 13.05, x, y, size, key, q;
      if (i < GLASS.length) { q = GLASS[i]; x = q[0]; y = q[1]; size = q[2]; key = q[3]; }
      else {
        var k = i - GLASS.length; q = HEAP[k]; if (!q) return hide(cx, cy);
        var n = HEAP.length, go = .35 + k * .34, u = seg(c, go, go + .45); key = 'spark'; size = .8;
        if (u < .3) { x = lerp(q[0], 0, ease(u / .3)); y = lerp(-q[1], -.5, ease(u / .3)); } else { var w = seg(u, .3, 1); x = lerp(0, q[0], Math.pow(w, 3)); y = lerp(-.5, q[1], w * w); }
        if (u > .1 && u < .9) size = .65;
      }
      var C = Math.cos(a), D = Math.sin(a); return [cx + x * C - y * D, cy + x * D + y * C - 1.2 * Math.sin(a), size, key, 1];
    },
    locked: function (i, t, p) {
      var c = mod(t, GATE), go = gate(t, GATE, .5, 1.9, .2), q;
      if (i < LOCK.length) { q = LOCK[i]; var top = q[3] === 'mid'; return [18.6 + q[0] + .3 * go * wave(t, .3) * (q[1] < 0 ? 1 : .4), 13.6 + q[1] - (top ? .35 * go * Math.abs(wave(t, .3)) : 0), q[2], q[3], 1]; }
      q = KEY[i - LOCK.length]; if (!q) return hide(p.x + 5.5, 4);
      var on = gate(t, GATE, 2.2, 4.5, .3), b = on * (wave(t, .9) > -.35 ? 1 : .5); return [p.x + 5.5 + q[0], 4.2 + q[1] + .25 * wave(t, 1.25), q[2] * b, q[3], 1];
    },
    offline: function (i, t, p) {
      var c = mod(t, LOST), cx = Math.round(p.x * 4) / 4 + 5.5, q;
      if (i < BARS.length) { q = BARS[i]; var on = c > .3 + q[2] * .3 && c < 1.75; return [cx + q[0], 6.5 + q[1], on ? 1 : .75, on ? 'blue' : 'mid', 1]; }
      q = CROSS[i - BARS.length]; if (!q) return hide(cx, 4);
      var g = back(seg(c, 1.7, 2)) * (1 - rise(c, 3.8, 4.1)), sh = c > 1.9 && c < 2.3 ? .3 * wave(t, .12) : 0; return [cx + 6.5 + q[0] * g + sh, 5.5 + q[1] * g, .75 * g, 'alert', 1];
    }
  };
  for (var more in MORE) FORM[more] = MORE[more];
  function sparks(name, t, p) { var o = [], f = FORM[name], i; for (i = 0; i < N; i++) o.push(f ? f(i, t, p) : [17.5, 15, 0, 'spark', 1]); return o; }
  function blend(A, B, u) { return B.map(function (b, i) { var a = A[i], v = ease(clamp(u * 1.3 - .3 * i / N, 0, 1)), w = Math.sin(PI * v); return [lerp(a[0], b[0], v) + w * 1.2 * Math.sin(i * 2.1), lerp(a[1], b[1], v) - w * (.6 + .8 * Math.cos(i * 1.3)), lerp(a[2], b[2], v), v < .5 ? a[3] : b[3], v < .5 ? a[4] : b[4]]; }); }
  var STATES = ['idle', 'listening', 'thinking', 'researching', 'coding', 'teaching', 'asking', 'done', 'stuck', 'sleeping',
    'planning', 'orchestrating', 'connecting', 'testing', 'debugging', 'shipping', 'memorizing', 'waiting', 'locked', 'offline'];
  // ---------- moving from one pose to the next: eyes lead, body follows, hands settle last
  var WIN = { x: [0, .8], y: [0, .7], top: [0, .7], tx: [0, .6], lx: [0, .3], lid: [0, .5], lhx: [.05, .95], lhy: [.05, .95], rhx: [.05, .95], rhy: [.05, .95], eL: [.05, .95], eR: [.05, .95], ptx: [.3, 1], pty: [.3, 1], pod: [0, .7] };
  var POP = { ptr: 1, book: 1 };
  function cast(list, g) { return (list || []).map(function (o) { var q = {}; for (var k in o) q[k] = o[k]; q.g = o.g * g; return q; }); }
  function mix(A, B, u) {
    var p = {}, k;
    for (k in B) {
      if (k === 'act') p.act = cast(A.act, 1 - ease(seg(u, 0, .4))).concat(cast(B.act, ease(seg(u, .5, 1))));
      else if (POP[k]) p[k] = lerp(A[k], B[k], B[k] > A[k] ? ease(seg(u, .5, 1)) : ease(seg(u, 0, .35)));
      else if (k === 'hap') p[k] = u < .45 ? A[k] : B[k];
      else if (WIN[k]) { var e = seg(u, WIN[k][0], WIN[k][1]); p[k] = lerp(A[k], B[k], k[0] === 'p' || k[0] === 'r' && k[1] === 'h' ? back(e) : ease(e)); }
      else p[k] = lerp(A[k], B[k], ease(u));
    }
    var dx = Math.abs(B.x - A.x), n = Math.max(1, Math.round(dx / 1.6));
    p.top += Math.sin(PI * seg(u, 0, .5)) * .5;
    if (dx > .6) { var s = Math.sin(seg(u, 0, .8) * PI * n); p.ll = Math.max(0, s) * .9; p.lr = Math.max(0, -s) * .9; p.y -= Math.abs(s) * .25; }
    p.lid = Math.max(p.lid, 1 - Math.abs(u - .45) / .11);
    return p;
  }
  // ---------- drawing
  var REACH = 3.2;                                // longest distance from shoulder to hand, in mascot pixels
  function reach(p, hx, hy, sx) { var dx = p[hx] - sx, dy = p[hy] - (7 + p.top), d = Math.hypot(dx, dy); if (d > REACH) { p[hx] = sx + dx * REACH / d; p[hy] = 7 + p.top + dy * REACH / d; } }
  function arm(b, sx, sy, hx, hy, bulge, side) {
    var rx = side < 0 ? 0 : 10, d = Math.hypot(hx - rx, hy - 8), size = 1 + .5 * clamp((d - .8) / 1.5, 0, 1); bulge = Math.min(bulge, .5);
    return { d: d, size: size, draw: function (ox, oy) {
      var ax = sx + .5, ay = sy + .5, ex = hx + .5, ey = hy + .5, mx = (ax + ex) / 2 + side * bulge, my = (ay + ey) / 2 + .5;
      if (d > .7) for (var i = 0; i <= 28; i++) { var t = i / 28, q = 1 - t, x = q * q * ax + 2 * q * t * mx + t * t * ex, y = q * q * ay + 2 * q * t * my + t * t * ey; x = Math.round(x * 2) / 2; y = Math.round(y * 2) / 2; b.rect(ox + x - .5, oy + y - .5, 1, 1, 'blue'); }
      b.rect(ox + ex - size / 2, oy + ey - size / 2, size, size, 'blue');
    } };
  }
  // the others: the agents, half his size and drawn on the same pixels
  function small(b, o) {
    var u = .5 * o.g, sq = o.top || 0, ex = (o.look || 0) * .8; if (u < .08) return;
    function put(c, r, w, h, k) { b.rect(o.x + (c - 5.5) * u, o.y - o.hop + (r - 10 + (r < 7.5 ? sq : 0)) * u, w * u, h * u, k); }
    [[2, 7, 1, 3], [1, 9, 1, 1], [8, 7, 1, 3], [9, 9, 1, 1]].forEach(function (q) { b.rect(o.x + (q[0] - 5.5) * u, o.y - o.hop + (q[1] - 10) * u, q[2] * u, q[3] * u, o.body); });
    put(1, 3, 9, 5, o.body); put(2, 2, 7, 1, o.body); put(5, 1, 1, 1, o.body); put(4.5, 0, 2, 1, o.body);
    [[0, o.ul], [10, o.ur]].forEach(function (q) { var hy = 8 - 6.5 * q[1]; put(q[0], hy - (hy < 7.5 ? 0 : sq), 1, hy < 7.5 ? 8 - hy : 1, o.body); });
    [3, 7].forEach(function (c) {
      c += ex; put(c, 4, 1, 2, 'white'); put(c, o.gaze ? 4 : 5, 1, 1, 'black');
    });
  }
  function draw(p, t, sp) {
    reach(p, 'lhx', 'lhy', 1); reach(p, 'rhx', 'rhy', 9);
    var b = new Buffer(), x = p.x, y = p.y, oy = y + p.top, i;
    var air = clamp((8 - p.y - p.pod) / 2, 0, 1), act = p.act || [];
    b.rect(x + 1 + air * 1.5, 18.25, 9 - air * 3, .5, 'shadow');
    function glow(front) { sp.forEach(function (q) { if (!!q[4] === front && q[2] > .12) b.rect(q[0] - q[2] / 2, q[1] - q[2] / 2, Math.max(.25, q[2]), Math.max(.25, q[2]), q[3]); }); }
    glow(false);
    act.forEach(function (o) { if (o.g > .1) b.rect(o.x - 2 * o.g, 18.25, 4 * o.g, .5, 'shadow'); if (!o.front) small(b, o); });
    if (p.pod > .2) { b.rect(x + .5, 18.25 - p.pod, 10, p.pod, 'shadow'); b.rect(x, 18 - p.pod, 11, .75, 'mid'); }
    // legs
    b.rect(x + 2, y + 7 - p.ll, 1, 3, 'blue'); b.rect(x + 1, y + 9 - p.ll, 1, 1, 'blue');
    b.rect(x + 8, y + 7 - p.lr, 1, 3, 'blue'); b.rect(x + 9, y + 9 - p.lr, 1, 1, 'blue');
    // head, leaning a little more at the top
    function sh(r) { return x + p.tx * (1 - r / 8); }
    function row(r, a, z, k) { b.rect(sh(r) + a, oy + r, z - a + 1, 1, k); }
    row(7, 1, 9, 'blue'); row(6, 0, 10, 'navy'); row(6, 2, 8, 'blue'); row(5, 0, 10, 'navy'); row(5, 1, 9, 'blue'); row(4, 0, 10, 'navy'); row(4, 1, 9, 'blue');
    row(3, 1, 9, 'navy'); row(3, 2, 8, 'blue'); row(2, 1, 8, 'navy');
    if (p.hat < .02) { row(1, 2, 9, 'red'); row(0, 2, 6, 'red'); }
    else {                                        // the cap opens like a lid, hinged at the back
      var ang = -1.05 * p.hat, ca = Math.cos(ang), sa = Math.sin(ang), px = sh(1) + 2, py = oy + 2, u, v;
      b.rect(sh(2) + 3, oy + 2, 5, .5 * p.hat, 'black');
      for (v = .125; v < 2; v += .25) for (u = .125; u < (v < 1 ? 8 : 5); u += .25) b.rect(Math.floor((px + u * ca + v * sa) * 2) / 2, Math.floor((py + u * sa - v * ca) * 2) / 2, .5, .5, 'red');
    }
    // eyes
    var ex = sh(4.5) + p.lx, ey = oy + 4;
    [3, 7].forEach(function (c, n) {
      if (p.hap && p.lid < .5) { b.rect(ex + c, ey + .25, 1, .5, 'black'); b.rect(ex + c - .5, ey + .5, .5, 1, 'black'); b.rect(ex + c + 1, ey + .5, .5, 1, 'black'); b.rect(ex + c - .25, ey + .5, 1.5, .25, 'black'); return; }
      if (p.lid > .8) { b.rect(ex + c - .25, ey + 1.25, 1.5, .5, 'black'); return; }
      var open = 2 * (1 - p.lid);
      b.rect(ex + c, ey + 2 - open, 1, open, 'white'); b.rect(ex + c, ey + 2 - Math.min(1, open), 1, Math.min(1, open), 'black');
    });
    // book
    if (p.book > .05) {
      var gh = 3 * p.book, gy = y + 10.1 - gh, mid = x + 5.5, fl = seg(mod(t, 2.4), 1.15, 1.75);
      b.rect(x - .75, gy + .25, 12.5, gh - .25, 'red'); b.rect(x - .25, gy, 5.6, gh - .5, 'paper'); b.rect(mid + .15, gy, 5.6, gh - .5, 'paper'); b.rect(mid - .15, gy + .25, .3, gh - .5, 'mid');
      if (p.book > .85) { for (i = 0; i < 3; i++) { b.rect(x + .5, gy + .45 + i * .65, [4, 3.2, 3.7][i], .25, 'mid'); b.rect(mid + .8, gy + .45 + i * .65, [3.6, 4, 2.8][i], .25, 'mid'); }
        if (fl > 0 && fl < 1) { var fw = 5.6 * Math.cos(fl * PI), up = .35 * Math.sin(fl * PI); b.rect(Math.min(mid, mid + fw), gy - up, Math.max(.3, Math.abs(fw)), gh - .5, 'paper'); b.rect(mid + fw - .12, gy - up, .25, gh - .5, 'mid'); } }
    }
    var L = arm(b, 1, 7 + p.top, p.lhx, p.lhy, p.eL, -1), Rr = arm(b, 9, 7 + p.top, p.rhx, p.rhy, p.eR, 1), hx = x + p.rhx + .5, hy = y + p.rhy + .5;
    // the pointer lives in the right hand
    if (p.ptr > .05) { var n = 60, dx = p.ptx - hx, dy = p.pty - hy; for (i = 0; i <= n * p.ptr; i++) b.rect(hx + dx * i / n - .125, hy + dy * i / n - .125, .375, .375, 'ink'); if (p.ptr > .9) b.rect(p.ptx - .3, p.pty - .3, .75, .75, 'red'); }
    L.draw(x, y); Rr.draw(x, y);
    act.forEach(function (o) { if (o.front) small(b, o); });
    glow(true);
    return b.paths();
  }
  // ---------- the state machine. Time is passed in, so it can also be rendered frame by frame.
  function Machine(state) { this.state = state || 'idle'; this.t0 = 0; this.from = null; this.now = 0; }
  Machine.prototype.pose = function (T) {
    var B = POSE[this.state](T - this.t0), p = B, sp = sparks(this.state, T - this.t0, B);
    if (this.from) {
      var u = (T - this.t0) / this.dur;
      if (u >= 1) this.from = null;
      else {
        var f = this.from, A = f.still || POSE[f.name](T - f.t0);
        p = mix(A, B, u); sp = blend(f.sp || sparks(f.name, T - f.t0, A), sp, u);
      }
    }
    if (!p.hap && p.lid < .8) { var bl = mod(T, 3.3); if (bl < .13) p.lid = 1; }
    return { p: p, sp: sp };
  };
  Machine.prototype.set = function (state, T) {
    if (!POSE[state] || state === this.state) return;
    var busy = this.from, now = this.pose(T), cur = now.p;
    if (!this.from) busy = null;
    this.from = { name: this.state, t0: this.t0, still: busy ? cur : null, sp: busy ? now.sp : null };
    this.state = state; this.t0 = T;
    this.dur = .85 + Math.min(.25, Math.abs(POSE[state](0).x - cur.x) * .05);
  };
  Machine.prototype.frame = function (T) { var q = this.pose(T); return draw(q.p, T, q.sp); };
  // ---------- ready to use in a page
  function mount(el, opt) {
    opt = opt || {}; var NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), g = document.createElementNS(NS, 'g'), paths = {}, m = new Machine(opt.state), pal = COLORS[opt.tone] || COLORS.light;
    svg.setAttribute('viewBox', '0 0 408 400'); svg.setAttribute('shape-rendering', 'crispEdges'); svg.setAttribute('role', 'img'); svg.style.width = '100%'; svg.style.height = '100%'; g.setAttribute('transform', 'scale(4.25 5)'); svg.appendChild(g);
    KEYS.forEach(function (k) { paths[k] = document.createElementNS(NS, 'path'); paths[k].setAttribute('fill', pal[k]); g.appendChild(paths[k]); }); el.appendChild(svg);
    var still = root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false }, start = performance.now(), last = -1, id;
    function paint(f) { KEYS.forEach(function (k) { paths[k].setAttribute('d', f[k]); }); }
    function label() { svg.setAttribute('aria-label', 'Sudomagus mascot, ' + m.state); }
    function tick(n) { id = requestAnimationFrame(tick); var T = (n - start) / 1000; if (still.matches || T - last < .038) return; last = T; paint(m.frame(T)); }
    function hold() { var s = new Machine(m.state); paint(s.frame(2.2)); }
    paint(m.frame(0)); label(); if (still.matches) hold(); id = requestAnimationFrame(tick);
    return { set: function (s) { m.set(s, (performance.now() - start) / 1000); label(); if (still.matches) hold(); }, get state() { return m.state; }, destroy: function () { cancelAnimationFrame(id); svg.remove(); } };
  }
  root.SudomagusMascot = { STATES: STATES, KEYS: KEYS, COLORS: COLORS, Machine: Machine, mount: mount };
  if (typeof module !== 'undefined') module.exports = root.SudomagusMascot;
})(typeof window !== 'undefined' ? window : globalThis);
