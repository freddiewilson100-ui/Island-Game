/* =============================================================
   30-DAY ISLAND — audio.js
   Every sound here is synthesised at runtime. No files, no network.

   The context is created on the first real user gesture (browsers
   refuse otherwise) and ambience is a set of persistent filtered
   noise voices whose gains are steered each frame.
   ============================================================= */
(function (root) {
  'use strict';
  var ISL = root.ISL;
  var U = ISL.util;

  var A = {
    ready: false,
    muted: false,
    ctx: null,
    master: null,
    sfxBus: null,
    ambBus: null,
    volume: 0.7
  };

  var noiseBuf = null;
  var amb = {};   // name -> {src, gain, filter, target}

  function now() { return A.ctx ? A.ctx.currentTime : 0; }

  /** Create the audio graph. Safe to call repeatedly. */
  A.init = function () {
    if (A.ready) return true;
    var Ctor = root.AudioContext || root.webkitAudioContext;
    if (!Ctor) return false;
    try {
      A.ctx = new Ctor();
    } catch (e) {
      console.warn('[audio] unavailable:', e);
      return false;
    }
    A.master = A.ctx.createGain();
    A.master.gain.value = A.muted ? 0 : A.volume;
    A.master.connect(A.ctx.destination);

    A.sfxBus = A.ctx.createGain();
    A.sfxBus.gain.value = 1;
    A.sfxBus.connect(A.master);

    A.ambBus = A.ctx.createGain();
    A.ambBus.gain.value = 0.9;
    A.ambBus.connect(A.master);

    // Two seconds of pink-ish noise, reused by every noise voice.
    var len = A.ctx.sampleRate * 2;
    noiseBuf = A.ctx.createBuffer(1, len, A.ctx.sampleRate);
    var d = noiseBuf.getChannelData(0);
    var b0 = 0, b1 = 0, b2 = 0;
    for (var i = 0; i < len; i++) {
      var w = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.0990460;
      b1 = 0.96300 * b1 + w * 0.2965164;
      b2 = 0.57000 * b2 + w * 1.0526913;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.22;
    }

    buildAmbience();
    A.ready = true;
    return true;
  };

  A.resume = function () {
    if (!A.ready) A.init();
    if (A.ctx && A.ctx.state === 'suspended') A.ctx.resume();
  };

  A.setMuted = function (m) {
    A.muted = !!m;
    if (A.master) A.master.gain.setTargetAtTime(A.muted ? 0 : A.volume, now(), 0.05);
  };
  A.toggleMute = function () { A.setMuted(!A.muted); return A.muted; };
  A.setVolume = function (v) {
    A.volume = U.clamp01(v);
    if (A.master && !A.muted) A.master.gain.setTargetAtTime(A.volume, now(), 0.05);
  };

  /* ------------------------------------------------------ primitives */
  function noiseSource(loop) {
    var s = A.ctx.createBufferSource();
    s.buffer = noiseBuf;
    s.loop = !!loop;
    return s;
  }

  function tone(opts) {
    if (!A.ready || A.muted) return;
    var t0 = now() + (opts.delay || 0);
    var osc = A.ctx.createOscillator();
    var g = A.ctx.createGain();
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(opts.freq, t0);
    if (opts.to) osc.frequency.exponentialRampToValueAtTime(Math.max(1, opts.to), t0 + opts.dur);
    var peak = (opts.gain === undefined ? 0.25 : opts.gain);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak), t0 + (opts.attack || 0.006));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.dur);
    var dest = g;
    if (opts.filter) {
      var f = A.ctx.createBiquadFilter();
      f.type = opts.filter;
      f.frequency.value = opts.cutoff || 900;
      g.connect(f); f.connect(A.sfxBus);
    } else {
      g.connect(A.sfxBus);
    }
    osc.connect(g);
    osc.start(t0);
    osc.stop(t0 + opts.dur + 0.05);
  }

  function noise(opts) {
    if (!A.ready || A.muted) return;
    var t0 = now() + (opts.delay || 0);
    var s = noiseSource(false);
    var f = A.ctx.createBiquadFilter();
    f.type = opts.filter || 'bandpass';
    f.frequency.setValueAtTime(opts.freq || 900, t0);
    if (opts.to) f.frequency.exponentialRampToValueAtTime(Math.max(20, opts.to), t0 + opts.dur);
    f.Q.value = opts.q === undefined ? 1.1 : opts.q;
    var g = A.ctx.createGain();
    var peak = opts.gain === undefined ? 0.22 : opts.gain;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak), t0 + (opts.attack || 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.dur);
    s.connect(f); f.connect(g); g.connect(A.sfxBus);
    s.start(t0);
    s.stop(t0 + opts.dur + 0.05);
  }

  function rnd(a, b) { return a + Math.random() * (b - a); }

  /* --------------------------------------------------------- library */
  var SFX = {
    click: function () { tone({ freq: 620, to: 880, dur: 0.06, gain: 0.12, type: 'square' }); },
    hover: function () { tone({ freq: 1180, dur: 0.035, gain: 0.045, type: 'sine' }); },
    back:  function () { tone({ freq: 480, to: 300, dur: 0.09, gain: 0.11, type: 'square' }); },
    error: function () { tone({ freq: 190, to: 130, dur: 0.16, gain: 0.16, type: 'sawtooth' }); },

    chop: function () {
      noise({ freq: 1500, to: 320, dur: 0.16, gain: 0.30, q: 0.8 });
      tone({ freq: 150, to: 70, dur: 0.14, gain: 0.16, type: 'triangle' });
    },
    mine: function () {
      noise({ freq: 2600, to: 900, dur: 0.11, gain: 0.26, q: 2.4 });
      tone({ freq: 320, to: 150, dur: 0.1, gain: 0.13, type: 'square' });
    },
    forage: function () {
      noise({ freq: 3200, to: 1600, dur: 0.20, gain: 0.15, q: 0.7, filter: 'highpass' });
    },
    pickup: function () {
      tone({ freq: 720, to: 1080, dur: 0.09, gain: 0.14, type: 'triangle' });
    },
    craftTick: function () {
      noise({ freq: 1800, dur: 0.05, gain: 0.08, q: 3 });
    },
    craftDone: function () {
      tone({ freq: 523, dur: 0.16, gain: 0.16, type: 'triangle' });
      tone({ freq: 784, dur: 0.22, gain: 0.13, type: 'triangle', delay: 0.09 });
      tone({ freq: 1046, dur: 0.28, gain: 0.10, type: 'sine', delay: 0.18 });
    },
    build: function () {
      tone({ freq: 220, to: 110, dur: 0.2, gain: 0.18, type: 'square' });
      noise({ freq: 700, dur: 0.24, gain: 0.16, q: 0.9, delay: 0.05 });
    },
    eat: function () {
      noise({ freq: 700, to: 380, dur: 0.13, gain: 0.16, q: 1.6 });
      noise({ freq: 620, to: 300, dur: 0.12, gain: 0.13, q: 1.6, delay: 0.16 });
    },
    drink: function () {
      for (var i = 0; i < 3; i++) {
        tone({ freq: rnd(340, 520), to: rnd(180, 260), dur: 0.09, gain: 0.10, type: 'sine', delay: i * 0.12 });
      }
    },
    hurt: function () {
      tone({ freq: 300, to: 90, dur: 0.24, gain: 0.26, type: 'sawtooth' });
      noise({ freq: 900, to: 220, dur: 0.2, gain: 0.18 });
    },
    swing: function () {
      noise({ freq: 1200, to: 2600, dur: 0.11, gain: 0.13, q: 0.6, filter: 'bandpass' });
    },
    hit: function () {
      noise({ freq: 600, to: 180, dur: 0.14, gain: 0.24, q: 1.1 });
      tone({ freq: 180, to: 80, dur: 0.12, gain: 0.14, type: 'square' });
    },
    beast: function () {
      tone({ freq: 180, to: 96, dur: 0.44, gain: 0.20, type: 'sawtooth' });
      noise({ freq: 420, to: 180, dur: 0.4, gain: 0.14, q: 0.8 });
    },
    splash: function () {
      noise({ freq: 2400, to: 500, dur: 0.30, gain: 0.20, q: 0.5, filter: 'lowpass' });
    },
    thunder: function () {
      noise({ freq: 180, to: 60, dur: 1.6, gain: 0.38, q: 0.4, filter: 'lowpass' });
      tone({ freq: 56, to: 32, dur: 1.4, gain: 0.16, type: 'sine', delay: 0.05 });
    },
    discovery: function () {
      tone({ freq: 392, dur: 0.5, gain: 0.11, type: 'sine' });
      tone({ freq: 587, dur: 0.6, gain: 0.09, type: 'sine', delay: 0.14 });
      tone({ freq: 880, dur: 0.9, gain: 0.07, type: 'sine', delay: 0.30 });
    },
    secret: function () {
      tone({ freq: 233, dur: 0.9, gain: 0.10, type: 'sine' });
      tone({ freq: 349, dur: 1.0, gain: 0.08, type: 'sine', delay: 0.18 });
      tone({ freq: 466, dur: 1.4, gain: 0.06, type: 'triangle', delay: 0.36 });
    },
    unlock: function () {
      tone({ freq: 660, to: 990, dur: 0.14, gain: 0.13, type: 'triangle' });
      tone({ freq: 990, to: 1320, dur: 0.18, gain: 0.09, type: 'sine', delay: 0.1 });
    },
    sleep: function () {
      tone({ freq: 160, to: 80, dur: 1.2, gain: 0.12, type: 'sine' });
    },
    dread: function () {
      tone({ freq: 74, dur: 2.2, gain: 0.16, type: 'sawtooth' });
      tone({ freq: 111, dur: 2.0, gain: 0.07, type: 'sine', delay: 0.2 });
    },
    stone: function () {
      tone({ freq: 90, to: 48, dur: 1.1, gain: 0.20, type: 'sawtooth' });
      noise({ freq: 300, to: 120, dur: 1.2, gain: 0.16, q: 0.6, filter: 'lowpass' });
    },
    ignite: function () {
      noise({ freq: 600, to: 2400, dur: 0.34, gain: 0.20, q: 0.5 });
    },
    radio: function () {
      noise({ freq: 1800, dur: 0.5, gain: 0.12, q: 0.4, filter: 'highpass' });
      tone({ freq: 880, to: 440, dur: 0.3, gain: 0.07, type: 'square', delay: 0.2 });
    },
    // Footsteps vary by surface so the island reads through your feet.
    step: function (surface) {
      var s = surface || 'grass';
      if (s === 'sand' || s === 'packed sand') noise({ freq: rnd(900, 1300), to: 400, dur: 0.11, gain: 0.075, q: 0.7 });
      else if (s === 'shallows' || s === 'river' || s === 'marsh') noise({ freq: rnd(1600, 2400), to: 600, dur: 0.17, gain: 0.10, q: 0.5 });
      else if (s === 'rock' || s === 'gravel' || s === 'mountain' || s === 'cave floor') noise({ freq: rnd(1800, 2600), to: 900, dur: 0.07, gain: 0.075, q: 2.2 });
      else noise({ freq: rnd(1200, 1800), to: 700, dur: 0.10, gain: 0.06, q: 1.1 });
    }
  };

  /** Play a named effect. Unknown names are ignored, never thrown. */
  A.play = function (name, arg) {
    if (!A.ready || A.muted) return;
    var fn = SFX[name];
    if (fn) { try { fn(arg); } catch (e) { /* audio must never break the game */ } }
  };

  /* -------------------------------------------------------- ambience */
  function makeAmbVoice(name, filterType, freq, q, gain) {
    var s = noiseSource(true);
    var f = A.ctx.createBiquadFilter();
    f.type = filterType; f.frequency.value = freq; f.Q.value = q;
    var g = A.ctx.createGain();
    g.gain.value = 0;
    s.connect(f); f.connect(g); g.connect(A.ambBus);
    s.start(0);
    amb[name] = { src: s, filter: f, gain: g, base: gain };
  }

  function buildAmbience() {
    makeAmbVoice('waves', 'lowpass', 420, 0.6, 0.20);
    makeAmbVoice('wind', 'bandpass', 620, 0.55, 0.16);
    makeAmbVoice('rain', 'highpass', 1500, 0.4, 0.22);
    makeAmbVoice('fire', 'bandpass', 900, 1.2, 0.12);

    // A slow detuned pad that only appears at night — the eerie layer.
    var o1 = A.ctx.createOscillator(), o2 = A.ctx.createOscillator();
    var g = A.ctx.createGain();
    o1.type = 'sine'; o1.frequency.value = 58;
    o2.type = 'sine'; o2.frequency.value = 58.7;
    g.gain.value = 0;
    o1.connect(g); o2.connect(g); g.connect(A.ambBus);
    o1.start(0); o2.start(0);
    amb.night = { gain: g, base: 0.10, osc: [o1, o2] };
  }

  /**
   * Steer ambience. Values are 0..1 targets; everything glides so
   * weather changes fade rather than snap.
   */
  A.setAmbient = function (mix) {
    if (!A.ready) return;
    var t = now();
    for (var k in amb) {
      var v = amb[k];
      var want = (mix[k] || 0) * v.base;
      v.gain.gain.setTargetAtTime(want, t, 0.6);
    }
    if (mix.windFreq && amb.wind.filter) {
      amb.wind.filter.frequency.setTargetAtTime(mix.windFreq, t, 0.8);
    }
  };

  A.silenceAmbient = function () {
    if (!A.ready) return;
    A.setAmbient({});
  };

  ISL.audio = A;

})(window);
