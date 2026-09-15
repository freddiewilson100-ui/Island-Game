/* =============================================================
   30-DAY ISLAND — story.js
   Secrets, environmental storytelling, random events and endings.

   The island explains itself only to someone who goes looking. Notes
   are fragments; nothing states the truth outright until the player
   has assembled enough of it themselves.
   ============================================================= */
(function (root) {
  'use strict';
  var ISL = root.ISL;
  var U = ISL.util;
  var TILE = 32;

  /* ==================================================================
     Secrets — twelve of them. Nine are needed for the true ending,
     which means a player must go well past mere survival.
     ================================================================== */
  var SECRETS = [
    { id: 'wreck_log', title: "Your Own Logbook", where: 'Shipwreck Beach',
      text: ["The last page you wrote is still legible.",
             "\"03:40 — compass useless. Needle turning slow circles, all night. Saw a harbour light off the port bow and steered for it. There is no harbour on this chart.\"",
             "You do not remember writing the last line."] },
    { id: 'camp_journal', title: "A Stranger's Journal", where: 'Ruined Camp',
      text: ["The handwriting is small and very controlled.",
             "\"Day 61. I have stopped counting properly. The days do not arrive in order any more, or I do not.\"",
             "\"There was a raft. I finished it on day 44. I woke on day 45 on this beach with the rope still in my hands.\""] },
    { id: 'camp_warning', title: "Pinned Above the Cot", where: 'Ruined Camp',
      text: ["A page torn from the same journal, driven into the post with a fishing hook.",
             "\"The storms always come from the north. If you're reading this, don't trust the lights.\"",
             "Underneath, pressed so hard it tore the paper: \"THEY ARE NOT A SHIP.\""] },
    { id: 'summit_note', title: "Weighted Under a Stone", where: 'Mount Vela',
      text: ["A scrap held down against the wind by a flat grey stone.",
             "\"From up here I have counted seven wrecks in nine years. Two of them arrived on the same night.\"",
             "\"The island is not large enough for seven wrecks. I have looked. The others are not on the beaches.\""] },
    { id: 'watchers_stones', title: "The Watchers", where: 'The Watchers',
      text: ["Seven standing stones in a rough circle, each carved with a face worn almost smooth.",
             "Six of them look out to sea.",
             "The seventh has been turned to face inward, toward the mountain. The soil around its base was disturbed a long time ago, and by hand."] },
    { id: 'cave_figures', title: "Figures on the Wall", where: 'The Deep Hollow',
      text: ["Ochre figures, dozens of them, walking in a line down into the dark.",
             "Each one carries something small and bright.",
             "The line does not come back up. At the end of it the wall is simply blank, and the blankness has been carefully painted."] },
    { id: 'cave_order', title: "Four Marks", where: 'The Deep Hollow',
      text: ["Four symbols cut deep into the rock, in a deliberate sequence.",
             "The wave. The peak. The flame. The open eye.",
             "Beneath them, four cold braziers stand in a different order entirely. Someone wanted this to require thought."] },
    { id: 'keeper_ledger', title: "The Keeper's Ledger", where: 'The Deep Hollow',
      text: ["A bound ledger, dry despite everything, resting on a stone lectern.",
             "It is a list of names and dates. The earliest entry is in a script you cannot read. There are forty-one.",
             "The last reads: M. ARDELEAN — arrived, tended, relieved. The word 'relieved' has been added in different ink, and not by him."] },
    { id: 'radio_log', title: "What the Radio Heard", where: 'Ruined Camp',
      text: ["With power restored, the set replays what its memory still holds.",
             "Three mayday calls, in three voices, across eleven years. Each one reports a harbour light dead ahead.",
             "None of the three vessels was ever logged as missing. According to the shore station, they all arrived safely."] },
    { id: 'nameless_grave', title: "A Grave Without a Name", where: 'Hidden Beach',
      text: ["A low mound of white stones above the tideline, well made and long tended.",
             "There is no marker and no name. A brass compass has been pressed into the sand at its head.",
             "The needle points steadily at the mountain. It does not waver at all."] },
    { id: 'star_metal', title: "Still Warm", where: 'The Island',
      text: ["The fragment is heavier than it should be and warm hours after it fell.",
             "Where it split, the interior is the same dull glassy grey as the standing stones.",
             "The island did not make the stones. Something delivered them."] },
    { id: 'the_lights', title: "The Lights", where: 'The north shore, after dark',
      text: ["Out past the shelf, three lights ride the water in a slow line, at the height a harbour would be.",
             "They hold position against the swell, which nothing at anchor does.",
             "While you watch, the middle one goes out, and comes back on the other side of the other two."] }
  ];

  var SECRET_BY_ID = Object.create(null);
  SECRETS.forEach(function (s) { SECRET_BY_ID[s.id] = s; });

  /* ==================================================================
     Endings
     ================================================================== */
  var ENDINGS = {
    raft: {
      id: 'raft', title: 'THE OPEN WATER', kind: 'escape', tone: 'good',
      lines: [
        "You push off at first light with the tide running out, and the island lets you go.",
        "For an hour you can still see the mountain. Then there is only the line where the water stops and the sky starts.",
        "On the third day a trawler out of a port you have never heard of picks you up. They ask where you came from and you point back the way you came, at nothing at all.",
        "The chart they show you has no island on it. You stop mentioning it after a while. You keep the compass in a drawer, and you do not look at it."
      ]
    },
    rescue: {
      id: 'rescue', title: 'CONTACT', kind: 'escape', tone: 'good',
      lines: [
        "The set crackles and a voice comes through it — bored, professional, astonishingly ordinary.",
        "You give your position twice. You light the pyre, and the column of smoke goes up so straight and so black that you laugh at it.",
        "The cutter comes in at dusk with its searchlight sweeping the beach. The crew are kind and a little baffled. They have been passing this water for years.",
        "Someone asks, offhand, about the lights people report out here. You say nothing. Behind you, on the mountain, something that is not your signal fire is burning."
      ]
    },
    mystery: {
      id: 'mystery', title: 'THE SEVENTH STONE', kind: 'escape', tone: 'true',
      lines: [
        "You set the crystal into the hollow at the seventh stone's base — the one that was turned to face the mountain, by a hand like yours, for a reason like yours.",
        "The Watchers take a breath they have been holding for a very long time.",
        "Out past the shelf, the lights go out. All three of them, one after another, and then the whole northern water is simply dark, and a dark sea is the most ordinary thing in the world.",
        "The ledger is in your pack. Forty-one names, and beneath them a space that will now stay empty.",
        "Three days later a freighter passes close enough to see your fire — a real fire, throwing real smoke, seen by real people who were never meant to come this way and now can.",
        "You do not tell them what you shut off. But you take the ledger with you, and every one of those forty-one names goes home."
      ]
    },
    lights: {
      id: 'lights', title: "DON'T TRUST THE LIGHTS", kind: 'escape', tone: 'dark',
      lines: [
        "You set the crystal into the hollow because it fits, and because you are out of days, and because you do not yet understand what you are holding.",
        "The Watchers wake. Out on the water the lights brighten — not three now, but a whole harbour's worth, warm and yellow and close enough to smell woodsmoke.",
        "You have never seen anything so welcoming. You are already walking toward the shore.",
        "Somewhere behind you a ledger lies open on a stone lectern, and a new line is being added in ink that is not quite dry.",
        "In the morning the beach is empty and very clean, and out past the shelf the lights ride the swell in a slow line, patient as anything, waiting for the next boat that steers for harbour."
      ]
    },
    survived: {
      id: 'survived', title: 'THIRTY DAYS', kind: 'stay', tone: 'neutral',
      lines: [
        "The storm that has been walking toward you all week finally arrives, and it is not a storm so much as a decision.",
        "You get through it, because getting through things is the one skill this island has actually taught you.",
        "In the morning the beach is rearranged and the sea is flat and innocent, and you are still here, and there is wood to gather.",
        "You start counting again from one. It is not an ending. It is what the last one did too."
      ]
    },
    death: {
      id: 'death', title: 'THE ISLAND KEEPS YOU', kind: 'death', tone: 'dark',
      lines: [
        "The island does not take anything from you quickly. It simply waits, and lets the arithmetic finish.",
        "Somewhere above the tideline the wind moves the palms, and the tide comes in and goes out, and comes in again.",
        "In time somebody else will wake on this beach with salt in their mouth and no idea what day it is.",
        "They will find your camp. If you were careful, they will find your notes, and the notes will help. That is not nothing."
      ]
    }
  };

  /* ==================================================================
     Random events
     ================================================================== */
  var EVENTS = [
    {
      id: 'washed_ashore', weight: 14, minDay: 2,
      title: 'Washed Ashore',
      text: 'Something rode the tide in overnight. There is a crate on the beach that was not there yesterday.',
      fire: function (ctx) { ctx.spawnCrate(); }
    },
    {
      id: 'storm_scatter', weight: 12, minDay: 3, needWeather: ['storm', 'rain'],
      title: 'Driftwood Everywhere',
      text: 'The blow has torn half the shoreline loose. Timber is scattered the length of the beach.',
      fire: function (ctx) { ctx.scatterDriftwood(14); }
    },
    {
      id: 'falling_star', weight: 7, minDay: 5, once: true, guaranteeBy: 13,
      title: 'Falling Star',
      text: 'Something crossed the whole sky and went down hard behind the treeline, trailing sparks the colour of a struck match.',
      fire: function (ctx) { ctx.spawnStar(); }
    },
    {
      id: 'footprints', weight: 10, minDay: 4,
      title: 'Footprints',
      text: 'There are bare footprints in the sand around your camp. They arrive from the water and they do not leave.',
      fire: function (ctx) { ctx.markEerie(); }
    },
    {
      id: 'strange_signal', weight: 9, minDay: 6,
      title: 'Strange Signal',
      text: 'A sound like a voice carried on the wind, from the direction of the mountain. It repeats at intervals, and the intervals are exact.',
      fire: function (ctx) { ctx.revealLocation('deep_hollow'); }
    },
    {
      id: 'injured_animal', weight: 10, minDay: 3,
      title: 'Injured Boar',
      text: 'A boar is lying in the undergrowth with a badly torn flank. It watches you and does not get up.',
      choice: {
        prompt: 'It is going to die either way.',
        options: [
          { label: 'Help it', detail: 'Costs 1 herb', act: 'help' },
          { label: 'Put it down', detail: 'Meat and hide', act: 'kill' },
          { label: 'Leave it', detail: '', act: 'leave' }
        ]
      }
    },
    {
      id: 'red_tide', weight: 8, minDay: 7,
      title: 'Red Tide',
      text: 'The shallows have gone the colour of rust and the fish are gone from them. It smells like hot iron.',
      fire: function (ctx) { ctx.setFlag('redTide', 2); }
    },
    {
      id: 'good_haul', weight: 9, minDay: 2,
      title: 'A Good Morning',
      text: 'The berry canes along the treeline have all come ripe at once.',
      fire: function (ctx) { ctx.bumpRespawn(); }
    },
    {
      id: 'night_visitors', weight: 8, minDay: 8, nightOnly: true,
      title: 'Something Outside',
      text: 'Whatever is moving around the edge of the firelight is doing it slowly, and it has been doing it for some time.',
      fire: function (ctx) { ctx.spawnStalkers(2); }
    },
    {
      id: 'the_lights_event', weight: 11, minDay: 9, nightOnly: true, guaranteeBy: 17,
      title: 'Lights on the Water',
      text: 'Out past the northern shelf, three lights ride the swell at the height a harbour would be.',
      fire: function (ctx) { ctx.showLights(); }
    },
    {
      id: 'cache_found', weight: 8, minDay: 5,
      title: 'Old Cache',
      text: 'A stack of flat stones on the treeline, too neat to be accident. Somebody left supplies here for a version of themselves that never came back.',
      fire: function (ctx) { ctx.spawnCache(); }
    }
  ];

  /* ==================================================================
     Story controller
     ================================================================== */
  ISL.createStory = function (world, clock, bus) {
    var ST = {
      secrets: Object.create(null),      // id -> true
      flags: Object.create(null),
      eventsFired: Object.create(null),
      nextEventDay: 2.4,
      braziers: [],                      // lit order so far
      brazierOrder: [3, 1, 4, 2],        // the sequence the markings encode
      endingId: null,
      log: []                            // discovered notes, for the journal UI
    };
    var rng = ISL.makeRNG((world.seed ^ 0x5707) >>> 0);

    ST.secretCount = function () { return Object.keys(ST.secrets).length; };
    ST.totalSecrets = SECRETS.length;
    ST.hasSecret = function (id) { return !!ST.secrets[id]; };

    /** Record a secret. Returns the secret if it was new. */
    ST.discover = function (id) {
      if (ST.secrets[id] || !SECRET_BY_ID[id]) return null;
      ST.secrets[id] = true;
      var s = SECRET_BY_ID[id];
      ST.log.push({ id: id, day: clock.day });
      bus.emit('secretFound', { secret: s, count: ST.secretCount(), total: SECRETS.length });
      return s;
    };

    ST.setFlag = function (k, v) { ST.flags[k] = v === undefined ? true : v; };
    ST.flag = function (k) { return ST.flags[k]; };

    /* -------------------------------------------- world props ---- */
    function prop(map, kind, x, y, data) {
      var p = {
        kind: kind, propKind: kind, x: x, y: y,
        r: (data && data.r) || 18,
        label: (data && data.label) || '',
        blocks: !!(data && data.blocks),
        solidR: (data && data.solidR) || 12,
        anim: rng() * 10
      };
      if (data) for (var k in data) if (k !== 'r' && k !== 'label' && k !== 'blocks') p[k] = data[k];
      world.addProp(map, p);
      return p;
    }
    ST.prop = prop;

    /** Place every hand-authored object in the world. */
    ST.placeProps = function (camp) {
      var over = world.maps.overworld;
      var L = function (id) { return world.loc(id); };

      function spotNear(loc, dist, ang) {
        var a = ang === undefined ? rng() * U.TAU : ang;
        var d = dist === undefined ? rng.range(20, 70) : dist;
        var x = loc.x + Math.cos(a) * d, y = loc.y + Math.sin(a) * d;
        var tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
        var f = ISL.worldGen.findNear(over.tiles, tx, ty, function (t) {
          return !ISL.worldConst.TILEDEF[t].solid && !ISL.worldConst.TILEDEF[t].wet;
        }, 22) || { x: tx, y: ty };
        return { x: (f.x + 0.5) * TILE, y: (f.y + 0.5) * TILE };
      }

      /* --- shipwreck: your own boat, your own logbook, the plans */
      var wr = L('shipwreck');
      var wrs = spotNear(wr, 46, -Math.PI / 2);
      prop(over, 'wreck_hull', wrs.x, wrs.y, {
        label: 'Broken Hull', r: 40, blocks: true, solidR: 26,
        secret: 'wreck_log',
        // Your own set went down with the boat; one board survived.
        gives: [['raft_plan', 1], ['signal_component', 1], ['cloth', 2]],
        unlocks: ['raft'], once: true, big: true
      });

      /* --- ruined camp: the previous survivor's whole life */
      var rc = L('ruined_camp');
      var p1 = spotNear(rc, 30, 0.6);
      prop(over, 'note', p1.x, p1.y, { label: "Survivor's Journal", secret: 'camp_journal', once: true,
        unlocks: ['shovel', 'fishing_rod'] });
      var p2 = spotNear(rc, 44, 2.4);
      prop(over, 'note_pinned', p2.x, p2.y, { label: 'A Page, Pinned', secret: 'camp_warning', once: true });
      var p3 = spotNear(rc, 56, 4.1);
      prop(over, 'chest', p3.x, p3.y, {
        label: 'Old Footlocker', blocks: true, once: true,
        gives: [['signal_component', 1], ['cloth', 3], ['metal_scrap', 2], ['rope', 2], ['bandage', 2]],
        unlocks: ['storage_chest', 'bandage']
      });
      var p4 = spotNear(rc, 64, 5.4);
      var radio = camp.build(over, 'radio', p4.x, p4.y);
      radio.story = true;
      ST.radio = radio;

      /* --- mountain: the view, and what it costs to have it */
      var mt = L('mountain');
      var p5 = spotNear(mt, 34, 1.2);
      prop(over, 'note', p5.x, p5.y, { label: 'Note Under a Stone', secret: 'summit_note', once: true,
        unlocks: ['signal_fire'] });

      /* --- the watchers: seven stones and the mechanism beneath them */
      var wt = L('watchers');
      for (var i = 0; i < 7; i++) {
        var a = (i / 7) * U.TAU;
        var sx = wt.x + Math.cos(a) * 124, sy = wt.y + Math.sin(a) * 108;
        prop(over, 'statue', sx, sy, {
          label: 'Standing Stone', blocks: true, solidR: 14, r: 22,
          index: i, inward: i === 6,
          secret: i === 6 ? 'watchers_stones' : null
        });
      }
      prop(over, 'obelisk', wt.x, wt.y, {
        label: 'The Seventh Stone', blocks: true, solidR: 18, r: 34, big: true
      });

      /* --- hidden beach: a grave, and a compass that does not lie */
      var hb = L('hidden_beach');
      var p6 = spotNear(hb, 30, 1.9);
      prop(over, 'grave', p6.x, p6.y, {
        label: 'A Grave', r: 24, secret: 'nameless_grave', once: true, gives: [['compass', 1]]
      });

      /* --- deep hollow: markings, braziers, the ledger */
      var dcv = world.maps.deep_cave;
      function caveSpot(roomIdx, ox, oy) {
        var rm = dcv.rooms[U.clamp(roomIdx, 0, dcv.rooms.length - 1)];
        var f = world.findNearIn(dcv, rm.cx + (ox || 0), rm.cy + (oy || 0), function (t) {
          return t === ISL.worldConst.T.CAVEFLOOR;
        });
        return { x: (f.x + 0.5) * TILE, y: (f.y + 0.5) * TILE };
      }
      var m1 = caveSpot(2);
      prop(dcv, 'markings', m1.x, m1.y, { label: 'Painted Figures', secret: 'cave_figures', once: true });
      var m2 = caveSpot(4);
      prop(dcv, 'markings', m2.x, m2.y, { label: 'Four Marks', secret: 'cave_order', once: true, showsOrder: true });

      // Four braziers, spread across the middle rooms.
      var brazierRooms = [3, 5, 6, 8];
      for (var b = 0; b < 4; b++) {
        var bs = caveSpot(brazierRooms[b], (b % 2) ? 2 : -2, (b > 1) ? 2 : -2);
        prop(dcv, 'brazier', bs.x, bs.y, {
          label: 'Cold Brazier', blocks: true, solidR: 13, r: 22,
          index: b + 1, lit: false
        });
      }
      // The ledger sits behind a sealed door that the braziers open.
      var sealRoom = dcv.rooms.length - 2;
      var sd = caveSpot(sealRoom);
      ST.sealedDoor = prop(dcv, 'sealed_door', sd.x, sd.y, {
        label: 'Sealed Door', blocks: true, solidR: 20, r: 30, open: false
      });
      var ld = caveSpot(sealRoom, 3, 0);
      ST.ledgerProp = prop(dcv, 'lectern', ld.x, ld.y, {
        label: 'Stone Lectern', blocks: true, solidR: 12, r: 22,
        secret: 'keeper_ledger', once: true, hidden: true
      });

      /* --- rock hollow: a small taste of the same iconography */
      var rcv = world.maps.rock_cave;
      var rm2 = rcv.rooms[Math.min(4, rcv.rooms.length - 1)];
      var rs = world.findNearIn(rcv, rm2.cx, rm2.cy, function (t) { return t === ISL.worldConst.T.CAVEFLOOR; });
      prop(rcv, 'markings', (rs.x + 0.5) * TILE, (rs.y + 0.5) * TILE, {
        label: 'Scratched Wall', note: 'Someone has scratched a tally here. It stops at sixty-one.', once: true
      });

      world.reindex();
    };

    /* ----------------------------------------------- brazier puzzle */
    ST.lightBrazier = function (p) {
      if (p.lit) return { ok: false, msg: 'Already burning.' };
      p.lit = true;
      ST.braziers.push(p.index);
      var step = ST.braziers.length - 1;
      if (ST.brazierOrder[step] !== p.index) {
        // Wrong order: everything gutters out and you start again.
        ST.braziers = [];
        var dcv = world.maps.deep_cave;
        dcv.props.forEach(function (q) { if (q.kind === 'brazier') q.lit = false; });
        bus.emit('brazierFailed', {});
        return { ok: true, reset: true, msg: 'Every flame gutters out at once. The order was wrong.' };
      }
      if (ST.braziers.length === 4) {
        ST.sealedDoor.open = true;
        ST.sealedDoor.blocks = false;
        ST.ledgerProp.hidden = false;
        ST.setFlag('braziersSolved', true);
        world.reindex();
        bus.emit('brazierSolved', {});
        return { ok: true, solved: true, msg: 'Stone grinds on stone somewhere ahead. Something has opened.' };
      }
      return { ok: true, msg: 'The flame holds. ' + (4 - ST.braziers.length) + ' to go.' };
    };

    /* ------------------------------------------------ random events */
    ST.eventContext = null;   // wired up by game.js

    ST.maybeFireEvent = function () {
      if (clock.absDay() < ST.nextEventDay) return null;
      // Space events 1.8–3.2 days apart so they stay notable.
      ST.nextEventDay = clock.absDay() + rng.range(1.8, 3.2);

      var isNight = clock.isNight();

      // An event that carries story the player needs cannot be left to
      // the dice forever: past its guarantee day, it jumps the queue.
      for (var gi = 0; gi < EVENTS.length; gi++) {
        var ge = EVENTS[gi];
        if (!ge.guaranteeBy || ST.eventsFired[ge.id]) continue;
        if (clock.day < ge.guaranteeBy) continue;
        if (ge.nightOnly && !isNight) continue;
        ST.eventsFired[ge.id] = 1;
        ST.lastEvent = ge.id;
        if (ge.fire && ST.eventContext) ge.fire(ST.eventContext);
        bus.emit('randomEvent', { event: ge });
        return ge;
      }

      var pool = EVENTS.filter(function (e) {
        if (clock.day < e.minDay) return false;
        if (e.once && ST.eventsFired[e.id]) return false;
        if (e.nightOnly && !isNight) return false;
        if (e.needWeather && e.needWeather.indexOf(clock.weather) < 0) return false;
        // Don't repeat the same event twice running.
        if (ST.lastEvent === e.id) return false;
        return true;
      });
      if (!pool.length) return null;

      var total = pool.reduce(function (a, e) { return a + e.weight; }, 0);
      var pick = rng() * total, acc = 0, chosen = pool[0];
      for (var i = 0; i < pool.length; i++) {
        acc += pool[i].weight;
        if (pick <= acc) { chosen = pool[i]; break; }
      }
      ST.eventsFired[chosen.id] = (ST.eventsFired[chosen.id] || 0) + 1;
      ST.lastEvent = chosen.id;
      if (chosen.fire && ST.eventContext) chosen.fire(ST.eventContext);
      bus.emit('randomEvent', { event: chosen });
      return chosen;
    };

    /* ----------------------------------------------------- endings */
    /**
     * Resolve which ending an action produces. Kept in one place so the
     * branching is auditable rather than scattered through the UI.
     */
    ST.resolveEnding = function (trigger, player) {
      if (trigger === 'raft') return ENDINGS.raft;
      if (trigger === 'rescue') return ENDINGS.rescue;
      if (trigger === 'obelisk') {
        return ST.secretCount() >= 9 ? ENDINGS.mystery : ENDINGS.lights;
      }
      if (trigger === 'death') return ENDINGS.death;
      return ENDINGS.survived;
    };

    ST.serialize = function () {
      return {
        secrets: Object.keys(ST.secrets),
        flags: ST.flags,
        eventsFired: ST.eventsFired,
        nextEventDay: ST.nextEventDay,
        braziers: ST.braziers.slice(),
        lastEvent: ST.lastEvent,
        log: ST.log
      };
    };
    ST.restore = function (d) {
      if (!d) return;
      ST.secrets = Object.create(null);
      (d.secrets || []).forEach(function (id) { ST.secrets[id] = true; });
      ST.flags = d.flags || Object.create(null);
      ST.eventsFired = d.eventsFired || Object.create(null);
      ST.nextEventDay = d.nextEventDay || 2.4;
      ST.braziers = d.braziers || [];
      ST.lastEvent = d.lastEvent;
      ST.log = d.log || [];
    };

    return ST;
  };

  ISL.SECRETS = SECRETS;
  ISL.SECRET_BY_ID = SECRET_BY_ID;
  ISL.ENDINGS = ENDINGS;
  ISL.EVENTS = EVENTS;

})(window);
