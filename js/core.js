/* =============================================================
   30-DAY ISLAND — core.js
   Shared namespace, math helpers, seeded RNG, value noise,
   event bus, and the input manager.
   ============================================================= */
(function (root) {
  'use strict';
  var ISL = root.ISL = root.ISL || {};

  /* ---------------------------------------------------------- math */
  var U = ISL.util = {
    TAU: Math.PI * 2,
    clamp: function (v, a, b) { return v < a ? a : (v > b ? b : v); },
    clamp01: function (v) { return v < 0 ? 0 : (v > 1 ? 1 : v); },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    invLerp: function (a, b, v) { return b === a ? 0 : (v - a) / (b - a); },
    smooth: function (t) { t = U.clamp01(t); return t * t * (3 - 2 * t); },
    smoother: function (t) { t = U.clamp01(t); return t * t * t * (t * (t * 6 - 15) + 10); },
    dist2: function (ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; },
    dist: function (ax, ay, bx, by) { return Math.sqrt(U.dist2(ax, ay, bx, by)); },
    // Move `a` toward `b` by at most `d`.
    approach: function (a, b, d) { return a < b ? Math.min(a + d, b) : Math.max(a - d, b); },
    // Frame-rate independent exponential smoothing.
    damp: function (a, b, rate, dt) { return U.lerp(a, b, 1 - Math.exp(-rate * dt)); },
    sign: function (v) { return v < 0 ? -1 : (v > 0 ? 1 : 0); },
    round2: function (v) { return Math.round(v * 100) / 100; },

    /* --------------------------------------------------- formatting */
    pad2: function (n) { return (n < 10 ? '0' : '') + n; },
    // 14.58 hours -> "14:34"
    clockString: function (hours) {
      var h = Math.floor(hours) % 24;
      var m = Math.floor((hours - Math.floor(hours)) * 60);
      return U.pad2(h) + ':' + U.pad2(m);
    },
    titleCase: function (s) {
      return String(s).replace(/_/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); });
    },

    /* -------------------------------------------------------- color */
    rgba: function (r, g, b, a) {
      return 'rgba(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ',' + (a === undefined ? 1 : U.round2(a)) + ')';
    },
    mixRGB: function (c1, c2, t) {
      return [U.lerp(c1[0], c2[0], t), U.lerp(c1[1], c2[1], t), U.lerp(c1[2], c2[2], t)];
    },
    rgbStr: function (c, a) { return U.rgba(c[0], c[1], c[2], a); },
    // Shift an [r,g,b] triple by a multiplier, staying in range.
    shade: function (c, m) {
      return [U.clamp(c[0] * m, 0, 255), U.clamp(c[1] * m, 0, 255), U.clamp(c[2] * m, 0, 255)];
    },

    /* --------------------------------------------------- collections */
    pick: function (arr, rng) { return arr[Math.floor((rng ? rng() : Math.random()) * arr.length)]; },
    shuffle: function (arr, rng) {
      var r = rng || Math.random;
      for (var i = arr.length - 1; i > 0; i--) {
        var j = Math.floor(r() * (i + 1));
        var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
      }
      return arr;
    },
    // Deterministic 32-bit hash of a string, used to derive sub-seeds.
    hashStr: function (s) {
      var h = 2166136261 >>> 0;
      for (var i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619) >>> 0;
      }
      return h >>> 0;
    }
  };

  /* ----------------------------------------------------------- RNG */
  // mulberry32 — small, fast, good enough for gameplay, fully seedable
  // so a save file reproduces the same world.
  ISL.makeRNG = function (seed) {
    var a = (seed >>> 0) || 1;
    var fn = function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    fn.int = function (min, max) { return min + Math.floor(fn() * (max - min + 1)); };
    fn.range = function (min, max) { return min + fn() * (max - min); };
    fn.chance = function (p) { return fn() < p; };
    fn.pick = function (arr) { return arr[Math.floor(fn() * arr.length)]; };
    // Signed value in [-m, m].
    fn.spread = function (m) { return (fn() * 2 - 1) * m; };
    return fn;
  };

  /* --------------------------------------------------------- noise */
  // Value noise with fBm. Enough for coastlines, canopy density and
  // cloud shadows without pulling in a library.
  ISL.makeNoise = function (seed) {
    var rng = ISL.makeRNG(seed);
    var SIZE = 256, MASK = 255;
    var perm = new Uint8Array(SIZE * 2);
    var vals = new Float32Array(SIZE);
    var i;
    for (i = 0; i < SIZE; i++) { perm[i] = i; vals[i] = rng(); }
    for (i = SIZE - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = perm[i]; perm[i] = perm[j]; perm[j] = t;
    }
    for (i = 0; i < SIZE; i++) perm[SIZE + i] = perm[i];

    function vAt(xi, yi) { return vals[perm[(perm[xi & MASK] + (yi & MASK)) & MASK]]; }

    var N = {
      // Single octave in [0,1].
      at: function (x, y) {
        var xi = Math.floor(x), yi = Math.floor(y);
        var xf = x - xi, yf = y - yi;
        var u = U.smooth(xf), v = U.smooth(yf);
        var a = vAt(xi, yi), b = vAt(xi + 1, yi);
        var c = vAt(xi, yi + 1), d = vAt(xi + 1, yi + 1);
        return U.lerp(U.lerp(a, b, u), U.lerp(c, d, u), v);
      },
      // Fractal Brownian motion, normalised to [0,1].
      fbm: function (x, y, octaves, lac, gain) {
        octaves = octaves || 4; lac = lac || 2; gain = gain === undefined ? 0.5 : gain;
        var amp = 1, freq = 1, sum = 0, norm = 0;
        for (var o = 0; o < octaves; o++) {
          sum += N.at(x * freq, y * freq) * amp;
          norm += amp;
          amp *= gain; freq *= lac;
        }
        return sum / norm;
      },
      // Ridged variant — good for rocky spurs.
      ridge: function (x, y, octaves) {
        return 1 - Math.abs(N.fbm(x, y, octaves || 3) * 2 - 1);
      }
    };
    return N;
  };

  /* ----------------------------------------------------- event bus */
  ISL.Bus = function () {
    var map = Object.create(null);
    return {
      on: function (evt, fn) {
        (map[evt] || (map[evt] = [])).push(fn);
        return function () { this_off(evt, fn); };
        function this_off(e, f) {
          var l = map[e]; if (!l) return;
          var i = l.indexOf(f); if (i >= 0) l.splice(i, 1);
        }
      },
      off: function (evt, fn) {
        var l = map[evt]; if (!l) return;
        var i = l.indexOf(fn); if (i >= 0) l.splice(i, 1);
      },
      emit: function (evt, payload) {
        var l = map[evt]; if (!l) return;
        // Iterate a copy so handlers may unsubscribe safely.
        var copy = l.slice();
        for (var i = 0; i < copy.length; i++) {
          try { copy[i](payload); }
          catch (err) { console.error('[bus] handler for "' + evt + '" threw', err); }
        }
      },
      clear: function () { map = Object.create(null); }
    };
  };

  /* --------------------------------------------------------- input */
  // Keys are normalised to lowercase single letters or names like
  // "arrowup", "shift", "escape". `justPressed` is cleared once per
  // frame by the game loop via endFrame().
  ISL.input = (function () {
    var down = Object.create(null);
    var pressed = Object.create(null);
    var released = Object.create(null);
    var enabled = true;

    // Keys we swallow so the browser doesn't scroll / search / quick-find.
    var SWALLOW = {
      'arrowup': 1, 'arrowdown': 1, 'arrowleft': 1, 'arrowright': 1,
      ' ': 1, 'tab': 1, "'": 1, '/': 1
    };

    var mouse = { x: 0, y: 0, down: false, clicked: false, rightClicked: false, wheel: 0 };

    function norm(e) { return String(e.key).toLowerCase(); }

    function onKeyDown(e) {
      if (!enabled) return;
      var k = norm(e);
      // Let the browser keep its own modifier combos (copy, reload, devtools).
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (SWALLOW[k]) e.preventDefault();
      if (!down[k]) pressed[k] = true;
      down[k] = true;
    }
    function onKeyUp(e) {
      var k = norm(e);
      down[k] = false;
      released[k] = true;
    }
    function blur() {
      // Dropping focus mid-sprint should not leave the key stuck on.
      for (var k in down) down[k] = false;
      mouse.down = false;
    }

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', blur);

    var API = {
      /** Attach mouse listeners to the game canvas. */
      attachMouse: function (el) {
        el.addEventListener('mousemove', function (e) {
          var r = el.getBoundingClientRect();
          mouse.x = (e.clientX - r.left) * (el.width / r.width);
          mouse.y = (e.clientY - r.top) * (el.height / r.height);
        });
        el.addEventListener('mousedown', function (e) {
          if (e.button === 0) { mouse.down = true; mouse.clicked = true; }
          if (e.button === 2) mouse.rightClicked = true;
        });
        window.addEventListener('mouseup', function (e) {
          if (e.button === 0) mouse.down = false;
        });
        el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      },
      mouse: mouse,
      isDown: function (k) { return !!down[k]; },
      justPressed: function (k) { return !!pressed[k]; },
      justReleased: function (k) { return !!released[k]; },
      /** True if any of the given keys is held. */
      anyDown: function (keys) {
        for (var i = 0; i < keys.length; i++) if (down[keys[i]]) return true;
        return false;
      },
      anyPressed: function (keys) {
        for (var i = 0; i < keys.length; i++) if (pressed[keys[i]]) return true;
        return false;
      },
      setEnabled: function (v) { enabled = v; if (!v) blur(); },
      /** Clear per-frame edge state. Called once at the end of each tick. */
      endFrame: function () {
        pressed = Object.create(null);
        released = Object.create(null);
        mouse.clicked = false;
        mouse.rightClicked = false;
        mouse.wheel = 0;
      },
      /** Forget all held keys — used when opening a modal panel. */
      flush: blur
    };
    return API;
  })();

})(typeof window !== 'undefined' ? window : this);
