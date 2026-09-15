/* =============================================================
   30-DAY ISLAND — entities.js
   Inventory, the player, and the island's wildlife.
   ============================================================= */
(function (root) {
  'use strict';
  var ISL = root.ISL;
  var U = ISL.util;

  /* ==================================================================
     Inventory
     Slot-based with stacking. Tools never stack: each carries its own
     durability, so two axes are two slots.
     ================================================================== */
  ISL.createInventory = function (size) {
    var INV = {
      size: size || 24,
      slots: new Array(size || 24).fill(null)
    };

    function slotCount(s) { return s ? s.qty : 0; }

    INV.count = function (id) {
      var n = 0;
      for (var i = 0; i < INV.slots.length; i++) {
        var s = INV.slots[i];
        if (s && s.id === id) n += s.qty;
      }
      return n;
    };
    INV.has = function (id, qty) { return INV.count(id) >= (qty || 1); };

    INV.isFull = function () {
      for (var i = 0; i < INV.slots.length; i++) if (!INV.slots[i]) return false;
      return true;
    };
    INV.freeSlots = function () {
      var n = 0;
      for (var i = 0; i < INV.slots.length; i++) if (!INV.slots[i]) n++;
      return n;
    };

    /**
     * Add items. Returns how many could NOT be stored, so callers can
     * report "Inventory full." accurately instead of silently eating
     * the resource.
     */
    INV.add = function (id, qty) {
      qty = Math.max(0, Math.floor(qty === undefined ? 1 : qty));
      if (!qty) return 0;
      var def = ISL.items.get(id);
      var max = def ? def.stack : 1;
      var i;
      if (max > 1) {
        for (i = 0; i < INV.slots.length && qty > 0; i++) {
          var s = INV.slots[i];
          if (s && s.id === id && s.qty < max) {
            var room = max - s.qty;
            var take = Math.min(room, qty);
            s.qty += take; qty -= take;
          }
        }
      }
      while (qty > 0) {
        var empty = INV.slots.indexOf(null);
        if (empty < 0) break;
        var take2 = Math.min(max, qty);
        var slot = { id: id, qty: take2 };
        if (def && def.cat === 'tool' && def.dur) { slot.dur = def.dur; slot.maxDur = def.dur; }
        INV.slots[empty] = slot;
        qty -= take2;
      }
      return qty; // leftover
    };

    /** Remove up to qty. Returns how many were actually removed. */
    INV.remove = function (id, qty) {
      qty = Math.max(0, Math.floor(qty === undefined ? 1 : qty));
      var removed = 0;
      for (var i = INV.slots.length - 1; i >= 0 && removed < qty; i--) {
        var s = INV.slots[i];
        if (!s || s.id !== id) continue;
        var take = Math.min(s.qty, qty - removed);
        s.qty -= take; removed += take;
        if (s.qty <= 0) INV.slots[i] = null;
      }
      return removed;
    };

    INV.removeSlot = function (i, qty) {
      var s = INV.slots[i];
      if (!s) return 0;
      var take = Math.min(s.qty, qty === undefined ? s.qty : qty);
      s.qty -= take;
      if (s.qty <= 0) INV.slots[i] = null;
      return take;
    };

    INV.swap = function (a, b) {
      var t = INV.slots[a]; INV.slots[a] = INV.slots[b]; INV.slots[b] = t;
    };

    /** First slot index holding a tool of the given kind, or -1. */
    INV.findTool = function (kind) {
      var best = -1, bestDur = -1;
      for (var i = 0; i < INV.slots.length; i++) {
        var s = INV.slots[i];
        if (!s) continue;
        var d = ISL.items.get(s.id);
        if (!d || d.cat !== 'tool' || d.kind !== kind) continue;
        var dur = s.dur === undefined ? 1 : s.dur;
        if (dur > bestDur) { bestDur = dur; best = i; }
      }
      return best;
    };
    INV.hasTool = function (kind) { return INV.findTool(kind) >= 0; };

    /** Wear a tool down. Returns true if it broke. */
    INV.damageTool = function (slotIndex, amount) {
      var s = INV.slots[slotIndex];
      if (!s || s.dur === undefined) return false;
      s.dur = Math.max(0, s.dur - amount);
      if (s.dur <= 0) { INV.slots[slotIndex] = null; return true; }
      return false;
    };

    INV.serialize = function () {
      return INV.slots.map(function (s) {
        return s ? { id: s.id, qty: s.qty, dur: s.dur, maxDur: s.maxDur } : null;
      });
    };
    INV.restore = function (arr) {
      if (!arr) return;
      INV.slots = new Array(INV.size).fill(null);
      for (var i = 0; i < Math.min(arr.length, INV.size); i++) {
        var s = arr[i];
        if (!s || !s.id) continue;
        // Guard against corrupt saves producing negative or NaN counts.
        var q = Math.max(0, Math.floor(s.qty || 0));
        if (!q) continue;
        INV.slots[i] = { id: s.id, qty: q };
        if (s.dur !== undefined) { INV.slots[i].dur = s.dur; INV.slots[i].maxDur = s.maxDur || s.dur; }
      }
    };
    return INV;
  };

  /* ==================================================================
     Player
     ================================================================== */
  var BASE_SPEED = 122;

  ISL.createPlayer = function (x, y) {
    var P = {
      x: x, y: y, vx: 0, vy: 0,
      r: 9,
      facing: Math.PI / 2,
      dir: 2,                 // 0 up 1 right 2 down 3 left
      moving: false,
      sprinting: false,
      animT: 0, bob: 0,
      hp: 100, maxHp: 100,
      hunger: 78, maxHunger: 100,
      thirst: 72, maxThirst: 100,
      stamina: 100, maxStamina: 100,
      staminaLock: 0,
      effects: {},            // name -> seconds remaining
      equipped: -1,           // inventory slot index of the held tool
      attackT: 0, attackCd: 0,
      hurtT: 0, invuln: 0,
      swimT: 0,
      inv: ISL.createInventory(24),
      // stats surfaced on the ending screen
      stats: { gathered: 0, crafted: 0, animalsKilled: 0, distance: 0, nightsOutside: 0, deepest: 0 }
    };

    P.equippedSlot = function () {
      if (P.equipped < 0) return null;
      return P.inv.slots[P.equipped] || null;
    };
    P.equippedDef = function () {
      var s = P.equippedSlot();
      return s ? ISL.items.get(s.id) : null;
    };
    P.hasLight = function () {
      var d = P.equippedDef();
      return !!(d && d.light);
    };

    /** Add a timed effect (seconds of real time). */
    P.addEffect = function (name, secs) {
      P.effects[name] = Math.max(P.effects[name] || 0, secs);
    };
    P.hasEffect = function (name) { return (P.effects[name] || 0) > 0; };
    P.clearEffect = function (name) { delete P.effects[name]; };

    P.heal = function (n) { P.hp = U.clamp(P.hp + n, 0, P.maxHp); };
    P.damage = function (n, src) {
      if (P.invuln > 0 || P.dead) return 0;
      n = Math.max(0, n);
      P.hp = U.clamp(P.hp - n, 0, P.maxHp);
      P.hurtT = 0.45;
      P.invuln = 0.55;
      if (P.hp <= 0) P.dead = true;
      P.lastDamageSrc = src || 'unknown';
      return n;
    };
    P.feed = function (h, t) {
      P.hunger = U.clamp(P.hunger + (h || 0), 0, P.maxHunger);
      P.thirst = U.clamp(P.thirst + (t || 0), 0, P.maxThirst);
    };

    P.serialize = function () {
      return {
        x: P.x, y: P.y, facing: P.facing, dir: P.dir,
        hp: P.hp, hunger: P.hunger, thirst: P.thirst, stamina: P.stamina,
        effects: P.effects, equipped: P.equipped,
        inv: P.inv.serialize(), stats: P.stats
      };
    };
    P.restore = function (d) {
      if (!d) return;
      P.x = d.x; P.y = d.y;
      P.facing = d.facing || 0; P.dir = d.dir || 2;
      P.hp = U.clamp(d.hp, 0, P.maxHp);
      P.hunger = U.clamp(d.hunger, 0, P.maxHunger);
      P.thirst = U.clamp(d.thirst, 0, P.maxThirst);
      P.stamina = U.clamp(d.stamina, 0, P.maxStamina);
      P.effects = d.effects || {};
      P.equipped = d.equipped === undefined ? -1 : d.equipped;
      P.inv.restore(d.inv);
      if (d.stats) for (var k in d.stats) P.stats[k] = d.stats[k];
      P.dead = P.hp <= 0;
    };

    return P;
  };

  /**
   * Move the player with per-axis collision so sliding along a wall
   * feels right instead of sticking.
   */
  ISL.movePlayer = function (P, world, map, dx, dy) {
    function free(nx, ny) {
      // Sample the circle's leading edge rather than its centre.
      var pts = [[nx - P.r, ny - P.r * 0.5], [nx + P.r, ny - P.r * 0.5],
                 [nx - P.r, ny + P.r], [nx + P.r, ny + P.r], [nx, ny + P.r]];
      for (var i = 0; i < pts.length; i++) {
        if (world.solidAtPx(map, pts[i][0], pts[i][1])) return false;
      }
      return !world.blockedAt(map, nx, ny + P.r * 0.4);
    }
    if (dx !== 0 && free(P.x + dx, P.y)) P.x += dx;
    if (dy !== 0 && free(P.x, P.y + dy)) P.y += dy;
    // Never let the player leave the map bounds.
    P.x = U.clamp(P.x, 8, map.w * ISL.worldConst.TILE - 8);
    P.y = U.clamp(P.y, 8, map.h * ISL.worldConst.TILE - 8);
  };

  /* ==================================================================
     Wildlife
     Not everything needs to be fought. Crabs and birds scatter, boars
     retaliate, snakes and the night things hunt.
     ================================================================== */
  var ANIMALS = {
    crab: {
      label: 'Crab', hp: 12, speed: 38, r: 8, temper: 'skittish',
      fleeRange: 90, dmg: 3, xpDrop: [['raw_meat', 1, 1], ['shell', 0, 1]],
      biomes: ['beach'], night: false, cap: 14, color: '#c8603f'
    },
    bird: {
      label: 'Seabird', hp: 8, speed: 74, r: 7, temper: 'skittish',
      fleeRange: 130, dmg: 0, xpDrop: [['feather', 1, 2], ['raw_meat', 0, 1]],
      biomes: ['beach', 'forest'], night: false, cap: 16, color: '#e8e4dc'
    },
    boar: {
      label: 'Wild Boar', hp: 46, speed: 66, r: 12, temper: 'defensive',
      aggroRange: 150, dmg: 12, xpDrop: [['raw_meat', 2, 3], ['hide', 1, 1], ['bone', 0, 1]],
      biomes: ['forest', 'deepjungle'], night: true, cap: 10, color: '#6b5240'
    },
    snake: {
      label: 'Snake', hp: 18, speed: 58, r: 7, temper: 'hostile',
      aggroRange: 120, dmg: 8, poison: true, xpDrop: [['raw_meat', 1, 1]],
      biomes: ['forest', 'deepjungle', 'rocky'], night: true, cap: 10, color: '#4e7a3a'
    },
    shark: {
      label: 'Shark', hp: 60, speed: 84, r: 14, temper: 'hostile',
      aggroRange: 170, dmg: 22, aquatic: true, xpDrop: [['raw_meat', 2, 3]],
      biomes: ['ocean'], night: false, cap: 4, color: '#48606f'
    },
    drifter: {
      label: '???', hp: 34, speed: 52, r: 11, temper: 'stalker',
      aggroRange: 210, dmg: 10, xpDrop: [], nocturnal: true,
      biomes: ['forest', 'deepjungle', 'ruins', 'beach'], night: true, cap: 6, color: '#2a2438'
    },
    cave_crawler: {
      label: 'Crawler', hp: 26, speed: 62, r: 9, temper: 'hostile',
      aggroRange: 150, dmg: 9, xpDrop: [['raw_meat', 1, 1]],
      biomes: ['cave'], night: true, cap: 8, color: '#453b52'
    }
  };

  var nextAnimalId = 1;

  ISL.createWildlife = function (world, clock, bus) {
    var WL = { animals: [] };
    var rng = ISL.makeRNG((world.seed ^ 0xA11A) >>> 0);
    var TILE = ISL.worldConst.TILE;

    function spawn(mapId, type, x, y) {
      var def = ANIMALS[type];
      var a = {
        id: nextAnimalId++, type: type, def: def, map: mapId,
        x: x, y: y, vx: 0, vy: 0, r: def.r,
        hp: def.hp, maxHp: def.hp,
        state: 'wander', stateT: 0, target: null,
        animT: rng() * 10, facing: rng() * U.TAU,
        wanderA: rng() * U.TAU,
        alert: 0, attackCd: 0, hurtT: 0,
        blocks: false
      };
      var map = world.mapById(mapId);
      map.animals.push(a);
      WL.animals.push(a);
      return a;
    }
    WL.spawn = spawn;

    function countOf(type, mapId) {
      var n = 0;
      for (var i = 0; i < WL.animals.length; i++) {
        var a = WL.animals[i];
        if (!a.dead && a.type === type && a.map === mapId) n++;
      }
      return n;
    }
    WL.countOf = countOf;

    /**
     * Try to place `type` somewhere valid on the current map, off-screen
     * from the player so nothing pops into existence in plain view.
     */
    function trySpawnNear(type, px, py, mapId) {
      var def = ANIMALS[type];
      var map = world.mapById(mapId);
      for (var attempt = 0; attempt < 24; attempt++) {
        var a = rng() * U.TAU;
        var d = rng.range(420, 900);
        var x = px + Math.cos(a) * d, y = py + Math.sin(a) * d;
        if (x < TILE || y < TILE || x > map.w * TILE - TILE || y > map.h * TILE - TILE) continue;
        var tdef = world.defAtPx(map, x, y);
        if (def.aquatic) {
          if (tdef.name !== 'water' && tdef.name !== 'deep water') continue;
        } else {
          if (tdef.solid || tdef.wet) continue;
          if (def.biomes.indexOf(tdef.biome) < 0) continue;
        }
        return spawn(mapId, type, x, y);
      }
      return null;
    }

    /** Population control — keeps each species near its cap nearby. */
    WL.maintain = function (player, dt) {
      WL.spawnT = (WL.spawnT || 0) - dt;
      if (WL.spawnT > 0) return;
      WL.spawnT = 1.4;

      var mapId = world.cur;
      var isNight = clock.isNight();
      var interior = world.map().interior;

      for (var type in ANIMALS) {
        var def = ANIMALS[type];
        var caveOnly = def.biomes.indexOf('cave') >= 0;
        if (interior !== caveOnly) continue;
        if (def.nocturnal && !isNight) continue;
        // Daytime species thin out after dark; boars and snakes stay.
        var cap = def.cap;
        if (!def.night && isNight) cap = Math.ceil(cap * 0.3);
        if (def.nocturnal) cap = Math.round(cap * clock.difficulty.nightDanger);
        if (countOf(type, mapId) >= cap) continue;
        trySpawnNear(type, player.x, player.y, mapId);
      }
    };

    function dropLoot(a) {
      var out = [];
      var table = a.def.xpDrop || [];
      for (var i = 0; i < table.length; i++) {
        var row = table[i];
        var n = rng.int(row[1], row[2]);
        if (n > 0) out.push([row[0], n]);
      }
      return out;
    }
    WL.dropLoot = dropLoot;

    WL.hurt = function (a, dmg, fromX, fromY) {
      if (a.dead) return;
      a.hp -= dmg;
      a.hurtT = 0.35;
      var ang = Math.atan2(a.y - fromY, a.x - fromX);
      a.vx += Math.cos(ang) * 130;
      a.vy += Math.sin(ang) * 130;
      if (a.hp <= 0) {
        a.dead = true;
        bus.emit('animalKilled', { animal: a, loot: dropLoot(a) });
      } else {
        // Being hit makes even a placid animal reconsider.
        a.state = (a.def.temper === 'skittish') ? 'flee' : 'chase';
        a.stateT = 6;
        a.alert = 1;
      }
    };

    function canSee(a, player, map) {
      var d = U.dist(a.x, a.y, player.x, player.y);
      var range = a.def.aggroRange || a.def.fleeRange || 120;
      // Stalkers keep their distance from firelight.
      if (a.def.temper === 'stalker' && player.hasLight()) range *= 0.45;
      return d < range;
    }

    WL.update = function (dt, player, map) {
      var list = map.animals;
      for (var i = list.length - 1; i >= 0; i--) {
        var a = list[i];
        if (a.dead) {
          a.deadT = (a.deadT || 0) + dt;
          if (a.deadT > 1.2) {
            list.splice(i, 1);
            var gi = WL.animals.indexOf(a);
            if (gi >= 0) WL.animals.splice(gi, 1);
          }
          continue;
        }

        a.animT += dt;
        a.stateT -= dt;
        a.attackCd = Math.max(0, a.attackCd - dt);
        a.hurtT = Math.max(0, a.hurtT - dt);

        var d = U.dist(a.x, a.y, player.x, player.y);

        // Despawn things that wandered far away, keeping the sim cheap.
        if (d > 1600) {
          list.splice(i, 1);
          var gi2 = WL.animals.indexOf(a);
          if (gi2 >= 0) WL.animals.splice(gi2, 1);
          continue;
        }

        var def = a.def;
        var see = canSee(a, player, map);

        switch (def.temper) {
          case 'skittish':
            if (see && d < (def.fleeRange || 100)) { a.state = 'flee'; a.stateT = 1.6; }
            else if (a.stateT <= 0) { a.state = 'wander'; a.stateT = rng.range(1.5, 4); a.wanderA = rng() * U.TAU; }
            break;
          case 'defensive':
            if (a.state !== 'chase' && a.stateT <= 0) { a.state = 'wander'; a.stateT = rng.range(2, 5); a.wanderA = rng() * U.TAU; }
            if (a.state === 'chase' && a.stateT <= 0) a.state = 'wander';
            break;
          case 'hostile':
          case 'stalker':
            if (see) { a.state = 'chase'; a.stateT = 4; }
            else if (a.stateT <= 0) { a.state = 'wander'; a.stateT = rng.range(2, 5); a.wanderA = rng() * U.TAU; }
            break;
        }

        // Aquatic hunters only threaten someone actually in the water.
        if (def.aquatic) {
          var pDef = world.defAtPx(map, player.x, player.y);
          if (!pDef.wet) { a.state = 'wander'; }
        }

        var sp = def.speed;
        var ax = 0, ay = 0;
        if (a.state === 'flee') {
          var fa = Math.atan2(a.y - player.y, a.x - player.x);
          ax = Math.cos(fa); ay = Math.sin(fa);
          sp *= 1.25;
        } else if (a.state === 'chase') {
          var ca = Math.atan2(player.y - a.y, player.x - a.x);
          ax = Math.cos(ca); ay = Math.sin(ca);
          a.alert = U.damp(a.alert, 1, 6, dt);
        } else {
          a.wanderA += rng.spread(0.9) * dt;
          ax = Math.cos(a.wanderA); ay = Math.sin(a.wanderA);
          sp *= 0.45;
          a.alert = U.damp(a.alert, 0, 2, dt);
        }

        a.vx = U.damp(a.vx, ax * sp, 8, dt);
        a.vy = U.damp(a.vy, ay * sp, 8, dt);

        var nx = a.x + a.vx * dt, ny = a.y + a.vy * dt;
        if (!blockedForAnimal(map, a, nx, a.y)) a.x = nx; else { a.vx *= -0.5; a.wanderA += 2.2; }
        if (!blockedForAnimal(map, a, a.x, ny)) a.y = ny; else { a.vy *= -0.5; a.wanderA += 2.2; }
        a.x = U.clamp(a.x, 4, map.w * TILE - 4);
        a.y = U.clamp(a.y, 4, map.h * TILE - 4);

        if (Math.abs(a.vx) > 3 || Math.abs(a.vy) > 3) a.facing = Math.atan2(a.vy, a.vx);

        // Contact damage
        if (def.dmg > 0 && d < a.r + player.r + 4 && a.attackCd <= 0 && a.state === 'chase') {
          a.attackCd = 1.15;
          var dealt = player.damage(def.dmg * clock.difficulty.animalDmg, def.label);
          if (dealt > 0) {
            bus.emit('playerHurt', { amount: dealt, by: a });
            if (def.poison) player.addEffect('poisoned', 22);
          }
        }
      }
    };

    function blockedForAnimal(map, a, x, y) {
      var def = world.defAtPx(map, x, y);
      if (a.def.aquatic) return !def.wet;
      if (def.solid) return true;
      return false;
    }

    WL.serialize = function () {
      return WL.animals.filter(function (a) { return !a.dead; }).map(function (a) {
        return { type: a.type, map: a.map, x: a.x, y: a.y, hp: a.hp };
      });
    };
    WL.restore = function (arr) {
      WL.animals.length = 0;
      for (var k in world.maps) world.maps[k].animals.length = 0;
      if (!arr) return;
      arr.forEach(function (s) {
        if (!ANIMALS[s.type]) return;
        var a = spawn(s.map, s.type, s.x, s.y);
        a.hp = s.hp;
      });
    };

    return WL;
  };

  ISL.ANIMALS = ANIMALS;
  ISL.BASE_SPEED = BASE_SPEED;

})(window);
