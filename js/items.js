/* =============================================================
   30-DAY ISLAND — items.js
   Item database plus the procedural icon painters used by the
   inventory, hotbar and floating pickup text.
   ============================================================= */
(function (root) {
  'use strict';
  var ISL = root.ISL;
  var U = ISL.util;

  /* --------------------------------------------------- icon helpers */
  // All icon painters work in a normalised 0..1 box and are scaled to
  // whatever size the UI asks for, so one definition serves the 24px
  // hotbar and the 44px inventory grid alike.
  function R(g, s, x, y, w, h, c) {
    g.fillStyle = c;
    g.fillRect(Math.round(x * s), Math.round(y * s), Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s)));
  }
  function C(g, s, x, y, r, c) {
    g.fillStyle = c; g.beginPath();
    g.arc(x * s, y * s, r * s, 0, U.TAU); g.fill();
  }
  function poly(g, s, pts, c) {
    g.fillStyle = c; g.beginPath();
    g.moveTo(pts[0][0] * s, pts[0][1] * s);
    for (var i = 1; i < pts.length; i++) g.lineTo(pts[i][0] * s, pts[i][1] * s);
    g.closePath(); g.fill();
  }
  function line(g, s, x1, y1, x2, y2, w, c) {
    g.strokeStyle = c; g.lineWidth = Math.max(1, w * s); g.lineCap = 'round';
    g.beginPath(); g.moveTo(x1 * s, y1 * s); g.lineTo(x2 * s, y2 * s); g.stroke();
  }

  // Shared palette so every icon reads as one set.
  var P = {
    wood: '#8a5a2b', woodLt: '#a9743c', woodDk: '#5e3c1c',
    stone: '#8d949c', stoneLt: '#aeb5bd', stoneDk: '#606870',
    fiber: '#c3b070', fiberDk: '#8e7c45',
    leaf: '#4f9a4a', leafDk: '#356b33', leafLt: '#72c26a',
    metal: '#9aa6b2', metalLt: '#cdd7e0', metalDk: '#6b7683',
    fire: '#ff9d3c', fireHot: '#ffe07a', fireDk: '#e0562a',
    water: '#4aa8d8', waterLt: '#8fd6f2', waterDk: '#2b6e94',
    flesh: '#c96a5c', fleshDk: '#9a4a40', cooked: '#a3663a',
    berry: '#d6435f', berryDk: '#8e2338',
    cloth: '#d8cdb4', clothDk: '#a89a7d',
    glass: '#bfe6ef', gold: '#e7c05a',
    crystal: '#7ce6d6', crystalDk: '#2f9c9c', crystalLt: '#d8fff8',
    coal: '#3a3a40', coalLt: '#5a5a63',
    paper: '#e8dcc0', paperDk: '#b7a882',
    dark: '#2a2622'
  };

  /* ---------------------------------------------- shared sub-shapes */
  function handle(g, s, x1, y1, x2, y2) { line(g, s, x1, y1, x2, y2, 0.11, P.wood); }

  var ICON = {
    wood: function (g, s) {
      R(g, s, 0.12, 0.30, 0.76, 0.20, P.wood);
      R(g, s, 0.12, 0.30, 0.76, 0.06, P.woodLt);
      R(g, s, 0.20, 0.55, 0.62, 0.18, P.woodDk);
      R(g, s, 0.20, 0.55, 0.62, 0.05, P.wood);
      C(g, s, 0.16, 0.40, 0.055, P.woodDk);
    },
    stone: function (g, s) {
      poly(g, s, [[0.18, 0.72], [0.26, 0.34], [0.52, 0.22], [0.78, 0.40], [0.80, 0.70]], P.stone);
      poly(g, s, [[0.26, 0.34], [0.52, 0.22], [0.56, 0.44], [0.32, 0.52]], P.stoneLt);
      poly(g, s, [[0.56, 0.44], [0.78, 0.40], [0.80, 0.70], [0.58, 0.68]], P.stoneDk);
    },
    fiber: function (g, s) {
      for (var i = 0; i < 4; i++) {
        var x = 0.22 + i * 0.16;
        line(g, s, x, 0.78, x + 0.06 - i * 0.03, 0.22, 0.07, i % 2 ? P.fiberDk : P.fiber);
      }
      R(g, s, 0.20, 0.74, 0.60, 0.09, P.fiberDk);
    },
    leaf: function (g, s) {
      g.fillStyle = P.leaf; g.beginPath();
      g.moveTo(0.5 * s, 0.14 * s);
      g.quadraticCurveTo(0.94 * s, 0.42 * s, 0.5 * s, 0.86 * s);
      g.quadraticCurveTo(0.06 * s, 0.42 * s, 0.5 * s, 0.14 * s);
      g.fill();
      line(g, s, 0.5, 0.18, 0.5, 0.82, 0.05, P.leafDk);
    },
    resin: function (g, s) {
      g.fillStyle = '#e3a52c'; g.beginPath();
      g.moveTo(0.5 * s, 0.16 * s);
      g.bezierCurveTo(0.84 * s, 0.52 * s, 0.80 * s, 0.86 * s, 0.5 * s, 0.86 * s);
      g.bezierCurveTo(0.20 * s, 0.86 * s, 0.16 * s, 0.52 * s, 0.5 * s, 0.16 * s);
      g.fill();
      C(g, s, 0.40, 0.62, 0.09, 'rgba(255,240,180,0.75)');
    },
    charcoal: function (g, s) {
      poly(g, s, [[0.20, 0.74], [0.24, 0.36], [0.50, 0.26], [0.74, 0.44], [0.76, 0.74]], P.coal);
      poly(g, s, [[0.24, 0.36], [0.50, 0.26], [0.52, 0.46], [0.30, 0.52]], P.coalLt);
      C(g, s, 0.62, 0.60, 0.05, '#6a6a74');
    },
    flint: function (g, s) {
      poly(g, s, [[0.22, 0.66], [0.34, 0.24], [0.72, 0.34], [0.78, 0.68], [0.46, 0.80]], '#4c5560');
      poly(g, s, [[0.34, 0.24], [0.72, 0.34], [0.52, 0.50]], '#79848f');
      poly(g, s, [[0.22, 0.66], [0.52, 0.50], [0.46, 0.80]], '#343c46');
    },
    rope: function (g, s) {
      g.strokeStyle = P.fiberDk; g.lineWidth = 0.13 * s;
      g.beginPath(); g.arc(0.5 * s, 0.52 * s, 0.28 * s, 0, U.TAU); g.stroke();
      g.strokeStyle = P.fiber; g.lineWidth = 0.07 * s;
      g.beginPath(); g.arc(0.5 * s, 0.52 * s, 0.28 * s, 0.4, 3.4); g.stroke();
      line(g, s, 0.70, 0.30, 0.86, 0.18, 0.10, P.fiberDk);
    },
    cloth: function (g, s) {
      poly(g, s, [[0.16, 0.30], [0.84, 0.22], [0.80, 0.76], [0.20, 0.82]], P.cloth);
      poly(g, s, [[0.16, 0.30], [0.84, 0.22], [0.82, 0.38], [0.18, 0.44]], P.clothDk);
      line(g, s, 0.26, 0.56, 0.74, 0.50, 0.035, P.clothDk);
    },
    metal_scrap: function (g, s) {
      poly(g, s, [[0.18, 0.62], [0.30, 0.26], [0.74, 0.30], [0.82, 0.58], [0.50, 0.78]], P.metal);
      poly(g, s, [[0.30, 0.26], [0.74, 0.30], [0.56, 0.48]], P.metalLt);
      poly(g, s, [[0.18, 0.62], [0.56, 0.48], [0.50, 0.78]], P.metalDk);
      C(g, s, 0.66, 0.56, 0.04, P.metalDk);
    },
    glass: function (g, s) {
      poly(g, s, [[0.30, 0.78], [0.24, 0.30], [0.58, 0.18], [0.76, 0.46], [0.66, 0.80]], 'rgba(191,230,239,0.85)');
      poly(g, s, [[0.34, 0.68], [0.32, 0.36], [0.52, 0.28]], 'rgba(255,255,255,0.65)');
      g.strokeStyle = 'rgba(120,180,200,0.9)'; g.lineWidth = 0.035 * s;
      g.beginPath(); g.moveTo(0.30 * s, 0.78 * s); g.lineTo(0.24 * s, 0.30 * s);
      g.lineTo(0.58 * s, 0.18 * s); g.lineTo(0.76 * s, 0.46 * s); g.stroke();
    },
    herb: function (g, s) {
      line(g, s, 0.5, 0.86, 0.5, 0.40, 0.05, P.leafDk);
      C(g, s, 0.34, 0.44, 0.13, P.leaf);
      C(g, s, 0.66, 0.44, 0.13, P.leaf);
      C(g, s, 0.50, 0.28, 0.14, P.leafLt);
      C(g, s, 0.50, 0.30, 0.05, '#cfe9a0');
    },
    shell: function (g, s) {
      g.fillStyle = '#f0d9c4'; g.beginPath();
      g.moveTo(0.5 * s, 0.82 * s);
      g.arc(0.5 * s, 0.82 * s, 0.34 * s, Math.PI, 0);
      g.fill();
      g.strokeStyle = '#d3ae92'; g.lineWidth = 0.035 * s;
      for (var i = -2; i <= 2; i++) {
        g.beginPath(); g.moveTo(0.5 * s, 0.82 * s);
        g.lineTo((0.5 + i * 0.13) * s, (0.82 - 0.32 + Math.abs(i) * 0.05) * s); g.stroke();
      }
    },
    feather: function (g, s) {
      line(g, s, 0.34, 0.84, 0.68, 0.18, 0.045, '#8d949c');
      g.fillStyle = '#e6eaef'; g.beginPath();
      g.moveTo(0.66 * s, 0.20 * s);
      g.quadraticCurveTo(0.90 * s, 0.46 * s, 0.44 * s, 0.76 * s);
      g.quadraticCurveTo(0.52 * s, 0.44 * s, 0.66 * s, 0.20 * s);
      g.fill();
    },
    hide: function (g, s) {
      poly(g, s, [[0.22, 0.26], [0.50, 0.18], [0.78, 0.26], [0.72, 0.52], [0.80, 0.78], [0.50, 0.86], [0.20, 0.78], [0.28, 0.52]], '#a8754a');
      C(g, s, 0.40, 0.44, 0.07, '#7b5231');
      C(g, s, 0.62, 0.60, 0.06, '#7b5231');
    },

    /* ------------------------------------------------------- food */
    berry: function (g, s) {
      C(g, s, 0.36, 0.60, 0.17, P.berry);
      C(g, s, 0.64, 0.64, 0.15, P.berryDk);
      C(g, s, 0.52, 0.38, 0.16, P.berry);
      C(g, s, 0.47, 0.33, 0.045, '#ff9fb0');
      line(g, s, 0.52, 0.26, 0.62, 0.14, 0.04, P.leafDk);
    },
    coconut: function (g, s) {
      C(g, s, 0.5, 0.54, 0.32, '#6b4423');
      C(g, s, 0.5, 0.52, 0.27, '#8a5a2f');
      C(g, s, 0.42, 0.44, 0.05, '#4a2d15');
      C(g, s, 0.56, 0.44, 0.05, '#4a2d15');
      C(g, s, 0.49, 0.58, 0.05, '#4a2d15');
      g.fillStyle = 'rgba(255,255,255,0.18)';
      g.beginPath(); g.arc(0.40 * s, 0.40 * s, 0.10 * s, 0, U.TAU); g.fill();
    },
    mushroom: function (g, s) {
      R(g, s, 0.40, 0.50, 0.20, 0.34, '#e6dcc4');
      g.fillStyle = '#c0504a'; g.beginPath();
      g.moveTo(0.14 * s, 0.52 * s);
      g.quadraticCurveTo(0.5 * s, 0.06 * s, 0.86 * s, 0.52 * s);
      g.fill();
      C(g, s, 0.34, 0.40, 0.055, '#f2e4d0');
      C(g, s, 0.60, 0.34, 0.045, '#f2e4d0');
      C(g, s, 0.70, 0.46, 0.04, '#f2e4d0');
    },
    seaweed: function (g, s) {
      g.strokeStyle = '#2f7a56'; g.lineWidth = 0.08 * s; g.lineCap = 'round';
      for (var i = 0; i < 3; i++) {
        var x = 0.3 + i * 0.2;
        g.beginPath(); g.moveTo(x * s, 0.86 * s);
        g.quadraticCurveTo((x + 0.16) * s, 0.54 * s, (x - 0.04) * s, 0.18 * s);
        g.stroke();
      }
      C(g, s, 0.30, 0.44, 0.06, '#47a271');
      C(g, s, 0.68, 0.36, 0.055, '#47a271');
    },
    raw_fish: function (g, s) {
      g.fillStyle = '#7fb6c9'; g.beginPath();
      g.ellipse(0.48 * s, 0.5 * s, 0.30 * s, 0.17 * s, 0, 0, U.TAU); g.fill();
      poly(g, s, [[0.76, 0.5], [0.94, 0.32], [0.94, 0.68]], '#5f96aa');
      C(g, s, 0.30, 0.45, 0.035, P.dark);
      g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 0.03 * s;
      g.beginPath(); g.moveTo(0.34 * s, 0.56 * s); g.lineTo(0.70 * s, 0.56 * s); g.stroke();
    },
    cooked_fish: function (g, s) {
      g.fillStyle = '#c98a4b'; g.beginPath();
      g.ellipse(0.48 * s, 0.5 * s, 0.30 * s, 0.17 * s, 0, 0, U.TAU); g.fill();
      poly(g, s, [[0.76, 0.5], [0.94, 0.32], [0.94, 0.68]], '#a96c36');
      C(g, s, 0.30, 0.45, 0.035, P.dark);
      C(g, s, 0.44, 0.44, 0.03, '#8a5a2b');
      C(g, s, 0.60, 0.53, 0.03, '#8a5a2b');
    },
    raw_meat: function (g, s) {
      poly(g, s, [[0.22, 0.56], [0.34, 0.26], [0.70, 0.22], [0.82, 0.52], [0.60, 0.80], [0.30, 0.76]], P.flesh);
      poly(g, s, [[0.34, 0.26], [0.70, 0.22], [0.66, 0.42], [0.40, 0.46]], '#e08b7c');
      R(g, s, 0.40, 0.56, 0.24, 0.07, P.fleshDk);
    },
    cooked_meat: function (g, s) {
      poly(g, s, [[0.22, 0.56], [0.34, 0.26], [0.70, 0.22], [0.82, 0.52], [0.60, 0.80], [0.30, 0.76]], P.cooked);
      poly(g, s, [[0.34, 0.26], [0.70, 0.22], [0.66, 0.42], [0.40, 0.46]], '#bf824c');
      R(g, s, 0.36, 0.52, 0.30, 0.05, '#6d3f1d');
      R(g, s, 0.40, 0.64, 0.24, 0.05, '#6d3f1d');
    },
    palm_heart: function (g, s) {
      R(g, s, 0.38, 0.22, 0.24, 0.58, '#eae3c8');
      R(g, s, 0.38, 0.22, 0.24, 0.10, '#cfc39c');
      line(g, s, 0.5, 0.30, 0.5, 0.72, 0.03, '#cfc39c');
      C(g, s, 0.50, 0.18, 0.09, P.leaf);
    },

    /* ------------------------------------------------------ drinks */
    water_dirty: function (g, s) {
      poly(g, s, [[0.30, 0.24], [0.70, 0.24], [0.66, 0.84], [0.34, 0.84]], 'rgba(210,225,235,0.35)');
      poly(g, s, [[0.33, 0.46], [0.67, 0.46], [0.66, 0.84], [0.34, 0.84]], '#6c7a4a');
      C(g, s, 0.44, 0.60, 0.035, '#4e5a33');
      C(g, s, 0.58, 0.70, 0.03, '#4e5a33');
      R(g, s, 0.28, 0.20, 0.44, 0.06, '#cbd6de');
    },
    water_clean: function (g, s) {
      poly(g, s, [[0.30, 0.24], [0.70, 0.24], [0.66, 0.84], [0.34, 0.84]], 'rgba(210,225,235,0.35)');
      poly(g, s, [[0.33, 0.44], [0.67, 0.44], [0.66, 0.84], [0.34, 0.84]], P.water);
      R(g, s, 0.34, 0.44, 0.32, 0.05, P.waterLt);
      R(g, s, 0.28, 0.20, 0.44, 0.06, '#cbd6de');
    },

    /* ------------------------------------------------------- tools */
    stone_knife: function (g, s) {
      handle(g, s, 0.26, 0.80, 0.44, 0.58);
      poly(g, s, [[0.44, 0.60], [0.56, 0.44], [0.82, 0.18], [0.72, 0.46], [0.54, 0.68]], P.stoneLt);
      poly(g, s, [[0.54, 0.68], [0.72, 0.46], [0.82, 0.18]], P.stone);
      R(g, s, 0.38, 0.60, 0.11, 0.08, P.fiberDk);
    },
    stone_axe: function (g, s) {
      handle(g, s, 0.30, 0.86, 0.62, 0.26);
      poly(g, s, [[0.44, 0.44], [0.70, 0.14], [0.90, 0.32], [0.66, 0.58]], P.stone);
      poly(g, s, [[0.70, 0.14], [0.90, 0.32], [0.80, 0.38], [0.64, 0.22]], P.stoneLt);
      line(g, s, 0.50, 0.44, 0.62, 0.36, 0.08, P.fiberDk);
    },
    stone_pickaxe: function (g, s) {
      handle(g, s, 0.32, 0.88, 0.58, 0.28);
      g.strokeStyle = P.stone; g.lineWidth = 0.13 * s; g.lineCap = 'round';
      g.beginPath(); g.moveTo(0.22 * s, 0.40 * s);
      g.quadraticCurveTo(0.56 * s, 0.14 * s, 0.90 * s, 0.38 * s); g.stroke();
      g.strokeStyle = P.stoneLt; g.lineWidth = 0.05 * s;
      g.beginPath(); g.moveTo(0.26 * s, 0.36 * s);
      g.quadraticCurveTo(0.56 * s, 0.16 * s, 0.86 * s, 0.34 * s); g.stroke();
      line(g, s, 0.50, 0.40, 0.58, 0.30, 0.08, P.fiberDk);
    },
    shovel: function (g, s) {
      handle(g, s, 0.50, 0.14, 0.50, 0.56);
      R(g, s, 0.36, 0.10, 0.28, 0.08, P.wood);
      poly(g, s, [[0.34, 0.56], [0.66, 0.56], [0.62, 0.84], [0.50, 0.92], [0.38, 0.84]], P.metal);
      poly(g, s, [[0.34, 0.56], [0.50, 0.56], [0.50, 0.90], [0.38, 0.84]], P.metalLt);
    },
    fishing_rod: function (g, s) {
      line(g, s, 0.16, 0.86, 0.80, 0.16, 0.08, P.wood);
      line(g, s, 0.16, 0.86, 0.34, 0.66, 0.11, P.woodDk);
      g.strokeStyle = 'rgba(240,248,255,0.85)'; g.lineWidth = 0.025 * s;
      g.beginPath(); g.moveTo(0.80 * s, 0.18 * s);
      g.quadraticCurveTo(0.90 * s, 0.50 * s, 0.70 * s, 0.72 * s); g.stroke();
      poly(g, s, [[0.70, 0.70], [0.78, 0.80], [0.66, 0.82]], P.metalLt);
    },
    torch: function (g, s) {
      line(g, s, 0.40, 0.90, 0.54, 0.46, 0.11, P.wood);
      R(g, s, 0.44, 0.44, 0.18, 0.10, P.fiberDk);
      g.fillStyle = P.fireDk; g.beginPath();
      g.moveTo(0.53 * s, 0.06 * s);
      g.quadraticCurveTo(0.78 * s, 0.32 * s, 0.53 * s, 0.46 * s);
      g.quadraticCurveTo(0.30 * s, 0.32 * s, 0.53 * s, 0.06 * s); g.fill();
      g.fillStyle = P.fire; g.beginPath();
      g.moveTo(0.53 * s, 0.16 * s);
      g.quadraticCurveTo(0.70 * s, 0.34 * s, 0.53 * s, 0.44 * s);
      g.quadraticCurveTo(0.37 * s, 0.34 * s, 0.53 * s, 0.16 * s); g.fill();
      C(g, s, 0.53, 0.36, 0.05, P.fireHot);
    },
    spear: function (g, s) {
      line(g, s, 0.16, 0.88, 0.74, 0.24, 0.075, P.wood);
      poly(g, s, [[0.70, 0.30], [0.92, 0.06], [0.86, 0.34], [0.66, 0.40]], P.stoneLt);
      line(g, s, 0.66, 0.34, 0.74, 0.26, 0.07, P.fiberDk);
    },
    waterskin: function (g, s) {
      g.fillStyle = '#9a6b45'; g.beginPath();
      g.ellipse(0.5 * s, 0.58 * s, 0.28 * s, 0.30 * s, 0, 0, U.TAU); g.fill();
      R(g, s, 0.42, 0.14, 0.16, 0.18, '#7b5231');
      R(g, s, 0.38, 0.10, 0.24, 0.08, P.wood);
      g.fillStyle = 'rgba(255,255,255,0.16)';
      g.beginPath(); g.ellipse(0.40 * s, 0.48 * s, 0.09 * s, 0.13 * s, 0, 0, U.TAU); g.fill();
      line(g, s, 0.24, 0.44, 0.76, 0.44, 0.04, '#6b4527');
    },
    bandage: function (g, s) {
      R(g, s, 0.10, 0.40, 0.80, 0.22, P.cloth);
      g.save(); g.translate(0.5 * s, 0.5 * s); g.rotate(Math.PI / 2);
      g.translate(-0.5 * s, -0.5 * s);
      R(g, s, 0.10, 0.40, 0.80, 0.22, P.clothDk);
      g.restore();
      R(g, s, 0.38, 0.38, 0.24, 0.26, '#efe6d2');
      C(g, s, 0.5, 0.5, 0.05, '#c0504a');
    },
    salve: function (g, s) {
      R(g, s, 0.30, 0.34, 0.40, 0.48, 'rgba(180,220,190,0.75)');
      R(g, s, 0.30, 0.50, 0.40, 0.32, '#5f9e62');
      R(g, s, 0.34, 0.24, 0.32, 0.12, P.wood);
      C(g, s, 0.42, 0.62, 0.05, '#7fbf82');
    },

    /* ------------------------------------------------- rare / quest */
    ancient_crystal: function (g, s) {
      poly(g, s, [[0.50, 0.06], [0.80, 0.38], [0.66, 0.90], [0.34, 0.90], [0.20, 0.38]], P.crystalDk);
      poly(g, s, [[0.50, 0.06], [0.80, 0.38], [0.50, 0.54], [0.20, 0.38]], P.crystal);
      poly(g, s, [[0.50, 0.06], [0.50, 0.54], [0.20, 0.38]], P.crystalLt);
      C(g, s, 0.44, 0.30, 0.05, 'rgba(255,255,255,0.8)');
    },
    compass: function (g, s) {
      C(g, s, 0.5, 0.52, 0.36, '#b9860b');
      C(g, s, 0.5, 0.52, 0.31, P.gold);
      C(g, s, 0.5, 0.52, 0.26, '#f3ead2');
      poly(g, s, [[0.5, 0.28], [0.58, 0.54], [0.5, 0.50]], '#c0392b');
      poly(g, s, [[0.5, 0.76], [0.42, 0.50], [0.5, 0.54]], '#34495e');
      C(g, s, 0.5, 0.52, 0.035, P.dark);
      R(g, s, 0.46, 0.08, 0.08, 0.08, '#b9860b');
    },
    signal_component: function (g, s) {
      R(g, s, 0.18, 0.40, 0.64, 0.34, '#2f6b4f');
      R(g, s, 0.18, 0.40, 0.64, 0.06, '#3f8a68');
      for (var i = 0; i < 4; i++) R(g, s, 0.24 + i * 0.15, 0.46, 0.07, 0.10, P.gold);
      R(g, s, 0.30, 0.60, 0.40, 0.08, '#1d4634');
      line(g, s, 0.30, 0.40, 0.30, 0.18, 0.05, P.metalLt);
      C(g, s, 0.30, 0.16, 0.06, '#c0392b');
    },
    mechanical_part: function (g, s) {
      g.fillStyle = P.metal;
      g.save(); g.translate(0.5 * s, 0.5 * s);
      for (var t = 0; t < 8; t++) {
        g.rotate(U.TAU / 8);
        g.fillRect(-0.06 * s, -0.40 * s, 0.12 * s, 0.14 * s);
      }
      g.restore();
      C(g, s, 0.5, 0.5, 0.28, P.metalLt);
      C(g, s, 0.5, 0.5, 0.20, P.metalDk);
      C(g, s, 0.5, 0.5, 0.09, '#2b3138');
    },
    star_fragment: function (g, s) {
      g.save(); g.translate(0.5 * s, 0.5 * s);
      g.fillStyle = '#ffd86b'; g.beginPath();
      for (var k = 0; k < 10; k++) {
        var r = (k % 2 ? 0.16 : 0.40) * s;
        var a = -Math.PI / 2 + k * Math.PI / 5;
        g[k ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
      }
      g.closePath(); g.fill();
      g.restore();
      C(g, s, 0.5, 0.5, 0.11, '#fff6d0');
    },
    old_note: function (g, s) {
      poly(g, s, [[0.22, 0.16], [0.78, 0.20], [0.74, 0.84], [0.26, 0.80]], P.paper);
      for (var n = 0; n < 4; n++) line(g, s, 0.32, 0.32 + n * 0.13, 0.68, 0.31 + n * 0.13, 0.035, P.paperDk);
      poly(g, s, [[0.74, 0.84], [0.62, 0.80], [0.70, 0.70]], P.paperDk);
    },
    raft_plan: function (g, s) {
      poly(g, s, [[0.14, 0.22], [0.86, 0.18], [0.84, 0.82], [0.16, 0.78]], '#cfe0ea');
      R(g, s, 0.24, 0.36, 0.52, 0.05, '#456b82');
      R(g, s, 0.24, 0.48, 0.52, 0.05, '#456b82');
      R(g, s, 0.24, 0.60, 0.52, 0.05, '#456b82');
      line(g, s, 0.34, 0.30, 0.34, 0.70, 0.035, '#7fa0b5');
      line(g, s, 0.66, 0.30, 0.66, 0.70, 0.035, '#7fa0b5');
    },
    bone: function (g, s) {
      line(g, s, 0.28, 0.72, 0.72, 0.28, 0.12, '#e6e1d2');
      C(g, s, 0.24, 0.70, 0.10, '#e6e1d2'); C(g, s, 0.32, 0.78, 0.10, '#e6e1d2');
      C(g, s, 0.76, 0.30, 0.10, '#e6e1d2'); C(g, s, 0.68, 0.22, 0.10, '#e6e1d2');
    }
  };

  /* ------------------------------------------------------- item DB */
  // cat: resource | food | drink | tool | quest | medicine
  // Tools carry `dur` (max durability), `power` (gather/attack strength)
  // and `kind` (which interactions they unlock).
  var DEFS = [
    // --- basic resources
    { id: 'wood', name: 'Wood', cat: 'resource', stack: 60, icon: ICON.wood, desc: 'Sturdy branches and split trunk. The backbone of almost everything you will build.' },
    { id: 'stone', name: 'Stone', cat: 'resource', stack: 60, icon: ICON.stone, desc: 'Rough grey stone, heavy in the hand. Good for tools, hearths and walls.' },
    { id: 'fiber', name: 'Fiber', cat: 'resource', stack: 80, icon: ICON.fiber, desc: 'Stringy plant fibre. Twist enough together and it becomes rope.' },
    { id: 'leaf', name: 'Palm Leaf', cat: 'resource', stack: 40, icon: ICON.leaf, desc: 'Broad waxy fronds. Sheds rain surprisingly well.' },
    { id: 'resin', name: 'Resin', cat: 'resource', stack: 30, icon: ICON.resin, desc: 'Sticky amber sap. Burns long and hot — the heart of any torch.' },
    { id: 'charcoal', name: 'Charcoal', cat: 'resource', stack: 30, icon: ICON.charcoal, desc: 'Black porous carbon pulled from a dead fire. Filters foul water.' },
    { id: 'flint', name: 'Flint', cat: 'resource', stack: 30, icon: ICON.flint, desc: 'Fractures to a wicked edge. Struck against steel it throws sparks.' },
    { id: 'rope', name: 'Rope', cat: 'resource', stack: 20, icon: ICON.rope, desc: 'Hand-laid cordage. Holds a raft together when nothing else will.' },
    { id: 'cloth', name: 'Cloth', cat: 'resource', stack: 30, icon: ICON.cloth, desc: 'Salt-stiffened canvas torn from wreckage. Sails, bandages, shelter.' },
    { id: 'metal_scrap', name: 'Metal Scrap', cat: 'resource', stack: 30, icon: ICON.metal_scrap, desc: 'Twisted plate from a hull that did not survive. Rare and precious.' },
    { id: 'glass', name: 'Glass Shard', cat: 'resource', stack: 20, icon: ICON.glass, desc: 'A curved fragment of a bottle. Focuses sunlight into a point of heat.' },
    { id: 'herb', name: 'Herb', cat: 'resource', stack: 30, icon: ICON.herb, desc: 'Bitter green leaves that settle a sick stomach.' },
    { id: 'shell', name: 'Shell', cat: 'resource', stack: 30, icon: ICON.shell, desc: 'A pale spiral shell. Holds a mouthful of water, or a memory of the sea.' },
    { id: 'feather', name: 'Feather', cat: 'resource', stack: 30, icon: ICON.feather, desc: 'Light and stiff. Fletches a spear, or simply reminds you of flight.' },
    { id: 'hide', name: 'Hide', cat: 'resource', stack: 20, icon: ICON.hide, desc: 'Coarse boar hide, scraped clean. Tougher than cloth.' },
    { id: 'bone', name: 'Bone', cat: 'resource', stack: 20, icon: ICON.bone, desc: 'Sun-bleached and light. Something ate well here, once.' },

    // --- food
    { id: 'berry', name: 'Berries', cat: 'food', stack: 30, icon: ICON.berry, hunger: 10, thirst: 3, desc: 'Tart red berries. Not a meal, but they take the edge off.' },
    { id: 'coconut', name: 'Coconut', cat: 'food', stack: 20, icon: ICON.coconut, hunger: 15, thirst: 14, desc: 'Cracked open, it offers both flesh and sweet water.' },
    { id: 'mushroom', name: 'Mushroom', cat: 'food', stack: 20, icon: ICON.mushroom, hunger: 12, raw: true, sick: 0.35, desc: 'Pale-capped and faintly sweet. You are not certain which kind this is.' },
    { id: 'seaweed', name: 'Seaweed', cat: 'food', stack: 20, icon: ICON.seaweed, hunger: 8, thirst: 4, desc: 'Salty green ribbons. Edible. Barely.' },
    { id: 'palm_heart', name: 'Palm Heart', cat: 'food', stack: 15, icon: ICON.palm_heart, hunger: 20, thirst: 6, desc: 'The tender core of a young palm. Crisp and filling.' },
    { id: 'raw_fish', name: 'Raw Fish', cat: 'food', stack: 20, icon: ICON.raw_fish, hunger: 16, raw: true, sick: 0.30, desc: 'Silver-scaled and slick. Far better over a fire.' },
    { id: 'cooked_fish', name: 'Cooked Fish', cat: 'food', stack: 20, icon: ICON.cooked_fish, hunger: 35, health: 4, desc: 'Charred skin, flaking white flesh. A genuinely good meal.' },
    { id: 'raw_meat', name: 'Raw Meat', cat: 'food', stack: 20, icon: ICON.raw_meat, hunger: 18, raw: true, sick: 0.45, desc: 'Dark and bloody. Eating this uncooked is a gamble.' },
    { id: 'cooked_meat', name: 'Cooked Meat', cat: 'food', stack: 20, icon: ICON.cooked_meat, hunger: 45, health: 6, desc: 'Seared through and smelling of woodsmoke. The best thing on this island.' },

    // --- drink
    { id: 'water_dirty', name: 'Murky Water', cat: 'drink', stack: 10, icon: ICON.water_dirty, thirst: 18, raw: true, sick: 0.40, desc: 'Cloudy river water. Drinkable, if you are desperate and unlucky.' },
    { id: 'water_clean', name: 'Clean Water', cat: 'drink', stack: 10, icon: ICON.water_clean, thirst: 35, health: 2, desc: 'Filtered and clear. Worth every stone you stacked to get it.' },

    // --- tools
    { id: 'stone_knife', name: 'Stone Knife', cat: 'tool', stack: 1, icon: ICON.stone_knife, dur: 90, power: 1, kind: 'knife', desc: 'A flake of stone bound to a haft. Cuts fibre, skins game, opens coconuts.' },
    { id: 'stone_axe', name: 'Stone Axe', cat: 'tool', stack: 1, icon: ICON.stone_axe, dur: 140, power: 2, kind: 'axe', desc: 'Heavy and crude, but it fells trees instead of merely annoying them.' },
    { id: 'stone_pickaxe', name: 'Stone Pickaxe', cat: 'tool', stack: 1, icon: ICON.stone_pickaxe, dur: 140, power: 2, kind: 'pick', desc: 'Bites into rock and ore. Some passages will not open without one.' },
    { id: 'shovel', name: 'Shovel', cat: 'tool', stack: 1, icon: ICON.shovel, dur: 100, power: 1, kind: 'shovel', desc: 'Scrap-metal blade on a shaft. The island buries more than it shows.' },
    { id: 'fishing_rod', name: 'Fishing Rod', cat: 'tool', stack: 1, icon: ICON.fishing_rod, dur: 120, power: 1, kind: 'rod', desc: 'Line, hook and patience. Fish where the water runs deep.' },
    { id: 'torch', name: 'Torch', cat: 'tool', stack: 1, icon: ICON.torch, dur: 100, power: 1, kind: 'torch', light: true, desc: 'Resin-soaked cloth on a branch. Burns down as you carry it, but the dark is worse.' },
    { id: 'spear', name: 'Spear', cat: 'tool', stack: 1, icon: ICON.spear, dur: 110, power: 3, kind: 'spear', weapon: true, desc: 'Reach is everything when something on this island decides you look edible.' },
    { id: 'waterskin', name: 'Waterskin', cat: 'tool', stack: 1, icon: ICON.waterskin, dur: 0, kind: 'container', desc: 'Holds water for the walk between the lake and wherever you are going.' },

    // --- medicine
    { id: 'bandage', name: 'Bandage', cat: 'medicine', stack: 10, icon: ICON.bandage, health: 25, desc: 'Clean strips of cloth. Stops bleeding and steadies you.' },
    { id: 'salve', name: 'Herbal Salve', cat: 'medicine', stack: 10, icon: ICON.salve, health: 15, cure: true, desc: 'Crushed herbs in fat. Draws the sickness out of a bad meal.' },

    // --- rare / quest
    { id: 'ancient_crystal', name: 'Ancient Crystal', cat: 'quest', stack: 4, icon: ICON.ancient_crystal, desc: 'Cold as deep water and faintly humming. It is warmest when you face the mountain.' },
    { id: 'compass', name: 'Brass Compass', cat: 'quest', stack: 1, icon: ICON.compass, desc: "A dead man's compass. The needle does not point north here. It never did." },
    { id: 'signal_component', name: 'Signal Component', cat: 'quest', stack: 8, icon: ICON.signal_component, desc: 'A sealed transmitter board, miraculously dry. The radio needs two of these.' },
    { id: 'mechanical_part', name: 'Mechanical Part', cat: 'quest', stack: 8, icon: ICON.mechanical_part, desc: 'Gearing and a governor spring. Salvaged from something that used to move.' },
    { id: 'star_fragment', name: 'Star Fragment', cat: 'quest', stack: 4, icon: ICON.star_fragment, desc: 'Still warm. The metal inside is not one you can name.' },
    { id: 'raft_plan', name: "Shipwright's Plan", cat: 'quest', stack: 1, icon: ICON.raft_plan, desc: 'Water-stained deck plans. Someone had already worked out how to leave.' },
    { id: 'old_note', name: 'Torn Page', cat: 'quest', stack: 20, icon: ICON.old_note, desc: 'A page from a journal that is not yours.' }
  ];

  var BY_ID = Object.create(null);
  DEFS.forEach(function (d) {
    d.stack = d.stack || 1;
    BY_ID[d.id] = d;
  });

  ISL.items = {
    all: DEFS,
    defs: BY_ID,
    get: function (id) { return BY_ID[id] || null; },
    name: function (id) { var d = BY_ID[id]; return d ? d.name : U.titleCase(id); },
    stackSize: function (id) { var d = BY_ID[id]; return d ? d.stack : 1; },
    isTool: function (id) { var d = BY_ID[id]; return !!(d && d.cat === 'tool'); },
    isEdible: function (id) { var d = BY_ID[id]; return !!(d && (d.cat === 'food' || d.cat === 'drink' || d.cat === 'medicine')); },
    /** Paint an item's icon into ctx at (x,y) with box size s. */
    draw: function (g, id, x, y, s) {
      var d = BY_ID[id];
      g.save();
      g.translate(x, y);
      if (d && d.icon) {
        d.icon(g, s);
      } else {
        // Unknown item — still render something legible rather than nothing.
        R(g, s, 0.2, 0.2, 0.6, 0.6, '#7a7f88');
        R(g, s, 0.3, 0.3, 0.4, 0.4, '#a5abb4');
      }
      g.restore();
    }
  };

})(window);
