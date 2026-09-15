/* =============================================================
   30-DAY ISLAND — save.js
   localStorage persistence. Everything needed to resume a run
   exactly: clock, weather, player, inventory, world state,
   recipes, camp, story progress and which endings you have seen.
   ============================================================= */
(function (root) {
  'use strict';
  var ISL = root.ISL;

  var KEY = 'thirtyDayIsland.save.v1';
  var META_KEY = 'thirtyDayIsland.meta.v1';
  var VERSION = 1;

  function storage() {
    try {
      var s = root.localStorage;
      // Some browsers expose localStorage but throw on write (private mode).
      s.setItem('__isl_probe', '1');
      s.removeItem('__isl_probe');
      return s;
    } catch (e) {
      return null;
    }
  }

  var SAVE = {
    available: function () { return !!storage(); },

    has: function () {
      var s = storage();
      if (!s) return false;
      try { return !!s.getItem(KEY); } catch (e) { return false; }
    },

    /** Small header shown on the title screen's Continue button. */
    peek: function () {
      var s = storage();
      if (!s) return null;
      try {
        var raw = s.getItem(KEY);
        if (!raw) return null;
        var d = JSON.parse(raw);
        return { day: d.clock && d.clock.day, secrets: (d.story && d.story.secrets || []).length, at: d.savedAt };
      } catch (e) { return null; }
    },

    write: function (data) {
      var s = storage();
      if (!s) return false;
      try {
        data.version = VERSION;
        data.savedAt = Date.now();
        s.setItem(KEY, JSON.stringify(data));
        return true;
      } catch (e) {
        console.warn('[save] write failed', e);
        return false;
      }
    },

    read: function () {
      var s = storage();
      if (!s) return null;
      try {
        var raw = s.getItem(KEY);
        if (!raw) return null;
        var d = JSON.parse(raw);
        if (!d || d.version !== VERSION) return null;
        return d;
      } catch (e) {
        console.warn('[save] read failed', e);
        return null;
      }
    },

    clear: function () {
      var s = storage();
      if (!s) return;
      try { s.removeItem(KEY); } catch (e) { /* nothing to do */ }
    },

    /* --------------------------------------------- persistent meta */
    // Survives New Game: which endings the player has reached.
    readMeta: function () {
      var s = storage();
      if (!s) return { endings: [] };
      try {
        var d = JSON.parse(s.getItem(META_KEY) || '{}');
        return { endings: d.endings || [] };
      } catch (e) { return { endings: [] }; }
    },

    recordEnding: function (id) {
      var s = storage();
      if (!s) return;
      try {
        var m = SAVE.readMeta();
        if (m.endings.indexOf(id) < 0) m.endings.push(id);
        s.setItem(META_KEY, JSON.stringify(m));
      } catch (e) { /* not important enough to surface */ }
    }
  };

  ISL.save = SAVE;

})(window);
