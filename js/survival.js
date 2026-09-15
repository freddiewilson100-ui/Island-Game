/* =============================================================
   30-DAY ISLAND — survival.js
   The clock, the sky and the weather. Owns everything that makes
   time feel like a resource: day length, the light curve, and the
   storm that closes in over the final week.
   ============================================================= */
(function (root) {
  'use strict';
  var ISL = root.ISL;
  var U = ISL.util;

  /* ----------------------------------------------------- tuning ---
     Day length and difficulty are chosen independently on the title
     screen, so a player can have a long, gentle run or a short brutal
     one without one implying the other. */
  var DAYLEN = {
    short:  { id: 'short',  label: 'Short',  secs: 90,  blurb: '~45 min run' },
    normal: { id: 'normal', label: 'Normal', secs: 150, blurb: '~75 min run' },
    long:   { id: 'long',   label: 'Long',   secs: 240, blurb: '~2 hr run' }
  };

  // Rates are per in-game HOUR; the clock converts to real seconds.
  var DIFFICULTY = {
    relaxed: {
      id: 'relaxed', label: 'Relaxed',
      blurb: 'Forgiving needs. Explore at your own pace.',
      hunger: 1.10, thirst: 1.85, starveDmg: 1.6, thirstDmg: 2.4,
      animalDmg: 0.65, nightDanger: 0.55, toolWear: 0.75, sickChance: 0.6
    },
    survivor: {
      id: 'survivor', label: 'Survivor',
      blurb: 'The intended balance. Tight, but fair.',
      hunger: 1.70, thirst: 2.80, starveDmg: 2.6, thirstDmg: 3.8,
      animalDmg: 1.00, nightDanger: 1.00, toolWear: 1.00, sickChance: 1.0
    },
    castaway: {
      id: 'castaway', label: 'Castaway',
      blurb: 'The island wants the days back. Every one of them.',
      hunger: 2.25, thirst: 3.60, starveDmg: 3.6, thirstDmg: 5.0,
      animalDmg: 1.45, nightDanger: 1.50, toolWear: 1.30, sickChance: 1.35
    }
  };

  var TOTAL_DAYS = 30;

  /* --------------------------------------------------- light curve */
  // Keyframes around the clock. Day reads tropical and saturated;
  // night pulls cold and violet so the island changes character
  // rather than merely dimming.
  var SKY = [
    { h: 0.0,  amb: 0.150, tint: [44, 56, 92],    sun: [30, 40, 78] },
    { h: 4.6,  amb: 0.185, tint: [58, 64, 108],   sun: [44, 52, 96] },
    { h: 6.2,  amb: 0.430, tint: [226, 158, 128], sun: [255, 168, 110] },
    { h: 7.1,  amb: 0.700, tint: [255, 218, 186], sun: [255, 206, 150] },
    { h: 8.3,  amb: 0.900, tint: [255, 240, 218], sun: [255, 238, 206] },
    { h: 9.6,  amb: 0.960, tint: [255, 249, 236], sun: [255, 246, 226] },
    { h: 12.5, amb: 1.000, tint: [255, 254, 248], sun: [255, 252, 240] },
    { h: 16.0, amb: 0.970, tint: [255, 247, 230], sun: [255, 242, 214] },
    { h: 18.0, amb: 0.790, tint: [255, 218, 176], sun: [255, 190, 130] },
    { h: 19.1, amb: 0.520, tint: [246, 164, 124], sun: [250, 150, 100] },
    { h: 19.9, amb: 0.340, tint: [180, 118, 124], sun: [206, 116, 100] },
    { h: 20.8, amb: 0.225, tint: [96, 84, 128],   sun: [76, 70, 118] },
    { h: 22.0, amb: 0.160, tint: [50, 60, 96],    sun: [34, 44, 82] },
    { h: 24.0, amb: 0.150, tint: [44, 56, 92],    sun: [30, 40, 78] }
  ];

  var PHASES = [
    { name: 'Night',   from: 0.0,  to: 5.0 },
    { name: 'Dawn',    from: 5.0,  to: 7.5 },
    { name: 'Morning', from: 7.5,  to: 11.5 },
    { name: 'Day',     from: 11.5, to: 16.5 },
    { name: 'Evening', from: 16.5, to: 19.5 },
    { name: 'Dusk',    from: 19.5, to: 21.0 },
    { name: 'Night',   from: 21.0, to: 24.01 }
  ];

  /* ------------------------------------------------------- weather */
  var WEATHER = {
    sunny: {
      id: 'sunny', label: 'Sunny', glyph: '☀️',
      light: 1.00, sat: 1.06, vis: 1.00, rain: 0, wind: 0.18,
      desc: 'Clear and bright. The sea glitters like something spilled.'
    },
    cloudy: {
      id: 'cloudy', label: 'Cloudy', glyph: '☁️',
      light: 0.87, sat: 0.90, vis: 0.94, rain: 0, wind: 0.42,
      desc: 'Flat grey light. The colour goes out of the island.'
    },
    rain: {
      id: 'rain', label: 'Rain', glyph: '🌧️', 
      light: 0.70, sat: 0.80, vis: 0.78, rain: 1, wind: 0.60,
      desc: 'Warm rain, falling straight down and not stopping.'
    },
    storm: {
      id: 'storm', label: 'Storm', glyph: '⛈️',
      light: 0.48, sat: 0.66, vis: 0.55, rain: 2, wind: 1.00,
      desc: 'The sky has come down to meet the water. Get under something.'
    }
  };

  // Rows are the current state; each entry is a weight for the next.
  var TRANSITION = {
    sunny:  { sunny: 0.58, cloudy: 0.32, rain: 0.09, storm: 0.01 },
    cloudy: { sunny: 0.34, cloudy: 0.36, rain: 0.24, storm: 0.06 },
    rain:   { sunny: 0.16, cloudy: 0.42, rain: 0.30, storm: 0.12 },
    storm:  { sunny: 0.10, cloudy: 0.40, rain: 0.40, storm: 0.10 }
  };

  /* ==================================================================
     Clock
     ================================================================== */
  ISL.createClock = function (opts) {
    opts = opts || {};
    var dayLen = DAYLEN[opts.dayLength] || DAYLEN.normal;
    var diff = DIFFICULTY[opts.difficulty] || DIFFICULTY.survivor;
    var rng = ISL.makeRNG(opts.seed || 1);

    var C = {
      dayLength: dayLen,
      difficulty: diff,
      totalDays: TOTAL_DAYS,
      day: 1,
      hours: 7.0,            // you wake at 07:00 on day one
      elapsed: 0,            // total real seconds of simulated time
      paused: false,

      weather: 'sunny',
      weatherT: 0,           // seconds until the next weather roll
      weatherBlend: 1,       // 0..1 ease between old and new weather
      prevWeather: 'sunny',
      windPhase: 0,
      lightningT: 0,
      flash: 0,

      bus: null
    };

    /** In-game hours advanced per real second. */
    C.hoursPerSec = function () { return 24 / dayLen.secs; };
    /** Absolute fractional day, for respawn and event scheduling. */
    C.absDay = function () { return C.day + C.hours / 24; };
    C.isNight = function () { return C.hours < 5.6 || C.hours >= 19.9; };
    C.isDark = function () { return C.hours < 6.4 || C.hours >= 19.2; };

    C.phase = function () {
      for (var i = 0; i < PHASES.length; i++) {
        if (C.hours >= PHASES[i].from && C.hours < PHASES[i].to) return PHASES[i].name;
      }
      return 'Night';
    };

    C.clockString = function () { return U.clockString(C.hours); };

    /** Days left including today. 30 -> 1 on the final day. */
    C.daysLeft = function () { return Math.max(0, TOTAL_DAYS - C.day + 1); };

    /* ------------------------------------------------- sky sampling */
    function sampleSky(h) {
      var a = SKY[0], b = SKY[SKY.length - 1];
      for (var i = 0; i < SKY.length - 1; i++) {
        if (h >= SKY[i].h && h <= SKY[i + 1].h) { a = SKY[i]; b = SKY[i + 1]; break; }
      }
      var t = U.smooth(U.invLerp(a.h, b.h, h));
      return {
        amb: U.lerp(a.amb, b.amb, t),
        tint: U.mixRGB(a.tint, b.tint, t),
        sun: U.mixRGB(a.sun, b.sun, t)
      };
    }

    /**
     * Current lighting, already blended with weather.
     * Returns ambient 0..1, an RGB tint the renderer multiplies by,
     * and a `night` factor used for danger and eerie-mode visuals.
     */
    C.light = function () {
      var s = sampleSky(C.hours);
      var wPrev = WEATHER[C.prevWeather] || WEATHER.sunny;
      var wNow = WEATHER[C.weather] || WEATHER.sunny;
      var bt = U.smooth(C.weatherBlend);
      var wl = U.lerp(wPrev.light, wNow.light, bt);
      var ws = U.lerp(wPrev.sat, wNow.sat, bt);
      var wv = U.lerp(wPrev.vis, wNow.vis, bt);

      var amb = s.amb * wl;
      // Storms cool the palette as well as darkening it.
      var tint = s.tint.slice();
      var grey = (tint[0] + tint[1] + tint[2]) / 3;
      tint = [
        U.lerp(grey, tint[0], ws),
        U.lerp(grey, tint[1], ws),
        U.lerp(grey, tint[2], ws * 1.04)
      ];
      var night = U.clamp01(U.invLerp(0.55, 0.17, s.amb));
      return {
        amb: amb, tint: tint, sun: s.sun, night: night,
        vis: wv, flash: C.flash,
        skyAmb: s.amb
      };
    };

    C.weatherDef = function () { return WEATHER[C.weather] || WEATHER.sunny; };
    C.windStrength = function () {
      var w = C.weatherDef();
      return w.wind * (0.8 + 0.2 * Math.sin(C.windPhase * 0.7));
    };

    /* ------------------------------------------------------ weather */
    function rollWeather(force) {
      var table = TRANSITION[C.weather] || TRANSITION.sunny;
      // The last week of the month is when the season turns. Storm
      // odds climb steeply so day 25 onward genuinely feels different.
      var lateness = U.clamp01((C.day - 21) / 9);
      var weights = {};
      var total = 0;
      for (var k in table) {
        var w = table[k];
        if (k === 'storm') w += lateness * 0.55;
        if (k === 'rain') w += lateness * 0.18;
        if (k === 'sunny') w *= (1 - lateness * 0.72);
        weights[k] = Math.max(0.001, w);
        total += weights[k];
      }
      var pick = rng() * total, acc = 0, chosen = 'cloudy';
      for (var k2 in weights) {
        acc += weights[k2];
        if (pick <= acc) { chosen = k2; break; }
      }
      if (C.day >= 29) chosen = 'storm';       // the final squall
      if (force) chosen = force;
      if (chosen !== C.weather) {
        C.prevWeather = C.weather;
        C.weather = chosen;
        C.weatherBlend = 0;
        if (C.bus) C.bus.emit('weatherChanged', { from: C.prevWeather, to: chosen, def: WEATHER[chosen] });
      }
      // Weather holds for 3–8 in-game hours.
      C.weatherT = rng.range(3, 8) / C.hoursPerSec();
    }
    C.rollWeather = rollWeather;
    C.setWeather = function (id) { rollWeather(id); };

    /* --------------------------------------------------------- tick */
    C.update = function (dt) {
      if (C.paused) return;
      var hps = C.hoursPerSec();
      var prevDay = C.day;
      var prevPhase = C.phase();

      C.elapsed += dt;
      C.hours += dt * hps;
      C.windPhase += dt * (0.4 + C.weatherDef().wind);

      while (C.hours >= 24) {
        C.hours -= 24;
        C.day++;
      }

      // Weather
      C.weatherT -= dt;
      if (C.weatherBlend < 1) C.weatherBlend = Math.min(1, C.weatherBlend + dt / 6);
      if (C.weatherT <= 0) rollWeather();

      // Lightning during storms — drives both the flash and the audio.
      if (C.weather === 'storm') {
        C.lightningT -= dt;
        if (C.lightningT <= 0) {
          C.lightningT = rng.range(4, 15);
          C.flash = 1;
          if (C.bus) C.bus.emit('lightning', {});
        }
      }
      if (C.flash > 0) C.flash = Math.max(0, C.flash - dt * 2.6);

      if (C.day !== prevDay && C.bus) C.bus.emit('dayChanged', { day: C.day, prev: prevDay });
      var ph = C.phase();
      if (ph !== prevPhase && C.bus) C.bus.emit('phaseChanged', { phase: ph, hours: C.hours });
    };

    /**
     * Jump forward, used by sleeping. Steps in small increments so day
     * and phase events still fire in order. A deliberate jump overrides
     * the pause flag — otherwise a text box open at the wrong moment
     * would silently swallow a night's sleep.
     */
    C.advanceHours = function (h) {
      var wasPaused = C.paused;
      C.paused = false;
      var steps = Math.max(1, Math.ceil(h * 8));
      var per = h / steps;
      var hps = C.hoursPerSec();
      for (var i = 0; i < steps; i++) C.update(per / hps);
      C.paused = wasPaused;
    };

    C.serialize = function () {
      return {
        day: C.day, hours: C.hours, elapsed: C.elapsed,
        weather: C.weather, prevWeather: C.prevWeather,
        weatherT: C.weatherT, weatherBlend: C.weatherBlend,
        dayLength: dayLen.id, difficulty: diff.id
      };
    };
    C.restore = function (d) {
      if (!d) return;
      C.day = d.day || 1;
      C.hours = d.hours === undefined ? 7 : d.hours;
      C.elapsed = d.elapsed || 0;
      C.weather = d.weather || 'sunny';
      C.prevWeather = d.prevWeather || C.weather;
      C.weatherT = d.weatherT || 60;
      C.weatherBlend = d.weatherBlend === undefined ? 1 : d.weatherBlend;
    };

    rollWeather('sunny');
    C.weatherT = 5 / C.hoursPerSec();
    return C;
  };

  ISL.survival = {
    DAYLEN: DAYLEN,
    DIFFICULTY: DIFFICULTY,
    WEATHER: WEATHER,
    TOTAL_DAYS: TOTAL_DAYS
  };

})(window);
