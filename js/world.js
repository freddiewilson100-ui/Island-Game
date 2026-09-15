/* =============================================================
   30-DAY ISLAND — world.js
   Island generation, tile definitions, resource nodes, named
   locations and the two cave interiors.

   The island SHAPE is deterministic (fixed layout seed) so the map
   is learnable across runs; what lives on it — resources, animals,
   buried caches, weather — is driven by the per-run seed. Every
   item required to reach an ending is placed explicitly, never
   randomly, so a run can never be made unwinnable.
   ============================================================= */
(function (root) {
  'use strict';
  var ISL = root.ISL;
  var U = ISL.util;

  var TILE = 32;
  var WW = 150, WH = 150;             // overworld size in tiles
  var LAYOUT_SEED = 0x1A57E7;         // fixed: the island is always this island

  /* ---------------------------------------------------------- tiles */
  var T = {
    DEEP: 0, OCEAN: 1, SHALLOW: 2, SAND: 3, GRASS: 4, JUNGLE: 5,
    DEEPJUNGLE: 6, MARSH: 7, GRAVEL: 8, ROCK: 9, CLIFF: 10, MOUNT: 11,
    LAKE: 12, RIVER: 13, RUIN: 14, CAVEFLOOR: 15, CAVEWALL: 16, SANDPATH: 17
  };

  // solid: blocks movement. wet: counts as water for fishing/drinking.
  // speed: movement multiplier. cost: extra stamina drain per second.
  var TILEDEF = {};
  TILEDEF[T.DEEP] = { name: 'deep water', biome: 'ocean', solid: true, wet: true, speed: 0, base: [18, 52, 86] };
  TILEDEF[T.OCEAN] = { name: 'water', biome: 'ocean', solid: true, wet: true, speed: 0, base: [30, 88, 132] };
  TILEDEF[T.SHALLOW] = { name: 'shallows', biome: 'beach', solid: false, wet: true, speed: 0.62, base: [88, 176, 198] };
  TILEDEF[T.SAND] = { name: 'sand', biome: 'beach', solid: false, wet: false, speed: 0.94, base: [226, 205, 154] };
  TILEDEF[T.SANDPATH] = { name: 'packed sand', biome: 'beach', solid: false, wet: false, speed: 1.06, base: [212, 190, 142] };
  TILEDEF[T.GRASS] = { name: 'grass', biome: 'forest', solid: false, wet: false, speed: 1.0, base: [104, 154, 74] };
  TILEDEF[T.JUNGLE] = { name: 'jungle', biome: 'forest', solid: false, wet: false, speed: 0.88, base: [66, 118, 62] };
  TILEDEF[T.DEEPJUNGLE] = { name: 'deep jungle', biome: 'deepjungle', solid: false, wet: false, speed: 0.74, base: [38, 74, 48] };
  TILEDEF[T.MARSH] = { name: 'marsh', biome: 'lake', solid: false, wet: true, speed: 0.66, cost: 1.0, base: [86, 112, 74] };
  TILEDEF[T.GRAVEL] = { name: 'gravel', biome: 'rocky', solid: false, wet: false, speed: 0.92, base: [150, 142, 126] };
  TILEDEF[T.ROCK] = { name: 'rock', biome: 'rocky', solid: false, wet: false, speed: 0.86, base: [126, 124, 122] };
  TILEDEF[T.CLIFF] = { name: 'cliff', biome: 'rocky', solid: true, wet: false, speed: 0, base: [78, 76, 78] };
  TILEDEF[T.MOUNT] = { name: 'mountain', biome: 'mountain', solid: false, wet: false, speed: 0.62, cost: 2.4, base: [142, 136, 138] };
  TILEDEF[T.LAKE] = { name: 'lake', biome: 'lake', solid: true, wet: true, speed: 0, base: [46, 116, 140] };
  TILEDEF[T.RIVER] = { name: 'river', biome: 'lake', solid: false, wet: true, speed: 0.70, base: [72, 150, 170] };
  TILEDEF[T.RUIN] = { name: 'old stone', biome: 'ruins', solid: false, wet: false, speed: 1.0, base: [136, 130, 118] };
  TILEDEF[T.CAVEFLOOR] = { name: 'cave floor', biome: 'cave', solid: false, wet: false, speed: 0.92, base: [58, 54, 58] };
  TILEDEF[T.CAVEWALL] = { name: 'cave wall', biome: 'cave', solid: true, wet: false, speed: 0, base: [30, 28, 32] };

  /* ----------------------------------------------------- node types */
  // tool: required tool kind for the full yield (null = bare hands fine).
  // soft: what you get with bare hands when a tool IS required.
  // hits: interactions to exhaust. respawn: in-game days (0 = never).
  var NODES = {
    palm: {
      label: 'Palm Tree', hits: 3, respawn: 4, r: 15, blocks: true,
      tool: 'axe', verb: 'Chop', softVerb: 'Shake',
      yield: [['wood', 2, 4], ['leaf', 1, 2]],
      soft: [['leaf', 1, 2], ['coconut', 0, 1]]
    },
    tree: {
      label: 'Tree', hits: 4, respawn: 5, r: 16, blocks: true,
      tool: 'axe', verb: 'Chop', softVerb: 'Strip',
      yield: [['wood', 3, 5], ['fiber', 0, 1]],
      soft: [['fiber', 1, 2]]
    },
    jungle_tree: {
      label: 'Jungle Tree', hits: 5, respawn: 5, r: 18, blocks: true,
      tool: 'axe', verb: 'Chop', softVerb: 'Strip',
      yield: [['wood', 4, 6], ['fiber', 1, 2], ['resin', 0, 1]],
      soft: [['fiber', 1, 2], ['leaf', 0, 1]]
    },
    resin_tree: {
      label: 'Resin Tree', hits: 3, respawn: 4, r: 17, blocks: true,
      tool: 'knife', verb: 'Tap', softVerb: 'Scrape',
      yield: [['resin', 1, 2], ['wood', 0, 1]],
      soft: [['resin', 0, 1]]
    },
    driftwood: {
      label: 'Driftwood', hits: 2, respawn: 3, r: 13,
      yield: [['wood', 2, 3]]
    },
    berry_bush: {
      label: 'Berry Bush', hits: 2, respawn: 3, r: 13,
      yield: [['berry', 2, 4], ['fiber', 0, 1]]
    },
    fiber_plant: {
      label: 'Fiber Plant', hits: 2, respawn: 2, r: 12,
      yield: [['fiber', 2, 4]]
    },
    herb_plant: {
      label: 'Herbs', hits: 1, respawn: 4, r: 12,
      yield: [['herb', 1, 2]]
    },
    mushroom_patch: {
      label: 'Mushrooms', hits: 1, respawn: 3, r: 11,
      yield: [['mushroom', 1, 3]]
    },
    reeds: {
      label: 'Reeds', hits: 2, respawn: 3, r: 13,
      yield: [['fiber', 1, 3], ['palm_heart', 0, 1]]
    },
    rock: {
      label: 'Rock', hits: 4, respawn: 6, r: 15, blocks: true,
      tool: 'pick', verb: 'Mine', softVerb: 'Pry',
      yield: [['stone', 3, 5], ['flint', 0, 1]],
      soft: [['stone', 1, 1]]
    },
    flint_node: {
      label: 'Flint Seam', hits: 2, respawn: 6, r: 13,
      yield: [['flint', 1, 3], ['stone', 1, 2]]
    },
    ore_vein: {
      label: 'Ore Vein', hits: 5, respawn: 0, r: 16, blocks: true,
      tool: 'pick', verb: 'Mine',
      yield: [['metal_scrap', 1, 2], ['stone', 1, 2]]
    },
    crystal_node: {
      label: 'Crystal Formation', hits: 4, respawn: 0, r: 16, blocks: true,
      tool: 'pick', verb: 'Mine',
      yield: [['ancient_crystal', 1, 1], ['glass', 1, 2]]
    },
    wreck_debris: {
      label: 'Wreckage', hits: 3, respawn: 0, r: 17,
      yield: [['cloth', 1, 2], ['metal_scrap', 0, 1], ['wood', 1, 2], ['rope', 0, 1]]
    },
    shell_bed: {
      label: 'Shell Bed', hits: 2, respawn: 3, r: 12,
      yield: [['shell', 1, 2], ['glass', 0, 1]]
    },
    coconut_pile: {
      label: 'Fallen Coconuts', hits: 2, respawn: 3, r: 13,
      yield: [['coconut', 1, 2]]
    },
    dig_spot: {
      label: 'Disturbed Earth', hits: 1, respawn: 0, r: 14, hidden: true,
      tool: 'shovel', verb: 'Dig',
      yield: [['metal_scrap', 1, 2]]
    },
    rubble: {
      label: 'Rubble', hits: 3, respawn: 0, r: 15,
      tool: 'pick', verb: 'Clear',
      yield: [['stone', 2, 3], ['metal_scrap', 0, 1]]
    }
  };

  /* --------------------------------------------------- named places */
  // Anchors are normalised island coordinates; each location snaps to
  // the nearest tile of the biome it wants, so a location can never end
  // up in the sea no matter how the coastline noise falls.
  var LOCATIONS = [
    { id: 'shipwreck', name: 'Shipwreck Beach', glyph: '⚓', ax: 0.50, ay: 0.865, want: 'beach', r: 13,
      blurb: 'Sand, salt, and what is left of the boat that brought you here.' },
    { id: 'palm_cove', name: 'Palm Cove', glyph: '🌊', ax: 0.805, ay: 0.700, want: 'beach', r: 13,
      blurb: 'A sheltered curve of beach. Coconuts rot quietly under the palms.' },
    { id: 'forest', name: 'Whispering Forest', glyph: '🌲', ax: 0.545, ay: 0.655, want: 'forest', r: 17,
      blurb: 'Light comes through in coins. Something moves where you are not looking.' },
    { id: 'deep_jungle', name: 'The Heartwood', glyph: '🌴', ax: 0.395, ay: 0.475, want: 'deepjungle', r: 15,
      blurb: 'The canopy closes overhead and the temperature drops. Sound arrives late here.' },
    { id: 'ruined_camp', name: 'Ruined Camp', glyph: '🏚', ax: 0.285, ay: 0.700, want: 'forest', r: 12,
      blurb: 'Someone lived here for a long time. Then, abruptly, they did not.' },
    { id: 'stone_flats', name: 'Stone Flats', glyph: '⛏', ax: 0.775, ay: 0.455, want: 'rocky', r: 16,
      blurb: 'Wind-scoured shelves of grey rock, veined with flint.' },
    { id: 'lake', name: 'Mirror Lake', glyph: '💧', ax: 0.300, ay: 0.545, want: 'lakeshore', r: 15,
      blurb: 'Fresh water, black and perfectly still. It does not ripple when it should.' },
    { id: 'mountain', name: 'Mount Vela', glyph: '⛰', ax: 0.500, ay: 0.235, want: 'mountain', r: 18,
      blurb: 'The island is visible entire from up here. So is how small it is.' },
    { id: 'rock_hollow', name: 'Rock Hollow', glyph: '🕳', ax: 0.715, ay: 0.345, want: 'rocky', r: 10,
      blurb: 'A low crack in the rock, breathing cold air.' },
    { id: 'deep_hollow', name: 'The Deep Hollow', glyph: '🕯', ax: 0.470, ay: 0.180, want: 'mountain', r: 10,
      blurb: 'Not a cave. Something older wearing a cave as a coat.' },
    { id: 'watchers', name: 'The Watchers', glyph: '🗿', ax: 0.245, ay: 0.310, want: 'ruins', r: 13,
      blurb: 'Seven standing stones, all facing out to sea. Six of them, anyway.' },
    { id: 'hidden_beach', name: 'Hidden Beach', glyph: '🐚', ax: 0.700, ay: 0.115, want: 'beach', r: 12,
      blurb: 'A crescent of white sand no one should have been able to reach.' }
  ];

  /* ==================================================================
     Terrain generation

     The shape is built from a radial shore ramp MULTIPLIED by noise
     rather than noise MINUS a falloff. That keeps the interior above
     the land threshold everywhere, so the island is always a single
     connected body instead of an archipelago.
     ================================================================== */
  function idx(x, y) { return y * WW + x; }
  function inB(x, y) { return x >= 0 && y >= 0 && x < WW && y < WH; }

  function generateOverworld() {
    var tiles = new Uint8Array(WW * WH);
    var elev = new Float32Array(WW * WH);
    var n1 = ISL.makeNoise(LAYOUT_SEED);
    var n2 = ISL.makeNoise(LAYOUT_SEED ^ 0x9E3779B9);
    var n3 = ISL.makeNoise(LAYOUT_SEED ^ 0x5BF03635);
    var n4 = ISL.makeNoise(LAYOUT_SEED ^ 0x27D4EB2F);

    var cx = 0.50, cy = 0.52;
    var mtn = { x: 0.500, y: 0.235, r: 0.215 };
    var rocky = { x: 0.775, y: 0.455, r: 0.215 };

    var mMask = new Float32Array(WW * WH);
    var rMask = new Float32Array(WW * WH);

    var x, y, i;
    for (y = 0; y < WH; y++) {
      for (x = 0; x < WW; x++) {
        i = idx(x, y);
        var nx = x / WW, ny = y / WH;

        // Gentle domain warp: enough for bays and headlands, not enough
        // to tear the island apart.
        var wx = nx + (n2.fbm(nx * 2.2, ny * 2.2, 3) - 0.5) * 0.105;
        var wy = ny + (n2.fbm(nx * 2.2 + 5.7, ny * 2.2 + 5.7, 3) - 0.5) * 0.105;
        var dx = (wx - cx) / 0.475, dy = (wy - cy) / 0.470;
        var d = Math.sqrt(dx * dx + dy * dy);

        // 1 well inside, 0 out at sea, smooth between.
        var shore = U.smoother(U.clamp01((1.02 - d) / 0.46));
        var n = n1.fbm(nx * 3.4, ny * 3.4, 5, 2, 0.5);
        var e = shore * (0.720 + (n - 0.5) * 0.40);

        var md = U.dist(nx, ny, mtn.x, mtn.y) / mtn.r;
        var mm = md < 1 ? U.smoother(1 - md) : 0;
        mm *= U.clamp01(shore * 1.6);                 // no mountain out at sea
        mMask[i] = mm;
        e += mm * 0.30;

        var rd = U.dist(nx, ny, rocky.x, rocky.y) / rocky.r;
        var rm = rd < 1 ? U.smoother(1 - rd) : 0;
        rm *= U.clamp01(shore * 1.6);
        rMask[i] = rm;
        e += rm * 0.10;

        elev[i] = e;
      }
    }

    for (y = 0; y < WH; y++) {
      for (x = 0; x < WW; x++) {
        i = idx(x, y);
        var e2 = elev[i], nx2 = x / WW, ny2 = y / WH, t;
        if (e2 < 0.150) t = T.DEEP;
        else if (e2 < 0.300) t = T.OCEAN;
        else if (e2 < 0.375) t = T.SHALLOW;
        else if (e2 < 0.455) t = T.SAND;
        else {
          var mm2 = mMask[i], rm2 = rMask[i];
          if (mm2 > 0.42) {
            // Ridged noise cuts cliff bands into the massif; a
            // connectivity pass later guarantees a way up.
            var ridge = n4.ridge(nx2 * 11.0, ny2 * 11.0, 3);
            t = (mm2 > 0.50 && ridge > 0.935) ? T.CLIFF : T.MOUNT;
          } else if (rm2 > 0.30) {
            var rough = n3.fbm(nx2 * 6.0, ny2 * 6.0, 3);
            t = (rough + rm2 * 0.55 > 0.85) ? T.ROCK : T.GRAVEL;
          } else {
            var canopy = n3.fbm(nx2 * 4.6 + 11.3, ny2 * 4.6 + 11.3, 4);
            var inland = U.clamp01((e2 - 0.46) / 0.22);
            var dense = canopy * 0.88 + inland * 0.24;
            if (dense > 0.78) t = T.DEEPJUNGLE;
            else if (dense > 0.58) t = T.JUNGLE;
            else t = T.GRASS;
          }
        }
        tiles[i] = t;
      }
    }

    dissolveLoneCliffs(tiles);
    stampHeartwood(tiles, n3);
    var lake = carveLake(tiles, n2);
    carveRiver(tiles, elev, lake);
    stampRuins(tiles, n3);
    smoothCoast(tiles);

    return { tiles: tiles, elev: elev, mMask: mMask, rMask: rMask };
  }

  // A single cliff tile in open ground reads as a hole, not a crag. Keep
  // only cliff tiles that are part of a run, so the massif gets ridgelines.
  function dissolveLoneCliffs(tiles) {
    for (var pass = 0; pass < 2; pass++) {
      var copy = tiles.slice();
      for (var y = 1; y < WH - 1; y++) {
        for (var x = 1; x < WW - 1; x++) {
          var i = idx(x, y);
          if (copy[i] !== T.CLIFF) continue;
          var n = 0;
          for (var oy = -1; oy <= 1; oy++) {
            for (var ox = -1; ox <= 1; ox++) {
              if (!ox && !oy) continue;
              if (copy[idx(x + ox, y + oy)] === T.CLIFF) n++;
            }
          }
          if (n < 2) tiles[i] = T.MOUNT;
        }
      }
    }
  }

  // Guarantee a genuine deep-jungle heart where the design wants one,
  // rather than hoping the canopy noise cooperates there.
  function stampHeartwood(tiles, noise) {
    var cxT = Math.round(0.395 * WW), cyT = Math.round(0.475 * WH), r = 13;
    for (var y = cyT - r; y <= cyT + r; y++) {
      for (var x = cxT - r; x <= cxT + r; x++) {
        if (!inB(x, y)) continue;
        var i = idx(x, y), t = tiles[i];
        if (t !== T.GRASS && t !== T.JUNGLE && t !== T.DEEPJUNGLE) continue;
        var d = U.dist(x, y, cxT, cyT) + (noise.fbm(x * 0.19, y * 0.19, 3) - 0.5) * 7.0;
        if (d < r * 0.68) tiles[i] = T.DEEPJUNGLE;
        else if (d < r * 0.92 && t === T.GRASS) tiles[i] = T.JUNGLE;
      }
    }
  }

  function carveLake(tiles, noise) {
    // Sit the lake on real inland ground rather than a fixed coordinate.
    var lx = Math.round(0.300 * WW), ly = Math.round(0.545 * WH), lr = 10.5;
    for (var y = ly - 18; y <= ly + 18; y++) {
      for (var x = lx - 18; x <= lx + 18; x++) {
        if (!inB(x, y)) continue;
        var i = idx(x, y), t = tiles[i];
        if (t === T.DEEP || t === T.OCEAN || t === T.SHALLOW || t === T.SAND) continue;
        var wob = (noise.fbm(x * 0.13, y * 0.13, 3) - 0.5) * 5.6;
        var d = U.dist(x, y, lx, ly) + wob;
        if (d < lr) tiles[i] = T.LAKE;
        else if (d < lr + 2.6) tiles[i] = T.MARSH;
      }
    }
    return { x: lx, y: ly, r: lr };
  }

  function carveRiver(tiles, elev, lake) {
    // Flow from the lake's south rim to the sea. The channel is shallow,
    // so it never cuts the island in half — you wade it and drink from it.
    var x = lake.x + 2, y = lake.y + Math.round(lake.r) + 2;
    var rng = ISL.makeRNG(LAYOUT_SEED ^ 0xCAFE);
    var guard = 0, carved = 0;
    while (guard++ < 600) {
      var best = null, bestE = Infinity;
      for (var dy = -1; dy <= 1; dy++) {
        for (var dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          if (dy < 0 && rng() < 0.85) continue;   // bias downstream, allow meander
          var nx = x + dx, ny = y + dy;
          if (!inB(nx, ny)) continue;
          var e = elev[idx(nx, ny)] + rng.spread(0.030);
          if (e < bestE) { bestE = e; best = [nx, ny]; }
        }
      }
      if (!best) break;
      x = best[0]; y = best[1];
      var here = tiles[idx(x, y)];
      if (here === T.DEEP || here === T.OCEAN || here === T.SHALLOW) break;
      for (var oy = -1; oy <= 1; oy++) {
        for (var ox = -1; ox <= 1; ox++) {
          if (!inB(x + ox, y + oy)) continue;
          var j = idx(x + ox, y + oy), tj = tiles[j];
          if (tj === T.LAKE || tj === T.DEEP || tj === T.OCEAN || tj === T.SHALLOW) continue;
          if (Math.abs(ox) + Math.abs(oy) <= 1) { tiles[j] = T.RIVER; carved++; }
          else if (tj === T.GRASS || tj === T.JUNGLE || tj === T.DEEPJUNGLE) tiles[j] = T.MARSH;
        }
      }
    }
    return carved;
  }

  function stampRuins(tiles, noise) {
    var cxT = Math.round(0.245 * WW), cyT = Math.round(0.310 * WH), r = 10;
    for (var y = cyT - r; y <= cyT + r; y++) {
      for (var x = cxT - r; x <= cxT + r; x++) {
        if (!inB(x, y)) continue;
        var i = idx(x, y), t = tiles[i];
        if (t === T.DEEP || t === T.OCEAN || t === T.SHALLOW || t === T.LAKE || t === T.RIVER || t === T.SAND) continue;
        var d = U.dist(x, y, cxT, cyT) + (noise.fbm(x * 0.22, y * 0.22, 2) - 0.5) * 4.0;
        if (d < r * 0.74) tiles[i] = T.RUIN;
      }
    }
  }

  function smoothCoast(tiles) {
    // Land within 2 tiles of open water becomes beach, so the shoreline
    // is always a continuous walkable ring you can circumnavigate.
    var copy = tiles.slice();
    for (var y = 0; y < WH; y++) {
      for (var x = 0; x < WW; x++) {
        var i = idx(x, y), t = copy[i];
        if (t !== T.GRASS && t !== T.JUNGLE && t !== T.DEEPJUNGLE && t !== T.GRAVEL) continue;
        var near = false;
        for (var oy = -2; oy <= 2 && !near; oy++) {
          for (var ox = -2; ox <= 2; ox++) {
            var jx = U.clamp(x + ox, 0, WW - 1), jy = U.clamp(y + oy, 0, WH - 1);
            var tj = copy[idx(jx, jy)];
            if (tj === T.SHALLOW || tj === T.OCEAN || tj === T.DEEP) { near = true; break; }
          }
        }
        if (near) tiles[i] = T.SAND;
      }
    }
  }

  /* ------------------------------------------------- connectivity ---
     Nothing ruins a survival game faster than a landmark you cannot
     walk to. After generation we flood-fill from the start beach and
     bulldoze a narrow path to anything we could not reach.
     ------------------------------------------------------------------ */
  function floodReach(tiles, sx, sy) {
    var seen = new Uint8Array(WW * WH);
    var q = [sy * WW + sx];
    seen[q[0]] = 1;
    var head = 0;
    while (head < q.length) {
      var c = q[head++];
      var cxx = c % WW, cyy = (c / WW) | 0;
      for (var k = 0; k < 4; k++) {
        var nx = cxx + (k === 0 ? 1 : k === 1 ? -1 : 0);
        var ny = cyy + (k === 2 ? 1 : k === 3 ? -1 : 0);
        if (!inB(nx, ny)) continue;
        var j = idx(nx, ny);
        if (seen[j]) continue;
        var def = TILEDEF[tiles[j]];
        if (def.solid) continue;
        seen[j] = 1; q.push(j);
      }
    }
    return seen;
  }

  // Straight-ish corridor cut through solid tiles. Used sparingly — only
  // when a landmark ended up walled off.
  function carvePath(tiles, ax, ay, bx, by, replaceWith) {
    var steps = Math.ceil(U.dist(ax, ay, bx, by)) * 2;
    for (var s = 0; s <= steps; s++) {
      var t = s / steps;
      var px = Math.round(U.lerp(ax, bx, t)), py = Math.round(U.lerp(ay, by, t));
      for (var oy = -1; oy <= 1; oy++) {
        for (var ox = -1; ox <= 1; ox++) {
          if (!inB(px + ox, py + oy)) continue;
          var i = idx(px + ox, py + oy);
          var def = TILEDEF[tiles[i]];
          if (def.solid && tiles[i] !== T.LAKE) tiles[i] = replaceWith;
        }
      }
    }
  }

  /** Nearest tile to (tx,ty) satisfying `ok`. Spiral search, bounded. */
  function findNear(tiles, tx, ty, ok, maxR) {
    maxR = maxR || 60;
    if (inB(tx, ty) && ok(tiles[idx(tx, ty)], tx, ty)) return { x: tx, y: ty };
    for (var r = 1; r <= maxR; r++) {
      for (var a = -r; a <= r; a++) {
        var cands = [[tx + a, ty - r], [tx + a, ty + r], [tx - r, ty + a], [tx + r, ty + a]];
        for (var c = 0; c < 4; c++) {
          var px = cands[c][0], py = cands[c][1];
          if (!inB(px, py)) continue;
          if (ok(tiles[idx(px, py)], px, py)) return { x: px, y: py };
        }
      }
    }
    return null;
  }

  var BIOME_WANT = {
    beach: function (t) { return t === T.SAND || t === T.SANDPATH; },
    forest: function (t) { return t === T.GRASS || t === T.JUNGLE; },
    deepjungle: function (t) { return t === T.DEEPJUNGLE; },
    rocky: function (t) { return t === T.GRAVEL || t === T.ROCK; },
    mountain: function (t) { return t === T.MOUNT; },
    ruins: function (t) { return t === T.RUIN; },
    lakeshore: function (t) { return t === T.MARSH || t === T.RIVER; }
  };

  /* ==================================================================
     Cave interiors — rooms joined by corridors. Seeded from the layout
     seed so the caves are as learnable as the island above them.
     ================================================================== */
  function genCave(w, h, seed, roomCount) {
    var rng = ISL.makeRNG(seed);
    var tiles = new Uint8Array(w * h);
    tiles.fill(T.CAVEWALL);
    var rooms = [];
    var tries = 0;
    while (rooms.length < roomCount && tries++ < 600) {
      var rw = rng.int(6, 13), rh = rng.int(5, 10);
      var rx = rng.int(2, w - rw - 3), ry = rng.int(2, h - rh - 3);
      var ok = true;
      for (var q = 0; q < rooms.length; q++) {
        var o = rooms[q];
        if (rx < o.x + o.w + 2 && rx + rw + 2 > o.x && ry < o.y + o.h + 2 && ry + rh + 2 > o.y) { ok = false; break; }
      }
      if (!ok) continue;
      rooms.push({ x: rx, y: ry, w: rw, h: rh, cx: (rx + rw / 2) | 0, cy: (ry + rh / 2) | 0 });
    }
    // Carve rooms with slightly ragged edges so they read as caves.
    rooms.forEach(function (r) {
      for (var y = r.y; y < r.y + r.h; y++) {
        for (var x = r.x; x < r.x + r.w; x++) {
          var edge = (x === r.x || y === r.y || x === r.x + r.w - 1 || y === r.y + r.h - 1);
          if (edge && rng() < 0.32) continue;
          tiles[y * w + x] = T.CAVEFLOOR;
        }
      }
    });
    // Connect each room to the previous one, plus one extra loop.
    function corridor(a, b) {
      var x = a.cx, y = a.cy;
      while (x !== b.cx) { dig(x, y); x += U.sign(b.cx - x); }
      while (y !== b.cy) { dig(x, y); y += U.sign(b.cy - y); }
      dig(b.cx, b.cy);
    }
    function dig(x, y) {
      for (var oy = -1; oy <= 1; oy++) {
        for (var ox = -1; ox <= 1; ox++) {
          var nx = x + ox, ny = y + oy;
          if (nx < 1 || ny < 1 || nx >= w - 1 || ny >= h - 1) continue;
          if (Math.abs(ox) + Math.abs(oy) === 2 && rng() < 0.5) continue;
          tiles[ny * w + nx] = T.CAVEFLOOR;
        }
      }
    }
    for (var i = 1; i < rooms.length; i++) corridor(rooms[i - 1], rooms[i]);
    if (rooms.length > 3) corridor(rooms[0], rooms[rooms.length - 1]);
    return { tiles: tiles, rooms: rooms };
  }

  /* ==================================================================
     Node spawn table — what grows where, and how much of it.
     Counts are ranges; the per-run seed decides the exact number and
     placement, which is what makes each castaway's island different.
     ================================================================== */
  var SPAWN = [
    { type: 'palm', on: [T.SAND], n: [80, 105] },
    { type: 'coconut_pile', on: [T.SAND], n: [42, 58] },
    { type: 'shell_bed', on: [T.SAND], n: [38, 52], nearWater: true },
    { type: 'driftwood', on: [T.SAND], n: [46, 64], nearWater: true },
    { type: 'tree', on: [T.GRASS], n: [110, 145] },
    { type: 'jungle_tree', on: [T.JUNGLE, T.DEEPJUNGLE], n: [130, 170] },
    { type: 'resin_tree', on: [T.JUNGLE, T.DEEPJUNGLE], n: [26, 38] },
    { type: 'berry_bush', on: [T.GRASS, T.JUNGLE], n: [62, 84] },
    { type: 'fiber_plant', on: [T.GRASS, T.JUNGLE, T.SAND], n: [100, 135] },
    { type: 'herb_plant', on: [T.GRASS, T.MARSH], n: [34, 48] },
    { type: 'mushroom_patch', on: [T.JUNGLE, T.DEEPJUNGLE], n: [40, 56] },
    { type: 'reeds', on: [T.MARSH, T.RIVER], n: [30, 44] },
    { type: 'rock', on: [T.GRAVEL, T.ROCK, T.MOUNT], n: [95, 125] },
    // Loose boulders inland and on the beach. Without these the very
    // first campfire would need a trek to the rocky flats.
    { type: 'rock', on: [T.GRASS, T.SAND, T.JUNGLE], n: [46, 62] },
    { type: 'flint_node', on: [T.GRAVEL, T.ROCK], n: [36, 50] },
    { type: 'ore_vein', on: [T.ROCK, T.MOUNT], n: [10, 15] },
    { type: 'rubble', on: [T.RUIN], n: [12, 18] },
    { type: 'dig_spot', on: [T.SAND, T.GRASS, T.JUNGLE, T.RUIN], n: [18, 26] }
  ];

  /* ==================================================================
     World runtime
     ================================================================== */
  var nextNodeId = 1;

  function makeMap(id, w, h, tiles, opts) {
    opts = opts || {};
    return {
      id: id, w: w, h: h, tiles: tiles,
      interior: !!opts.interior,
      ambient: opts.ambient === undefined ? 1 : opts.ambient,
      name: opts.name || id,
      nodes: [], props: [], structures: [], animals: [], portals: [],
      explored: new Uint8Array(w * h),
      buckets: null
    };
  }

  ISL.createWorld = function (runSeed) {
    var rng = ISL.makeRNG(runSeed >>> 0);
    var gen = generateOverworld();
    var over = makeMap('overworld', WW, WH, gen.tiles, { name: 'The Island', ambient: 1 });
    over.elev = gen.elev;

    var rc = genCave(48, 36, LAYOUT_SEED ^ 0x7001, 7);
    var rockCave = makeMap('rock_cave', 48, 36, rc.tiles, { interior: true, ambient: 0.22, name: 'Rock Hollow' });
    rockCave.rooms = rc.rooms;

    var dc = genCave(66, 52, LAYOUT_SEED ^ 0x7002, 10);
    var deepCave = makeMap('deep_cave', 66, 52, dc.tiles, { interior: true, ambient: 0.05, name: 'The Deep Hollow' });
    deepCave.rooms = dc.rooms;

    var W = {
      seed: runSeed >>> 0,
      rng: rng,
      maps: { overworld: over, rock_cave: rockCave, deep_cave: deepCave },
      cur: 'overworld',
      locations: [],
      start: { x: 0, y: 0 },
      time: 0            // set by the survival clock; used for respawns
    };

    /* ------------------------------------------------ snap locations */
    LOCATIONS.forEach(function (L) {
      var tx = Math.round(L.ax * WW), ty = Math.round(L.ay * WH);
      var want = BIOME_WANT[L.want];
      var f = findNear(over.tiles, tx, ty, function (t) { return want(t); }, 80)
           || findNear(over.tiles, tx, ty, function (t) { return !TILEDEF[t].solid && !TILEDEF[t].wet; }, 80)
           || { x: tx, y: ty };
      W.locations.push({
        id: L.id, name: L.name, glyph: L.glyph, blurb: L.blurb, biome: L.want,
        tx: f.x, ty: f.y, x: (f.x + 0.5) * TILE, y: (f.y + 0.5) * TILE,
        r: L.r, rpx: L.r * TILE, found: false
      });
    });
    W.loc = function (id) {
      for (var i = 0; i < W.locations.length; i++) if (W.locations[i].id === id) return W.locations[i];
      return null;
    };

    /* ------------------------------------- start point + connectivity */
    var wreck = W.loc('shipwreck');
    var startTile = findNear(over.tiles, wreck.tx, wreck.ty + 2, function (t) {
      return t === T.SAND;
    }, 30) || { x: wreck.tx, y: wreck.ty };
    W.start = { x: (startTile.x + 0.5) * TILE, y: (startTile.y + 0.5) * TILE };

    // Walk-to guarantee: anything the story needs must be reachable on
    // foot from the beach where the player wakes up.
    (function ensureReachable() {
      for (var pass = 0; pass < 4; pass++) {
        var seen = floodReach(over.tiles, startTile.x, startTile.y);
        var blocked = W.locations.filter(function (L) { return !seen[idx(L.tx, L.ty)]; });
        if (!blocked.length) return;
        blocked.forEach(function (L) {
          // Cut in from the nearest reachable tile, replacing cliff with
          // walkable mountain so the route reads as a natural pass.
          var near = findNear(over.tiles, L.tx, L.ty, function (t, px, py) {
            return seen[idx(px, py)] && !TILEDEF[t].solid;
          }, 70);
          if (near) carvePath(over.tiles, near.x, near.y, L.tx, L.ty, T.MOUNT);
        });
      }
    })();

    /* ---------------------------------------------- resource spawning */
    // Index land tiles by type once, then sample — far cheaper than
    // rejection-sampling the whole map per resource type.
    var byTile = {};
    (function indexTiles() {
      for (var i = 0; i < over.tiles.length; i++) {
        var t = over.tiles[i];
        (byTile[t] || (byTile[t] = [])).push(i);
      }
    })();
    var occ = new Uint8Array(WW * WH);

    function waterAdjacent(tx, ty) {
      for (var oy = -2; oy <= 2; oy++) {
        for (var ox = -2; ox <= 2; ox++) {
          if (!inB(tx + ox, ty + oy)) continue;
          var t = over.tiles[idx(tx + ox, ty + oy)];
          if (t === T.SHALLOW || t === T.OCEAN) return true;
        }
      }
      return false;
    }

    function markOcc(tx, ty, r) {
      for (var oy = -r; oy <= r; oy++) {
        for (var ox = -r; ox <= r; ox++) {
          if (!inB(tx + ox, ty + oy)) continue;
          occ[idx(tx + ox, ty + oy)] = 1;
        }
      }
    }

    function spawnNode(map, type, tx, ty, extra) {
      var def = NODES[type];
      var n = {
        id: nextNodeId++, type: type, map: map.id,
        tx: tx, ty: ty,
        x: (tx + 0.5) * TILE + rng.spread(7),
        y: (ty + 0.5) * TILE + rng.spread(7),
        r: def.r, hits: def.hits, maxHits: def.hits,
        dead: false, respawnAt: 0,
        seed: (rng() * 1e9) | 0
      };
      if (extra) for (var k in extra) n[k] = extra[k];
      map.nodes.push(n);
      return n;
    }

    SPAWN.forEach(function (spec) {
      var pool = [];
      spec.on.forEach(function (tt) {
        var list = byTile[tt];
        if (list) pool = pool.concat(list);
      });
      if (!pool.length) return;
      var target = rng.int(spec.n[0], spec.n[1]);
      var placed = 0, attempts = 0, cap = target * 40;
      while (placed < target && attempts++ < cap) {
        var i = pool[(rng() * pool.length) | 0];
        var tx = i % WW, ty = (i / WW) | 0;
        if (occ[i]) continue;
        if (spec.nearWater && !waterAdjacent(tx, ty)) continue;
        spawnNode(over, spec.type, tx, ty);
        markOcc(tx, ty, 1);
        placed++;
      }
    });

    /* ------------------------------------------- guaranteed placements
       Everything below is deliberate, not random. These are the items an
       ending depends on, so they exist in a known, reachable place in
       every single run. */
    function scatterAround(loc, type, count, radius, extra) {
      var made = 0, tries = 0;
      while (made < count && tries++ < count * 60) {
        var a = rng() * U.TAU, d = rng() * radius;
        var tx = Math.round(loc.tx + Math.cos(a) * d);
        var ty = Math.round(loc.ty + Math.sin(a) * d);
        if (!inB(tx, ty)) continue;
        var def = TILEDEF[over.tiles[idx(tx, ty)]];
        if (def.solid) continue;
        spawnNode(over, type, tx, ty, extra);
        made++;
      }
      return made;
    }

    // Shipwreck: cloth, rope and the first metal — the tutorial's pantry.
    scatterAround(wreck, 'wreck_debris', 7, 7);
    scatterAround(wreck, 'driftwood', 10, 9);
    scatterAround(wreck, 'rock', 5, 10);
    scatterAround(wreck, 'fiber_plant', 6, 9);
    scatterAround(wreck, 'palm', 4, 8);
    // A dependable early berry supply so day one is survivable.
    scatterAround(W.loc('forest'), 'berry_bush', 8, 7);
    scatterAround(W.loc('forest'), 'fiber_plant', 8, 6);
    // Stone and flint near the flats regardless of noise.
    scatterAround(W.loc('stone_flats'), 'rock', 10, 8);
    scatterAround(W.loc('stone_flats'), 'flint_node', 6, 7);
    scatterAround(W.loc('ruined_camp'), 'fiber_plant', 5, 6);
    scatterAround(W.loc('lake'), 'reeds', 8, 6);
    scatterAround(W.loc('lake'), 'herb_plant', 5, 7);

    // Three buried mechanical parts — the radio ending's hard currency.
    var digHosts = ['shipwreck', 'ruined_camp', 'palm_cove'];
    digHosts.forEach(function (lid) {
      scatterAround(W.loc(lid), 'dig_spot', 1, 4, { loot: [['mechanical_part', 1, 1]], guaranteed: true });
    });
    // ...and a fourth, so a single unlucky dig can't sink the run.
    scatterAround(W.loc('forest'), 'dig_spot', 1, 5, { loot: [['mechanical_part', 1, 1]], guaranteed: true });

    /* ------------------------------------------------ cave contents */
    function caveRoomCenter(map, i) {
      var r = map.rooms[U.clamp(i, 0, map.rooms.length - 1)];
      return { tx: r.cx, ty: r.cy };
    }
    function caveNode(map, type, roomIdx, extra) {
      var c = caveRoomCenter(map, roomIdx);
      var spot = findNearIn(map, c.tx, c.ty, function (t) { return t === T.CAVEFLOOR; });
      return spawnNode(map, type, spot.x, spot.y, extra);
    }
    function findNearIn(map, tx, ty, ok) {
      if (ok(map.tiles[ty * map.w + tx])) return { x: tx, y: ty };
      for (var r = 1; r < 25; r++) {
        for (var a = -r; a <= r; a++) {
          var cands = [[tx + a, ty - r], [tx + a, ty + r], [tx - r, ty + a], [tx + r, ty + a]];
          for (var c = 0; c < 4; c++) {
            var px = cands[c][0], py = cands[c][1];
            if (px < 1 || py < 1 || px >= map.w - 1 || py >= map.h - 1) continue;
            if (ok(map.tiles[py * map.w + px])) return { x: px, y: py };
          }
        }
      }
      return { x: tx, y: ty };
    }
    W.findNearIn = findNearIn;

    // Rock Hollow — approachable, teaches that caves are worth entering.
    caveNode(rockCave, 'ore_vein', 1);
    caveNode(rockCave, 'ore_vein', 3);
    caveNode(rockCave, 'flint_node', 2);
    caveNode(rockCave, 'rock', 4);
    caveNode(rockCave, 'rock', 5);
    caveNode(rockCave, 'mushroom_patch', 6);
    caveNode(rockCave, 'dig_spot', 5, { loot: [['mechanical_part', 1, 1], ['metal_scrap', 1, 2]], guaranteed: true });
    // A second transmitter board, so repairing the radio never comes down
    // to whether one container happened to be found.
    caveNode(rockCave, 'dig_spot', 6, { loot: [['signal_component', 1, 1], ['metal_scrap', 1, 1]], guaranteed: true });

    // The Deep Hollow — the mystery ending lives down here.
    caveNode(deepCave, 'crystal_node', 7);
    caveNode(deepCave, 'crystal_node', 9);
    caveNode(deepCave, 'ore_vein', 2);
    caveNode(deepCave, 'ore_vein', 5);
    caveNode(deepCave, 'rock', 3);
    caveNode(deepCave, 'rock', 6);
    caveNode(deepCave, 'mushroom_patch', 4);

    /* ----------------------------------------------------- portals */
    function addPortal(map, tx, ty, to, toRoom, label, opts) {
      var p = {
        map: map.id, tx: tx, ty: ty,
        x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE,
        to: to, toRoom: toRoom, label: label, r: 26
      };
      if (opts) for (var k in opts) p[k] = opts[k];
      map.portals.push(p);
      return p;
    }

    var rh = W.loc('rock_hollow'), dh = W.loc('deep_hollow');
    addPortal(over, rh.tx, rh.ty, 'rock_cave', 0, 'Enter Rock Hollow');
    addPortal(over, dh.tx, dh.ty, 'deep_cave', 0, 'Enter the Deep Hollow', { dark: true });

    var rcExit = caveRoomCenter(rockCave, 0);
    addPortal(rockCave, rcExit.tx, rcExit.ty, 'overworld', null, 'Climb out', { toX: rh.x, toY: rh.y + TILE });
    var dcExit = caveRoomCenter(deepCave, 0);
    addPortal(deepCave, dcExit.tx, dcExit.ty, 'overworld', null, 'Climb out', { toX: dh.x, toY: dh.y + TILE });

    // A collapsed passage joins the two caves — a shortcut you earn with
    // a pickaxe, and a reason to come back to Rock Hollow later.
    var rcDeepEnd = caveRoomCenter(rockCave, rockCave.rooms.length - 1);
    var dcFar = caveRoomCenter(deepCave, deepCave.rooms.length - 1);
    addPortal(rockCave, rcDeepEnd.tx, rcDeepEnd.ty, 'deep_cave', deepCave.rooms.length - 1, 'Squeeze through the crack', { needsTool: 'pick' });
    addPortal(deepCave, dcFar.tx, dcFar.ty, 'rock_cave', rockCave.rooms.length - 1, 'Squeeze back through');

    /* ------------------------------------------------- spatial index */
    var BS = 128; // bucket size in px
    function bucketKey(x, y) { return ((x / BS) | 0) + ',' + ((y / BS) | 0); }
    function rebuild(map) {
      var b = Object.create(null);
      function add(list) {
        for (var i = 0; i < list.length; i++) {
          var o = list[i];
          var k = bucketKey(o.x, o.y);
          (b[k] || (b[k] = [])).push(o);
        }
      }
      add(map.nodes); add(map.props); add(map.structures);
      map.buckets = b;
    }
    W.rebuild = rebuild;
    W.reindex = function () { for (var k in W.maps) rebuild(W.maps[k]); };

    /* --------------------------------------------------------- API */
    W.map = function () { return W.maps[W.cur]; };
    W.mapById = function (id) { return W.maps[id]; };

    W.tileAt = function (map, tx, ty) {
      if (tx < 0 || ty < 0 || tx >= map.w || ty >= map.h) return map.interior ? T.CAVEWALL : T.DEEP;
      return map.tiles[ty * map.w + tx];
    };
    W.tileAtPx = function (map, x, y) {
      return W.tileAt(map, Math.floor(x / TILE), Math.floor(y / TILE));
    };
    W.defAtPx = function (map, x, y) { return TILEDEF[W.tileAtPx(map, x, y)]; };
    W.biomeAtPx = function (map, x, y) { return TILEDEF[W.tileAtPx(map, x, y)].biome; };
    W.solidAtPx = function (map, x, y) { return TILEDEF[W.tileAtPx(map, x, y)].solid; };

    /** Objects within `r` px of (x,y) on the given map. */
    W.query = function (map, x, y, r) {
      if (!map.buckets) rebuild(map);
      var out = [];
      var bx0 = ((x - r) / BS) | 0, bx1 = ((x + r) / BS) | 0;
      var by0 = ((y - r) / BS) | 0, by1 = ((y + r) / BS) | 0;
      var r2 = r * r;
      for (var by = by0; by <= by1; by++) {
        for (var bx = bx0; bx <= bx1; bx++) {
          var list = map.buckets[bx + ',' + by];
          if (!list) continue;
          for (var i = 0; i < list.length; i++) {
            var o = list[i];
            if (o.dead || o.removed) continue;
            if (U.dist2(o.x, o.y, x, y) <= r2 + (o.r || 0) * (o.r || 0)) out.push(o);
          }
        }
      }
      return out;
    };

    W.addNode = function (map, type, tx, ty, extra) {
      var n = spawnNode(map, type, tx, ty, extra);
      if (map.buckets) {
        var k = bucketKey(n.x, n.y);
        (map.buckets[k] || (map.buckets[k] = [])).push(n);
      }
      return n;
    };

    W.addProp = function (map, prop) {
      map.props.push(prop);
      if (map.buckets) {
        var k = bucketKey(prop.x, prop.y);
        (map.buckets[k] || (map.buckets[k] = [])).push(prop);
      }
      return prop;
    };

    W.addStructure = function (map, st) {
      map.structures.push(st);
      if (map.buckets) {
        var k = bucketKey(st.x, st.y);
        (map.buckets[k] || (map.buckets[k] = [])).push(st);
      }
      return st;
    };

    W.removeStructure = function (map, st) {
      var i = map.structures.indexOf(st);
      if (i >= 0) map.structures.splice(i, 1);
      st.removed = true;
      rebuild(map);
    };

    /** Advance respawn timers. `day` is the absolute fractional day. */
    W.tickRespawn = function (day) {
      for (var id in W.maps) {
        var m = W.maps[id], list = m.nodes;
        for (var i = 0; i < list.length; i++) {
          var n = list[i];
          if (n.dead && n.respawnAt > 0 && day >= n.respawnAt) {
            n.dead = false;
            n.hits = n.maxHits;
            n.respawnAt = 0;
          }
        }
      }
    };

    /** True if something blocking (tile, node or structure) sits at (x,y). */
    W.blockedAt = function (map, x, y, skip) {
      if (W.solidAtPx(map, x, y)) return true;
      var near = W.query(map, x, y, 26);
      for (var i = 0; i < near.length; i++) {
        var o = near[i];
        if (o === skip) continue;
        var blocks = (o.type && NODES[o.type] && NODES[o.type].blocks) || o.blocks;
        if (!blocks) continue;
        var rr = (o.solidR || 11);
        if (U.dist2(o.x, o.y, x, y) < rr * rr) return true;
      }
      return false;
    };

    W.markExplored = function (map, x, y, radiusTiles) {
      var tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
      var r = radiusTiles | 0;
      for (var oy = -r; oy <= r; oy++) {
        for (var ox = -r; ox <= r; ox++) {
          if (ox * ox + oy * oy > r * r) continue;
          var px = tx + ox, py = ty + oy;
          if (px < 0 || py < 0 || px >= map.w || py >= map.h) continue;
          map.explored[py * map.w + px] = 1;
        }
      }
    };

    W.reindex();
    return W;
  };

  ISL.worldConst = { TILE: TILE, WW: WW, WH: WH, T: T, TILEDEF: TILEDEF, NODES: NODES, LOCATIONS: LOCATIONS, LAYOUT_SEED: LAYOUT_SEED };
  ISL.worldGen = {
    generateOverworld: generateOverworld, idx: idx, inB: inB,
    floodReach: floodReach, carvePath: carvePath, findNear: findNear, BIOME_WANT: BIOME_WANT, genCave: genCave
  };

})(window);
