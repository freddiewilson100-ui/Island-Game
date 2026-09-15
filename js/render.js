/* =============================================================
   30-DAY ISLAND — render.js  (part 1: terrain)
   Terrain is baked into 16x16-tile chunks once and reused; only
   water, entities, weather and light are redrawn every frame.
   ============================================================= */
(function (root) {
  'use strict';
  var ISL = root.ISL;
  var U = ISL.util;
  var WC = ISL.worldConst;
  var T = WC.T, TILE = WC.TILE, TILEDEF = WC.TILEDEF;

  var CHUNK = 16;                 // tiles per chunk side
  var CHUNK_PX = CHUNK * TILE;    // 512

  /* ---------------------------------------------- deterministic hash */
  function h2(x, y, s) {
    var n = (x * 374761393 + y * 668265263 + (s || 0) * 1274126177) | 0;
    n = (n ^ (n >>> 13)) | 0;
    n = Math.imul(n, 1274126177) | 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  function px(g, x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }

  /* ================================================== tile painters */
  // Each painter fills one 32x32 tile at (ox,oy) in chunk space.
  var PAINT = {};

  PAINT[T.SAND] = function (g, ox, oy, tx, ty) {
    var v = h2(tx, ty, 1);
    var base = [231, 211, 162];
    var c = U.shade(base, 0.96 + v * 0.09);
    px(g, ox, oy, TILE, TILE, U.rgbStr(c));
    // Speckle: grains and the odd shell fragment.
    for (var i = 0; i < 14; i++) {
      var sx = ox + Math.floor(h2(tx * 31 + i, ty * 17, 2) * TILE);
      var sy = oy + Math.floor(h2(tx * 13, ty * 41 + i, 3) * TILE);
      var d = h2(i, tx + ty, 4);
      px(g, sx, sy, 2, 2, d > 0.85 ? 'rgba(255,252,236,0.55)' : 'rgba(198,172,124,0.42)');
    }
    if (v > 0.93) {
      px(g, ox + 12, oy + 14, 4, 3, 'rgba(250,238,224,0.8)');
      px(g, ox + 13, oy + 17, 2, 2, 'rgba(222,200,178,0.7)');
    }
  };

  PAINT[T.SANDPATH] = PAINT[T.SAND];

  PAINT[T.GRASS] = function (g, ox, oy, tx, ty) {
    var v = h2(tx, ty, 5);
    var base = [106, 156, 76];
    px(g, ox, oy, TILE, TILE, U.rgbStr(U.shade(base, 0.92 + v * 0.16)));
    // Blades, leaning consistently so the field reads as windblown.
    for (var i = 0; i < 11; i++) {
      var bx = ox + Math.floor(h2(tx * 7 + i, ty * 3, 6) * (TILE - 3)) + 1;
      var by = oy + Math.floor(h2(tx * 5, ty * 11 + i, 7) * (TILE - 5)) + 2;
      var bh = 3 + Math.floor(h2(i, tx * ty, 8) * 3);
      var tint = h2(i + 3, tx - ty, 9);
      var col = tint > 0.72 ? 'rgba(146,196,104,0.85)'
              : tint > 0.34 ? 'rgba(86,132,62,0.8)' : 'rgba(64,104,48,0.7)';
      px(g, bx, by, 1, bh, col);
      px(g, bx + 1, by + 1, 1, bh - 1, col);
    }
    if (v > 0.965) { // a stray wildflower
      px(g, ox + 10, oy + 18, 2, 2, 'rgba(240,230,140,0.9)');
      px(g, ox + 11, oy + 20, 1, 3, 'rgba(90,140,70,0.9)');
    }
  };

  PAINT[T.JUNGLE] = function (g, ox, oy, tx, ty) {
    var v = h2(tx, ty, 10);
    var base = [68, 120, 64];
    px(g, ox, oy, TILE, TILE, U.rgbStr(U.shade(base, 0.88 + v * 0.20)));
    for (var i = 0; i < 9; i++) {
      var fx = ox + Math.floor(h2(tx * 9 + i, ty * 7, 11) * (TILE - 8)) + 2;
      var fy = oy + Math.floor(h2(tx * 3, ty * 13 + i, 12) * (TILE - 8)) + 3;
      var col = h2(i, tx * 2 + ty, 13) > 0.5 ? 'rgba(52,96,52,0.8)' : 'rgba(92,148,80,0.72)';
      // Little fern: a spine with fronds either side.
      px(g, fx + 2, fy, 1, 6, col);
      px(g, fx, fy + 1, 2, 1, col);
      px(g, fx + 3, fy + 2, 2, 1, col);
      px(g, fx, fy + 4, 2, 1, col);
    }
    px(g, ox, oy, TILE, TILE, 'rgba(16,40,26,0.10)');
  };

  PAINT[T.DEEPJUNGLE] = function (g, ox, oy, tx, ty) {
    var v = h2(tx, ty, 14);
    var base = [40, 78, 50];
    px(g, ox, oy, TILE, TILE, U.rgbStr(U.shade(base, 0.84 + v * 0.22)));
    for (var i = 0; i < 13; i++) {
      var fx = ox + Math.floor(h2(tx * 11 + i, ty * 5, 15) * (TILE - 6)) + 1;
      var fy = oy + Math.floor(h2(tx * 17, ty * 9 + i, 16) * (TILE - 6)) + 1;
      var col = h2(i, tx + ty * 3, 17) > 0.6 ? 'rgba(28,58,38,0.85)' : 'rgba(58,104,62,0.6)';
      px(g, fx, fy, 2, 4, col);
      px(g, fx - 1, fy + 2, 4, 1, col);
    }
    // Roots crawling across the floor.
    if (v > 0.6) {
      g.strokeStyle = 'rgba(58,44,32,0.45)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(ox, oy + v * TILE);
      g.quadraticCurveTo(ox + TILE / 2, oy + (1 - v) * TILE, ox + TILE, oy + v * TILE * 0.7);
      g.stroke();
    }
    px(g, ox, oy, TILE, TILE, 'rgba(8,24,18,0.22)');
  };

  PAINT[T.MARSH] = function (g, ox, oy, tx, ty) {
    var v = h2(tx, ty, 18);
    px(g, ox, oy, TILE, TILE, U.rgbStr(U.shade([88, 114, 76], 0.9 + v * 0.16)));
    for (var i = 0; i < 8; i++) {
      var mx = ox + Math.floor(h2(tx + i, ty * 3, 19) * TILE);
      var my = oy + Math.floor(h2(tx * 3, ty + i, 20) * TILE);
      px(g, mx, my, 3, 2, 'rgba(70,104,96,0.5)');
    }
    for (var j = 0; j < 4; j++) {
      var rx = ox + Math.floor(h2(tx * 5 + j, ty * 7, 21) * (TILE - 4)) + 2;
      var ry = oy + Math.floor(h2(tx * 2, ty * 5 + j, 22) * (TILE - 10)) + 6;
      px(g, rx, ry, 1, 8, 'rgba(120,146,86,0.75)');
    }
  };

  PAINT[T.GRAVEL] = function (g, ox, oy, tx, ty) {
    var v = h2(tx, ty, 23);
    px(g, ox, oy, TILE, TILE, U.rgbStr(U.shade([152, 144, 128], 0.9 + v * 0.18)));
    for (var i = 0; i < 16; i++) {
      var gx = ox + Math.floor(h2(tx * 3 + i, ty * 11, 24) * (TILE - 3));
      var gy = oy + Math.floor(h2(tx * 13, ty * 3 + i, 25) * (TILE - 3));
      var s = h2(i, tx ^ ty, 26);
      px(g, gx, gy, s > 0.7 ? 3 : 2, s > 0.7 ? 2 : 2,
        s > 0.5 ? 'rgba(178,170,154,0.75)' : 'rgba(112,106,96,0.6)');
    }
  };

  PAINT[T.ROCK] = function (g, ox, oy, tx, ty) {
    var v = h2(tx, ty, 27);
    px(g, ox, oy, TILE, TILE, U.rgbStr(U.shade([128, 126, 124], 0.88 + v * 0.20)));
    // Blocky shelves with a lit top edge.
    for (var i = 0; i < 3; i++) {
      var w = 10 + Math.floor(h2(tx + i, ty, 28) * 14);
      var hh = 7 + Math.floor(h2(tx, ty + i, 29) * 10);
      var rx = ox + Math.floor(h2(tx * 3 + i, ty * 5, 30) * (TILE - w));
      var ry = oy + Math.floor(h2(tx * 7, ty * 3 + i, 31) * (TILE - hh));
      px(g, rx, ry, w, hh, 'rgba(146,144,142,0.55)');
      px(g, rx, ry, w, 2, 'rgba(184,182,178,0.5)');
      px(g, rx, ry + hh - 2, w, 2, 'rgba(84,82,82,0.45)');
    }
  };

  PAINT[T.MOUNT] = function (g, ox, oy, tx, ty) {
    var v = h2(tx, ty, 32);
    px(g, ox, oy, TILE, TILE, U.rgbStr(U.shade([148, 143, 146], 0.88 + v * 0.20)));
    // Strata only on some tiles, and angled by position, so the slope
    // does not read as one repeated stamp.
    var strata = h2(tx, ty, 47);
    if (strata > 0.45) {
      g.strokeStyle = 'rgba(102,98,104,' + (0.28 + strata * 0.26).toFixed(2) + ')';
      g.lineWidth = 1 + (strata > 0.85 ? 1 : 0);
      g.beginPath();
      if (strata > 0.7) { g.moveTo(ox, oy + v * TILE); g.lineTo(ox + TILE, oy + (0.25 + v * 0.5) * TILE); }
      else { g.moveTo(ox + v * TILE, oy); g.lineTo(ox + (1 - v) * TILE, oy + TILE); }
      g.stroke();
    }
    // Scree
    for (var i = 0; i < 7; i++) {
      var sx = ox + Math.floor(h2(tx * 5 + i, ty, 33) * (TILE - 2));
      var sy = oy + Math.floor(h2(tx, ty * 5 + i, 34) * (TILE - 2));
      var d = h2(i, tx + ty, 48);
      px(g, sx, sy, d > 0.7 ? 3 : 2, 2, d > 0.5 ? 'rgba(198,196,200,0.40)' : 'rgba(104,100,106,0.38)');
    }
  };

  PAINT[T.CLIFF] = function (g, ox, oy, tx, ty) {
    var v = h2(tx, ty, 35);
    px(g, ox, oy, TILE, TILE, U.rgbStr(U.shade([74, 72, 76], 0.85 + v * 0.22)));
    px(g, ox, oy, TILE, 3, 'rgba(126,124,130,0.55)');
    for (var i = 0; i < 5; i++) {
      var cy = oy + 4 + i * 6;
      px(g, ox + Math.floor(h2(tx, ty + i, 36) * 8), cy, TILE - 6, 1, 'rgba(44,42,48,0.55)');
    }
  };

  PAINT[T.RUIN] = function (g, ox, oy, tx, ty) {
    var v = h2(tx, ty, 37);
    px(g, ox, oy, TILE, TILE, U.rgbStr(U.shade([138, 132, 120], 0.9 + v * 0.16)));
    // Flagstones with mossy joints.
    px(g, ox + 1, oy + 1, 14, 14, 'rgba(158,152,138,0.6)');
    px(g, ox + 17, oy + 1, 14, 14, 'rgba(148,142,130,0.6)');
    px(g, ox + 1, oy + 17, 14, 14, 'rgba(144,138,126,0.6)');
    px(g, ox + 17, oy + 17, 14, 14, 'rgba(154,148,134,0.6)');
    if (v > 0.55) px(g, ox + 14, oy + 2, 3, 28, 'rgba(96,118,78,0.35)');
    if (v > 0.75) px(g, ox + 2, oy + 14, 28, 3, 'rgba(96,118,78,0.30)');
  };

  PAINT[T.CAVEFLOOR] = function (g, ox, oy, tx, ty) {
    var v = h2(tx, ty, 38);
    px(g, ox, oy, TILE, TILE, U.rgbStr(U.shade([62, 58, 64], 0.82 + v * 0.30)));
    for (var i = 0; i < 10; i++) {
      var sx = ox + Math.floor(h2(tx * 7 + i, ty * 3, 39) * TILE);
      var sy = oy + Math.floor(h2(tx * 3, ty * 7 + i, 40) * TILE);
      px(g, sx, sy, 2, 2, h2(i, tx + ty, 41) > 0.6 ? 'rgba(88,82,92,0.6)' : 'rgba(40,36,44,0.6)');
    }
  };

  PAINT[T.CAVEWALL] = function (g, ox, oy, tx, ty) {
    var v = h2(tx, ty, 42);
    px(g, ox, oy, TILE, TILE, U.rgbStr(U.shade([28, 26, 32], 0.8 + v * 0.35)));
    px(g, ox, oy, TILE, 2, 'rgba(58,54,66,0.5)');
    for (var i = 0; i < 4; i++) {
      px(g, ox + Math.floor(h2(tx + i, ty, 43) * 24), oy + 6 + i * 7, 8, 1, 'rgba(16,14,20,0.7)');
    }
  };

  // Water tiles get a flat base here; the animation happens per frame.
  function waterBase(col) {
    return function (g, ox, oy, tx, ty) {
      var v = h2(tx, ty, 44);
      px(g, ox, oy, TILE, TILE, U.rgbStr(U.shade(col, 0.94 + v * 0.10)));
    };
  }
  PAINT[T.DEEP] = waterBase([18, 52, 86]);
  PAINT[T.OCEAN] = waterBase([32, 92, 136]);
  PAINT[T.SHALLOW] = waterBase([92, 178, 200]);
  PAINT[T.LAKE] = waterBase([44, 110, 134]);
  PAINT[T.RIVER] = waterBase([74, 152, 172]);

  /* --------------------------------------------- edge feathering ---
     Blend a tile toward its neighbours with a scattering of pixels so
     biome boundaries look organic instead of gridded. */
  var EDGE_PRIORITY = {};
  EDGE_PRIORITY[T.SAND] = 5; EDGE_PRIORITY[T.SANDPATH] = 5;
  EDGE_PRIORITY[T.GRAVEL] = 4; EDGE_PRIORITY[T.ROCK] = 4;
  EDGE_PRIORITY[T.MOUNT] = 4; EDGE_PRIORITY[T.RUIN] = 4;
  EDGE_PRIORITY[T.GRASS] = 3; EDGE_PRIORITY[T.MARSH] = 3;
  EDGE_PRIORITY[T.JUNGLE] = 2; EDGE_PRIORITY[T.DEEPJUNGLE] = 1;

  function featherEdges(g, map, ox, oy, tx, ty) {
    var self = map.tiles[ty * map.w + tx];
    var sp = EDGE_PRIORITY[self];
    if (sp === undefined) return;
    var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (var d = 0; d < 4; d++) {
      var nx = tx + dirs[d][0], ny = ty + dirs[d][1];
      if (nx < 0 || ny < 0 || nx >= map.w || ny >= map.h) continue;
      var nt = map.tiles[ny * map.w + nx];
      var np = EDGE_PRIORITY[nt];
      if (np === undefined || np <= sp) continue;   // only stronger bleeds in
      var col = TILEDEF[nt].base;
      var c = U.rgbStr(col, 0.75);
      for (var i = 0; i < 20; i++) {
        var t = h2(tx * 13 + i, ty * 7 + d, 45);
        var depth = Math.floor(h2(i, tx + ty * 3, 46) * 9);
        if (depth > 7) continue;
        var alongPos = Math.floor(t * TILE);
        var pxx, pyy;
        if (dirs[d][0] === 1) { pxx = ox + TILE - 1 - depth; pyy = oy + alongPos; }
        else if (dirs[d][0] === -1) { pxx = ox + depth; pyy = oy + alongPos; }
        else if (dirs[d][1] === 1) { pxx = ox + alongPos; pyy = oy + TILE - 1 - depth; }
        else { pxx = ox + alongPos; pyy = oy + depth; }
        g.fillStyle = c;
        g.fillRect(pxx, pyy, 2, 2);
      }
    }
  }

  /* ---------------------------------------------------- chunk cache */
  function createChunkCache(world) {
    var cache = Object.create(null);
    var order = [];
    var LIMIT = 90;

    function key(mapId, cx, cy) { return mapId + ':' + cx + ':' + cy; }

    // How much canopy sits over a single tile.
    function rawShade(map, tx, ty) {
      if (tx < 0 || ty < 0 || tx >= map.w || ty >= map.h) return 0;
      var t = map.tiles[ty * map.w + tx];
      if (t === T.DEEPJUNGLE) return 0.46;
      if (t === T.JUNGLE) return 0.17;
      if (t === T.CLIFF) return 0.15;
      return 0;
    }

    // Box-blurred over the real tile grid, so the gradient is continuous
    // across chunk boundaries instead of clamping at each chunk's edge.
    function shadeAt(map, tx, ty) {
      var sum = 0, n = 0;
      for (var oy = -1; oy <= 1; oy++) {
        for (var ox = -1; ox <= 1; ox++) {
          var wgt = (ox === 0 && oy === 0) ? 4 : (ox === 0 || oy === 0) ? 2 : 1;
          sum += rawShade(map, tx + ox, ty + oy) * wgt;
          n += wgt;
        }
      }
      return sum / n;
    }

    function bake(map, cx, cy) {
      var cv = document.createElement('canvas');
      cv.width = CHUNK_PX; cv.height = CHUNK_PX;
      var g = cv.getContext('2d');
      g.imageSmoothingEnabled = false;

      for (var ly = 0; ly < CHUNK; ly++) {
        for (var lx = 0; lx < CHUNK; lx++) {
          var tx = cx * CHUNK + lx, ty = cy * CHUNK + ly;
          var inMap = tx >= 0 && ty >= 0 && tx < map.w && ty < map.h;
          var t = inMap ? map.tiles[ty * map.w + tx] : (map.interior ? T.CAVEWALL : T.DEEP);
          var p = PAINT[t] || PAINT[T.GRASS];
          p(g, lx * TILE, ly * TILE, tx, ty);
          if (inMap) {
            featherEdges(g, map, lx * TILE, ly * TILE, tx, ty);
            var a = shadeAt(map, tx, ty);
            if (a > 0.004) {
              g.fillStyle = 'rgba(6,20,14,' + a.toFixed(3) + ')';
              g.fillRect(lx * TILE, ly * TILE, TILE, TILE);
            }
          }
        }
      }
      return { canvas: cv };
    }

    return {
      get: function (map, cx, cy) {
        var k = key(map.id, cx, cy);
        var c = cache[k];
        if (c) return c;
        c = bake(map, cx, cy);
        cache[k] = c;
        order.push(k);
        while (order.length > LIMIT) {
          var old = order.shift();
          if (old !== k) delete cache[old];
        }
        return c;
      },
      invalidate: function () { cache = Object.create(null); order.length = 0; }
    };
  }

  ISL.renderTerrain = {
    CHUNK: CHUNK, CHUNK_PX: CHUNK_PX,
    createChunkCache: createChunkCache,
    hash: h2, PAINT: PAINT
  };

})(window);

/* =============================================================
   30-DAY ISLAND — render.js  (part 2: the scene)
   ============================================================= */
(function (root) {
  'use strict';
  var ISL = root.ISL;
  var U = ISL.util;
  var WC = ISL.worldConst;
  var T = WC.T, TILE = WC.TILE, TILEDEF = WC.TILEDEF;
  var RT = ISL.renderTerrain;
  var CHUNK = RT.CHUNK, CHUNK_PX = RT.CHUNK_PX;

  /* ================================================ particle system */
  function createParticles() {
    var list = [];
    var texts = [];
    var MAX = 460;

    var P = {
      list: list, texts: texts,

      spawn: function (o) {
        if (list.length >= MAX) list.shift();
        list.push({
          x: o.x, y: o.y,
          vx: o.vx || 0, vy: o.vy || 0,
          ax: o.ax || 0, ay: o.ay === undefined ? 0 : o.ay,
          life: o.life || 0.6, t: 0,
          size: o.size || 3, shrink: o.shrink === undefined ? 1 : o.shrink,
          color: o.color || '#fff', glow: !!o.glow,
          drag: o.drag === undefined ? 0 : o.drag,
          shape: o.shape || 'rect'
        });
      },

      /** A quick puff of n particles — gathering, impacts, footfalls. */
      burst: function (x, y, n, opts) {
        opts = opts || {};
        for (var i = 0; i < n; i++) {
          var a = (opts.angle === undefined ? Math.random() * U.TAU : opts.angle + (Math.random() - 0.5) * (opts.spread || 1.2));
          var sp = (opts.speed || 60) * (0.45 + Math.random() * 0.8);
          P.spawn({
            x: x + (Math.random() - 0.5) * (opts.jitter || 6),
            y: y + (Math.random() - 0.5) * (opts.jitter || 6),
            vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (opts.lift || 20),
            ay: opts.gravity === undefined ? 190 : opts.gravity,
            life: (opts.life || 0.5) * (0.7 + Math.random() * 0.6),
            size: (opts.size || 3) * (0.7 + Math.random() * 0.7),
            color: Array.isArray(opts.color) ? opts.color[(Math.random() * opts.color.length) | 0] : (opts.color || '#e8dcc0'),
            glow: opts.glow, drag: opts.drag || 1.6, shape: opts.shape
          });
        }
      },

      /** Rising floating text, e.g. "+3 Wood". */
      text: function (x, y, str, color, big) {
        texts.push({ x: x, y: y, text: str, color: color || '#f2e9d8', t: 0, life: big ? 1.9 : 1.35, big: !!big, vy: big ? -20 : -28 });
        if (texts.length > 40) texts.shift();
      },

      update: function (dt) {
        for (var i = list.length - 1; i >= 0; i--) {
          var p = list[i];
          p.t += dt;
          if (p.t >= p.life) { list.splice(i, 1); continue; }
          p.vx += p.ax * dt; p.vy += p.ay * dt;
          if (p.drag) {
            var f = Math.exp(-p.drag * dt);
            p.vx *= f; p.vy *= f;
          }
          p.x += p.vx * dt; p.y += p.vy * dt;
        }
        for (var j = texts.length - 1; j >= 0; j--) {
          var q = texts[j];
          q.t += dt;
          if (q.t >= q.life) { texts.splice(j, 1); continue; }
          q.y += q.vy * dt;
          q.vy *= Math.exp(-2.2 * dt);
        }
      },

      clear: function () { list.length = 0; texts.length = 0; }
    };
    return P;
  }

  /* ====================================================== renderer */
  ISL.createRenderer = function (canvas, game) {
    var ctx = canvas.getContext('2d', { alpha: false });
    var chunks = RT.createChunkCache(game.world);
    var particles = createParticles();

    var lightCv = document.createElement('canvas');
    var lightG = lightCv.getContext('2d');

    var R = {
      ctx: ctx,
      particles: particles,
      cam: { x: 0, y: 0, tx: 0, ty: 0, shake: 0, shakeX: 0, shakeY: 0 },
      zoom: 1.6,
      cssW: 960, cssH: 540,
      viewW: 600, viewH: 340,
      dpr: 1,
      time: 0,
      invalidate: function () { chunks.invalidate(); }
    };

    /* ---------------------------------------------------- viewport */
    R.resize = function () {
      var dpr = Math.min(root.devicePixelRatio || 1, 2);
      var w = canvas.clientWidth || root.innerWidth;
      var h = canvas.clientHeight || root.innerHeight;
      R.cssW = w; R.cssH = h; R.dpr = dpr;
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      // Keep roughly the same slice of world visible on any screen.
      R.zoom = U.clamp(h / 640, 1.05, 2.4);
      R.viewW = w / R.zoom;
      R.viewH = h / R.zoom;
      lightCv.width = Math.max(1, Math.round(w * 0.5));
      lightCv.height = Math.max(1, Math.round(h * 0.5));
    };

    R.shake = function (amount) { R.cam.shake = Math.min(26, R.cam.shake + amount); };

    R.worldToScreen = function (wx, wy) {
      return {
        x: (wx - R.cam.x) * R.zoom + R.cssW / 2,
        y: (wy - R.cam.y) * R.zoom + R.cssH / 2
      };
    };
    R.screenToWorld = function (sx, sy) {
      return {
        x: (sx - R.cssW / 2) / R.zoom + R.cam.x,
        y: (sy - R.cssH / 2) / R.zoom + R.cam.y
      };
    };

    function updateCamera(dt, player, map) {
      R.cam.tx = player.x;
      R.cam.ty = player.y - 10;
      // Clamp so the camera never shows the void past the map edge.
      var halfW = R.viewW / 2, halfH = R.viewH / 2;
      var mw = map.w * TILE, mh = map.h * TILE;
      if (mw > R.viewW) R.cam.tx = U.clamp(R.cam.tx, halfW, mw - halfW);
      else R.cam.tx = mw / 2;
      if (mh > R.viewH) R.cam.ty = U.clamp(R.cam.ty, halfH, mh - halfH);
      else R.cam.ty = mh / 2;

      R.cam.x = U.damp(R.cam.x, R.cam.tx, 9, dt);
      R.cam.y = U.damp(R.cam.y, R.cam.ty, 9, dt);

      if (R.cam.shake > 0.05) {
        R.cam.shakeX = (Math.random() - 0.5) * R.cam.shake;
        R.cam.shakeY = (Math.random() - 0.5) * R.cam.shake;
        R.cam.shake *= Math.exp(-7 * dt);
      } else {
        R.cam.shake = 0; R.cam.shakeX = 0; R.cam.shakeY = 0;
      }
    }
    R.snapCamera = function (player, map) {
      R.cam.x = player.x; R.cam.y = player.y - 10;
      updateCamera(1, player, map);
      R.cam.x = R.cam.tx; R.cam.y = R.cam.ty;
    };

    /* ------------------------------------------------ water surface */
    function drawWater(g, map, bounds, t) {
      var x0 = Math.max(0, Math.floor(bounds.l / TILE));
      var x1 = Math.min(map.w - 1, Math.ceil(bounds.r / TILE));
      var y0 = Math.max(0, Math.floor(bounds.tp / TILE));
      var y1 = Math.min(map.h - 1, Math.ceil(bounds.b / TILE));

      for (var ty = y0; ty <= y1; ty++) {
        for (var tx = x0; tx <= x1; tx++) {
          var tile = map.tiles[ty * map.w + tx];
          if (tile !== T.DEEP && tile !== T.OCEAN && tile !== T.SHALLOW &&
              tile !== T.LAKE && tile !== T.RIVER) continue;
          var wx = tx * TILE, wy = ty * TILE;
          var ph = RT.hash(tx, ty, 60) * 6.28;

          // Slow swell: long, low-contrast crests that drift across the
          // surface rather than blinking dashes.
          var swell = Math.sin(t * 0.85 + ty * 0.42 + Math.sin(tx * 0.21 + t * 0.3) * 0.8);
          var a = 0.045 + swell * 0.055;
          if (a > 0.012) {
            g.fillStyle = 'rgba(206,240,252,' + a.toFixed(3) + ')';
            g.fillRect(wx, wy + 11 + swell * 4, TILE, 2);
          }
          var a2 = 0.035 + Math.sin(t * 0.62 + ty * 0.55 + 2.1) * 0.04;
          if (a2 > 0.012) {
            g.fillStyle = 'rgba(180,226,246,' + a2.toFixed(3) + ')';
            g.fillRect(wx, wy + 24 + Math.cos(t * 0.9 + ph) * 3, TILE, 1);
          }
          // Sparse glints so it reads as moving water, not a gradient.
          if (ph > 5.6) {
            var gl = 0.16 + Math.sin(t * 2.4 + ph * 3) * 0.16;
            if (gl > 0.05) {
              g.fillStyle = 'rgba(236,250,255,' + gl.toFixed(3) + ')';
              g.fillRect(wx + 12, wy + 14, 5, 2);
            }
          }

          // Foam where the shallows meet the sand
          if (tile === T.SHALLOW) {
            var landN = false;
            for (var d = 0; d < 4 && !landN; d++) {
              var nx = tx + (d === 0 ? 1 : d === 1 ? -1 : 0);
              var ny = ty + (d === 2 ? 1 : d === 3 ? -1 : 0);
              if (nx < 0 || ny < 0 || nx >= map.w || ny >= map.h) continue;
              var nt = map.tiles[ny * map.w + nx];
              if (nt === T.SAND || nt === T.SANDPATH) landN = true;
            }
            if (landN) {
              var fa = 0.30 + Math.sin(t * 1.9 + ph * 2.2) * 0.26;
              if (fa > 0.06) {
                g.fillStyle = 'rgba(244,252,255,' + fa.toFixed(3) + ')';
                g.fillRect(wx + 2, wy + 12 + Math.sin(t * 2.2 + ph) * 5, TILE - 4, 3);
              }
            }
          }
        }
      }
    }

    /* ------------------------------------------ object dispatching */
    var SP = ISL.sprites;

    function drawNode(g, n, env) {
      var painter = SP.NODE[n.type];
      if (!painter) return;
      g.save();
      g.translate(n.x, n.y);
      if (n.hits < n.maxHits) {
        // Wobble whatever you just hit.
        var wob = Math.sin(R.time * 26) * (n.shakeT > 0 ? n.shakeT * 4 : 0);
        g.rotate(wob * 0.02);
      }
      painter(g, n, env);
      g.restore();
    }

    function drawProp(g, p, env) {
      var painter = SP.PROP[p.kind];
      if (!painter) return;
      if (p.hidden) return;
      g.save(); g.translate(p.x, p.y);
      painter(g, p, env);
      g.restore();
    }

    function drawStructure(g, s, env) {
      var painter = SP.STRUCT[s.structureId];
      if (!painter) return;
      g.save(); g.translate(s.x, s.y);
      painter(g, s, env);
      g.restore();
    }

    function drawAnimal(g, a, env) {
      var painter = SP.ANIM[a.type];
      if (!painter) return;
      g.save(); g.translate(a.x, a.y);
      if (a.dead) {
        g.globalAlpha = U.clamp01(1 - (a.deadT || 0) / 1.2);
        g.rotate(U.clamp01((a.deadT || 0) / 0.5) * 1.4);
      }
      if (a.hurtT > 0) g.filter = 'brightness(1.8)';
      painter(g, a, env);
      g.filter = 'none';
      g.globalAlpha = 1;
      g.restore();
    }

    /* --------------------------------------------------- lighting ---
       Three passes:
         A. a gentle multiply that carries the hue of the sky,
         B. a darkness sheet with the light sources cut OUT of it, so a
            torch reveals real terrain instead of painting orange over it,
         C. a small additive bloom so flames still read as flames.
       ------------------------------------------------------------------ */
    function drawLighting(g, light, map, player, camp) {
      var amb = light.amb;
      // Underground there is no sky, so the hue comes from the rock
      // rather than from whatever the weather is doing overhead.
      var tint = map.interior ? [152, 160, 190] : light.tint;
      var mx = Math.max(tint[0], tint[1], tint[2], 1);

      var lum = 0.18 + 0.82 * amb;
      if (map.interior) lum = Math.min(lum, 0.12 + map.ambient * 0.5);
      var darkness = U.clamp01(1 - lum);

      /* --- A: hue */
      var strength = map.interior ? 0.34 : (0.45 + 0.55 * U.clamp01(1 - amb)) * 0.62;
      g.save();
      g.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
      g.globalCompositeOperation = 'multiply';
      g.fillStyle = 'rgb(' +
        Math.round(U.lerp(1, tint[0] / mx, strength) * 255) + ',' +
        Math.round(U.lerp(1, tint[1] / mx, strength) * 255) + ',' +
        Math.round(U.lerp(1, tint[2] / mx, strength) * 255) + ')';
      g.fillRect(0, 0, R.cssW, R.cssH);
      g.globalCompositeOperation = 'source-over';
      g.restore();

      if (darkness < 0.03) return;

      /* --- B: darkness sheet, with holes where the light is */
      var lw = lightCv.width, lh = lightCv.height;
      var sx = lw / R.cssW, sy = lh / R.cssH;
      lightG.setTransform(1, 0, 0, 1, 0, 0);
      lightG.globalCompositeOperation = 'source-over';
      lightG.clearRect(0, 0, lw, lh);

      var dr, dg, db;
      if (map.interior) { dr = 5; dg = 4; db = 9; }
      else {
        dr = Math.round(tint[0] / mx * 26);
        dg = Math.round(tint[1] / mx * 30);
        db = Math.round(tint[2] / mx * 46);
      }
      lightG.fillStyle = 'rgba(' + dr + ',' + dg + ',' + db + ',' + darkness.toFixed(3) + ')';
      lightG.fillRect(0, 0, lw, lh);

      var glows = [];

      function cutLight(wx, wy, radius, erase, rgb) {
        var p = R.worldToScreen(wx, wy);
        var rad = radius * R.zoom;
        if (p.x + rad < 0 || p.y + rad < 0 || p.x - rad > R.cssW || p.y - rad > R.cssH) return;
        var cx = p.x * sx, cy = p.y * sy, cr = Math.max(1, rad * sx);
        var grd = lightG.createRadialGradient(cx, cy, 0, cx, cy, cr);
        grd.addColorStop(0, 'rgba(0,0,0,' + erase.toFixed(3) + ')');
        grd.addColorStop(0.45, 'rgba(0,0,0,' + (erase * 0.62).toFixed(3) + ')');
        grd.addColorStop(0.78, 'rgba(0,0,0,' + (erase * 0.22).toFixed(3) + ')');
        grd.addColorStop(1, 'rgba(0,0,0,0)');
        lightG.globalCompositeOperation = 'destination-out';
        lightG.fillStyle = grd;
        lightG.fillRect(cx - cr, cy - cr, cr * 2, cr * 2);
        if (rgb) glows.push({ x: p.x, y: p.y, r: rad, c: rgb });
      }

      // The torch in your hand
      if (player.hasLight()) {
        var slot = player.equippedSlot();
        var fuel = slot && slot.maxDur ? U.clamp01(slot.dur / slot.maxDur) : 1;
        var flick = 1 + Math.sin(R.time * 13) * 0.05 + Math.sin(R.time * 31) * 0.03;
        cutLight(player.x, player.y - 14, (128 + 58 * fuel) * flick, 0.95, [255, 176, 92]);
      } else {
        // Never fully blind: a small circle of legibility travels with you.
        cutLight(player.x, player.y - 12, map.interior ? 62 : 96, map.interior ? 0.52 : 0.40, null);
      }

      var lights = camp.lightsOn(map);
      for (var i = 0; i < lights.length; i++) {
        var s2 = lights[i];
        var fl = 1 + Math.sin(R.time * 9 + s2.anim) * 0.06;
        cutLight(s2.x, s2.y - 10, s2.def.light * fl, 0.96, [255, 168, 88]);
      }
      for (var j = 0; j < map.props.length; j++) {
        var pr = map.props[j];
        if (pr.kind === 'brazier' && pr.lit) cutLight(pr.x, pr.y - 26, 132, 0.94, [255, 162, 76]);
        if (pr.kind === 'obelisk' && pr.activated) cutLight(pr.x, pr.y - 44, 230, 0.9, [124, 230, 214]);
        if (pr.kind === 'star') cutLight(pr.x, pr.y - 8, 112, 0.85, [255, 210, 110]);
      }
      for (var k = 0; k < map.nodes.length; k++) {
        var nd = map.nodes[k];
        if (nd.type === 'crystal_node' && !nd.dead &&
            U.dist2(nd.x, nd.y, player.x, player.y) < 700 * 700) {
          cutLight(nd.x, nd.y - 12, 96, 0.62, [124, 230, 214]);
        }
      }

      lightG.globalCompositeOperation = 'source-over';

      g.save();
      g.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
      g.imageSmoothingEnabled = true;
      g.drawImage(lightCv, 0, 0, R.cssW, R.cssH);

      /* --- C: a little warmth at the source */
      g.globalCompositeOperation = 'lighter';
      for (var q = 0; q < glows.length; q++) {
        var gl = glows[q];
        var grd2 = g.createRadialGradient(gl.x, gl.y, 0, gl.x, gl.y, gl.r * 0.62);
        var a = 0.26 * darkness;
        grd2.addColorStop(0, 'rgba(' + gl.c[0] + ',' + gl.c[1] + ',' + gl.c[2] + ',' + a.toFixed(3) + ')');
        grd2.addColorStop(1, 'rgba(' + gl.c[0] + ',' + gl.c[1] + ',' + gl.c[2] + ',0)');
        g.fillStyle = grd2;
        g.fillRect(gl.x - gl.r, gl.y - gl.r, gl.r * 2, gl.r * 2);
      }
      g.globalCompositeOperation = 'source-over';
      g.imageSmoothingEnabled = false;
      g.restore();
    }

    /* ---------------------------------------------------- weather */
    var rainDrops = [];
    function ensureRain(n) {
      while (rainDrops.length < n) {
        rainDrops.push({
          x: Math.random(), y: Math.random(),
          s: 0.6 + Math.random() * 0.9, l: 8 + Math.random() * 14
        });
      }
      if (rainDrops.length > n) rainDrops.length = n;
    }

    function drawWeather(g, clock, dt, sheltered) {
      var w = clock.weatherDef();
      var blend = U.smooth(clock.weatherBlend);
      var prev = ISL.survival.WEATHER[clock.prevWeather] || w;
      var rainAmt = U.lerp(prev.rain, w.rain, blend);
      var wind = clock.windStrength();

      g.save();
      g.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);

      if (rainAmt > 0.02) {
        var count = Math.round(rainAmt * 230);
        ensureRain(count);
        var slant = wind * 0.55;
        g.strokeStyle = 'rgba(196,224,242,' + (0.20 + rainAmt * 0.19).toFixed(3) + ')';
        g.lineWidth = rainAmt > 1.2 ? 1.5 : 1.2;
        g.beginPath();
        for (var i = 0; i < rainDrops.length; i++) {
          var d = rainDrops[i];
          d.y += dt * (0.85 + d.s * 0.6) * (1 + rainAmt * 0.5);
          d.x += dt * slant * 0.30;
          if (d.y > 1.1) { d.y -= 1.2; d.x = Math.random(); }
          if (d.x > 1.1) d.x -= 1.2;
          var sx = d.x * R.cssW, sy = d.y * R.cssH;
          var len = d.l * (sheltered ? 0.4 : 1);
          g.moveTo(sx, sy);
          g.lineTo(sx - slant * len * 0.7, sy + len);
        }
        g.stroke();

        // Mist layer in heavy weather
        if (rainAmt > 1.2) {
          g.fillStyle = 'rgba(150,170,190,0.10)';
          g.fillRect(0, 0, R.cssW, R.cssH);
        }
      }

      // Lightning
      if (clock.flash > 0) {
        var f = clock.flash;
        g.fillStyle = 'rgba(226,238,255,' + (f * f * 0.55).toFixed(3) + ')';
        g.fillRect(0, 0, R.cssW, R.cssH);
      }
      g.restore();
    }

    /* ---------------------------------------------------- vignette */
    function drawVignette(g, strength, color) {
      if (strength < 0.02) return;
      g.save();
      g.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
      var grd = g.createRadialGradient(
        R.cssW / 2, R.cssH / 2, Math.min(R.cssW, R.cssH) * 0.30,
        R.cssW / 2, R.cssH / 2, Math.max(R.cssW, R.cssH) * 0.78);
      grd.addColorStop(0, 'rgba(0,0,0,0)');
      grd.addColorStop(1, (color || 'rgba(6,10,14,A)').replace('A', strength.toFixed(3)));
      g.fillStyle = grd;
      g.fillRect(0, 0, R.cssW, R.cssH);
      g.restore();
    }

    /* ------------------------------------------------ main draw ---- */
    R.draw = function (dt) {
      var world = game.world, clock = game.clock, player = game.player, camp = game.camp;
      var map = world.map();
      R.time += dt;

      updateCamera(dt, player, map);
      particles.update(dt);

      var g = ctx;
      g.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
      g.imageSmoothingEnabled = false;
      g.fillStyle = map.interior ? '#0b0a10' : '#0e2b45';
      g.fillRect(0, 0, R.cssW, R.cssH);

      // World transform
      g.save();
      g.translate(R.cssW / 2 + R.cam.shakeX, R.cssH / 2 + R.cam.shakeY);
      g.scale(R.zoom, R.zoom);
      g.translate(-R.cam.x, -R.cam.y);

      var bounds = {
        l: R.cam.x - R.viewW / 2 - TILE,
        r: R.cam.x + R.viewW / 2 + TILE,
        tp: R.cam.y - R.viewH / 2 - TILE,
        b: R.cam.y + R.viewH / 2 + TILE * 3
      };

      /* --- terrain chunks */
      var cx0 = Math.floor(bounds.l / CHUNK_PX), cx1 = Math.floor(bounds.r / CHUNK_PX);
      var cy0 = Math.floor(bounds.tp / CHUNK_PX), cy1 = Math.floor(bounds.b / CHUNK_PX);
      for (var cy = cy0; cy <= cy1; cy++) {
        for (var cx = cx0; cx <= cx1; cx++) {
          g.drawImage(chunks.get(map, cx, cy).canvas, cx * CHUNK_PX, cy * CHUNK_PX);
        }
      }

      /* --- animated water over the baked base */
      drawWater(g, map, bounds, R.time);

      /* --- gather everything that needs y-sorting */
      var env = {
        t: R.time,
        wind: clock.windStrength(),
        rain: clock.weatherDef().rain,
        night: clock.isNight() ? 1 : 0
      };

      var draws = [];
      var vis = function (o, pad) {
        return o.x > bounds.l - (pad || 60) && o.x < bounds.r + (pad || 60) &&
               o.y > bounds.tp - (pad || 90) && o.y < bounds.b + (pad || 60);
      };

      var i;
      for (i = 0; i < map.nodes.length; i++) {
        var n = map.nodes[i];
        if (n.dead || !vis(n)) continue;
        if (n.shakeT > 0) n.shakeT = Math.max(0, n.shakeT - dt);
        draws.push({ y: n.y, o: n, kind: 'node' });
      }
      for (i = 0; i < map.props.length; i++) {
        var p = map.props[i];
        if (p.removed || !vis(p, 90)) continue;
        draws.push({ y: p.y, o: p, kind: 'prop' });
      }
      for (i = 0; i < map.structures.length; i++) {
        var st = map.structures[i];
        if (st.removed || !vis(st, 100)) continue;
        draws.push({ y: st.y, o: st, kind: 'struct' });
      }
      for (i = 0; i < map.animals.length; i++) {
        var a = map.animals[i];
        if (!vis(a, 70)) continue;
        draws.push({ y: a.y, o: a, kind: 'animal' });
      }
      draws.push({ y: player.y, o: player, kind: 'player' });

      draws.sort(function (A, B) { return A.y - B.y; });

      for (i = 0; i < draws.length; i++) {
        var d = draws[i];
        if (d.kind === 'node') drawNode(g, d.o, env);
        else if (d.kind === 'prop') drawProp(g, d.o, env);
        else if (d.kind === 'struct') drawStructure(g, d.o, env);
        else if (d.kind === 'animal') drawAnimal(g, d.o, env);
        else {
          g.save(); g.translate(player.x, player.y);
          SP.drawPlayer(g, player, env);
          g.restore();
        }
      }

      /* --- placement ghost for a structure being sited */
      if (game.placement) {
        var pl = game.placement;
        var painter = SP.STRUCT[pl.id];
        g.save();
        g.globalAlpha = 0.6;
        g.translate(pl.x, pl.y);
        if (painter) painter(g, { structureId: pl.id, def: ISL.STRUCTS[pl.id], anim: R.time, lit: false, water: 0, fuel: 0 }, env);
        g.globalAlpha = 1;
        // Footprint ring, green where it will fit and red where it will not.
        var okc = pl.valid ? 'rgba(120,220,140,0.85)' : 'rgba(224,82,74,0.85)';
        g.strokeStyle = okc;
        g.lineWidth = 2;
        g.setLineDash([6, 5]);
        g.beginPath();
        g.ellipse(0, 0, (ISL.STRUCTS[pl.id].solidR || 14) + 8, ((ISL.STRUCTS[pl.id].solidR || 14) + 8) * 0.45, 0, 0, U.TAU);
        g.stroke();
        g.setLineDash([]);
        g.restore();
      }

      /* --- particles, in world space */
      var plist = particles.list;
      for (i = 0; i < plist.length; i++) {
        var pt = plist[i];
        var k = 1 - pt.t / pt.life;
        var sz = pt.size * (pt.shrink ? k : 1);
        g.globalAlpha = U.clamp01(k * 1.4);
        g.fillStyle = pt.color;
        if (pt.shape === 'circle') {
          g.beginPath(); g.arc(pt.x, pt.y, Math.max(0.4, sz / 2), 0, U.TAU); g.fill();
        } else {
          g.fillRect(pt.x - sz / 2, pt.y - sz / 2, sz, sz);
        }
      }
      g.globalAlpha = 1;

      g.restore();  // end world transform

      /* --- lighting, weather, framing */
      var light = clock.light();
      drawLighting(g, light, map, player, camp);

      var sheltered = camp.playerSheltered(map, player.x, player.y);
      if (!map.interior) drawWeather(g, clock, dt, sheltered);

      // The deeper into the canopy, the tighter the world closes in.
      var biome = world.biomeAtPx(map, player.x, player.y);
      var vig = 0.24;
      if (biome === 'deepjungle') vig = 0.58;
      else if (biome === 'forest') vig = 0.34;
      if (map.interior) vig = 0.70;
      vig += (1 - light.amb) * 0.20;
      if (player.hp < 35) vig += (1 - player.hp / 35) * 0.30;
      drawVignette(g, Math.min(0.86, vig),
        map.interior ? 'rgba(2,2,6,A)' : (biome === 'deepjungle' ? 'rgba(4,14,10,A)' : 'rgba(6,10,14,A)'));

      // Low-health pulse
      if (player.hp < 30 && !player.dead) {
        var pulse = (Math.sin(R.time * 3.4) * 0.5 + 0.5) * (1 - player.hp / 30);
        g.save();
        g.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
        g.fillStyle = 'rgba(180,30,30,' + (pulse * 0.16).toFixed(3) + ')';
        g.fillRect(0, 0, R.cssW, R.cssH);
        g.restore();
      }

      /* --- floating text, drawn in screen space so it stays crisp */
      g.save();
      g.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
      var texts = particles.texts;
      for (i = 0; i < texts.length; i++) {
        var q = texts[i];
        var sp2 = R.worldToScreen(q.x, q.y);
        var kk = 1 - q.t / q.life;
        g.globalAlpha = U.clamp01(kk < 0.3 ? kk / 0.3 : 1);
        g.font = (q.big ? '700 20px ' : '700 14px ') + '"Segoe UI", system-ui, sans-serif';
        g.textAlign = 'center';
        g.lineWidth = 3.5;
        g.strokeStyle = 'rgba(8,10,14,0.85)';
        g.strokeText(q.text, sp2.x, sp2.y);
        g.fillStyle = q.color;
        g.fillText(q.text, sp2.x, sp2.y);
      }
      g.globalAlpha = 1;
      g.restore();
    };

    R.resize();
    return R;
  };

})(window);
