/* =============================================================
   30-DAY ISLAND — game.js
   The controller: boots the systems, runs the loop, owns the
   interaction model and the transitions between title, play and
   ending.
   ============================================================= */
(function (root) {
  'use strict';
  var ISL = root.ISL;
  var U = ISL.util;
  var WC = ISL.worldConst;
  var TILE = WC.TILE;

  var canvas = document.getElementById('game-canvas');

  var game = {
    state: 'title',          // title | playing | ending
    world: null, clock: null, player: null,
    crafting: null, camp: null, story: null, wildlife: null,
    ui: null, renderer: null,
    bus: ISL.Bus(),
    pauseReasons: {},
    placement: null,
    busy: null,              // a timed action in progress (fishing, sleeping)
    settings: { dayLength: 'normal', difficulty: 'survivor' },
    tutorialStep: 0,
    autosaveT: 0,
    endingShown: null,
    lastStepT: 0,
    running: false
  };
  root.ISLGAME = game;

  /* ================================================== pausing ==== */
  game.setPaused = function (on, reason) {
    reason = reason || 'misc';
    if (on) game.pauseReasons[reason] = true;
    else delete game.pauseReasons[reason];
    var paused = game.isPaused();
    if (game.clock) game.clock.paused = paused;
    ISL.input.setEnabled(true);
  };
  game.isPaused = function () {
    for (var k in game.pauseReasons) return true;
    return false;
  };

  /* ============================================== new / load ===== */
  function buildSystems(seed, settings) {
    game.settings = settings;
    game.world = ISL.createWorld(seed);
    game.clock = ISL.createClock({
      seed: seed, dayLength: settings.dayLength, difficulty: settings.difficulty
    });
    game.clock.bus = game.bus;
    game.player = ISL.createPlayer(game.world.start.x, game.world.start.y);
    game.crafting = ISL.createCrafting(game.bus);
    game.camp = ISL.createCamp(game.world, game.clock, game.bus);
    game.story = ISL.createStory(game.world, game.clock, game.bus);
    game.wildlife = ISL.createWildlife(game.world, game.clock, game.bus);
    game.story.placeProps(game.camp);
    game.story.eventContext = makeEventContext();
    game.pauseReasons = {};
    game.placement = null;
    game.busy = null;
    game.endingShown = null;
    game.tutorialStep = 0;

    if (!game.renderer) game.renderer = ISL.createRenderer(canvas, game);
    game.renderer.invalidate();
    game.renderer.particles.clear();
    game.renderer.snapCamera(game.player, game.world.map());
  }

  game.newGame = function (settings) {
    var seed = (Date.now() ^ (Math.random() * 0xFFFFFFFF)) >>> 0;
    buildSystems(seed, settings || game.settings);

    // Starting kit: what you could plausibly have had in your pockets.
    var p = game.player;
    p.inv.add('cloth', 2);
    p.inv.add('fiber', 4);
    p.inv.add('coconut', 1);
    p.inv.add('water_clean', 1);

    game.world.markExplored(game.world.maps.overworld, p.x, p.y, 9);
    game.state = 'playing';
    game.ui.showHUD(true);
    ISL.save.clear();

    game.openingSequence();
    return game;
  };

  game.loadGame = function () {
    var d = ISL.save.read();
    if (!d) return false;
    try {
      buildSystems(d.seed, d.settings || game.settings);
      game.clock.restore(d.clock);
      game.player.restore(d.player);
      game.crafting.restore(d.crafting);
      game.story.restore(d.story);
      game.camp.restore(d.camp);
      game.wildlife.restore(d.wildlife);

      // World state: dead/respawning nodes, explored fog, found places.
      if (d.world) {
        game.world.cur = d.world.cur || 'overworld';
        (d.world.nodes || []).forEach(function (n) {
          var map = game.world.mapById(n.m);
          if (!map) return;
          var node = map.nodes.find(function (q) { return q.id === n.i; });
          if (node) { node.dead = !!n.d; node.hits = n.h; node.respawnAt = n.r || 0; }
        });
        (d.world.explored || []).forEach(function (e) {
          var map = game.world.mapById(e.m);
          if (!map) return;
          var arr = decodeFog(e.f, map.w * map.h);
          if (arr) map.explored = arr;
        });
        (d.world.locations || []).forEach(function (id) {
          var L = game.world.loc(id);
          if (L) L.found = true;
        });
        (d.world.props || []).forEach(function (pr) {
          var map = game.world.mapById(pr.m);
          if (!map) return;
          var target = map.props[pr.i];
          if (!target) return;
          if (pr.used !== undefined) target.used = pr.used;
          if (pr.lit !== undefined) target.lit = pr.lit;
          if (pr.open !== undefined) { target.open = pr.open; target.blocks = !pr.open; }
          if (pr.hidden !== undefined) target.hidden = pr.hidden;
          if (pr.activated !== undefined) target.activated = pr.activated;
        });
      }
      game.world.reindex();
      game.state = 'playing';
      game.ui.showHUD(true);
      game.renderer.snapCamera(game.player, game.world.map());
      game.ui.toast('Day ' + game.clock.day + '. You pick up where you left off.', 'good');
      return true;
    } catch (e) {
      console.error('[load] failed', e);
      ISL.save.clear();
      return false;
    }
  };

  /* ------------------------------------------------ fog encoding --
     Run-length encoding keeps a 22,500-tile fog map to a few hundred
     characters instead of blowing the localStorage quota. */
  function encodeFog(arr) {
    var out = [], run = 0, cur = arr[0];
    for (var i = 0; i < arr.length; i++) {
      if (arr[i] === cur) run++;
      else { out.push(run); cur = arr[i]; run = 1; }
    }
    out.push(run);
    return (arr[0] ? '1' : '0') + ':' + out.join(',');
  }
  function decodeFog(str, len) {
    if (!str) return null;
    var parts = String(str).split(':');
    var val = parts[0] === '1' ? 1 : 0;
    var runs = parts[1] ? parts[1].split(',') : [];
    var arr = new Uint8Array(len);
    var i = 0;
    for (var r = 0; r < runs.length && i < len; r++) {
      var n = parseInt(runs[r], 10) || 0;
      if (val) for (var k = 0; k < n && i < len; k++) arr[i++] = 1;
      else i += n;
      val = val ? 0 : 1;
    }
    return arr;
  }

  game.save = function () {
    if (game.state !== 'playing') return false;
    var w = game.world;
    var nodes = [];
    for (var mid in w.maps) {
      w.maps[mid].nodes.forEach(function (n) {
        if (n.dead || n.hits !== n.maxHits) nodes.push({ m: mid, i: n.id, d: n.dead ? 1 : 0, h: n.hits, r: n.respawnAt });
      });
    }
    var explored = [];
    for (var mid2 in w.maps) explored.push({ m: mid2, f: encodeFog(w.maps[mid2].explored) });
    var props = [];
    for (var mid3 in w.maps) {
      w.maps[mid3].props.forEach(function (p, i) {
        if (p.used || p.lit || p.open || p.activated || p.hidden === false) {
          props.push({ m: mid3, i: i, used: p.used, lit: p.lit, open: p.open, hidden: p.hidden, activated: p.activated });
        }
      });
    }
    return ISL.save.write({
      seed: w.seed,
      settings: game.settings,
      clock: game.clock.serialize(),
      player: game.player.serialize(),
      crafting: game.crafting.serialize(),
      story: game.story.serialize(),
      camp: game.camp.serialize(),
      wildlife: game.wildlife.serialize(),
      world: {
        cur: w.cur, nodes: nodes, explored: explored, props: props,
        locations: w.locations.filter(function (L) { return L.found; }).map(function (L) { return L.id; })
      }
    });
  };

  /* ================================================ helpers ====== */
  game.currentLocation = function () {
    if (!game.world) return null;
    if (game.world.cur !== 'overworld') {
      return { name: game.world.map().name };
    }
    var p = game.player;
    var best = null, bestD = Infinity;
    for (var i = 0; i < game.world.locations.length; i++) {
      var L = game.world.locations[i];
      var d = U.dist(L.x, L.y, p.x, p.y);
      if (d < L.rpx && d < bestD) { bestD = d; best = L; }
    }
    return best;
  };

  game.currentStations = function () {
    return game.camp.stationsAt(game.world.map(), game.player.x, game.player.y);
  };

  game.equipSlot = function (i) {
    var p = game.player;
    if (i >= 0) {
      var s = p.inv.slots[i];
      var d = s && ISL.items.get(s.id);
      if (!d || d.cat !== 'tool') return;
    }
    p.equipped = i;
    ISL.audio.play('click');
  };

  game.dropSlot = function (i, owner) {
    var inv = (owner === 'chest' && game.ui.openStore) ? game.ui.openStore.store : game.player.inv;
    var s = inv.slots[i];
    if (!s) return;
    var name = ISL.items.name(s.id), qty = s.qty;
    inv.removeSlot(i);
    if (inv === game.player.inv && game.player.equipped === i) game.player.equipped = -1;
    game.ui.toast('Dropped ' + qty + ' × ' + name, 'warn');
    ISL.audio.play('back');
  };

  /** Give items, reporting overflow honestly rather than silently losing it. */
  game.give = function (id, qty, silent) {
    var left = game.player.inv.add(id, qty);
    var got = qty - left;
    if (got > 0) {
      game.player.stats.gathered += got;
      game.crafting.onItemSeen(id);
      if (!silent) {
        game.renderer.particles.text(
          game.player.x, game.player.y - 42,
          '+' + got + ' ' + ISL.items.name(id), '#f0e2c0');
      }
    }
    if (left > 0 && !silent) {
      game.ui.toast('Inventory full.', 'bad');
      ISL.audio.play('error');
    }
    return got;
  };

  game.toggleMute = function () {
    var m = ISL.audio.toggleMute();
    game.ui.setMuteIcon(m);
    game.ui.toast(m ? 'Sound muted' : 'Sound on');
    if (game.ui.panelOpen === 'pause') game.ui.refreshPanel();
  };

  /* ================================================= consuming === */
  game.consumeSlot = function (i) {
    var p = game.player;
    var s = p.inv.slots[i];
    if (!s) return;
    var d = ISL.items.get(s.id);
    if (!d || !ISL.items.isEdible(s.id)) return;

    p.feed(d.hunger || 0, d.thirst || 0);
    if (d.health) p.heal(d.health);
    if (d.cure) { p.clearEffect('sick'); p.clearEffect('poisoned'); }

    // Raw food is a gamble, scaled by difficulty.
    if (d.raw && d.sick) {
      var chance = d.sick * game.clock.difficulty.sickChance;
      if (Math.random() < chance) {
        p.addEffect('sick', 26);
        game.ui.toast('That was a mistake. You feel ill.', 'bad');
      }
    }
    if ((d.hunger || 0) >= 35) p.addEffect('wellfed', 40);

    p.inv.removeSlot(i, 1);
    if (!p.inv.slots[i] && p.equipped === i) p.equipped = -1;
    ISL.audio.play(d.cat === 'drink' ? 'drink' : 'eat');
    game.renderer.particles.text(p.x, p.y - 40,
      (d.hunger ? '+' + d.hunger + ' 🍗 ' : '') + (d.thirst ? '+' + d.thirst + ' 💧' : ''), '#b5e0a4');
    game.bus.emit('consumed', { id: s.id });
  };

  /* ================================================== crafting === */
  game.startCraft = function (recipe) {
    var r = game.crafting.begin(recipe, game.player.inv, game.currentStations());
    if (!r.ok) {
      game.ui.toast(r.reason, 'bad');
      ISL.audio.play('error');
      return;
    }
    ISL.audio.play('craftTick');
    game.ui.closePanel();
    game.ui.toast('Crafting ' + recipe.name + '…');
  };

  /* ============================================ event context ==== */
  function makeEventContext() {
    var w = game.world;
    var over = w.maps.overworld;
    var rng = ISL.makeRNG((w.seed ^ 0xBEEF) >>> 0);

    function randomLandTile(pred, nearLoc) {
      for (var i = 0; i < 400; i++) {
        var tx, ty;
        if (nearLoc) {
          var a = rng() * U.TAU, d = rng() * 12;
          tx = Math.round(nearLoc.tx + Math.cos(a) * d);
          ty = Math.round(nearLoc.ty + Math.sin(a) * d);
        } else {
          tx = rng.int(4, WC.WW - 5); ty = rng.int(4, WC.WH - 5);
        }
        if (tx < 0 || ty < 0 || tx >= WC.WW || ty >= WC.WH) continue;
        var t = over.tiles[ty * WC.WW + tx];
        var def = WC.TILEDEF[t];
        if (def.solid || def.wet) continue;
        if (pred && !pred(t)) continue;
        return { tx: tx, ty: ty };
      }
      return null;
    }

    return {
      spawnCrate: function () {
        var beach = rng() < 0.5 ? w.loc('shipwreck') : w.loc('palm_cove');
        var spot = randomLandTile(function (t) { return t === WC.T.SAND; }, beach);
        if (!spot) return;
        game.story.prop(over, 'crate', (spot.tx + 0.5) * TILE, (spot.ty + 0.5) * TILE, {
          label: 'Washed-up Crate', blocks: true, once: true,
          gives: [['cloth', 2], ['rope', 1], ['metal_scrap', 1], ['cooked_fish', 1], ['bandage', 1]]
        });
        w.reindex();
      },
      scatterDriftwood: function (n) {
        for (var i = 0; i < n; i++) {
          var spot = randomLandTile(function (t) { return t === WC.T.SAND; });
          if (spot) w.addNode(over, 'driftwood', spot.tx, spot.ty);
        }
      },
      spawnStar: function () {
        var spot = randomLandTile(null, w.loc('forest'));
        if (!spot) spot = randomLandTile();
        if (!spot) return;
        var pr = game.story.prop(over, 'star', (spot.tx + 0.5) * TILE, (spot.ty + 0.5) * TILE, {
          label: 'Fallen Star', r: 24, secret: 'star_metal', once: true,
          gives: [['star_fragment', 1], ['metal_scrap', 2]]
        });
        game.story.setFlag('starLoc', [pr.x, pr.y]);
        w.reindex();
      },
      spawnCache: function () {
        var spot = randomLandTile(function (t) { return t === WC.T.GRASS || t === WC.T.JUNGLE; });
        if (!spot) return;
        game.story.prop(over, 'crate', (spot.tx + 0.5) * TILE, (spot.ty + 0.5) * TILE, {
          label: "Someone's Cache", blocks: true, once: true,
          gives: [['cooked_meat', 1], ['water_clean', 1], ['rope', 2], ['flint', 2], ['salve', 1]]
        });
        w.reindex();
      },
      markEerie: function () { game.story.setFlag('eerie', game.clock.absDay() + 1.2); },
      revealLocation: function (id) {
        var L = w.loc(id);
        if (L && !L.found) {
          w.markExplored(over, L.x, L.y, 7);
          game.ui.toast('Something out there is worth finding.', 'secret');
        }
      },
      setFlag: function (k, days) { game.story.setFlag(k, game.clock.absDay() + (days || 1)); },
      bumpRespawn: function () {
        over.nodes.forEach(function (n) {
          if (n.type === 'berry_bush' && n.dead) { n.dead = false; n.hits = n.maxHits; n.respawnAt = 0; }
        });
      },
      spawnStalkers: function (n) {
        for (var i = 0; i < n; i++) game.wildlife.maintain(game.player, 99);
      },
      showLights: function () {
        game.story.discover('the_lights');
      }
    };
  }

  ISL.game = game;

})(window);

/* =============================================================
   30-DAY ISLAND — game.js  (part 2: loop, interaction, endings)
   ============================================================= */
(function (root) {
  'use strict';
  var ISL = root.ISL;
  var U = ISL.util;
  var WC = ISL.worldConst;
  var TILE = WC.TILE;
  var game = ISL.game;
  var canvas = document.getElementById('game-canvas');

  var KEY = {
    up: ['w', 'arrowup'], down: ['s', 'arrowdown'],
    left: ['a', 'arrowleft'], right: ['d', 'arrowright'],
    sprint: ['shift'], interact: ['e'],
    inventory: ['i'], craft: ['c'], map: ['m'], journal: ['j'],
    pause: ['escape'], mute: ['n']
  };

  /* ================================================ movement ===== */
  function handleMovement(dt) {
    var p = game.player, world = game.world, map = world.map();
    var inp = ISL.input;

    var dx = 0, dy = 0;
    if (inp.anyDown(KEY.left)) dx -= 1;
    if (inp.anyDown(KEY.right)) dx += 1;
    if (inp.anyDown(KEY.up)) dy -= 1;
    if (inp.anyDown(KEY.down)) dy += 1;

    var mag = Math.hypot(dx, dy);
    if (mag > 0) { dx /= mag; dy /= mag; }
    p.moving = mag > 0 && !game.busy;
    if (game.busy) { dx = 0; dy = 0; p.moving = false; }

    // Sprint
    var wantsSprint = inp.anyDown(KEY.sprint) && p.moving && p.stamina > 1;
    p.sprinting = wantsSprint;

    var tdef = world.defAtPx(map, p.x, p.y);
    var speed = ISL.BASE_SPEED * (tdef.speed || 1);
    if (p.sprinting) speed *= 1.62;
    if (p.hasEffect('sick')) speed *= 0.85;
    if (game.clock.weather === 'storm' && !map.interior) speed *= 0.88;
    if (p.hunger <= 0 || p.thirst <= 0) speed *= 0.72;

    if (p.moving) {
      var beforeX = p.x, beforeY = p.y;
      ISL.movePlayer(p, world, map, dx * speed * dt, dy * speed * dt);
      var moved = U.dist(beforeX, beforeY, p.x, p.y);
      p.stats.distance += moved;
      p.animT += dt * (p.sprinting ? 1.5 : 1);

      // Facing
      if (Math.abs(dx) > Math.abs(dy)) p.dir = dx > 0 ? 1 : 3;
      else if (dy !== 0) p.dir = dy > 0 ? 2 : 0;
      p.facing = Math.atan2(dy, dx);

      // Footsteps + surface particles
      game.lastStepT -= moved;
      if (game.lastStepT <= 0) {
        game.lastStepT = p.sprinting ? 26 : 34;
        ISL.audio.play('step', tdef.name);
        if (tdef.wet) {
          game.renderer.particles.burst(p.x, p.y + 4, 3, {
            color: ['rgba(200,240,255,0.8)', 'rgba(160,220,245,0.7)'],
            speed: 40, life: 0.35, size: 2.4, gravity: 140, shape: 'circle'
          });
        } else if (tdef.name === 'sand' || tdef.name === 'gravel') {
          game.renderer.particles.burst(p.x, p.y + 3, 2, {
            color: ['rgba(226,205,154,0.7)', 'rgba(198,172,124,0.6)'],
            speed: 22, life: 0.4, size: 2, gravity: 90
          });
        }
      }
    } else {
      p.animT += dt * 0.4;
    }

    // Stamina
    var staminaCost = 0;
    if (p.sprinting) staminaCost += 20;
    if (tdef.cost) staminaCost += tdef.cost * (p.moving ? 1 : 0.35);
    if (staminaCost > 0) {
      p.stamina = Math.max(0, p.stamina - staminaCost * dt);
      p.staminaLock = 0.55;
      if (p.stamina <= 0) p.sprinting = false;
    } else {
      p.staminaLock = Math.max(0, p.staminaLock - dt);
      if (p.staminaLock <= 0) {
        // Hunger and thirst throttle recovery — that is their real bite.
        var nourish = Math.min(p.hunger / p.maxHunger, p.thirst / p.maxThirst);
        var factor = 0.28 + 0.72 * U.smooth(U.clamp01(nourish / 0.45));
        if (p.hasEffect('sick')) factor *= 0.5;
        if (p.hasEffect('rested')) factor *= 1.25;
        p.stamina = Math.min(p.maxStamina, p.stamina + 17 * factor * dt);
      }
    }
  }

  /* ================================================== needs ====== */
  function updateNeeds(dt) {
    var p = game.player, c = game.clock;
    var hrs = dt * c.hoursPerSec();
    var D = c.difficulty;

    p.hunger = Math.max(0, p.hunger - D.hunger * hrs);
    p.thirst = Math.max(0, p.thirst - D.thirst * hrs);

    var dmg = 0;
    if (p.hunger <= 0) dmg += D.starveDmg * hrs;
    if (p.thirst <= 0) dmg += D.thirstDmg * hrs;
    if (p.hasEffect('sick')) dmg += 1.5 * hrs;
    if (p.hasEffect('poisoned')) dmg += 3.0 * hrs;
    if (p.hasEffect('bleeding')) dmg += 4.0 * hrs;
    if (dmg > 0) {
      p.hp = Math.max(0, p.hp - dmg);
      if (p.hp <= 0) p.dead = true;
    } else if (p.hunger > 40 && p.thirst > 40 && p.hp < p.maxHp) {
      p.hp = Math.min(p.maxHp, p.hp + 2.6 * hrs);
    }

    // Timed effects
    for (var k in p.effects) {
      p.effects[k] -= dt;
      if (p.effects[k] <= 0) delete p.effects[k];
    }
    p.hurtT = Math.max(0, p.hurtT - dt);
    p.invuln = Math.max(0, p.invuln - dt);
    p.attackT = Math.max(0, p.attackT - dt);
    p.attackCd = Math.max(0, p.attackCd - dt);

    // A carried torch burns down whether you need it or not.
    var eq = p.equippedSlot();
    if (eq && eq.id === 'torch' && eq.maxDur) {
      eq.dur -= hrs * 11;
      if (eq.dur <= 0) {
        p.inv.slots[p.equipped] = null;
        p.equipped = -1;
        game.ui.toast('Your torch gutters out.', 'warn');
      }
    }
  }

  /* ============================================== interaction ==== */
  /**
   * Find the single best thing the player can act on right now.
   * Returns {label, key, sub, act, blocked} or null.
   */
  // Interaction tiers. Things you built or came to find beat the scenery
  // growing next to them, so standing at your own campfire and pressing E
  // never gathers the bush behind it.
  // Built and story objects beat water you are standing in, which beats
  // scenery, which beats anything currently blocked.
  var TIER = { KEY: 4, PLACE: 3, WATER: 2, RESOURCE: 1 };

  function findInteractable() {
    var p = game.player, world = game.world, map = world.map();
    var best = null, bestScore = Infinity, bestTier = -1;

    /**
     * Offer an interaction. Highest tier wins; ties break on distance,
     * mildly favouring whatever the player is facing. A result that turns
     * out to be blocked drops two tiers, so an empty water collector
     * never shadows the berry bush beside it.
     */
    function consider(obj, dist, build, tier) {
      if (dist > 58) return;
      var res = build();
      if (!res) return;
      var t = (tier === undefined ? TIER.RESOURCE : tier);
      if (res.blocked) t = Math.max(-1, t - 2);
      var ang = Math.atan2(obj.y - p.y, obj.x - p.x);
      var score = dist - Math.cos(ang - p.facing) * 8;
      if (t > bestTier || (t === bestTier && score < bestScore)) {
        bestTier = t; bestScore = score; best = res;
      }
    }

    // Portals
    for (var i = 0; i < map.portals.length; i++) {
      (function (po) {
        var d = U.dist(po.x, po.y, p.x, p.y);
        if (d > 44) return;
        consider(po, d, function () {
          if (po.needsTool && !p.inv.hasTool(po.needsTool)) {
            return { label: 'Blocked by rubble', sub: 'Needs a pickaxe', blocked: true };
          }
          return { label: po.label, act: function () { usePortal(po); } };
        }, TIER.PLACE);
      })(map.portals[i]);
    }

    var near = world.query(map, p.x, p.y, 56);
    for (var j = 0; j < near.length; j++) {
      var o = near[j];
      var d2 = U.dist(o.x, o.y, p.x, p.y);
      if (o.structureId) considerStructure(o, d2, consider);
      else if (o.kind) considerProp(o, d2, consider);
      else if (o.type && WC.NODES[o.type]) considerNode(o, d2, consider);
    }

    // Water. Standing in it means you meant to; looking at it from the
    // bank competes with whatever else is growing there.
    var standing = world.defAtPx(map, p.x, p.y);
    var ahead = world.defAtPx(map, p.x + Math.cos(p.facing) * 22, p.y + Math.sin(p.facing) * 22);
    var wet = standing.wet ? standing : (ahead.wet ? ahead : null);
    if (wet) {
      var inIt = standing.wet;
      var salt = (wet.biome === 'ocean' || wet.name === 'shallows');
      var eq = p.equippedDef();
      // Holding the right tool, or being genuinely thirsty, is a
      // statement of intent: it beats the scenery you happen to be
      // standing next to.
      var intent = (salt && eq && eq.kind === 'rod') || (!salt && p.thirst < 35);
      var wDist = inIt ? 0 : 24;
      var wTier = intent ? TIER.PLACE : (inIt ? TIER.WATER : TIER.RESOURCE);
      consider({ x: p.x, y: p.y }, wDist, function () {
        if (salt) {
          if (p.inv.hasTool('rod')) return { label: 'Fish here', act: function () { startFishing(); } };
          return { label: 'Salt water', sub: 'Undrinkable', blocked: true };
        }
        return {
          label: 'Drink', sub: 'Murky — may make you ill',
          act: function () { drinkFrom(wet); }
        };
      }, wTier);
    }
    return best;
  }

  function considerNode(n, d, consider) {
    if (n.dead) return;
    var def = WC.NODES[n.type];
    var p = game.player;
    consider(n, d, function () {
      if (def.tool && !p.inv.hasTool(def.tool)) {
        if (def.soft) {
          return { label: (def.softVerb || 'Gather') + ' ' + def.label,
                   sub: article(toolName(def.tool), true) + ' would get more',
                   act: function () { gather(n, false); } };
        }
        return { label: def.label, sub: 'Needs ' + article(toolName(def.tool)), blocked: true };
      }
      return { label: (def.verb || 'Gather') + ' ' + def.label, act: function () { gather(n, true); } };
    });
  }

  /** "an axe" / "A pickaxe" — small thing, but wrong articles read as a bug. */
  function article(word, capital) {
    var a = /^[aeiou]/i.test(word) ? 'an' : 'a';
    return (capital ? a.charAt(0).toUpperCase() + a.slice(1) : a) + ' ' + word;
  }

  function toolName(kind) {
    return { axe: 'axe', pick: 'pickaxe', knife: 'knife', shovel: 'shovel', rod: 'fishing rod', torch: 'torch' }[kind] || kind;
  }

  /* ================================================= gathering === */
  function gather(node, withTool) {
    var p = game.player;
    var def = WC.NODES[node.type];
    if (node.dead) return;
    if (p.stamina < 3) { game.ui.toast('Too exhausted.', 'warn'); return; }

    var table = withTool ? (node.loot || def.yield) : (def.soft || node.loot || def.yield);
    var toolSlot = def.tool ? p.inv.findTool(def.tool) : -1;
    var power = 1;
    if (withTool && toolSlot >= 0) {
      var tdef = ISL.items.get(p.inv.slots[toolSlot].id);
      power = tdef.power || 1;
    }

    node.hits -= 1;
    node.shakeT = 0.3;
    var isLast = node.hits <= 0;

    // Spread a node's total yield across its hits so every swing pays
    // something without any one node being a jackpot.
    node.carry = node.carry || {};
    var gotAny = false;
    var rng = Math.random;
    for (var i = 0; i < table.length; i++) {
      var row = table[i];
      var total = (row[1] + rng() * (row[2] - row[1])) * power;
      var share = total / def.hits;
      node.carry[row[0]] = (node.carry[row[0]] || 0) + share;
      var give = Math.floor(node.carry[row[0]]);
      if (isLast) give = Math.round(node.carry[row[0]]);
      if (give > 0) {
        node.carry[row[0]] -= give;
        if (game.give(row[0], give)) gotAny = true;
      }
    }
    // Guarantee the headline resource actually appears at least once.
    if (isLast && !gotAny && table.length) game.give(table[0][0], 1);

    p.stamina = Math.max(0, p.stamina - 3.5);
    p.staminaLock = 0.5;
    p.attackT = 0.26;

    // Feedback
    var sfx = (node.type === 'rock' || node.type === 'ore_vein' || node.type === 'flint_node' ||
               node.type === 'crystal_node' || node.type === 'rubble') ? 'mine'
            : (def.tool === 'axe') ? 'chop' : 'forage';
    ISL.audio.play(sfx);
    var colors = {
      chop: ['#8a5a2b', '#a9743c', '#5e3c1c'],
      mine: ['#8d949c', '#aeb5bd', '#606870'],
      forage: ['#4f9a4a', '#72c26a', '#c3b070']
    }[sfx];
    game.renderer.particles.burst(node.x, node.y - 14, 8, {
      color: colors, speed: 74, life: 0.55, size: 3, gravity: 240
    });
    game.renderer.shake(withTool ? 2.2 : 1.2);

    if (toolSlot >= 0 && withTool) {
      var wear = game.clock.difficulty.toolWear;
      var broke = p.inv.damageTool(toolSlot, wear);
      if (broke) {
        if (p.equipped === toolSlot) p.equipped = -1;
        game.ui.toast('Your tool broke.', 'bad');
        ISL.audio.play('error');
      }
    }

    if (isLast) {
      node.dead = true;
      node.carry = {};
      node.respawnAt = def.respawn ? game.clock.absDay() + def.respawn : 0;
      game.renderer.particles.burst(node.x, node.y - 18, 12, {
        color: colors, speed: 96, life: 0.7, size: 3.4, gravity: 260
      });
      if (node.type === 'crystal_node') {
        ISL.audio.play('secret');
        game.ui.toast('The crystal comes loose. It is cold, and it is humming.', 'secret');
      }
    }
    game.bus.emit('gathered', { node: node });
  }

  /* ================================================= water ======= */
  function drinkFrom(tileDef) {
    var p = game.player;
    if (p.thirst >= p.maxThirst - 1) { game.ui.toast('You are not thirsty.', 'warn'); return; }
    p.feed(0, 18);
    ISL.audio.play('drink');
    game.renderer.particles.text(p.x, p.y - 40, '+18 💧', '#8fd6f2');
    game.renderer.particles.burst(p.x, p.y + 2, 5, {
      color: ['rgba(140,214,242,0.9)'], speed: 46, life: 0.4, size: 2.4, shape: 'circle'
    });
    if (Math.random() < 0.34 * game.clock.difficulty.sickChance) {
      p.addEffect('sick', 24);
      game.ui.toast('The water was not clean. Your stomach turns.', 'bad');
    }
  }

  function startFishing() {
    var p = game.player;
    var slot = p.inv.findTool('rod');
    if (slot < 0) return;
    if (p.stamina < 6) { game.ui.toast('Too exhausted to cast.', 'warn'); return; }
    if (game.story.flag('redTide') > game.clock.absDay()) {
      game.ui.toast('Nothing is biting in this water.', 'warn');
      return;
    }
    game.busy = {
      kind: 'fishing', label: 'Fishing', t: 0, dur: 3.4 + Math.random() * 2.6,
      onDone: function () {
        var broke = p.inv.damageTool(slot, game.clock.difficulty.toolWear);
        if (broke && p.equipped === slot) p.equipped = -1;
        if (Math.random() < 0.82) {
          game.give('raw_fish', 1);
          ISL.audio.play('splash');
          game.renderer.particles.burst(p.x, p.y - 10, 8, {
            color: ['rgba(200,240,255,0.9)'], speed: 70, life: 0.5, size: 3, shape: 'circle'
          });
        } else {
          game.ui.toast('The line comes back empty.', 'warn');
        }
        p.stamina = Math.max(0, p.stamina - 6);
      }
    };
  }

  /* =============================================== structures ==== */
  function considerStructure(s, d, consider) {
    var p = game.player;
    var def = s.def;
    consider(s, d, function () {
      if (def.sleep) {
        return { label: 'Sleep', sub: 'Until morning', act: function () { sleepIn(s); } };
      }
      if (def.storage) {
        return { label: 'Open ' + def.label, act: function () { game.ui.openPanel('storage', s); } };
      }
      if (def.launch) {
        return { label: 'Launch the raft', sub: 'This ends your time here', act: function () { confirmRaft(); } };
      }
      if (def.radio) {
        return radioAction(s);
      }
      if (def.collect) {
        if (s.water >= 1) return { label: 'Take water', sub: Math.floor(s.water) + ' clean', act: function () { takeWater(s); } };
        return { label: 'Water Collector', sub: 'Empty — wait for rain', blocked: true };
      }
      if (def.filter) {
        if (p.inv.has('water_dirty', 1)) return { label: 'Filter water', act: function () { filterWater(s); } };
        return { label: 'Water Filter', sub: 'No murky water to filter', blocked: true };
      }
      if (def.fuelMax) return fireAction(s);
      return { label: def.label, blocked: true };
    }, TIER.PLACE);
  }

  function fireAction(s) {
    var p = game.player;
    if (!s.lit) {
      if (s.fuel <= 0) {
        if (p.inv.has('wood', 1)) return { label: 'Add wood', act: function () { fuelFire(s); } };
        return { label: s.label, sub: 'Needs wood', blocked: true };
      }
      return { label: 'Light ' + s.label.toLowerCase(), act: function () { lightFire(s); } };
    }
    if (p.inv.has('wood', 1) && s.fuel < s.def.fuelMax * 0.9) {
      return { label: 'Add wood', sub: Math.round(s.fuel * 10) / 10 + 'h of fuel', act: function () { fuelFire(s); } };
    }
    return { label: s.label, sub: 'Burning · ' + (Math.round(s.fuel * 10) / 10) + 'h', blocked: true };
  }

  function fuelFire(s) {
    var p = game.player;
    var take = Math.min(5, p.inv.count('wood'));
    if (!take) return;
    p.inv.remove('wood', take);
    game.camp.addFuel(s, take);
    ISL.audio.play('build');
    game.renderer.particles.text(s.x, s.y - 30, '+' + take + ' fuel', '#e0a04a');
    if (!s.lit && s.structureId !== 'signal_fire') lightFire(s);
  }

  function lightFire(s) {
    if (s.fuel <= 0) return;
    if (game.camp.light(s)) {
      ISL.audio.play('ignite');
      game.renderer.particles.burst(s.x, s.y - 8, 14, {
        color: ['#ff9d3c', '#ffe07a', '#e0562a'], speed: 60, life: 0.7, size: 3, gravity: -30, glow: true
      });
      game.renderer.shake(2);
      if (s.def.beacon) onSignalFireLit(s);
    }
  }

  function takeWater(s) {
    var n = Math.floor(s.water);
    if (n < 1) return;
    var got = game.give('water_clean', n);
    s.water -= got;
    ISL.audio.play('drink');
  }

  function filterWater(s) {
    var p = game.player;
    var n = Math.min(3, p.inv.count('water_dirty'));
    if (!n) return;
    p.inv.remove('water_dirty', n);
    game.give('water_clean', n);
    ISL.audio.play('drink');
    game.renderer.particles.text(s.x, s.y - 34, 'Filtered ×' + n, '#8fd6f2');
  }

  /* ==================================================== radio ==== */
  var RADIO_COST = [['mechanical_part', 3], ['signal_component', 2], ['metal_scrap', 2]];

  function radioAction(s) {
    var p = game.player;
    if (!s.repaired) {
      var missing = RADIO_COST.filter(function (c) { return p.inv.count(c[0]) < c[1]; });
      if (missing.length) {
        return {
          label: 'Broken Radio',
          sub: 'Needs ' + RADIO_COST.map(function (c) {
            return p.inv.count(c[0]) + '/' + c[1] + ' ' + ISL.items.name(c[0]);
          }).join(', '),
          blocked: true
        };
      }
      return { label: 'Repair the radio', act: function () { repairRadio(s); } };
    }
    if (!s.contacted) return { label: 'Listen', act: function () { useRadio(s); } };
    return { label: 'Field Radio', sub: 'Live — it needs to see your smoke', blocked: true };
  }

  function repairRadio(s) {
    var p = game.player;
    RADIO_COST.forEach(function (c) { p.inv.remove(c[0], c[1]); });
    game.busy = {
      kind: 'repair', label: 'Repairing the radio', t: 0, dur: 4.5,
      onDone: function () {
        s.repaired = true;
        ISL.audio.play('radio');
        game.story.setFlag('radioRepaired', true);
        game.crafting.unlock('signal_fire');
        game.ui.dialog({
          kicker: 'The set wakes up', title: 'A Live Circuit',
          lines: [
            'The needle twitches, settles, and the speaker fills with the particular hiss of a channel that is actually open.',
            'It will transmit. But a voice alone will not bring anyone to a place that is not on their chart.',
            'They will need something to steer for. Something they can see from a long way off.'
          ],
          actions: [{ label: 'Understood', primary: true }]
        });
        game.ui.objective('New objective', 'Build and light a signal fire');
      }
    };
  }

  function useRadio(s) {
    s.contacted = true;
    ISL.audio.play('radio');
    var sec = game.story.discover('radio_log');
    if (sec) showSecret(sec);
  }

  function onSignalFireLit(s) {
    if (game.story.flag('radioRepaired')) {
      game.ui.toast('The column of smoke goes up straight and black.', 'good');
      setTimeout(function () {
        if (game.state === 'playing') game.triggerEnding('rescue');
      }, 2600);
    } else {
      game.ui.dialog({
        kicker: 'The pyre catches', title: 'Smoke, and Nothing Else',
        lines: [
          'The fire takes with a sound like tearing cloth and the smoke climbs a long way before the wind takes it.',
          'You watch the horizon for an hour. Then two.',
          'Smoke only helps if somebody already knows to look. You need a way to tell them.'
        ]
      });
      game.story.setFlag('signalBurned', true);
    }
  }

  /* ===================================================== props === */
  function considerProp(pr, d, consider) {
    if (pr.hidden || pr.removed) return;
    var p = game.player;
    consider(pr, d, function () {
      switch (pr.kind) {
        case 'brazier':
          if (pr.lit) return { label: 'Brazier', sub: 'Lit', blocked: true };
          if (!p.inv.hasTool('torch')) return { label: 'Cold Brazier', sub: 'Needs a torch to light', blocked: true };
          return { label: 'Light the brazier', act: function () { doBrazier(pr); } };
        case 'sealed_door':
          if (pr.open) return { label: 'Open Passage', blocked: true };
          return { label: 'Sealed Door', sub: 'It will not move', blocked: true };
        case 'obelisk':
          if (pr.activated) return { label: 'The Seventh Stone', sub: 'Silent now', blocked: true };
          if (!p.inv.has('ancient_crystal', 1)) {
            return { label: 'The Seventh Stone', sub: 'There is a socket, and it is empty', blocked: true };
          }
          return { label: 'Set the crystal', sub: 'You are not certain what this does', act: function () { confirmObelisk(pr); } };
        case 'chest':
        case 'crate':
          if (pr.used) return { label: pr.label, sub: 'Empty', blocked: true };
          return { label: 'Open ' + pr.label, act: function () { openContainer(pr); } };
        default:
          if (pr.used) return { label: pr.label, sub: 'Nothing more here', blocked: true };
          return { label: 'Examine ' + (pr.label || 'this'), act: function () { examineProp(pr); } };
      }
    // The obelisk sits at the centre of a ring of standing stones; it must
    // not be shadowed by the scenery that surrounds it.
    }, pr.kind === 'obelisk' ? TIER.KEY : TIER.PLACE);
  }

  function openContainer(pr) {
    pr.used = true;
    var got = [];
    (pr.gives || []).forEach(function (row) {
      var n = game.give(row[0], row[1], true);
      if (n > 0) got.push(n + ' × ' + ISL.items.name(row[0]));
    });
    ISL.audio.play('pickup');
    game.renderer.particles.burst(pr.x, pr.y - 16, 12, {
      color: ['#e7c05a', '#d8cdb4'], speed: 70, life: 0.7, size: 3, gravity: 200
    });
    (pr.unlocks || []).forEach(function (r) { game.crafting.unlock(r); });
    var secret = pr.secret ? game.story.discover(pr.secret) : null;
    game.ui.dialog({
      kicker: pr.label,
      title: got.length ? 'You take what is useful' : 'Empty',
      lines: got.length ? got : ['Whatever was in here is long gone.'],
      actions: [{
        label: secret ? 'There is something else here' : 'Close',
        primary: true,
        // Chain rather than stack, so two dialogs never fight over the screen.
        fn: secret ? function () { showSecret(secret); } : null
      }]
    });
  }

  function examineProp(pr) {
    var lines = [];
    var secret = pr.secret ? game.story.discover(pr.secret) : null;

    if (secret) {
      showSecret(secret, pr);
      collectPropGives(pr);
      return;
    }
    if (pr.note) lines = [pr.note];
    else if (pr.kind === 'statue') lines = ['Wind and salt have taken most of the face. It is still, unmistakably, looking at something.'];
    else if (pr.kind === 'markings') lines = ['Ochre on stone, and older than anything else on this island.'];
    else if (pr.kind === 'grave') lines = ['Whoever built this took care over it.'];
    else if (pr.kind === 'obelisk') lines = ['Grey stone, too smooth, with a socket cut into it at chest height.'];
    else lines = ['Nothing more to learn here.'];

    collectPropGives(pr);
    pr.used = true;
    game.ui.dialog({ kicker: pr.label || '', title: pr.label || 'Examine', lines: lines });
  }

  function collectPropGives(pr) {
    if (!pr.gives || pr.tookGives) return;
    pr.tookGives = true;
    (pr.gives || []).forEach(function (row) { game.give(row[0], row[1]); });
    (pr.unlocks || []).forEach(function (r) { game.crafting.unlock(r); });
  }

  function showSecret(secret, pr) {
    ISL.audio.play('secret');
    if (pr) pr.used = true;
    game.ui.dialog({
      kicker: secret.where, title: secret.title, lines: secret.text,
      actions: [{ label: 'Close', primary: true }]
    });
    game.ui.toast('Secret found — ' + game.story.secretCount() + ' / ' + game.story.totalSecrets, 'secret');
  }

  function doBrazier(pr) {
    var res = game.story.lightBrazier(pr);
    ISL.audio.play(res.reset ? 'error' : 'ignite');
    if (res.solved) {
      ISL.audio.play('stone');
      game.renderer.shake(14);
    }
    game.ui.toast(res.msg, res.reset ? 'bad' : res.solved ? 'secret' : 'good');
  }

  /* ================================================== portals ==== */
  function usePortal(po) {
    var world = game.world;
    var target = world.mapById(po.to);
    if (!target) return;
    if (po.dark && !game.player.inv.hasTool('torch') && !game.story.flag('warnedDark')) {
      game.story.setFlag('warnedDark', true);
      game.ui.dialog({
        kicker: 'The mouth of the cave', title: 'It Is Very Dark In There',
        lines: [
          'Cold air moves past you on its way out, which means it is deep.',
          'You could go in without a light. You would not see whatever is worth seeing, and you would not see anything else either.'
        ],
        actions: [
          { label: 'Go in anyway', fn: function () { doTransit(po, target); } },
          { label: 'Come back with a torch', primary: true }
        ]
      });
      return;
    }
    doTransit(po, target);
  }

  function doTransit(po, target) {
    var world = game.world;
    game.ui.fade(true);
    setTimeout(function () {
      world.cur = po.to;
      if (po.toX !== undefined) {
        game.player.x = po.toX; game.player.y = po.toY;
      } else {
        // Land next to the matching exit on the other side.
        var back = target.portals.filter(function (q) { return q.to === po.map; })[0];
        if (po.toRoom !== null && po.toRoom !== undefined && target.rooms) {
          var rm = target.rooms[U.clamp(po.toRoom, 0, target.rooms.length - 1)];
          var f = world.findNearIn(target, rm.cx, rm.cy, function (t) { return t === WC.T.CAVEFLOOR; });
          game.player.x = (f.x + 0.5) * TILE;
          game.player.y = (f.y + 0.5) * TILE;
        } else if (back) {
          game.player.x = back.x; game.player.y = back.y + TILE;
        }
      }
      world.markExplored(target, game.player.x, game.player.y, 7);
      game.renderer.snapCamera(game.player, target);
      game.renderer.particles.clear();
      game.ui.fade(false);
      ISL.audio.play('back');
      if (target.interior) game.ui.toast(target.name, 'secret');
    }, 420);
  }

  /* ================================================== combat ===== */
  function tryAttack() {
    var p = game.player;
    if (p.attackCd > 0 || game.busy) return;
    var def = p.equippedDef();
    var power = def ? (def.power || 1) : 1;
    var reach = def && def.kind === 'spear' ? 46 : 34;

    p.attackT = 0.28;
    p.attackCd = 0.46;
    p.stamina = Math.max(0, p.stamina - 7);
    p.staminaLock = 0.5;
    ISL.audio.play('swing');

    var map = game.world.map();
    var hitAny = false;
    var ax = p.x + Math.cos(p.facing) * reach * 0.6;
    var ay = p.y + Math.sin(p.facing) * reach * 0.6 - 8;

    for (var i = 0; i < map.animals.length; i++) {
      var a = map.animals[i];
      if (a.dead) continue;
      if (U.dist(a.x, a.y - 8, ax, ay) > reach) continue;
      var dmg = 6 + power * 5;
      game.wildlife.hurt(a, dmg, p.x, p.y);
      hitAny = true;
      game.renderer.particles.burst(a.x, a.y - 10, 7, {
        color: ['#c0392b', '#e0524a'], speed: 80, life: 0.45, size: 3, gravity: 200
      });
    }
    if (hitAny) {
      ISL.audio.play('hit');
      game.renderer.shake(3.5);
    }
  }

  /* ================================================== sleeping === */
  function sleepIn(shelter) {
    var c = game.clock, p = game.player;
    if (c.hours > 5 && c.hours < 17) {
      game.ui.toast('You are not tired enough to sleep through the day.', 'warn');
      return;
    }
    // Sleep until 06:30, but never less than three hours.
    var target = 6.5;
    var hours = (target - c.hours + 24) % 24;
    if (hours < 3) hours += 24;

    game.busy = {
      kind: 'sleep', label: 'Sleeping', t: 0, dur: 2.2,
      onDone: function () {
        ISL.audio.play('sleep');
        c.advanceHours(hours);
        // Restorative, but deliberately not a full reset.
        p.hp = Math.min(p.maxHp, p.hp + 22);
        p.stamina = p.maxStamina;
        p.hunger = Math.max(0, p.hunger - c.difficulty.hunger * hours * 0.55);
        p.thirst = Math.max(0, p.thirst - c.difficulty.thirst * hours * 0.55);
        p.addEffect('rested', 90);
        if (p.hasEffect('sick') && Math.random() < 0.5) p.clearEffect('sick');
        shelter.hp = Math.min(100, shelter.hp + 4);
        game.ui.toast('You sleep, and the island lets you.', 'good');
        game.world.tickRespawn(c.absDay());
      }
    };
    ISL.audio.play('sleep');
  }

  /* ================================================== placement == */
  function beginPlacement(structId) {
    game.placement = { id: structId, valid: false, x: 0, y: 0 };
    game.ui.toast('Choose a spot — E to place, Esc to cancel');
  }

  function updatePlacement() {
    var pl = game.placement;
    if (!pl) return;
    var p = game.player, map = game.world.map();
    // Try a few distances in front of the player and settle on the first
    // that works, so facing slightly wrong does not block the build.
    var offsets = [40, 28, 18, 52];
    var chk = null;
    for (var i = 0; i < offsets.length; i++) {
      var x = p.x + Math.cos(p.facing) * offsets[i];
      var y = p.y + Math.sin(p.facing) * offsets[i];
      var c = game.camp.canPlace(map, pl.id, x, y);
      if (i === 0 || c.ok) { pl.x = x; pl.y = y; chk = c; }
      if (c.ok) break;
    }
    pl.valid = chk.ok;
    pl.reason = chk.reason;
  }

  function confirmPlacement() {
    var pl = game.placement;
    if (!pl) return;
    if (!pl.valid) {
      game.ui.toast(pl.reason || 'Cannot build here', 'bad');
      ISL.audio.play('error');
      return;
    }
    var s = game.camp.build(game.world.map(), pl.id, pl.x, pl.y);
    game.placement = null;
    ISL.audio.play('build');
    game.renderer.shake(4);
    game.renderer.particles.burst(s.x, s.y - 10, 16, {
      color: ['#8a5a2b', '#a9743c', '#c3b070'], speed: 90, life: 0.7, size: 3.4, gravity: 220
    });
    game.ui.toast(s.label + ' built.', 'good');
    if (pl.id === 'raft') {
      game.ui.objective('The raft is finished', 'Launch it when you are ready to leave');
    }
  }

  function cancelPlacement() {
    var pl = game.placement;
    if (!pl) return;
    // Refund, because losing 25 wood to a misclick is not interesting.
    var recipe = game.crafting.recipes.filter(function (q) { return q.out.structure === pl.id; })[0];
    if (recipe) recipe.cost.forEach(function (c) { game.player.inv.add(c[0], c[1]); });
    game.placement = null;
    game.ui.toast('Build cancelled — materials returned.');
  }

  /* ================================================== endings ==== */
  function confirmRaft() {
    game.ui.dialog({
      kicker: 'The raft is in the shallows', title: 'Push Off?',
      lines: [
        'It floats. The lashings hold. Beyond the shelf the water goes from green to a blue that has no bottom in it.',
        'Whatever you have not found on this island, you will not find now.'
      ],
      actions: [
        { label: 'Not yet', detail: 'Stay a while longer' },
        { label: 'Push off', detail: 'End the game', primary: true, fn: function () { game.triggerEnding('raft'); } }
      ]
    });
  }

  function confirmObelisk(pr) {
    var known = game.story.secretCount();
    game.ui.dialog({
      kicker: 'The socket is exactly the right size', title: 'Set the Crystal?',
      lines: [
        'It fits. Of course it fits. That is what the socket is for.',
        known >= 9
          ? 'You have read enough to know what this stone does, and what turning it off will cost whoever comes after you. You are fairly sure you are right.'
          : 'You do not actually know what this does. There were notes you did not find, and markings you did not read, and you are out of days.'
      ],
      actions: [
        { label: 'Step back', detail: 'Keep looking' },
        { label: 'Set the crystal', detail: 'End the game', primary: true,
          fn: function () {
            pr.activated = true;
            game.player.inv.remove('ancient_crystal', 1);
            ISL.audio.play('stone');
            game.renderer.shake(20);
            setTimeout(function () { game.triggerEnding('obelisk'); }, 1400);
          } }
      ]
    });
  }

  game.triggerEnding = function (trigger) {
    if (game.state !== 'playing') return;
    var ending = game.story.resolveEnding(trigger, game.player);
    game.state = 'ending';
    game.endingShown = ending.id;
    game.setPaused(true, 'ending');
    ISL.save.recordEnding(ending.id);
    ISL.save.clear();
    ISL.audio.silenceAmbient();
    ISL.audio.play(ending.tone === 'dark' ? 'dread' : 'discovery');

    var w = game.world;
    var map = w.maps.overworld;
    var land = 0, seen = 0;
    for (var i = 0; i < map.tiles.length; i++) {
      if (WC.TILEDEF[map.tiles[i]].biome === 'ocean') continue;
      land++;
      if (map.explored[i]) seen++;
    }

    game.ui.hidePrompt();
    game.ui.closePanel();
    game.ui.showHUD(false);
    game.ui.showEnding(ending, {
      days: Math.min(30, game.clock.day),
      secrets: game.story.secretCount(),
      totalSecrets: game.story.totalSecrets,
      locations: w.locations.filter(function (L) { return L.found; }).length,
      totalLocations: w.locations.length,
      explored: land ? Math.round(100 * seen / land) : 0,
      crafted: game.player.stats.crafted
    });
  };

  /* ================================================= tutorial ==== */
  var TUTORIAL = [
    { text: 'Move with WASD or the arrow keys', done: function () { return game.player.stats.distance > 140; } },
    { text: 'Press E near the wreckage to gather', done: function () { return game.player.stats.gathered >= 3; } },
    { text: 'Press I to check what you are carrying', done: function () { return game.seenInventory; } },
    { text: 'Press C to craft — try a campfire', done: function () { return game.player.stats.crafted >= 1; } },
    { text: 'Thirst falls faster than hunger. Find fresh water.', done: function () { return game.player.thirst < 55 || game.clock.day > 1; } },
    { text: 'Press M for your map. The island will not chart itself.', done: function () { return game.seenMap; } }
  ];

  function updateTutorial() {
    if (game.tutorialStep >= TUTORIAL.length) return;
    var step = TUTORIAL[game.tutorialStep];
    if (step.done()) {
      game.tutorialStep++;
      var next = TUTORIAL[game.tutorialStep];
      if (next) {
        setTimeout(function () {
          if (game.state === 'playing') game.ui.objective('Next', next.text);
        }, 900);
      }
    }
  }

  game.openingSequence = function () {
    game.ui.fade(true, true);
    setTimeout(function () { game.ui.fade(false); }, 80);
    setTimeout(function () {
      game.ui.dialog({
        kicker: 'Day 1 · 07:00', title: 'You Wake Up',
        lines: [
          'Salt in your mouth, sand in everything else. The boat is thirty metres up the beach in two pieces and the sea is behaving as though nothing happened.',
          'No radio. No flare. No land on any horizon you can see.',
          'You have thirty days of drinking water in you at the outside, and rather less than that of good judgement. Start with the wreckage.'
        ],
        actions: [{ label: 'Get up', primary: true, fn: function () {
          game.ui.objective('Day 1', TUTORIAL[0].text);
        } }]
      });
    }, 500);
  };

  /* ==================================================== update === */
  function update(dt) {
    var p = game.player, c = game.clock, world = game.world;
    var map = world.map();

    c.update(dt);

    // Timed action in progress
    if (game.busy) {
      game.busy.t += dt;
      if (game.busy.t >= game.busy.dur) {
        var b = game.busy;
        game.busy = null;
        b.onDone();
      }
    }

    handleMovement(dt);
    updateNeeds(dt);

    world.markExplored(map, p.x, p.y, map.interior ? 5 : 8);
    world.tickRespawn(c.absDay());
    game.camp.update(dt, p);
    game.wildlife.maintain(p, dt);
    game.wildlife.update(dt, p, map);

    var finished = game.crafting.update(dt, p.inv);
    if (finished) {
      p.stats.crafted++;
      ISL.audio.play('craftDone');
      if (finished.out.structure) beginPlacement(finished.out.structure);
      else game.ui.toast('Crafted ' + finished.name, 'good');
    }
    if (game.crafting.job && Math.random() < dt * 6) ISL.audio.play('craftTick');

    updatePlacement();
    discoverLocations();
    ambientParticles(dt);
    updateAmbientAudio();
    updateTutorial();
    checkNightWatch();

    // Random events
    var ev = game.story.maybeFireEvent();
    if (ev) presentEvent(ev);

    // Autosave every ~40 seconds of play
    game.autosaveT += dt;
    if (game.autosaveT > 40) { game.autosaveT = 0; game.save(); }

    // Death
    if (p.dead && game.state === 'playing') {
      game.triggerEnding('death');
      return;
    }
    // The thirtieth day runs out
    if (c.day > 30 && game.state === 'playing') {
      game.triggerEnding('survived');
    }
  }

  /**
   * Some things you only learn by being somewhere at the wrong hour.
   * Standing on the northern shore after dark shows you the lights —
   * exploration rather than luck decides whether you see them.
   */
  function checkNightWatch() {
    if (game.world.cur !== 'overworld') return;
    if (game.story.hasSecret('the_lights')) return;
    if (!game.clock.isNight()) return;
    var p = game.player, map = game.world.map();
    if (game.world.biomeAtPx(map, p.x, p.y) !== 'beach') return;
    if (p.y > WC.WH * TILE * 0.30) return;         // northern shore only
    var s = game.story.discover('the_lights');
    if (s) {
      ISL.audio.play('dread');
      game.renderer.shake(3);
      showSecret(s);
    }
  }

  function discoverLocations() {
    if (game.world.cur !== 'overworld') return;
    var p = game.player;
    game.world.locations.forEach(function (L) {
      if (L.found) return;
      if (U.dist(L.x, L.y, p.x, p.y) > L.rpx) return;
      L.found = true;
      game.world.markExplored(game.world.maps.overworld, L.x, L.y, L.r + 3);
      game.crafting.onLocationFound(L.id);
      ISL.audio.play('discovery');
      game.ui.objective('Location discovered', L.glyph + '  ' + L.name);
      game.ui.toast(L.blurb, 'secret');
    });
  }

  function presentEvent(ev) {
    ISL.audio.play(ev.id === 'night_visitors' || ev.id === 'footprints' ? 'dread' : 'discovery');
    if (ev.choice) {
      game.ui.dialog({
        kicker: 'Something happens', title: ev.title,
        lines: [ev.text, ev.choice.prompt],
        actions: ev.choice.options.map(function (o) {
          return {
            label: o.label, detail: o.detail,
            fn: function () { resolveEventChoice(ev, o.act); }
          };
        })
      });
    } else {
      game.ui.dialog({ kicker: 'Something happens', title: ev.title, lines: [ev.text] });
    }
  }

  function resolveEventChoice(ev, act) {
    var p = game.player;
    if (act === 'help') {
      if (p.inv.count('herb') < 1) {
        game.ui.toast('You have no herbs to treat it with.', 'warn');
        return;
      }
      p.inv.remove('herb', 1);
      game.story.setFlag('helpedAnimal', true);
      game.give('hide', 1);
      game.ui.toast('It gets up, eventually, and goes. It leaves hide caught on the thorns.', 'good');
    } else if (act === 'kill') {
      game.give('raw_meat', 3);
      game.give('hide', 1);
      p.stats.animalsKilled++;
      ISL.audio.play('hit');
      game.ui.toast('Quick, at least.', 'warn');
    } else {
      game.ui.toast('You leave it. The forest is quiet behind you.');
    }
  }

  /* ======================================== ambience & particles = */
  function ambientParticles(dt) {
    var c = game.clock, map = game.world.map(), p = game.player;
    var pr = game.renderer.particles;

    // Embers above lit fires
    var lights = game.camp.lightsOn(map);
    for (var i = 0; i < lights.length; i++) {
      var s = lights[i];
      if (U.dist2(s.x, s.y, p.x, p.y) > 620 * 620) continue;
      if (Math.random() < dt * (s.def.beacon ? 22 : 8)) {
        pr.spawn({
          x: s.x + (Math.random() - 0.5) * 14,
          y: s.y - 8,
          vx: (Math.random() - 0.5) * 16, vy: -34 - Math.random() * 30,
          ay: -8, life: 0.9 + Math.random() * 0.8,
          size: 2.2, color: Math.random() < 0.5 ? '#ffb347' : '#ffe07a',
          drag: 0.6, shape: 'circle'
        });
      }
    }

    // Wind-blown leaves in the canopy
    var biome = game.world.biomeAtPx(map, p.x, p.y);
    if (!map.interior && (biome === 'forest' || biome === 'deepjungle')) {
      if (Math.random() < dt * 2.4 * (0.4 + c.windStrength())) {
        pr.spawn({
          x: p.x + (Math.random() - 0.5) * 700,
          y: p.y - 260 - Math.random() * 60,
          vx: 20 + c.windStrength() * 70, vy: 26 + Math.random() * 24,
          ay: 6, life: 3.2, size: 3,
          color: Math.random() < 0.5 ? 'rgba(90,150,80,0.8)' : 'rgba(140,180,90,0.7)',
          drag: 0.1
        });
      }
    }

    // Dust motes in the caves
    if (map.interior && Math.random() < dt * 3) {
      pr.spawn({
        x: p.x + (Math.random() - 0.5) * 460,
        y: p.y + (Math.random() - 0.5) * 320,
        vx: (Math.random() - 0.5) * 8, vy: -6 - Math.random() * 8,
        life: 2.6, size: 1.6, color: 'rgba(190,200,220,0.45)', drag: 0.2, shape: 'circle'
      });
    }

    // Sea spray along the shoreline
    if (!map.interior && Math.random() < dt * 4) {
      var ang = Math.random() * U.TAU, dist = 120 + Math.random() * 260;
      var sx = p.x + Math.cos(ang) * dist, sy = p.y + Math.sin(ang) * dist;
      if (game.world.defAtPx(map, sx, sy).name === 'shallows') {
        pr.spawn({
          x: sx, y: sy, vx: (Math.random() - 0.5) * 20, vy: -24 - Math.random() * 20,
          ay: 90, life: 0.7, size: 2.2, color: 'rgba(230,248,255,0.75)', shape: 'circle'
        });
      }
    }
  }

  function updateAmbientAudio() {
    if (!ISL.audio.ready) return;
    var c = game.clock, map = game.world.map(), p = game.player;
    var w = c.weatherDef();
    var interior = map.interior;
    var nearShore = 0;
    if (!interior) {
      var b = game.world.biomeAtPx(map, p.x, p.y);
      nearShore = (b === 'beach' || b === 'ocean') ? 1 : 0.22;
    }
    var fire = game.camp.nearFire(map, p.x, p.y, 170) ? 1 : 0;
    ISL.audio.setAmbient({
      waves: interior ? 0 : nearShore,
      wind: interior ? 0.25 : (0.3 + w.wind * 0.8),
      rain: interior ? 0 : w.rain * 0.55,
      fire: fire,
      night: (c.isNight() ? 0.8 : 0) + (interior ? 0.7 : 0),
      windFreq: 420 + w.wind * 900
    });
  }

  /* ============================================== input routing == */
  function handleKeys() {
    var inp = ISL.input;
    var ui = game.ui;

    if (inp.anyPressed(KEY.mute)) game.toggleMute();

    // Escape closes whatever is topmost.
    if (inp.anyPressed(KEY.pause)) {
      if (ui.dialogOpen) { ui.closeDialog(); return; }
      if (game.placement) { cancelPlacement(); return; }
      if (game.crafting.job) { game.crafting.cancel(game.player.inv); ui.toast('Craft cancelled.'); return; }
      if (ui.panelOpen) { ui.closePanel(); return; }
      ui.openPanel('pause');
      return;
    }

    if (ui.dialogOpen) return;

    if (ui.panelOpen) {
      // Let the same key that opened a panel close it again.
      if (inp.anyPressed(KEY.inventory) && ui.panelOpen === 'inventory') ui.closePanel();
      else if (inp.anyPressed(KEY.craft) && ui.panelOpen === 'craft') ui.closePanel();
      else if (inp.anyPressed(KEY.map) && ui.panelOpen === 'map') ui.closePanel();
      else if (inp.anyPressed(KEY.journal) && ui.panelOpen === 'journal') ui.closePanel();
      return;
    }

    if (inp.anyPressed(KEY.inventory)) { game.seenInventory = true; ui.openPanel('inventory'); return; }
    if (inp.anyPressed(KEY.craft)) { ui.openPanel('craft'); return; }
    if (inp.anyPressed(KEY.map)) { game.seenMap = true; ui.openPanel('map'); return; }
    if (inp.anyPressed(KEY.journal)) { ui.openPanel('journal'); return; }

    // Tool hotkeys
    for (var n = 1; n <= 8; n++) {
      if (inp.justPressed(String(n))) equipNthTool(n - 1);
    }

    if (inp.anyPressed(KEY.interact)) {
      if (game.placement) { confirmPlacement(); return; }
      if (game.busy) return;
      var target = game.currentInteract;
      if (target && target.act) target.act();
      else if (target && target.blocked) { ISL.audio.play('error'); }
    }

    if (inp.mouse.clicked && !game.placement && !game.busy) tryAttack();
  }

  function equipNthTool(idx) {
    var p = game.player, seen = 0;
    for (var i = 0; i < p.inv.slots.length; i++) {
      var s = p.inv.slots[i];
      if (!s) continue;
      var d = ISL.items.get(s.id);
      if (!d || d.cat !== 'tool') continue;
      if (seen === idx) { game.equipSlot(p.equipped === i ? -1 : i); return; }
      seen++;
    }
  }

  /* ================================================ title screen = */
  var titleCanvas = document.getElementById('title-canvas');
  var titleCtx = titleCanvas ? titleCanvas.getContext('2d') : null;
  var titleT = 0;

  function drawTitle(dt) {
    if (!titleCtx) return;
    titleT += dt;
    var dpr = Math.min(root.devicePixelRatio || 1, 2);
    var w = titleCanvas.clientWidth || root.innerWidth;
    var h = titleCanvas.clientHeight || root.innerHeight;
    if (titleCanvas.width !== Math.round(w * dpr)) {
      titleCanvas.width = Math.round(w * dpr);
      titleCanvas.height = Math.round(h * dpr);
    }
    var g = titleCtx;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Sky: dusk, because it is the most flattering hour on any island.
    var sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#11131f');
    sky.addColorStop(0.42, '#33324a');
    sky.addColorStop(0.62, '#7b5360');
    sky.addColorStop(0.74, '#c97a56');
    sky.addColorStop(0.82, '#e8a765');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);

    // Stars in the upper band
    for (var i = 0; i < 70; i++) {
      var sx = ((i * 9301 + 49297) % 233280) / 233280 * w;
      var sy = ((i * 4021 + 7919) % 100000) / 100000 * h * 0.44;
      var tw = 0.35 + Math.sin(titleT * 1.6 + i) * 0.3;
      g.fillStyle = 'rgba(226,236,255,' + Math.max(0, tw * 0.6).toFixed(3) + ')';
      g.fillRect(sx, sy, 1.6, 1.6);
    }

    var horizon = h * 0.70;

    // Sun low on the water
    var sunX = w * 0.30;
    var sunY = horizon - 14 + Math.sin(titleT * 0.18) * 3;
    var sg = g.createRadialGradient(sunX, sunY, 0, sunX, sunY, 130);
    sg.addColorStop(0, 'rgba(255,226,160,0.95)');
    sg.addColorStop(0.35, 'rgba(255,170,90,0.45)');
    sg.addColorStop(1, 'rgba(255,150,80,0)');
    g.fillStyle = sg;
    g.fillRect(sunX - 140, sunY - 140, 280, 280);
    g.fillStyle = 'rgba(255,232,180,0.94)';
    g.beginPath(); g.arc(sunX, sunY, 27, 0, U.TAU); g.fill();

    // Island silhouette
    g.fillStyle = '#14161d';
    g.beginPath();
    g.moveTo(w * 0.50, horizon);
    g.quadraticCurveTo(w * 0.60, horizon - 24, w * 0.68, horizon - 52);
    g.quadraticCurveTo(w * 0.745, horizon - 88, w * 0.82, horizon - 46);
    g.quadraticCurveTo(w * 0.90, horizon - 20, w * 1.02, horizon);
    g.closePath(); g.fill();
    // A palm on the near shore
    g.strokeStyle = '#14161d'; g.lineWidth = 4; g.lineCap = 'round';
    var pxx = w * 0.135, pyy = horizon + 10;
    var bend = Math.sin(titleT * 0.7) * 5;
    g.beginPath(); g.moveTo(pxx, pyy); g.quadraticCurveTo(pxx + bend, pyy - 40, pxx + bend * 1.6, pyy - 74); g.stroke();
    for (var f = 0; f < 5; f++) {
      var fa = -Math.PI / 2 + (f - 2) * 0.55;
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(pxx + bend * 1.6, pyy - 74);
      g.quadraticCurveTo(pxx + bend * 1.6 + Math.cos(fa) * 18, pyy - 80 + Math.sin(fa) * 16,
                         pxx + bend * 1.6 + Math.cos(fa) * 34, pyy - 66 + Math.sin(fa) * 30);
      g.stroke();
    }

    // Sea
    var sea = g.createLinearGradient(0, horizon, 0, h);
    sea.addColorStop(0, '#2a4256');
    sea.addColorStop(0.35, '#1c3346');
    sea.addColorStop(1, '#0d1b28');
    g.fillStyle = sea;
    g.fillRect(0, horizon, w, h - horizon);

    // Sun glitter path, plus rolling swell lines
    for (var r = 0; r < 42; r++) {
      var yy = horizon + Math.pow(r / 42, 1.8) * (h - horizon);
      var amp = 4 + r * 1.3;
      var spread = 18 + r * 5;
      var wob = Math.sin(titleT * 1.5 + r * 0.6);
      g.fillStyle = 'rgba(255,200,140,' + (0.30 * (1 - r / 42)).toFixed(3) + ')';
      g.fillRect(sunX - spread / 2 + wob * amp, yy, spread, 2);
      g.fillStyle = 'rgba(160,200,230,' + (0.10 * (1 - r / 46)).toFixed(3) + ')';
      g.fillRect(0, yy + 1, w, 1);
    }
    for (var s2 = 0; s2 < 9; s2++) {
      var ly = horizon + 14 + s2 * (h - horizon) / 9;
      var off = Math.sin(titleT * 0.9 + s2 * 1.1) * (8 + s2 * 3);
      g.fillStyle = 'rgba(210,235,250,' + (0.05 + s2 * 0.012).toFixed(3) + ')';
      g.fillRect(-40 + off, ly, w + 80, 2);
    }

    // Vignette
    var vg = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(3,5,9,0.72)');
    g.fillStyle = vg;
    g.fillRect(0, 0, w, h);
  }

  /* ============================================ screen wiring ==== */
  function wireTitle() {
    var title = document.getElementById('title');
    var setup = document.getElementById('setup');

    title.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-act]');
      if (btn) {
        ISL.audio.resume();
        ISL.audio.play('click');
        var act = btn.dataset.act;
        if (act === 'new') setup.classList.remove('hidden');
        else if (act === 'continue') doContinue();
        else if (act === 'how') { game.ui.openPanel('how'); }
        else if (act === 'setup-back') setup.classList.add('hidden');
        else if (act === 'setup-start') startNew();
        return;
      }
      var choice = e.target.closest('.choices button');
      if (choice) {
        ISL.audio.resume();
        ISL.audio.play('hover');
        var group = choice.parentNode.dataset.group;
        Array.prototype.forEach.call(choice.parentNode.children, function (c) { c.classList.remove('sel'); });
        choice.classList.add('sel');
        game.settings[group] = choice.dataset.val;
      }
    });

    refreshContinue();
  }

  function refreshContinue() {
    var btn = document.getElementById('btn-continue');
    var peek = ISL.save.peek();
    if (peek && peek.day) {
      btn.disabled = false;
      btn.textContent = 'CONTINUE — DAY ' + peek.day;
    } else {
      btn.disabled = true;
      btn.textContent = 'CONTINUE';
    }
  }

  function hideTitle() {
    document.getElementById('title').classList.add('hidden');
    document.getElementById('setup').classList.add('hidden');
  }

  function startNew() {
    game.ui.fade(true);
    setTimeout(function () {
      hideTitle();
      game.ui.hideEnding();
      game.newGame(game.settings);
      game.ui.fade(false);
    }, 480);
  }

  function doContinue() {
    game.ui.fade(true);
    setTimeout(function () {
      if (game.loadGame()) {
        hideTitle();
        game.ui.hideEnding();
      } else {
        game.ui.toast('That save could not be read.', 'bad');
        refreshContinue();
      }
      game.ui.fade(false);
    }, 480);
  }

  game.toTitle = function () {
    game.state = 'title';
    game.setPaused(true, 'title');
    game.ui.showHUD(false);
    game.ui.hidePrompt();
    game.ui.hideEnding();
    ISL.audio.silenceAmbient();
    document.getElementById('title').classList.remove('hidden');
    refreshContinue();
  };

  function wireEnding() {
    document.getElementById('ending').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-act]');
      if (!btn) return;
      ISL.audio.play('click');
      if (btn.dataset.act === 'again') {
        game.ui.hideEnding();
        startNew();
      } else {
        game.ui.hideEnding();
        game.toTitle();
      }
    });
  }

  /* ==================================================== boot ===== */
  var lastTs = 0;

  function frame(ts) {
    root.requestAnimationFrame(frame);
    var dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;

    if (game.state === 'title') {
      drawTitle(dt);
      ISL.input.endFrame();
      return;
    }

    if (game.state === 'playing') {
      handleKeys();
      if (!game.isPaused()) {
        update(dt);
        // Interaction prompt
        if (game.placement) {
          game.ui.showPrompt('E', 'Place ' + (ISL.STRUCTS[game.placement.id] || {}).label,
            game.placement.valid ? 'Esc to cancel' : (game.placement.reason || ''), !game.placement.valid);
        } else if (game.busy) {
          game.ui.showPrompt('…', game.busy.label, '', true);
        } else {
          game.currentInteract = findInteractable();
          if (game.currentInteract) {
            game.ui.showPrompt('E', game.currentInteract.label, game.currentInteract.sub, game.currentInteract.blocked);
          } else {
            game.ui.hidePrompt();
          }
        }
      }
      if (game.renderer) game.renderer.draw(game.isPaused() ? 0 : dt);
      game.ui.updateHUD(dt);
    } else if (game.state === 'ending') {
      if (game.renderer) game.renderer.draw(0);
    }

    ISL.input.endFrame();
  }

  function boot() {
    game.ui = ISL.createUI(game);
    ISL.input.attachMouse(canvas);

    // Any first gesture unlocks audio.
    var unlock = function () {
      ISL.audio.resume();
      root.removeEventListener('pointerdown', unlock);
      root.removeEventListener('keydown', unlock);
    };
    root.addEventListener('pointerdown', unlock);
    root.addEventListener('keydown', unlock);

    root.addEventListener('resize', function () {
      if (game.renderer) game.renderer.resize();
    });
    document.addEventListener('visibilitychange', function () {
      // Never let the world run on while the tab is hidden.
      if (document.hidden) game.setPaused(true, 'hidden');
      else game.setPaused(false, 'hidden');
    });

    // Bus wiring
    game.bus.on('toast', function (d) { game.ui.toast(d.text, d.kind); });
    game.bus.on('structureBuilt', function (d) {
      game.crafting.onStructureBuilt(d.structure.structureId);
    });
    game.bus.on('recipeUnlocked', function (d) {
      ISL.audio.play('unlock');
      game.ui.toast('New recipe: ' + d.recipe.name, 'good');
    });
    game.bus.on('playerHurt', function (d) {
      ISL.audio.play('hurt');
      game.renderer.shake(6);
      game.renderer.particles.burst(game.player.x, game.player.y - 16, 8, {
        color: ['#c0392b', '#e0524a'], speed: 80, life: 0.5, size: 3, gravity: 220
      });
    });
    game.bus.on('animalKilled', function (d) {
      game.player.stats.animalsKilled++;
      ISL.audio.play('beast');
      d.loot.forEach(function (row) { game.give(row[0], row[1]); });
      game.renderer.particles.burst(d.animal.x, d.animal.y - 10, 12, {
        color: ['#c0392b', '#8e2338'], speed: 90, life: 0.6, size: 3, gravity: 240
      });
    });
    game.bus.on('lightning', function () {
      ISL.audio.play('thunder');
      game.renderer.shake(5);
    });
    game.bus.on('dayChanged', function (d) {
      game.save();
      if (d.day === 25) {
        game.ui.dialog({
          kicker: 'Day 25', title: 'The Storm Is Getting Closer',
          lines: [
            'The barometer in your head has been falling for two days. The birds went quiet this morning and have not started again.',
            'Whatever you are going to build, build it now.'
          ]
        });
      } else if (d.day === 29) {
        game.ui.objective('Day 29', 'One day left');
      } else if (d.day <= 30) {
        game.ui.objective('Day ' + d.day, (31 - d.day) + ' days remain');
      }
      // Having survived a night unaided, the idea of a shelter suggests itself.
      if (d.day >= 2) game.crafting.unlock('shelter');
    });
    game.bus.on('secretFound', function (d) {
      if (d.count === 9) {
        setTimeout(function () {
          game.ui.toast('You think you understand what this island is for.', 'secret');
        }, 2000);
      }
    });

    wireTitle();
    wireEnding();
    game.ui.setMuteIcon(ISL.audio.muted);
    game.setPaused(true, 'title');
    game.running = true;
    root.requestAnimationFrame(frame);
  }

  /* ================================================== debug API ==
     Used by the automated playthrough harness in tests/. Harmless in
     normal play — it only exposes what the game already does. */
  game.debug = {
    give: function (id, n) { return game.player.inv.add(id, n || 1); },
    unlockAll: function () { game.crafting.recipes.forEach(function (r) { game.crafting.unlock(r.id, true); }); },
    teleport: function (x, y) { game.player.x = x; game.player.y = y; game.renderer.snapCamera(game.player, game.world.map()); },
    teleportTo: function (locId) {
      var L = game.world.loc(locId);
      if (L) game.debug.teleport(L.x, L.y);
      return !!L;
    },
    setMap: function (id) {
      if (!game.world.maps[id]) return false;
      game.world.cur = id;
      return true;
    },
    skipHours: function (h) { game.clock.advanceHours(h); },
    setDay: function (d) { game.clock.day = d; },
    discoverAll: function () { ISL.SECRETS.forEach(function (s) { game.story.discover(s.id); }); },
    findAllLocations: function () {
      game.world.locations.forEach(function (L) {
        L.found = true;
        game.world.markExplored(game.world.maps.overworld, L.x, L.y, L.r + 4);
        game.crafting.onLocationFound(L.id);
      });
    },
    place: function (id, dx, dy) {
      var p = game.player;
      var s = game.camp.build(game.world.map(), id, p.x + (dx || 30), p.y + (dy || 0));
      return !!s;
    },
    ending: function (t) { game.triggerEnding(t); },
    state: function () {
      return {
        state: game.state, day: game.clock && game.clock.day,
        hours: game.clock && game.clock.hours,
        hp: game.player && game.player.hp,
        hunger: game.player && game.player.hunger,
        thirst: game.player && game.player.thirst,
        stamina: game.player && game.player.stamina,
        secrets: game.story && game.story.secretCount(),
        map: game.world && game.world.cur,
        x: game.player && game.player.x, y: game.player && game.player.y,
        ending: game.endingShown,
        paused: game.isPaused(),
        placement: game.placement && game.placement.id,
        busy: game.busy && game.busy.kind
      };
    },
    interact: function () {
      var t = findInteractable();
      if (t && t.act) { t.act(); return t.label; }
      return t ? 'BLOCKED: ' + t.label : null;
    },
    peekInteract: function () {
      var t = findInteractable();
      return t ? { label: t.label, sub: t.sub, blocked: !!t.blocked } : null;
    },
    nearestNode: function (type) {
      var map = game.world.map(), best = null, bd = Infinity;
      map.nodes.forEach(function (n) {
        if (n.dead || (type && n.type !== type)) return;
        var d = U.dist(n.x, n.y, game.player.x, game.player.y);
        if (d < bd) { bd = d; best = n; }
      });
      return best ? { x: best.x, y: best.y, type: best.type, dist: bd } : null;
    },
    confirmPlacement: confirmPlacement,
    forceUpdate: function (dt) { update(dt || 0.016); }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

})(window);
