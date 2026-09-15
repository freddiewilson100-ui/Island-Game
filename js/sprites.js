/* =============================================================
   30-DAY ISLAND — sprites.js
   Every object in the world, drawn from shapes. Painters receive a
   context translated so (0,0) is the object's footprint, and draw
   upward from there.
   ============================================================= */
(function (root) {
  'use strict';
  var ISL = root.ISL;
  var U = ISL.util;
  var H = ISL.renderTerrain.hash;

  function px(g, x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }
  function ell(g, x, y, rx, ry, c) {
    g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, U.TAU); g.fill();
  }
  function circ(g, x, y, r, c) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, U.TAU); g.fill(); }
  function poly(g, pts, c) {
    g.fillStyle = c; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
    g.closePath(); g.fill();
  }
  function shadow(g, rx, ry, a) { ell(g, 0, 0, rx, ry || rx * 0.38, 'rgba(12,22,18,' + (a === undefined ? 0.26 : a) + ')'); }

  /** Deterministic per-object random in [0,1). */
  function r01(o, salt) { return H(o.x | 0, o.y | 0, salt || 0); }

  /* ================================================== flame helper */
  // One routine draws every fire in the game at whatever scale, so
  // torches, campfires and the signal pyre all feel related.
  function flame(g, x, y, scale, t, seed, alpha) {
    var s = scale;
    for (var i = 0; i < 3; i++) {
      var ph = t * (3.4 + i * 0.7) + seed + i * 2.1;
      var fx = x + Math.sin(ph) * 2.2 * s;
      var fy = y - (i * 3.4) * s - (Math.sin(ph * 1.7) + 1) * 1.6 * s;
      var fw = (7 - i * 1.6) * s;
      var fh = (13 - i * 2.6) * s;
      var cols = ['rgba(226,84,32,A)', 'rgba(255,150,44,A)', 'rgba(255,224,126,A)'];
      g.fillStyle = cols[i].replace('A', (alpha === undefined ? 0.92 : alpha) - i * 0.06);
      g.beginPath();
      g.moveTo(fx, fy - fh);
      g.quadraticCurveTo(fx + fw * 0.6, fy - fh * 0.35, fx, fy);
      g.quadraticCurveTo(fx - fw * 0.6, fy - fh * 0.35, fx, fy - fh);
      g.fill();
    }
  }
  ISL.drawFlame = flame;

  /* ================================================== node painters */
  var NODE = {};

  NODE.palm = function (g, o, env) {
    var sway = Math.sin(env.t * 1.1 + o.seed) * (2 + env.wind * 7);
    shadow(g, 15, 6);
    // Curved trunk
    g.strokeStyle = '#8a6033'; g.lineWidth = 6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(0, -2);
    g.quadraticCurveTo(sway * 0.3, -26, sway, -50); g.stroke();
    g.strokeStyle = '#a3754a'; g.lineWidth = 2.4;
    g.beginPath(); g.moveTo(-1.4, -4);
    g.quadraticCurveTo(sway * 0.3 - 1.4, -26, sway - 1.2, -48); g.stroke();
    // Fronds
    for (var i = 0; i < 6; i++) {
      var a = -Math.PI / 2 + (i - 2.5) * 0.52 + Math.sin(env.t * 1.5 + i + o.seed) * 0.07;
      var len = 25 + (i % 2) * 6;
      g.strokeStyle = i % 2 ? '#3f7a3c' : '#4f9a4a';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(sway, -50);
      g.quadraticCurveTo(sway + Math.cos(a) * len * 0.6, -52 + Math.sin(a) * len * 0.6,
                         sway + Math.cos(a) * len, -46 + Math.sin(a) * len + 8);
      g.stroke();
    }
    circ(g, sway - 4, -46, 3.4, '#6b4423');
    circ(g, sway + 4, -44, 3.2, '#7d5029');
  };

  NODE.tree = function (g, o, env) {
    var sway = Math.sin(env.t * 0.9 + o.seed) * (1.4 + env.wind * 4);
    shadow(g, 17, 7);
    px(g, -4, -34, 8, 34, '#6b4a2a');
    px(g, -4, -34, 3, 34, '#835c36');
    var cx = sway;
    circ(g, cx - 10, -42, 13, '#3f7a3f');
    circ(g, cx + 11, -40, 12, '#41803f');
    circ(g, cx, -52, 15, '#4c9147');
    circ(g, cx - 3, -47, 11, '#57a251');
    circ(g, cx + 6, -50, 8, '#63b05b');
    circ(g, cx - 12, -46, 5, 'rgba(30,62,34,0.35)');
  };

  NODE.jungle_tree = function (g, o, env) {
    var sway = Math.sin(env.t * 0.8 + o.seed) * (1.6 + env.wind * 4);
    shadow(g, 20, 8);
    px(g, -5, -46, 10, 46, '#5a4028');
    px(g, -5, -46, 3, 46, '#6f5033');
    // Buttress roots
    poly(g, [[-5, -6], [-13, 2], [-4, 2]], '#4b3522');
    poly(g, [[5, -6], [13, 2], [4, 2]], '#4b3522');
    var cx = sway;
    circ(g, cx - 14, -54, 15, '#2f6238');
    circ(g, cx + 14, -52, 14, '#2c5c35');
    circ(g, cx, -66, 18, '#3a7440');
    circ(g, cx - 5, -60, 13, '#458449');
    circ(g, cx + 8, -62, 10, '#4e9152');
    // Hanging vine
    g.strokeStyle = 'rgba(58,104,62,0.8)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(cx + 12, -58);
    g.quadraticCurveTo(cx + 16, -44, cx + 13, -30); g.stroke();
  };

  NODE.resin_tree = function (g, o, env) {
    NODE.jungle_tree(g, o, env);
    // Amber beads running down the trunk
    for (var i = 0; i < 4; i++) {
      var y = -14 - i * 8;
      circ(g, -3 + (i % 2) * 6, y, 2.6, 'rgba(226,160,44,0.92)');
      circ(g, -3.8 + (i % 2) * 6, y - 0.8, 1.1, 'rgba(255,224,150,0.9)');
    }
  };

  NODE.driftwood = function (g, o) {
    shadow(g, 14, 5, 0.2);
    g.save(); g.rotate((r01(o, 1) - 0.5) * 1.2);
    px(g, -14, -6, 28, 7, '#a08a6e');
    px(g, -14, -6, 28, 2, '#bfa98b');
    px(g, -6, -11, 14, 5, '#93795d');
    g.restore();
  };

  NODE.berry_bush = function (g, o, env) {
    var sway = Math.sin(env.t * 1.3 + o.seed) * (0.8 + env.wind * 2);
    shadow(g, 13, 5);
    circ(g, sway - 7, -10, 10, '#3f7239');
    circ(g, sway + 7, -9, 9, '#437b3c');
    circ(g, sway, -16, 11, '#4b8a43');
    if (!o.dead) {
      for (var i = 0; i < 7; i++) {
        var a = (i / 7) * U.TAU + o.seed;
        circ(g, sway + Math.cos(a) * 9, -13 + Math.sin(a) * 7, 2.4, '#cc3e58');
        circ(g, sway + Math.cos(a) * 9 - 0.7, -13.7 + Math.sin(a) * 7, 0.9, '#ff8fa0');
      }
    }
  };

  NODE.fiber_plant = function (g, o, env) {
    var sway = Math.sin(env.t * 1.6 + o.seed) * (1 + env.wind * 3);
    shadow(g, 10, 4, 0.18);
    for (var i = 0; i < 7; i++) {
      var a = -Math.PI / 2 + (i - 3) * 0.30;
      var len = 16 + (i % 3) * 5;
      g.strokeStyle = i % 2 ? '#b6a45f' : '#9c8c4e';
      g.lineWidth = 2.4;
      g.beginPath(); g.moveTo(0, -1);
      g.quadraticCurveTo(Math.cos(a) * len * 0.5 + sway * 0.4, -len * 0.6,
                         Math.cos(a) * len + sway, -len * 0.92);
      g.stroke();
    }
  };

  NODE.herb_plant = function (g, o, env) {
    var sway = Math.sin(env.t * 1.5 + o.seed) * (0.6 + env.wind * 2);
    shadow(g, 9, 3.5, 0.16);
    px(g, -1, -12, 2, 12, '#3f6b33');
    circ(g, sway - 5, -13, 4.5, '#5f9e52');
    circ(g, sway + 5, -13, 4.5, '#5f9e52');
    circ(g, sway, -18, 5, '#72b863');
    circ(g, sway, -18, 1.8, '#cfe9a0');
  };

  NODE.mushroom_patch = function (g, o) {
    shadow(g, 10, 4, 0.2);
    for (var i = 0; i < 3; i++) {
      var mx = (i - 1) * 7 + (r01(o, i) - 0.5) * 4;
      var hh = 7 + r01(o, i + 4) * 5;
      px(g, mx - 1.5, -hh, 3, hh, '#e6dcc4');
      g.fillStyle = '#b8514a';
      g.beginPath();
      g.moveTo(mx - 6, -hh);
      g.quadraticCurveTo(mx, -hh - 8, mx + 6, -hh);
      g.fill();
      circ(g, mx - 2, -hh - 3, 1.2, '#f2e4d0');
      circ(g, mx + 2.4, -hh - 4, 1, '#f2e4d0');
    }
  };

  NODE.reeds = function (g, o, env) {
    var sway = Math.sin(env.t * 1.8 + o.seed) * (1.6 + env.wind * 5);
    shadow(g, 9, 3, 0.14);
    for (var i = 0; i < 6; i++) {
      var off = (i - 2.5) * 3.4;
      var hh = 20 + (i % 3) * 7;
      g.strokeStyle = i % 2 ? '#93a85c' : '#7a9150';
      g.lineWidth = 2;
      g.beginPath(); g.moveTo(off, 0);
      g.quadraticCurveTo(off + sway * 0.4, -hh * 0.6, off + sway, -hh);
      g.stroke();
      px(g, off + sway - 1, -hh - 5, 2.4, 6, '#6d5a32');
    }
  };

  NODE.rock = function (g, o) {
    shadow(g, 16, 6);
    var v = r01(o, 2);
    poly(g, [[-15, 0], [-12, -13], [-2, -19], [10, -16], [16, -5], [13, 0]], '#8e9299');
    poly(g, [[-12, -13], [-2, -19], [2, -11], [-8, -7]], '#adb2ba');
    poly(g, [[2, -11], [10, -16], [16, -5], [8, -3]], '#6d727a');
    if (v > 0.5) px(g, -6, -5, 9, 2, 'rgba(60,64,70,0.5)');
  };

  NODE.flint_node = function (g, o) {
    shadow(g, 13, 5);
    poly(g, [[-12, 0], [-9, -10], [0, -14], [11, -9], [9, 0]], '#7d838c');
    poly(g, [[-5, -6], [-1, -12], [5, -8], [1, -3]], '#3f4750');
    poly(g, [[-1, -12], [5, -8], [3, -10]], '#9aa3ad');
  };

  NODE.ore_vein = function (g, o, env) {
    shadow(g, 17, 6);
    poly(g, [[-16, 0], [-13, -15], [-1, -22], [12, -18], [17, -6], [14, 0]], '#75797f');
    poly(g, [[-13, -15], [-1, -22], [3, -13], [-9, -9]], '#8f949b');
    // Rust-bright metal seams
    for (var i = 0; i < 5; i++) {
      var a = r01(o, i) * U.TAU;
      var mx = Math.cos(a) * 8, my = -10 + Math.sin(a) * 6;
      circ(g, mx, my, 2.2, '#c08a4a');
      circ(g, mx - 0.6, my - 0.6, 1, '#e8c07a');
    }
  };

  NODE.crystal_node = function (g, o, env) {
    shadow(g, 16, 6, 0.3);
    poly(g, [[-15, 0], [-11, -12], [0, -17], [13, -12], [15, 0]], '#4c5560');
    var pulse = 0.72 + Math.sin(env.t * 1.6 + o.seed) * 0.22;
    for (var i = 0; i < 3; i++) {
      var bx = (i - 1) * 8;
      var bh = 16 + (i === 1 ? 10 : 0);
      poly(g, [[bx - 4, -6], [bx, -6 - bh], [bx + 4, -6], [bx, -2]], 'rgba(47,156,156,' + pulse + ')');
      poly(g, [[bx - 4, -6], [bx, -6 - bh], [bx, -6]], 'rgba(124,230,214,' + pulse + ')');
    }
    // Glow
    var gr = g.createRadialGradient(0, -12, 0, 0, -12, 30);
    gr.addColorStop(0, 'rgba(124,230,214,' + (0.28 * pulse) + ')');
    gr.addColorStop(1, 'rgba(124,230,214,0)');
    g.fillStyle = gr; g.fillRect(-30, -42, 60, 60);
  };

  NODE.wreck_debris = function (g, o) {
    shadow(g, 18, 6);
    g.save(); g.rotate((r01(o, 3) - 0.5) * 0.7);
    px(g, -18, -14, 36, 15, '#6f5b46');
    px(g, -18, -14, 36, 3, '#8a7359');
    px(g, -14, -20, 9, 7, '#5c4b3a');
    px(g, 4, -19, 12, 6, '#5c4b3a');
    // Canvas snagged on the timber
    poly(g, [[-8, -14], [6, -16], [10, -26], [-4, -22]], 'rgba(216,205,180,0.88)');
    g.restore();
  };

  NODE.shell_bed = function (g, o) {
    shadow(g, 11, 4, 0.14);
    for (var i = 0; i < 4; i++) {
      var sx = (r01(o, i) - 0.5) * 18, sy = -(r01(o, i + 5)) * 5;
      g.fillStyle = i % 2 ? '#f0d9c4' : '#e6c9b0';
      g.beginPath(); g.arc(sx, sy, 4.5, Math.PI, 0); g.fill();
      px(g, sx - 4.5, sy, 9, 1.4, '#d3ae92');
    }
  };

  NODE.coconut_pile = function (g, o) {
    shadow(g, 13, 5);
    circ(g, -6, -6, 6.5, '#6b4423');
    circ(g, 5, -5, 6, '#7a5029');
    circ(g, 0, -13, 6.2, '#805532');
    circ(g, -7.5, -7.5, 2, 'rgba(255,255,255,0.14)');
  };

  NODE.dig_spot = function (g, o) {
    shadow(g, 14, 5, 0.18);
    ell(g, 0, -2, 13, 6, '#7a6448');
    ell(g, 0, -3.5, 10, 4.4, '#6a563d');
    for (var i = 0; i < 5; i++) {
      var a = (i / 5) * U.TAU;
      px(g, Math.cos(a) * 11 - 1, -3 + Math.sin(a) * 5, 3, 2, '#8b7455');
    }
  };

  NODE.rubble = function (g, o) {
    shadow(g, 16, 6);
    poly(g, [[-14, 0], [-10, -9], [0, -12], [9, -8], [13, 0]], '#8a8478');
    px(g, -8, -7, 7, 5, '#a09a8c');
    px(g, 2, -6, 8, 5, '#77716a');
    px(g, -3, -13, 6, 4, '#948d80');
  };

  /* ================================================== prop painters */
  var PROP = {};

  PROP.wreck_hull = function (g, o, env) {
    shadow(g, 46, 14, 0.3);
    // Hull, broken-backed and half-buried
    g.save(); g.rotate(-0.12);
    poly(g, [[-44, 0], [-38, -26], [30, -32], [44, -6], [40, 4], [-40, 8]], '#6a5340');
    poly(g, [[-38, -26], [30, -32], [28, -24], [-36, -18]], '#836850');
    for (var i = 0; i < 7; i++) px(g, -34 + i * 10, -22, 3, 26, '#54402f');
    // Snapped mast
    px(g, -6, -62, 6, 34, '#7b6148');
    poly(g, [[0, -60], [26, -48], [2, -40]], 'rgba(214,203,178,0.9)');
    g.restore();
    circ(g, 26, -8, 4, '#3a2e22');
  };

  PROP.note = function (g, o, env) {
    shadow(g, 9, 3.5, 0.16);
    var fl = Math.sin(env.t * 2 + o.anim) * 1.2;
    g.save(); g.rotate(-0.22);
    poly(g, [[-8, -12 + fl], [8, -14], [7, 2], [-7, 1]], '#e8dcc0');
    for (var i = 0; i < 3; i++) px(g, -5, -9 + i * 4, 10, 1, '#b7a882');
    g.restore();
  };

  PROP.note_pinned = function (g, o, env) {
    shadow(g, 10, 4, 0.2);
    px(g, -2, -44, 4, 44, '#6b5238');
    var fl = Math.sin(env.t * 2.4 + o.anim) * 1.6;
    g.save(); g.translate(0, -34); g.rotate(0.06 + fl * 0.02);
    poly(g, [[-11, -12], [11, -13], [10, 8], [-10, 7]], '#e8dcc0');
    for (var i = 0; i < 4; i++) px(g, -7, -7 + i * 4, 14, 1, '#b7a882');
    g.restore();
    circ(g, 0, -44, 2, '#9aa6b2');
  };

  PROP.chest = function (g, o) {
    shadow(g, 18, 6);
    px(g, -16, -16, 32, 16, '#6f5638');
    px(g, -16, -16, 32, 3, '#8a6c46');
    g.fillStyle = '#5a452d';
    g.beginPath(); g.moveTo(-16, -16);
    g.quadraticCurveTo(0, -30, 16, -16); g.fill();
    px(g, -16, -8, 32, 2.5, '#9aa6b2');
    px(g, -3, -12, 6, 8, '#b4bec9');
    circ(g, 0, -8, 1.6, '#3a3a40');
  };

  PROP.statue = function (g, o, env) {
    shadow(g, 15, 6, 0.32);
    var lean = o.inward ? 0.14 : -0.04;
    g.save(); g.rotate(lean);
    poly(g, [[-11, 0], [-9, -46], [0, -54], [9, -46], [11, 0]], '#8d8578');
    poly(g, [[-9, -46], [0, -54], [0, -40], [-8, -36]], '#a09888');
    poly(g, [[0, -54], [9, -46], [11, 0], [3, 0], [0, -40]], '#6e6861');
    // Worn face
    circ(g, -3.4, -42, 1.7, 'rgba(40,38,36,0.62)');
    circ(g, 3.4, -42, 1.7, 'rgba(40,38,36,0.62)');
    px(g, -3, -35, 6, 1.6, 'rgba(40,38,36,0.45)');
    px(g, -10, -24, 20, 2, 'rgba(96,118,78,0.35)');
    g.restore();
  };

  PROP.obelisk = function (g, o, env) {
    shadow(g, 24, 9, 0.38);
    var lit = o.activated ? 1 : 0;
    poly(g, [[-16, 0], [-13, -8], [13, -8], [16, 0]], '#7a736a');
    poly(g, [[-11, -8], [-8, -70], [0, -80], [8, -70], [11, -8]], '#867e73');
    poly(g, [[-8, -70], [0, -80], [0, -60], [-9, -52]], '#9d9488');
    poly(g, [[0, -80], [8, -70], [11, -8], [4, -8], [0, -60]], '#666059');
    // The socket the crystal fits into
    var pulse = 0.4 + Math.sin(env.t * 1.4) * 0.18 + lit * 0.5;
    circ(g, 0, -40, 5, 'rgba(24,30,34,0.85)');
    circ(g, 0, -40, 3.4, 'rgba(124,230,214,' + pulse + ')');
    if (lit) {
      var gr = g.createRadialGradient(0, -44, 0, 0, -44, 70);
      gr.addColorStop(0, 'rgba(124,230,214,0.4)');
      gr.addColorStop(1, 'rgba(124,230,214,0)');
      g.fillStyle = gr; g.fillRect(-70, -110, 140, 130);
    }
    // Glyph rows
    for (var i = 0; i < 5; i++) px(g, -5, -62 + i * 9, 10, 1.4, 'rgba(44,42,40,0.55)');
  };

  PROP.grave = function (g, o) {
    shadow(g, 20, 7, 0.22);
    for (var i = 0; i < 9; i++) {
      var a = (i / 9) * U.TAU;
      circ(g, Math.cos(a) * 14, -3 + Math.sin(a) * 6, 4.5, '#ded6c6');
      circ(g, Math.cos(a) * 14 - 1, -4 + Math.sin(a) * 6, 2.4, '#f0eade');
    }
    ell(g, 0, -4, 11, 5, '#cfc6b4');
    // The compass pressed into the sand
    circ(g, 0, -12, 4.5, '#b9860b');
    circ(g, 0, -12, 3.2, '#f3ead2');
    px(g, -0.6, -15, 1.2, 4, '#c0392b');
  };

  PROP.markings = function (g, o, env) {
    // Painted straight onto the cave wall, so no shadow.
    var a = 0.62 + Math.sin(env.t * 0.9 + o.anim) * 0.06;
    g.fillStyle = 'rgba(178,88,48,' + a + ')';
    if (o.showsOrder) {
      // Wave, peak, flame, eye
      g.beginPath();
      g.moveTo(-22, -18); g.quadraticCurveTo(-17, -24, -12, -18);
      g.quadraticCurveTo(-7, -12, -2, -18); g.lineWidth = 2;
      g.strokeStyle = 'rgba(178,88,48,' + a + ')'; g.stroke();
      poly(g, [[2, -14], [8, -26], [14, -14]], 'rgba(178,88,48,' + a + ')');
      poly(g, [[20, -14], [24, -26], [28, -14]], 'rgba(214,126,52,' + a + ')');
      g.beginPath(); g.ellipse(-12, -34, 7, 4, 0, 0, U.TAU); g.stroke();
      circ(g, -12, -34, 2, 'rgba(178,88,48,' + a + ')');
    } else {
      for (var i = 0; i < 6; i++) {
        var fx = -24 + i * 9;
        px(g, fx, -30, 2, 9, 'rgba(178,88,48,' + a + ')');
        circ(g, fx + 1, -33, 2.2, 'rgba(178,88,48,' + a + ')');
        px(g, fx - 2, -26, 6, 1.6, 'rgba(178,88,48,' + a + ')');
        circ(g, fx + 5, -28, 1.6, 'rgba(255,214,120,' + (a + 0.2) + ')');
      }
    }
  };

  PROP.brazier = function (g, o, env) {
    shadow(g, 13, 5, 0.3);
    px(g, -3, -20, 6, 20, '#4a4650');
    poly(g, [[-11, -20], [11, -20], [8, -30], [-8, -30]], '#5c5764');
    poly(g, [[-11, -20], [11, -20], [9, -23], [-9, -23]], '#736d7d');
    if (o.lit) {
      flame(g, 0, -28, 1.15, env.t, o.anim);
      var gr = g.createRadialGradient(0, -32, 0, 0, -32, 56);
      gr.addColorStop(0, 'rgba(255,170,70,0.30)');
      gr.addColorStop(1, 'rgba(255,170,70,0)');
      g.fillStyle = gr; g.fillRect(-56, -88, 112, 112);
    } else {
      px(g, -6, -28, 12, 4, '#2b2830');
    }
  };

  PROP.sealed_door = function (g, o, env) {
    if (o.open) {
      shadow(g, 22, 7, 0.3);
      poly(g, [[-20, 0], [-20, -44], [20, -44], [20, 0]], '#14121a');
      px(g, -22, -46, 6, 48, '#4a4450');
      px(g, 16, -46, 6, 48, '#4a4450');
      return;
    }
    shadow(g, 22, 8, 0.36);
    poly(g, [[-20, 0], [-18, -46], [18, -46], [20, 0]], '#5a5462');
    poly(g, [[-18, -46], [18, -46], [17, -42], [-17, -42]], '#736d7d');
    px(g, -1.5, -44, 3, 44, '#3a3542');
    var a = 0.30 + Math.sin(env.t * 1.1) * 0.10;
    circ(g, 0, -24, 7, 'rgba(30,36,40,0.9)');
    circ(g, 0, -24, 4.4, 'rgba(90,150,150,' + a + ')');
  };

  PROP.lectern = function (g, o, env) {
    if (o.hidden) return;
    shadow(g, 13, 5, 0.3);
    poly(g, [[-9, 0], [-6, -22], [6, -22], [9, 0]], '#6e6861');
    poly(g, [[-13, -22], [13, -24], [11, -30], [-11, -28]], '#867e73');
    px(g, -8, -29, 16, 3, '#e8dcc0');
    px(g, -8, -29, 16, 1, '#f4ecd8');
  };

  PROP.crate = function (g, o) {
    shadow(g, 16, 6);
    px(g, -14, -22, 28, 22, '#8a6c46');
    px(g, -14, -22, 28, 3, '#a4844f');
    px(g, -14, -12, 28, 3, '#6b5238');
    px(g, -3, -22, 6, 22, '#6b5238');
    // Rope lashing
    g.strokeStyle = '#c3b070'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(-14, -18); g.lineTo(14, -6); g.stroke();
  };

  PROP.star = function (g, o, env) {
    shadow(g, 14, 5, 0.3);
    ell(g, 0, -1, 15, 6, '#4a3c2e');
    var pulse = 0.6 + Math.sin(env.t * 2.2 + o.anim) * 0.3;
    circ(g, 0, -8, 7, 'rgba(60,56,64,1)');
    circ(g, 0, -8, 4.5, 'rgba(255,216,107,' + pulse + ')');
    var gr = g.createRadialGradient(0, -8, 0, 0, -8, 40);
    gr.addColorStop(0, 'rgba(255,200,90,' + (0.24 * pulse) + ')');
    gr.addColorStop(1, 'rgba(255,200,90,0)');
    g.fillStyle = gr; g.fillRect(-40, -48, 80, 80);
  };

  /* ============================================ structure painters */
  var STRUCT = {};

  STRUCT.campfire = function (g, s, env) {
    shadow(g, 17, 6);
    for (var i = 0; i < 7; i++) {
      var a = (i / 7) * U.TAU;
      circ(g, Math.cos(a) * 14, -1 + Math.sin(a) * 6, 4, '#8d949c');
      circ(g, Math.cos(a) * 14 - 1, -2 + Math.sin(a) * 6, 2.2, '#aeb5bd');
    }
    px(g, -10, -6, 20, 4, '#5e3c1c');
    g.save(); g.rotate(0.6); px(g, -10, -6, 20, 4, '#6b4423'); g.restore();
    if (s.lit) {
      flame(g, 0, -4, 1.5, env.t, s.anim);
      circ(g, 0, -3, 6, 'rgba(255,120,40,0.35)');
    } else if (s.fuel > 0) {
      px(g, -6, -6, 12, 3, '#3a3a40');
    } else {
      px(g, -7, -5, 14, 2.5, '#4a4640');
    }
  };

  STRUCT.cooking_station = function (g, s, env) {
    shadow(g, 21, 7);
    px(g, -18, -10, 4, 10, '#6b4423');
    px(g, 14, -10, 4, 10, '#6b4423');
    px(g, -20, -14, 40, 4, '#9aa6b2');
    for (var i = 0; i < 6; i++) px(g, -18 + i * 7, -14, 2, 4, '#7a848f');
    if (s.lit) flame(g, 0, -6, 1.1, env.t, s.anim, 0.8);
    else px(g, -10, -6, 20, 3, '#3a3a40');
    px(g, -12, -22, 8, 7, '#b4bec9');
  };

  STRUCT.shelter = function (g, s, env) {
    shadow(g, 32, 11, 0.32);
    // Frame
    px(g, -26, -34, 5, 34, '#6b4a2a');
    px(g, 21, -34, 5, 34, '#6b4a2a');
    poly(g, [[-32, -32], [0, -54], [32, -32], [26, -30], [0, -48], [-26, -30]], '#7b5836');
    // Thatch
    for (var i = 0; i < 9; i++) {
      var t = i / 8;
      var lx = U.lerp(-30, 0, t), ly = U.lerp(-32, -50, t);
      poly(g, [[lx, ly], [lx + 7, ly - 2], [lx + 9, ly + 9], [lx + 2, ly + 11]], i % 2 ? '#4f8a41' : '#5d9b4c');
      var rx = U.lerp(30, 0, t), ry = U.lerp(-32, -50, t);
      poly(g, [[rx, ry], [rx - 7, ry - 2], [rx - 9, ry + 9], [rx - 2, ry + 11]], i % 2 ? '#47803c' : '#569146');
    }
    // Bedding inside
    px(g, -16, -12, 32, 10, 'rgba(216,205,180,0.85)');
    px(g, -16, -12, 32, 3, 'rgba(240,232,212,0.8)');
    poly(g, [[-22, 0], [-22, -28], [22, -28], [22, 0]], 'rgba(18,22,26,0.22)');
  };

  STRUCT.storage_chest = function (g, s) {
    PROP.chest(g, s);
  };

  STRUCT.water_collector = function (g, s, env) {
    shadow(g, 20, 7);
    px(g, -18, -12, 3, 12, '#6b4a2a');
    px(g, 15, -12, 3, 12, '#6b4a2a');
    // Sagging catch-sheet
    g.fillStyle = 'rgba(216,205,180,0.92)';
    g.beginPath();
    g.moveTo(-20, -24); g.quadraticCurveTo(0, -10, 20, -24);
    g.lineTo(20, -27); g.quadraticCurveTo(0, -14, -20, -27);
    g.fill();
    // Basin
    px(g, -9, -10, 18, 10, '#7a6448');
    var fill = U.clamp01(s.water / (s.def.capacity || 4));
    if (fill > 0) px(g, -8, -10 + (1 - fill) * 8, 16, fill * 8, 'rgba(74,168,216,0.9)');
    if (env.rain > 0) {
      for (var i = 0; i < 3; i++) {
        var dx = ((env.t * 120 + i * 37) % 30) - 15;
        px(g, dx, -22 + ((env.t * 90 + i * 13) % 12), 1, 4, 'rgba(180,220,240,0.6)');
      }
    }
  };

  STRUCT.water_filter = function (g, s, env) {
    shadow(g, 15, 6);
    px(g, -11, -30, 22, 30, '#8d949c');
    px(g, -11, -30, 22, 3, '#aeb5bd');
    px(g, -9, -26, 18, 7, '#c3b070');
    px(g, -9, -18, 18, 6, '#3a3a40');
    px(g, -9, -11, 18, 6, '#d6c9a8');
    circ(g, 0, -2, 3, 'rgba(74,168,216,0.9)');
    var drip = (env.t * 1.4) % 1;
    px(g, -0.5, -8 + drip * 6, 1.4, 3, 'rgba(140,214,242,0.8)');
  };

  STRUCT.signal_fire = function (g, s, env) {
    shadow(g, 30, 10, 0.34);
    for (var i = 0; i < 9; i++) {
      var a = (i / 9) * U.TAU;
      circ(g, Math.cos(a) * 24, -2 + Math.sin(a) * 10, 5, '#8d949c');
    }
    // Stacked pyre
    for (var j = 0; j < 5; j++) {
      var w = 34 - j * 5;
      g.save(); g.translate(0, -6 - j * 7); g.rotate(j % 2 ? 0.25 : -0.25);
      px(g, -w / 2, -4, w, 7, j % 2 ? '#6b4423' : '#7d5029');
      g.restore();
    }
    poly(g, [[-14, -40], [0, -58], [14, -40]], 'rgba(216,205,180,0.85)');
    if (s.lit) {
      flame(g, 0, -34, 3.4, env.t, s.anim);
      flame(g, -8, -30, 2.0, env.t * 1.2, s.anim + 2);
      flame(g, 9, -30, 2.0, env.t * 0.9, s.anim + 4);
      var gr = g.createRadialGradient(0, -44, 0, 0, -44, 150);
      gr.addColorStop(0, 'rgba(255,170,70,0.34)');
      gr.addColorStop(1, 'rgba(255,170,70,0)');
      g.fillStyle = gr; g.fillRect(-150, -200, 300, 250);
    }
  };

  STRUCT.raft = function (g, s, env) {
    var bob = Math.sin(env.t * 1.1) * 1.6;
    shadow(g, 34, 10, 0.24);
    g.save(); g.translate(0, bob);
    for (var i = 0; i < 7; i++) {
      px(g, -34 + i * 10, -14, 9, 26, i % 2 ? '#8a5a2b' : '#9a6733');
      px(g, -34 + i * 10, -14, 9, 3, '#a9743c');
    }
    px(g, -34, -8, 68, 3, '#c3b070');
    px(g, -34, 6, 68, 3, '#c3b070');
    px(g, 2, -46, 5, 34, '#7b6148');
    poly(g, [[7, -44], [30, -30], [7, -20]], 'rgba(216,205,180,0.92)');
    g.restore();
  };

  STRUCT.radio = function (g, s, env) {
    shadow(g, 18, 6);
    px(g, -16, -22, 32, 22, s.repaired ? '#3f5a4a' : '#4a4a44');
    px(g, -16, -22, 32, 3, '#5f7a68');
    px(g, -12, -18, 14, 10, '#23282c');
    if (s.repaired) {
      var blink = (Math.sin(env.t * 4) > 0) ? 0.95 : 0.35;
      circ(g, 9, -15, 2.4, 'rgba(120,255,160,' + blink + ')');
      px(g, -11, -16 + (env.t * 20 % 7), 12, 1, 'rgba(120,255,160,0.5)');
    } else {
      circ(g, 9, -15, 2.4, 'rgba(120,40,40,0.8)');
    }
    for (var i = 0; i < 3; i++) circ(g, -8 + i * 7, -5, 2.2, '#8d949c');
    // Aerial
    g.strokeStyle = '#9aa6b2'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(13, -22); g.lineTo(18, -48); g.stroke();
    circ(g, 18, -49, 2, '#c0392b');
  };

  /* =============================================== animal painters */
  var ANIM = {};

  ANIM.crab = function (g, a, env) {
    var t = a.animT;
    shadow(g, 9, 3.5, 0.22);
    var leg = Math.sin(t * 9) * 2;
    for (var i = 0; i < 3; i++) {
      g.strokeStyle = '#a24a30'; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(-5, -5); g.lineTo(-11, -2 + i * 2 + leg); g.stroke();
      g.beginPath(); g.moveTo(5, -5); g.lineTo(11, -2 + i * 2 - leg); g.stroke();
    }
    ell(g, 0, -7, 8, 5.5, '#c8603f');
    ell(g, 0, -8.5, 6, 3.2, '#dc7a55');
    circ(g, -3, -11, 1.6, '#2a2622');
    circ(g, 3, -11, 1.6, '#2a2622');
    poly(g, [[-9, -9], [-13, -13], [-9, -12]], '#b0523a');
    poly(g, [[9, -9], [13, -13], [9, -12]], '#b0523a');
  };

  ANIM.bird = function (g, a, env) {
    var t = a.animT;
    var flap = Math.sin(t * 13) * 5;
    var air = a.state === 'flee';
    var lift = air ? 8 + Math.abs(flap) : 0;
    if (!air) shadow(g, 7, 3, 0.2);
    else shadow(g, 5, 2, 0.12);
    g.save(); g.translate(0, -lift);
    ell(g, 0, -8, 7, 4.5, '#e8e4dc');
    circ(g, 5, -12, 3.2, '#f2efe8');
    poly(g, [[8, -12], [13, -11], [8, -10]], '#e0a23c');
    circ(g, 6, -13, 0.9, '#2a2622');
    poly(g, [[-7, -8], [-14, -6], [-7, -5]], '#cfcabf');
    if (air) {
      poly(g, [[-2, -9], [-8, -9 - flap], [2, -7]], '#f4f1ea');
      poly(g, [[-2, -9], [-8, -9 + flap], [2, -11]], '#dcd8ce');
    } else {
      poly(g, [[-3, -10], [3, -9], [-1, -6]], '#d8d4c9');
    }
    g.restore();
  };

  ANIM.boar = function (g, a, env) {
    var t = a.animT;
    var trot = Math.sin(t * 8) * 2.4;
    shadow(g, 14, 5, 0.26);
    var flip = Math.cos(a.facing) < 0 ? -1 : 1;
    g.save(); g.scale(flip, 1);
    px(g, -8, -8, 3, 8 + trot, '#4f3c2e');
    px(g, 5, -8, 3, 8 - trot, '#4f3c2e');
    px(g, -3, -8, 3, 8 - trot, '#5a4636');
    ell(g, 0, -14, 13, 8, '#6b5240');
    ell(g, 0, -17, 10, 4.5, '#7d6149');
    // Bristles
    for (var i = 0; i < 6; i++) px(g, -8 + i * 3, -22, 1.4, 4, '#3e2f24');
    ell(g, 11, -13, 6, 5, '#5f4938');
    poly(g, [[15, -12], [20, -10], [15, -8]], '#4a3829');
    circ(g, 13, -16, 1.4, '#1c1712');
    poly(g, [[16, -11], [19, -14], [17, -10]], '#e6e1d2');
    poly(g, [[9, -19], [11, -23], [13, -18]], '#4a3829');
    if (a.state === 'chase') circ(g, 13, -16, 2, 'rgba(220,60,40,0.55)');
    g.restore();
  };

  ANIM.snake = function (g, a, env) {
    var t = a.animT;
    shadow(g, 11, 3, 0.2);
    g.save(); g.rotate(a.facing);
    g.strokeStyle = '#4e7a3a'; g.lineWidth = 5; g.lineCap = 'round';
    g.beginPath();
    for (var i = 0; i <= 10; i++) {
      var px2 = -14 + i * 2.8;
      var py2 = -3 + Math.sin(t * 6 + i * 0.7) * 4;
      if (i === 0) g.moveTo(px2, py2); else g.lineTo(px2, py2);
    }
    g.stroke();
    g.strokeStyle = '#6a9c4c'; g.lineWidth = 2;
    g.beginPath();
    for (var j = 0; j <= 10; j++) {
      var qx = -14 + j * 2.8;
      var qy = -4 + Math.sin(t * 6 + j * 0.7) * 4;
      if (j === 0) g.moveTo(qx, qy); else g.lineTo(qx, qy);
    }
    g.stroke();
    var hx = 14, hy = -3 + Math.sin(t * 6 + 7) * 4;
    ell(g, hx, hy, 4, 3, '#587f40');
    circ(g, hx + 1.6, hy - 1.4, 1, '#e8d24a');
    g.restore();
  };

  ANIM.shark = function (g, a, env) {
    var t = a.animT;
    g.save(); g.rotate(a.facing);
    // Mostly submerged: a fin and a shadow under the surface.
    ell(g, 0, 0, 22, 8, 'rgba(18,44,62,0.45)');
    poly(g, [[-2, -2], [4, -16], [9, -1]], '#48606f');
    poly(g, [[-2, -2], [4, -16], [4, -3]], '#5e7a8c');
    var wake = Math.sin(t * 7) * 3;
    g.strokeStyle = 'rgba(220,244,255,0.5)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(-16, -1 + wake * 0.3); g.lineTo(-26, -4 + wake); g.stroke();
    g.restore();
  };

  ANIM.drifter = function (g, a, env) {
    var t = a.animT;
    var drift = Math.sin(t * 1.6) * 3;
    // No shadow — that is part of what is wrong with it.
    var alpha = 0.66 + Math.sin(t * 2.2) * 0.12;
    g.save(); g.translate(0, drift - 4);
    g.fillStyle = 'rgba(22,18,30,' + alpha + ')';
    g.beginPath();
    g.moveTo(0, -38);
    g.quadraticCurveTo(13, -24, 10, -2);
    g.quadraticCurveTo(0, 4, -10, -2);
    g.quadraticCurveTo(-13, -24, 0, -38);
    g.fill();
    // Two points of cold light where a face should be
    circ(g, -4, -28, 1.9, 'rgba(174,214,224,' + (alpha + 0.25) + ')');
    circ(g, 4, -28, 1.9, 'rgba(174,214,224,' + (alpha + 0.25) + ')');
    for (var i = 0; i < 4; i++) {
      var sx = Math.sin(t * 1.3 + i * 1.7) * 9;
      px(g, sx, -6 + i * 2, 2, 6, 'rgba(30,26,40,' + (alpha * 0.5) + ')');
    }
    g.restore();
  };

  ANIM.cave_crawler = function (g, a, env) {
    var t = a.animT;
    shadow(g, 10, 3.5, 0.3);
    var sc = Math.sin(t * 11) * 2;
    for (var i = 0; i < 4; i++) {
      g.strokeStyle = '#6a5c78'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(-4, -6); g.lineTo(-11, -10 + i * 3 + sc); g.stroke();
      g.beginPath(); g.moveTo(4, -6); g.lineTo(11, -10 + i * 3 - sc); g.stroke();
    }
    ell(g, 0, -8, 9, 6, '#453b52');
    ell(g, 0, -10, 6, 3, '#59496b');
    circ(g, -3, -12, 1.5, 'rgba(200,240,255,0.85)');
    circ(g, 3, -12, 1.5, 'rgba(200,240,255,0.85)');
  };

  /* ==================================================== the player */
  var SKIN = '#d9a273', SKIN_D = '#b37f55';
  var SHIRT = '#4f7fa8', SHIRT_D = '#3d6486';
  var TROUSER = '#5a4a3a', HAIR = '#3b2d22';

  function drawPlayer(g, p, env) {
    var walk = p.moving ? Math.sin(p.animT * 11) : 0;
    var bob = p.moving ? Math.abs(Math.sin(p.animT * 11)) * 1.6 : 0;
    var dir = p.dir;
    shadow(g, 9, 3.6, 0.28);
    g.save();
    g.translate(0, -bob);

    // Legs
    px(g, -5, -11, 4, 11 + walk * 1.6, TROUSER);
    px(g, 1, -11, 4, 11 - walk * 1.6, TROUSER);

    // Torso
    px(g, -6, -25, 12, 15, SHIRT);
    px(g, -6, -25, 12, 4, SHIRT_D);
    px(g, -6, -25, 3, 15, SHIRT_D);
    // Salt-bleached shirt tear
    px(g, 2, -19, 3, 4, 'rgba(255,255,255,0.18)');

    // Arms swing opposite the legs
    px(g, -9, -24, 3, 10 - walk * 2, SKIN);
    px(g, 6, -24, 3, 10 + walk * 2, SKIN);

    // Head
    px(g, -5, -37, 10, 12, SKIN);
    px(g, -5, -37, 10, 3, SKIN_D);
    // Hair, shaped by facing
    if (dir === 0) {
      px(g, -6, -39, 12, 8, HAIR);
    } else {
      px(g, -6, -39, 12, 5, HAIR);
      px(g, -6, -39, 3, 9, HAIR);
      px(g, 3, -39, 3, 9, HAIR);
    }
    // Eyes (not drawn facing away)
    if (dir !== 0) {
      var ex = dir === 1 ? 1 : dir === 3 ? -3 : -2;
      px(g, ex, -32, 1.6, 2, '#2a2622');
      if (dir === 2) px(g, ex + 4, -32, 1.6, 2, '#2a2622');
    }

    // Held tool
    var def = p.equippedDef && p.equippedDef();
    if (def) {
      var swing = p.attackT > 0 ? Math.sin((1 - p.attackT / 0.28) * Math.PI) * 1.5 : 0;
      g.save();
      var hx = dir === 3 ? -9 : 9;
      g.translate(hx, -20);
      g.rotate((dir === 3 ? -1 : 1) * (0.5 - swing));
      g.scale(dir === 3 ? -1 : 1, 1);
      ISL.items.draw(g, def.id, -8, -16, 18);
      g.restore();
    }
    g.restore();

    // Damage flash
    if (p.hurtT > 0) {
      g.globalAlpha = U.clamp01(p.hurtT * 1.8);
      g.fillStyle = 'rgba(220,60,50,0.55)';
      g.fillRect(-9, -40, 18, 40);
      g.globalAlpha = 1;
    }
  }

  ISL.sprites = {
    NODE: NODE, PROP: PROP, STRUCT: STRUCT, ANIM: ANIM,
    drawPlayer: drawPlayer, shadow: shadow, flame: flame
  };

})(window);
