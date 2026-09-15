/* =============================================================
   30-DAY ISLAND — crafting.js
   Recipes, the unlock ladder, and timed crafting.

   You start knowing almost nothing. Recipes arrive through play —
   picking up an unfamiliar material, reaching a new place, reading
   somebody else's notes — so the crafting screen fills in as a
   record of what you have worked out.
   ============================================================= */
(function (root) {
  'use strict';
  var ISL = root.ISL;
  var U = ISL.util;

  // cost: [[itemId, qty], ...]
  // out:  {item, qty} for inventory items, or {structure: id} to build.
  // needs: station tags that must be nearby ('fire', 'bench').
  // time: seconds of crafting animation — meaningful things take a moment.
  var RECIPES = [
    /* ------------------------------------------------ tools */
    { id: 'stone_knife', name: 'Stone Knife', cat: 'tools', start: true, time: 1.4,
      cost: [['wood', 1], ['stone', 1], ['fiber', 1]], out: { item: 'stone_knife', qty: 1 },
      desc: 'Cuts fibre and opens coconuts. The first thing anyone makes.' },
    { id: 'stone_axe', name: 'Stone Axe', cat: 'tools', time: 2.6,
      cost: [['wood', 3], ['stone', 2], ['fiber', 2]], out: { item: 'stone_axe', qty: 1 },
      desc: 'Fells trees properly. Without one you are only stripping bark.' },
    { id: 'stone_pickaxe', name: 'Stone Pickaxe', cat: 'tools', time: 2.6,
      cost: [['wood', 3], ['stone', 3], ['fiber', 2]], out: { item: 'stone_pickaxe', qty: 1 },
      desc: 'Breaks rock, ore and the rubble in old passages.' },
    { id: 'spear', name: 'Spear', cat: 'tools', time: 2.2,
      cost: [['wood', 2], ['flint', 1], ['fiber', 2]], out: { item: 'spear', qty: 1 },
      desc: 'Reach and stopping power, for when running is not working.' },
    { id: 'torch', name: 'Torch', cat: 'tools', time: 1.2,
      cost: [['wood', 1], ['fiber', 1], ['resin', 1]], out: { item: 'torch', qty: 1 },
      desc: 'Light enough to explore by. Burns down while you hold it.' },
    { id: 'shovel', name: 'Shovel', cat: 'tools', time: 2.6,
      cost: [['wood', 2], ['metal_scrap', 1], ['fiber', 2]], out: { item: 'shovel', qty: 1 },
      desc: 'Turns disturbed earth into whatever somebody buried there.' },
    { id: 'fishing_rod', name: 'Fishing Rod', cat: 'tools', time: 2.8,
      cost: [['wood', 3], ['fiber', 2], ['metal_scrap', 1]], out: { item: 'fishing_rod', qty: 1 },
      desc: 'A reliable meal from any deep water, if you have the patience.' },
    { id: 'waterskin', name: 'Waterskin', cat: 'tools', time: 2.4,
      cost: [['hide', 1], ['fiber', 2]], out: { item: 'waterskin', qty: 1 },
      desc: 'Carries water away from the lake, which is most of the problem solved.' },

    /* ------------------------------------------- materials */
    { id: 'rope', name: 'Rope', cat: 'materials', start: true, time: 1.6,
      cost: [['fiber', 5]], out: { item: 'rope', qty: 1 },
      desc: 'Five handfuls of fibre, laid and twisted.' },
    { id: 'woven_cloth', name: 'Woven Cloth', cat: 'materials', time: 2.4,
      cost: [['fiber', 10]], out: { item: 'cloth', qty: 1 },
      desc: 'Coarse, slow to make, but it means you never truly run out.' },
    { id: 'charcoal', name: 'Charcoal', cat: 'materials', time: 2.6, needs: ['fire'],
      cost: [['wood', 3]], out: { item: 'charcoal', qty: 2 },
      desc: 'Wood banked down and smothered. The heart of a water filter.' },

    /* -------------------------------------------- medicine */
    { id: 'bandage', name: 'Bandage', cat: 'medicine', time: 1.6,
      cost: [['cloth', 1], ['fiber', 2]], out: { item: 'bandage', qty: 2 },
      desc: 'Clean strips, rolled. Better to have them before you need them.' },
    { id: 'salve', name: 'Herbal Salve', cat: 'medicine', time: 2.0,
      cost: [['herb', 2], ['resin', 1]], out: { item: 'salve', qty: 2 },
      desc: 'Draws out a sickness. The taste is its own punishment.' },

    /* ------------------------------------------- cooking */
    { id: 'cook_fish', name: 'Cooked Fish', cat: 'cooking', time: 2.6, needs: ['fire'],
      cost: [['raw_fish', 1]], out: { item: 'cooked_fish', qty: 1 },
      desc: 'Spitted over the coals until the skin blackens.' },
    { id: 'cook_meat', name: 'Cooked Meat', cat: 'cooking', time: 3.0, needs: ['fire'],
      cost: [['raw_meat', 1]], out: { item: 'cooked_meat', qty: 1 },
      desc: 'Seared through. Worth the wood it costs.' },
    { id: 'boil_water', name: 'Boiled Water', cat: 'cooking', time: 2.6, needs: ['fire'],
      cost: [['water_dirty', 1]], out: { item: 'water_clean', qty: 1 },
      desc: 'Rolling boil kills whatever the river was carrying.' },

    /* ----------------------------------------------- camp */
    { id: 'campfire', name: 'Campfire', cat: 'camp', start: true, time: 3.0,
      cost: [['wood', 5], ['stone', 3]], out: { structure: 'campfire' },
      desc: 'Heat, light, cooking, and something to sit beside after dark.' },
    { id: 'shelter', name: 'Shelter', cat: 'camp', time: 7.0,
      cost: [['wood', 12], ['fiber', 8], ['leaf', 6], ['cloth', 2]], out: { structure: 'shelter' },
      desc: 'Somewhere to sleep through the night instead of surviving it.' },
    { id: 'storage_chest', name: 'Storage Chest', cat: 'camp', time: 4.5,
      cost: [['wood', 8], ['rope', 2]], out: { structure: 'storage_chest' },
      desc: 'Twenty slots that do not have to travel on your back.' },
    { id: 'water_collector', name: 'Water Collector', cat: 'camp', time: 4.5,
      cost: [['wood', 4], ['leaf', 4], ['cloth', 1]], out: { structure: 'water_collector' },
      desc: 'A stretched sheet and a basin. Rain does the rest.' },
    { id: 'water_filter', name: 'Water Filter', cat: 'camp', time: 5.0,
      cost: [['stone', 5], ['fiber', 2], ['charcoal', 1]], out: { structure: 'water_filter' },
      desc: 'Sand, fibre and charcoal in a stone column. Murky in, clean out.' },
    { id: 'cooking_station', name: 'Cooking Station', cat: 'camp', time: 5.5,
      cost: [['wood', 6], ['stone', 4], ['metal_scrap', 1]], out: { structure: 'cooking_station' },
      desc: 'A proper grill. Cooks more at once and wastes less.' },

    /* --------------------------------------------- escape */
    { id: 'signal_fire', name: 'Signal Fire', cat: 'escape', time: 11.0,
      cost: [['wood', 15], ['stone', 8], ['cloth', 3], ['resin', 2]], out: { structure: 'signal_fire' },
      desc: 'A pyre big enough to be seen from the shipping lane. Useless without someone listening.' },
    { id: 'raft', name: 'Raft', cat: 'escape', time: 18.0,
      cost: [['wood', 25], ['fiber', 10], ['rope', 5], ['metal_scrap', 4]], out: { structure: 'raft' },
      desc: 'Lashed logs and a scavenged rudder. It will float. Probably.' }
  ];

  var BY_ID = Object.create(null);
  RECIPES.forEach(function (r) {
    r.time = r.time || 1.5;
    r.needs = r.needs || [];
    BY_ID[r.id] = r;
  });

  var CATS = [
    { id: 'tools', label: 'Tools' },
    { id: 'materials', label: 'Materials' },
    { id: 'cooking', label: 'Cooking' },
    { id: 'medicine', label: 'Medicine' },
    { id: 'camp', label: 'Camp' },
    { id: 'escape', label: 'Escape' }
  ];

  /* ------------------------------------------------- unlock ladder */
  // Most unlocks are reactive: pick up flint and you work out the spear.
  // Everything here is also reachable through story beats, so no recipe
  // can be permanently missed.
  var UNLOCK_ON_ITEM = {
    stone: ['stone_axe'],
    flint: ['spear', 'stone_pickaxe'],
    resin: ['torch'],
    herb: ['salve'],
    hide: ['waterskin'],
    cloth: ['bandage', 'woven_cloth'],
    metal_scrap: ['shovel', 'fishing_rod'],
    leaf: ['water_collector']
  };
  // Building something teaches you what it makes possible: you do not
  // work out how to cook until you have a fire to cook on.
  var UNLOCK_ON_STRUCTURE = {
    campfire: ['cook_fish', 'cook_meat', 'boil_water', 'charcoal', 'shelter'],
    cooking_station: ['cook_fish', 'cook_meat', 'boil_water', 'charcoal'],
    shelter: ['storage_chest'],
    water_filter: ['boil_water']
  };
  var UNLOCK_ON_LOCATION = {
    stone_flats: ['stone_pickaxe'],
    ruined_camp: ['shovel', 'fishing_rod', 'storage_chest'],
    lake: ['water_filter'],
    mountain: ['signal_fire'],
    forest: ['shelter'],
    rock_hollow: ['stone_pickaxe']
  };

  ISL.createCrafting = function (bus) {
    var CR = {
      known: Object.create(null),
      recipes: RECIPES,
      cats: CATS,
      // active craft job
      job: null
    };

    RECIPES.forEach(function (r) { if (r.start) CR.known[r.id] = true; });

    CR.get = function (id) { return BY_ID[id] || null; };
    CR.isKnown = function (id) { return !!CR.known[id]; };
    CR.knownCount = function () { return Object.keys(CR.known).length; };

    /** Learn a recipe. Returns true if it was actually new. */
    CR.unlock = function (id, quiet) {
      if (!BY_ID[id] || CR.known[id]) return false;
      CR.known[id] = true;
      if (!quiet) bus.emit('recipeUnlocked', { id: id, recipe: BY_ID[id] });
      return true;
    };

    CR.unlockMany = function (ids, quiet) {
      var any = false;
      (ids || []).forEach(function (id) { if (CR.unlock(id, quiet)) any = true; });
      return any;
    };

    CR.onItemSeen = function (itemId) { CR.unlockMany(UNLOCK_ON_ITEM[itemId]); };
    CR.onLocationFound = function (locId) { CR.unlockMany(UNLOCK_ON_LOCATION[locId]); };
    CR.onStructureBuilt = function (structId) { CR.unlockMany(UNLOCK_ON_STRUCTURE[structId]); };

    /** Which cost lines the player can/cannot meet right now. */
    CR.costStatus = function (r, inv) {
      return r.cost.map(function (c) {
        var have = inv.count(c[0]);
        return { id: c[0], need: c[1], have: have, ok: have >= c[1] };
      });
    };

    CR.canCraft = function (r, inv, stations) {
      if (!r) return { ok: false, reason: 'Unknown recipe' };
      if (!CR.known[r.id]) return { ok: false, reason: 'Not discovered' };
      for (var i = 0; i < r.needs.length; i++) {
        if (!stations || stations.indexOf(r.needs[i]) < 0) {
          return { ok: false, reason: r.needs[i] === 'fire' ? 'Needs a fire' : 'Needs ' + r.needs[i] };
        }
      }
      var st = CR.costStatus(r, inv);
      for (var j = 0; j < st.length; j++) {
        if (!st[j].ok) return { ok: false, reason: 'Not enough ' + ISL.items.name(st[j].id) };
      }
      // Inventory-bound results need somewhere to go.
      if (r.out.item && inv.isFull() && inv.count(r.out.item) === 0) {
        return { ok: false, reason: 'Inventory full' };
      }
      return { ok: true };
    };

    /**
     * Begin a craft. Materials are taken up front so they cannot be
     * spent twice, and refunded if the job is cancelled.
     */
    CR.begin = function (r, inv, stations) {
      var chk = CR.canCraft(r, inv, stations);
      if (!chk.ok) return chk;
      r.cost.forEach(function (c) { inv.remove(c[0], c[1]); });
      CR.job = { recipe: r, t: 0, dur: r.time, taken: r.cost.map(function (c) { return [c[0], c[1]]; }) };
      bus.emit('craftStarted', { recipe: r });
      return { ok: true };
    };

    CR.cancel = function (inv) {
      if (!CR.job) return;
      CR.job.taken.forEach(function (c) { inv.add(c[0], c[1]); });
      bus.emit('craftCancelled', { recipe: CR.job.recipe });
      CR.job = null;
    };

    /** Advance the active job. Returns the finished recipe, or null. */
    CR.update = function (dt, inv) {
      if (!CR.job) return null;
      CR.job.t += dt;
      if (CR.job.t < CR.job.dur) return null;
      var r = CR.job.recipe;
      CR.job = null;
      if (r.out.item) {
        var left = inv.add(r.out.item, r.out.qty);
        if (left > 0) bus.emit('toast', { text: 'Inventory full — ' + left + ' lost', kind: 'warn' });
      }
      bus.emit('craftFinished', { recipe: r });
      return r;
    };

    CR.serialize = function () { return { known: Object.keys(CR.known) }; };
    CR.restore = function (d) {
      if (!d) return;
      CR.known = Object.create(null);
      (d.known || []).forEach(function (id) { if (BY_ID[id]) CR.known[id] = true; });
      RECIPES.forEach(function (r) { if (r.start) CR.known[r.id] = true; });
    };

    return CR;
  };

  ISL.RECIPES = RECIPES;
  ISL.RECIPE_CATS = CATS;

})(window);
