/* =============================================================
   30-DAY ISLAND — camp.js
   Placeable structures: fire, shelter, storage, water, and the two
   things that can actually get you off the island.

   Fuel and fill rates are measured in IN-GAME hours, so choosing a
   short or long day changes the pace of the game without secretly
   changing its balance.
   ============================================================= */
(function (root) {
  'use strict';
  var ISL = root.ISL;
  var U = ISL.util;
  var TILE = 32;

  var STRUCTS = {
    campfire: {
      label: 'Campfire', w: 34, h: 30, solidR: 12, blocks: true,
      station: ['fire'], light: 150, fuelMax: 9, warmth: true,
      place: 'dry', desc: 'Burns wood for heat, light and cooking.'
    },
    cooking_station: {
      label: 'Cooking Station', w: 42, h: 34, solidR: 15, blocks: true,
      station: ['fire'], light: 110, fuelMax: 14, cookBonus: true,
      place: 'dry', desc: 'A built grill. Holds more fuel and cooks cleaner.'
    },
    shelter: {
      label: 'Shelter', w: 62, h: 52, solidR: 20, blocks: true,
      sleep: true, rainCover: 120,
      place: 'dry', desc: 'Sleep here to pass the night.'
    },
    storage_chest: {
      label: 'Storage Chest', w: 34, h: 26, solidR: 12, blocks: true,
      storage: 20,
      place: 'dry', desc: 'Keeps what you cannot carry.'
    },
    water_collector: {
      label: 'Water Collector', w: 40, h: 36, solidR: 14, blocks: true,
      collect: true, capacity: 4,
      place: 'dry', desc: 'Catches rain as clean water.'
    },
    water_filter: {
      label: 'Water Filter', w: 34, h: 40, solidR: 13, blocks: true,
      filter: true,
      place: 'dry', desc: 'Turns murky water clean, one container at a time.'
    },
    signal_fire: {
      label: 'Signal Fire', w: 64, h: 60, solidR: 22, blocks: true,
      station: [], light: 340, beacon: true, fuelMax: 24,
      place: 'high', desc: 'Light it and hope somebody is looking this way.'
    },
    raft: {
      label: 'Raft', w: 74, h: 58, solidR: 0, blocks: false,
      launch: true,
      place: 'shore', desc: 'Ready to launch. Whether that is wise is another question.'
    },
    // Placed by the story rather than crafted.
    radio: {
      label: 'Field Radio', w: 44, h: 36, solidR: 14, blocks: true,
      radio: true, place: 'any', desc: 'A survivor\'s transmitter. Dead, but not beyond help.'
    }
  };

  var nextStructId = 1;

  ISL.createCamp = function (world, clock, bus) {
    var CAMP = {};

    /* ------------------------------------------------ placement ---- */
    /**
     * Can `id` be built at this spot? Returns {ok, reason}. Kept
     * deliberately forgiving except where it matters (rafts need the
     * shore; a signal fire needs to be seen).
     */
    CAMP.canPlace = function (map, id, x, y) {
      var def = STRUCTS[id];
      if (!def) return { ok: false, reason: 'Unknown structure' };
      var tdef = world.defAtPx(map, x, y);

      if (def.place === 'shore') {
        if (tdef.name !== 'sand' && tdef.name !== 'packed sand') return { ok: false, reason: 'Must be built on the beach' };
        if (!nearWater(map, x, y, 3)) return { ok: false, reason: 'Must be at the water\'s edge' };
      } else if (def.place === 'high') {
        if (tdef.solid || tdef.wet) return { ok: false, reason: 'Needs solid dry ground' };
        if (map.interior) return { ok: false, reason: 'Nobody will see it down here' };
      } else if (def.place !== 'any') {
        if (tdef.solid) return { ok: false, reason: 'Blocked' };
        if (tdef.wet) return { ok: false, reason: 'Too wet' };
      }

      // Don't let structures overlap each other or block a cave mouth.
      var near = world.query(map, x, y, 46);
      for (var i = 0; i < near.length; i++) {
        var o = near[i];
        var rr = (o.solidR || 12) + (def.solidR || 12) - 6;
        if (o.structureId || (o.type && ISL.worldConst.NODES[o.type] && ISL.worldConst.NODES[o.type].blocks)) {
          if (U.dist2(o.x, o.y, x, y) < rr * rr) return { ok: false, reason: 'Not enough room' };
        }
      }
      for (var p = 0; p < map.portals.length; p++) {
        if (U.dist2(map.portals[p].x, map.portals[p].y, x, y) < 44 * 44) {
          return { ok: false, reason: 'Too close to the entrance' };
        }
      }
      return { ok: true };
    };

    function nearWater(map, x, y, tiles) {
      var tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
      for (var oy = -tiles; oy <= tiles; oy++) {
        for (var ox = -tiles; ox <= tiles; ox++) {
          var d = world.tileAt(map, tx + ox, ty + oy);
          var def = ISL.worldConst.TILEDEF[d];
          if (def.wet && def.name !== 'river' && def.name !== 'marsh') return true;
        }
      }
      return false;
    }

    CAMP.build = function (map, id, x, y) {
      var def = STRUCTS[id];
      var st = {
        structureId: id, id: nextStructId++, def: def, label: def.label,
        x: x, y: y, r: Math.max(def.w, def.h) / 2,
        solidR: def.solidR, blocks: def.blocks,
        map: map.id,
        fuel: 0, lit: false, water: 0, built: clock.absDay(),
        hp: 100, anim: Math.random() * 10
      };
      if (def.storage) st.store = ISL.createInventory(def.storage);
      if (def.radio) { st.repaired = false; st.contacted = false; }
      world.addStructure(map, st);
      bus.emit('structureBuilt', { structure: st });
      return st;
    };

    /* ------------------------------------------------- station tags */
    /** Which crafting stations are available at (x,y). */
    CAMP.stationsAt = function (map, x, y) {
      var tags = [];
      var near = world.query(map, x, y, 96);
      for (var i = 0; i < near.length; i++) {
        var s = near[i];
        if (!s.structureId) continue;
        var d = s.def;
        if (d.station && d.station.length && s.lit) {
          d.station.forEach(function (t) { if (tags.indexOf(t) < 0) tags.push(t); });
        }
      }
      return tags;
    };

    /** Total light contributed by lit structures, for the renderer. */
    CAMP.lightsOn = function (map) {
      var out = [];
      for (var i = 0; i < map.structures.length; i++) {
        var s = map.structures[i];
        if (s.lit && s.def.light) out.push(s);
      }
      return out;
    };

    /* ------------------------------------------------------- update */
    CAMP.update = function (dt, player) {
      var hps = clock.hoursPerSec();
      var hoursDt = dt * hps;
      var weather = clock.weather;
      var raining = weather === 'rain' || weather === 'storm';

      for (var mid in world.maps) {
        var map = world.maps[mid];
        for (var i = 0; i < map.structures.length; i++) {
          var s = map.structures[i];
          s.anim += dt;

          // --- fires burn fuel
          if (s.lit && s.def.fuelMax) {
            s.fuel -= hoursDt;
            if (s.fuel <= 0) {
              s.fuel = 0; s.lit = false;
              if (mid === world.cur) bus.emit('toast', { text: s.label + ' burned out', kind: 'warn' });
            }
          }

          // --- storms put fires out unless something covers them
          if (s.lit && weather === 'storm' && mid === 'overworld' && !map.interior) {
            s.stormT = (s.stormT || 0) + hoursDt;
            if (s.stormT > 0.55) {
              s.stormT = 0;
              var covered = hasCover(map, s.x, s.y);
              if (!covered && Math.random() < 0.45) {
                s.lit = false;
                if (mid === world.cur) bus.emit('toast', { text: 'The storm put out your ' + s.label.toLowerCase(), kind: 'warn' });
                bus.emit('fireDoused', { structure: s });
              }
            }
          }

          // --- rain fills collectors
          if (s.def.collect && raining && mid === 'overworld') {
            s.water = Math.min(s.def.capacity, s.water + hoursDt * (weather === 'storm' ? 1.1 : 0.7));
          }

          // --- storms damage light structures
          if (weather === 'storm' && mid === 'overworld' && s.structureId === 'shelter') {
            s.hp = Math.max(30, s.hp - hoursDt * 0.8);
          }
        }
      }
    };

    function hasCover(map, x, y) {
      var near = world.query(map, x, y, 120);
      for (var i = 0; i < near.length; i++) {
        if (near[i].structureId === 'shelter') return true;
      }
      return false;
    }
    CAMP.hasCover = hasCover;

    /** Is the player standing under shelter right now? */
    CAMP.playerSheltered = function (map, x, y) {
      var near = world.query(map, x, y, 70);
      for (var i = 0; i < near.length; i++) {
        if (near[i].structureId === 'shelter') return true;
      }
      return false;
    };

    /** Nearest lit fire within radius, used for warmth and for stalkers. */
    CAMP.nearFire = function (map, x, y, r) {
      var near = world.query(map, x, y, r || 150);
      for (var i = 0; i < near.length; i++) {
        var s = near[i];
        if (s.structureId && s.lit && s.def.light) return s;
      }
      return null;
    };

    CAMP.addFuel = function (s, wood) {
      if (!s.def.fuelMax) return false;
      var per = s.structureId === 'signal_fire' ? 1.4 : 1.0;
      s.fuel = Math.min(s.def.fuelMax, s.fuel + wood * per);
      return true;
    };

    CAMP.light = function (s) {
      if (!s.def.fuelMax || s.fuel <= 0) return false;
      s.lit = true;
      bus.emit('fireLit', { structure: s });
      return true;
    };

    /* -------------------------------------------------- serialize */
    CAMP.serialize = function () {
      var out = [];
      for (var mid in world.maps) {
        world.maps[mid].structures.forEach(function (s) {
          out.push({
            structureId: s.structureId, map: mid, x: s.x, y: s.y,
            fuel: s.fuel, lit: s.lit, water: s.water, hp: s.hp,
            built: s.built, repaired: s.repaired, contacted: s.contacted,
            store: s.store ? s.store.serialize() : null
          });
        });
      }
      return out;
    };

    CAMP.restore = function (arr) {
      for (var mid in world.maps) world.maps[mid].structures.length = 0;
      (arr || []).forEach(function (d) {
        var map = world.mapById(d.map);
        if (!map || !STRUCTS[d.structureId]) return;
        var s = CAMP.build(map, d.structureId, d.x, d.y);
        s.fuel = d.fuel || 0; s.lit = !!d.lit; s.water = d.water || 0;
        s.hp = d.hp === undefined ? 100 : d.hp;
        s.built = d.built || 1;
        if (d.repaired !== undefined) s.repaired = d.repaired;
        if (d.contacted !== undefined) s.contacted = d.contacted;
        if (s.store && d.store) s.store.restore(d.store);
      });
      world.reindex();
    };

    CAMP.find = function (structureId, mapId) {
      var map = world.mapById(mapId || 'overworld');
      for (var i = 0; i < map.structures.length; i++) {
        if (map.structures[i].structureId === structureId) return map.structures[i];
      }
      return null;
    };
    CAMP.findAny = function (structureId) {
      for (var mid in world.maps) {
        var f = CAMP.find(structureId, mid);
        if (f) return f;
      }
      return null;
    };

    return CAMP;
  };

  ISL.STRUCTS = STRUCTS;

})(window);
