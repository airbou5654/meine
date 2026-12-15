/**
 * Dub Reggae Console — EP-40-inspired performance engine
 * Groups A–D · 12 pads · scenes/patterns · swing · dub FX bus
 */
(function (global) {
  'use strict';

  const GROUPS = ['A', 'B', 'C', 'D'];
  const PAD_COUNT = 12;
  const PATTERN_COUNT = 4;
  const SCENE_COUNT = 6;
  const STEPS = 16;

  /** Built-in sound library (synth engines). Homage flavors, not TE samples. */
  const SOUND_LIB = [
    { id: 'kick', label: 'KICK', kind: 'kick', category: 'drums' },
    { id: 'snare', label: 'SNARE', kind: 'snare', category: 'drums' },
    { id: 'rim', label: 'RIM', kind: 'rim', category: 'drums' },
    { id: 'hatc', label: 'HAT C', kind: 'hat', open: false, category: 'drums' },
    { id: 'hato', label: 'HAT O', kind: 'hat', open: true, category: 'drums' },
    { id: 'clap', label: 'CLAP', kind: 'clap', category: 'drums' },
    { id: 'perc1', label: 'PERC 1', kind: 'perc', tone: 0, category: 'drums' },
    { id: 'perc2', label: 'PERC 2', kind: 'perc', tone: 1, category: 'drums' },
    { id: 'tom', label: 'TOM', kind: 'tom', category: 'drums' },
    { id: 'shaker', label: 'SHAKER', kind: 'shaker', category: 'drums' },
    { id: 'bass1', label: 'BASS RT', kind: 'bass', note: 36, category: 'bass' },
    { id: 'bass2', label: 'BASS 5TH', kind: 'bass', note: 43, category: 'bass' },
    { id: 'bass3', label: 'BASS OCT', kind: 'bass', note: 48, category: 'bass' },
    { id: 'bass4', label: 'BASS SL', kind: 'bassSlide', category: 'bass' },
    { id: 'sub', label: 'SUB', kind: 'sub', category: 'bass' },
    { id: 'skank', label: 'SKANK', kind: 'skank', category: 'melodic' },
    { id: 'skank2', label: 'SKANK ↑', kind: 'skank', up: true, category: 'melodic' },
    { id: 'keys', label: 'KEYS', kind: 'keys', category: 'melodic' },
    { id: 'lead', label: 'LEAD', kind: 'lead', category: 'melodic' },
    { id: 'organ', label: 'ORGAN', kind: 'organ', category: 'melodic' },
    { id: 'bubble', label: 'BUBBLE', kind: 'bubble', category: 'melodic' },
    { id: 'siren', label: 'SIREN', kind: 'siren', category: 'fx', loopable: true },
    { id: 'airhorn', label: 'HORN', kind: 'horn', category: 'fx' },
    { id: 'laser', label: 'LASER', kind: 'laser', category: 'fx' },
    { id: 'noise', label: 'NOISE', kind: 'noise', category: 'fx' },
    { id: 'stab', label: 'STAB', kind: 'stab', category: 'melodic' }
  ];

  const SOUND_BY_ID = Object.fromEntries(SOUND_LIB.map((s) => [s.id, s]));

  const DEFAULT_PAD_SOUNDS = {
    A: ['kick', 'snare', 'rim', 'hatc', 'hato', 'clap', 'perc1', 'perc2', 'tom', 'shaker', 'stab', 'noise'],
    B: ['bass1', 'bass2', 'bass3', 'bass4', 'sub', 'bass1', 'bass2', 'bass3', 'sub', 'bass4', 'bass1', 'bass2'],
    C: ['skank', 'skank2', 'keys', 'lead', 'organ', 'bubble', 'stab', 'skank', 'keys', 'lead', 'organ', 'bubble'],
    D: ['siren', 'airhorn', 'laser', 'noise', 'perc1', 'perc2', 'airhorn', 'siren', 'laser', 'noise', 'stab', 'bubble']
  };

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function midiToFreq(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  function emptyPattern() {
    return Array.from({ length: STEPS }, () => []);
  }

  function defaultPatterns(group) {
    const patterns = Array.from({ length: PATTERN_COUNT }, () => emptyPattern());
    if (group === 'A') {
      // one-drop: kick on 3, snare 2/4, hats 8ths
      patterns[0][8] = [0];
      patterns[0][4] = [1];
      patterns[0][12] = [1];
      for (let s = 0; s < 16; s += 2) patterns[0][s].push(3);
      patterns[0][2].push(6);
      patterns[0][10].push(6);
      // P2 denser
      patterns[1][0] = [0];
      patterns[1][8] = [0];
      patterns[1][4] = [1];
      patterns[1][12] = [1];
      for (let s = 0; s < 16; s += 2) patterns[1][s].push(3);
      patterns[1][6] = [2];
      patterns[1][14] = [2];
      // P3 rim + hats
      for (let s = 0; s < 16; s += 2) patterns[2][s] = [3];
      patterns[2][4] = [2, 3];
      patterns[2][12] = [2, 3];
      // P4 break
      patterns[3][0] = [0];
      patterns[3][4] = [1];
      patterns[3][7] = [8];
      patterns[3][8] = [0];
      patterns[3][12] = [1];
      patterns[3][14] = [5];
      patterns[3][15] = [9];
    } else if (group === 'B') {
      patterns[0][0] = [0];
      patterns[0][6] = [1];
      patterns[0][8] = [0];
      patterns[0][12] = [2];
      patterns[1][0] = [4];
      patterns[1][4] = [0];
      patterns[1][8] = [4];
      patterns[1][12] = [1];
      patterns[2][0] = [0];
      patterns[2][3] = [3];
      patterns[2][8] = [0];
      patterns[2][11] = [1];
      patterns[3][0] = [4];
      patterns[3][8] = [4];
    } else if (group === 'C') {
      patterns[0][2] = [0];
      patterns[0][6] = [0];
      patterns[0][10] = [0];
      patterns[0][14] = [0];
      patterns[1][2] = [0];
      patterns[1][6] = [1];
      patterns[1][10] = [0];
      patterns[1][14] = [1];
      patterns[1][0] = [2];
      patterns[1][8] = [2];
      patterns[2][0] = [2];
      patterns[2][4] = [3];
      patterns[2][8] = [2];
      patterns[2][12] = [4];
      patterns[3][2] = [5];
      patterns[3][6] = [5];
      patterns[3][10] = [5];
      patterns[3][14] = [5];
    } else if (group === 'D') {
      // mostly empty / live FX pads; light laser accents on P2
      patterns[1][15] = [2];
      patterns[2][0] = [4];
      patterns[2][8] = [5];
      patterns[3][4] = [3];
      patterns[3][12] = [3];
    }
    return patterns;
  }

  function defaultPads(group) {
    return DEFAULT_PAD_SOUNDS[group].map((soundId, i) => ({
      soundId,
      amp: group === 'B' ? 0.9 : group === 'A' ? 0.85 : 0.7,
      pitch: 0.5,
      mode: SOUND_BY_ID[soundId] && SOUND_BY_ID[soundId].loopable ? 'loop' : 'oneshot',
      label: (SOUND_BY_ID[soundId] && SOUND_BY_ID[soundId].label) || soundId,
      customName: null
    }));
  }

  function defaultScenes() {
    // Each scene: per-group { pattern, muted, level }
    return [
      { // SC1 riddim in
        A: { pattern: 0, muted: false, level: 0.85 },
        B: { pattern: 0, muted: false, level: 0.9 },
        C: { pattern: 0, muted: false, level: 0.7 },
        D: { pattern: 0, muted: true, level: 0.6 }
      },
      { // SC2 verse denser
        A: { pattern: 1, muted: false, level: 0.85 },
        B: { pattern: 1, muted: false, level: 0.9 },
        C: { pattern: 1, muted: false, level: 0.75 },
        D: { pattern: 0, muted: true, level: 0.6 }
      },
      { // SC3 dub out (sparse drums)
        A: { pattern: 2, muted: false, level: 0.7 },
        B: { pattern: 2, muted: false, level: 0.85 },
        C: { pattern: 0, muted: false, level: 0.8 },
        D: { pattern: 1, muted: false, level: 0.55 }
      },
      { // SC4 siren break
        A: { pattern: 0, muted: true, level: 0.5 },
        B: { pattern: 0, muted: true, level: 0.5 },
        C: { pattern: 0, muted: true, level: 0.5 },
        D: { pattern: 0, muted: false, level: 0.85 }
      },
      { // SC5 bass drop
        A: { pattern: 3, muted: false, level: 0.6 },
        B: { pattern: 3, muted: false, level: 1 },
        C: { pattern: 0, muted: true, level: 0.4 },
        D: { pattern: 0, muted: true, level: 0.4 }
      },
      { // SC6 full
        A: { pattern: 1, muted: false, level: 0.9 },
        B: { pattern: 0, muted: false, level: 0.9 },
        C: { pattern: 2, muted: false, level: 0.8 },
        D: { pattern: 2, muted: false, level: 0.65 }
      }
    ];
  }

  function createDefaultState() {
    const groups = {};
    for (const g of GROUPS) {
      groups[g] = {
        level: g === 'B' ? 0.9 : g === 'A' ? 0.85 : 0.7,
        muted: g === 'D',
        pattern: 0,
        pads: defaultPads(g),
        patterns: defaultPatterns(g),
        sendA: g === 'C' ? 0.35 : g === 'A' ? 0.08 : 0.12,
        sendB: g === 'C' ? 0.2 : 0.1,
        sendC: g === 'D' ? 0.15 : 0
      };
    }
    return {
      bpm: 74,
      swing: 0.28,
      division: 16,
      master: 0.8,
      limiter: true,
      scene: 0,
      groups,
      scenes: defaultScenes(),
      macros: {
        delayTime: 0.5,
        feedback: 0.65,
        filterFreq: 0.55,
        reverbSend: 0.35,
        selfFeedback: 0,
        punch: 0,
        killAllSends: 0
      }
    };
  }

  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.playing = false;
      this.state = createDefaultState();
      this.bpm = this.state.bpm;
      this.swing = this.state.swing;
      this.division = this.state.division;
      this.schedulerTimer = null;
      this.nextNoteTime = 0;
      this.currentStep = 0;
      this.lookahead = 25;
      this.scheduleAhead = 0.12;
      this.customBuffers = {}; // `${group}:${padIndex}` -> AudioBuffer
      this.loopVoices = {}; // key -> { stop }
      this.masterLimiterOn = true;
      this._meterLevel = 0;
      this._killSendsLatch = false;
      this._sirenNodes = null;
      this._punchNodes = null;
      this.onStep = null;
      this.nodes = null;
    }

    get soundLibrary() {
      return SOUND_LIB;
    }

    async init() {
      if (this.ctx) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      await this._buildGraph();
      this._applyAll();
    }

    async resume() {
      if (!this.ctx) await this.init();
      if (this.ctx.state !== 'running') await this.ctx.resume();
    }

    async _buildGraph() {
      const ctx = this.ctx;
      const masterGain = ctx.createGain();
      masterGain.gain.value = this.state.master;

      const masterLimiter = ctx.createDynamicsCompressor();
      masterLimiter.threshold.value = -6;
      masterLimiter.knee.value = 4;
      masterLimiter.ratio.value = 12;
      masterLimiter.attack.value = 0.003;
      masterLimiter.release.value = 0.12;

      // Soft bus compressor for "console" glue
      const busComp = ctx.createDynamicsCompressor();
      busComp.threshold.value = -18;
      busComp.knee.value = 8;
      busComp.ratio.value = 3;
      busComp.attack.value = 0.01;
      busComp.release.value = 0.22;

      const meter = ctx.createAnalyser();
      meter.fftSize = 256;
      this._meterData = new Uint8Array(meter.frequencyBinCount);

      const groups = {};
      for (const id of GROUPS) {
        const input = ctx.createGain();
        const vol = ctx.createGain();
        const mute = ctx.createGain();
        const sendA = ctx.createGain();
        const sendB = ctx.createGain();
        const sendC = ctx.createGain();
        vol.gain.value = this.state.groups[id].level;
        mute.gain.value = this.state.groups[id].muted ? 0 : 1;
        sendA.gain.value = this.state.groups[id].sendA;
        sendB.gain.value = this.state.groups[id].sendB;
        sendC.gain.value = this.state.groups[id].sendC;
        input.connect(vol);
        vol.connect(mute);
        mute.connect(busComp);
        mute.connect(sendA);
        mute.connect(sendB);
        mute.connect(sendC);
        groups[id] = { input, vol, mute, sendA, sendB, sendC };
      }

      // RETURN A: Tape echo
      const echoIn = ctx.createGain();
      const autoFilter = ctx.createBiquadFilter();
      autoFilter.type = 'lowpass';
      autoFilter.frequency.value = 2500;
      autoFilter.Q.value = 0.7;
      const delay = ctx.createDelay(2.0);
      delay.delayTime.value = this._dottedQuarter();
      const feedback = ctx.createGain();
      feedback.gain.value = 0.65;
      const fbLP = ctx.createBiquadFilter();
      fbLP.type = 'lowpass';
      fbLP.frequency.value = 6000;
      const fbHP = ctx.createBiquadFilter();
      fbHP.type = 'highpass';
      fbHP.frequency.value = 250;
      const tapeSat = ctx.createWaveShaper();
      tapeSat.curve = this._makeSaturationCurve(0.55);
      tapeSat.oversample = '2x';
      const wow = ctx.createOscillator();
      wow.type = 'sine';
      wow.frequency.value = 0.35;
      const wowGain = ctx.createGain();
      wowGain.gain.value = 0.0018;
      wow.start();
      wow.connect(wowGain);
      wowGain.connect(delay.delayTime);
      const echoOut = ctx.createGain();
      const echoLim = ctx.createDynamicsCompressor();
      echoLim.threshold.value = -8;
      echoLim.ratio.value = 10;
      echoLim.attack.value = 0.002;
      echoLim.release.value = 0.15;
      for (const id of GROUPS) groups[id].sendA.connect(echoIn);
      echoIn.connect(autoFilter);
      autoFilter.connect(delay);
      delay.connect(fbHP);
      fbHP.connect(fbLP);
      fbLP.connect(tapeSat);
      tapeSat.connect(feedback);
      feedback.connect(delay);
      delay.connect(echoOut);
      echoOut.connect(echoLim);
      echoLim.connect(masterGain);

      // RETURN B: Dark reverb
      const revIn = ctx.createGain();
      const convolver = ctx.createConvolver();
      convolver.buffer = this._makeImpulse(2.5);
      const revLP = ctx.createBiquadFilter();
      revLP.type = 'lowpass';
      revLP.frequency.value = 3500;
      const revBus = ctx.createGain();
      revBus.gain.value = this.state.macros.reverbSend;
      const revLim = ctx.createDynamicsCompressor();
      revLim.threshold.value = -10;
      revLim.ratio.value = 8;
      for (const id of GROUPS) groups[id].sendB.connect(revIn);
      revIn.connect(convolver);
      convolver.connect(revLP);
      revLP.connect(revBus);
      revBus.connect(revLim);
      revLim.connect(masterGain);

      // RETURN C: Feedback dub
      const dubIn = ctx.createGain();
      const dubDelay = ctx.createDelay(1.5);
      dubDelay.delayTime.value = this._eighth() * 3;
      const selfFb = ctx.createGain();
      selfFb.gain.value = 0;
      const dubLP = ctx.createBiquadFilter();
      dubLP.type = 'lowpass';
      dubLP.frequency.value = 4000;
      const dubLim = ctx.createDynamicsCompressor();
      dubLim.threshold.value = -8;
      dubLim.ratio.value = 12;
      for (const id of GROUPS) groups[id].sendC.connect(dubIn);
      dubIn.connect(dubDelay);
      dubDelay.connect(dubLP);
      dubLP.connect(selfFb);
      selfFb.connect(dubDelay);
      dubDelay.connect(dubLim);
      dubLim.connect(masterGain);

      // Punch-in FX: temporary send boost + filter dip
      const punchGain = ctx.createGain();
      punchGain.gain.value = 0;

      busComp.connect(masterGain);
      masterGain.connect(masterLimiter);
      masterLimiter.connect(meter);
      meter.connect(ctx.destination);

      this.nodes = {
        masterGain,
        masterLimiter,
        busComp,
        meter,
        groups,
        echo: { echoIn, autoFilter, delay, feedback, echoOut, echoLim },
        reverb: { revIn, convolver, revLP, revBus, revLim },
        dub: { dubIn, dubDelay, selfFb, dubLim },
        punchGain,
        wow,
        wowGain
      };
    }

    _makeSaturationCurve(amount) {
      const n = 2048;
      const curve = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const x = (i * 2) / n - 1;
        curve[i] = Math.tanh(x * (1 + amount * 4));
      }
      return curve;
    }

    _makeImpulse(seconds) {
      const rate = this.ctx.sampleRate;
      const len = Math.floor(rate * seconds);
      const buf = this.ctx.createBuffer(2, len, rate);
      for (let ch = 0; ch < 2; ch++) {
        const data = buf.getChannelData(ch);
        for (let i = 0; i < len; i++) {
          const t = i / len;
          data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 2.2) * 0.55;
          if (i % 2 === ch) data[i] *= 0.85;
        }
      }
      return buf;
    }

    _beat() {
      return 60 / this.bpm;
    }

    _dottedQuarter() {
      return this._beat() * 1.5;
    }

    _eighth() {
      return this._beat() / 2;
    }

    _stepDuration() {
      // division 8/16/32 relative to beat
      return this._beat() * (4 / this.division);
    }

    setBpm(bpm) {
      this.bpm = clamp(bpm, 68, 84);
      this.state.bpm = this.bpm;
      if (this.nodes) {
        const t = this.ctx.currentTime;
        this.nodes.echo.delay.delayTime.setTargetAtTime(this._dottedQuarter(), t, 0.05);
        this.nodes.dub.dubDelay.delayTime.setTargetAtTime(this._eighth() * 3, t, 0.05);
      }
    }

    setSwing(v) {
      this.swing = clamp(v, 0, 1);
      this.state.swing = this.swing;
    }

    setDivision(div) {
      this.division = [8, 16, 32].includes(div) ? div : 16;
      this.state.division = this.division;
    }

    setMaster(v) {
      this.state.master = clamp(v, 0, 1);
      if (!this.nodes) return;
      this.nodes.masterGain.gain.setTargetAtTime(this.state.master, this.ctx.currentTime, 0.02);
    }

    setLimiter(on) {
      this.masterLimiterOn = !!on;
      this.state.limiter = this.masterLimiterOn;
      if (!this.nodes) return;
      this.nodes.masterLimiter.threshold.value = on ? -6 : 0;
      this.nodes.masterLimiter.ratio.value = on ? 12 : 1.5;
    }

    setGroupLevel(id, v) {
      this.state.groups[id].level = clamp(v, 0, 1);
      if (!this.nodes) return;
      this.nodes.groups[id].vol.gain.setTargetAtTime(this.state.groups[id].level, this.ctx.currentTime, 0.02);
    }

    setGroupMute(id, on) {
      this.state.groups[id].muted = !!on;
      if (!this.nodes) return;
      this.nodes.groups[id].mute.gain.setTargetAtTime(on ? 0 : 1, this.ctx.currentTime, 0.01);
    }

    toggleGroupMute(id) {
      this.setGroupMute(id, !this.state.groups[id].muted);
      return this.state.groups[id].muted;
    }

    setGroupPattern(id, patternIndex) {
      this.state.groups[id].pattern = clamp(patternIndex | 0, 0, PATTERN_COUNT - 1);
    }

    setScene(index) {
      index = clamp(index | 0, 0, SCENE_COUNT - 1);
      this.state.scene = index;
      const sc = this.state.scenes[index];
      for (const g of GROUPS) {
        const entry = sc[g];
        this.setGroupPattern(g, entry.pattern);
        this.setGroupMute(g, entry.muted);
        this.setGroupLevel(g, entry.level);
      }
      return index;
    }

    captureScene(index) {
      index = clamp(index | 0, 0, SCENE_COUNT - 1);
      const snap = {};
      for (const g of GROUPS) {
        const grp = this.state.groups[g];
        snap[g] = { pattern: grp.pattern, muted: grp.muted, level: grp.level };
      }
      this.state.scenes[index] = snap;
      this.state.scene = index;
    }

    setSend(group, bus, v) {
      const key = bus === 'A' ? 'sendA' : bus === 'B' ? 'sendB' : 'sendC';
      this.state.groups[group][key] = clamp(v, 0, 1);
      if (!this.nodes || this._killSendsLatch) return;
      this.nodes.groups[group][key].gain.setTargetAtTime(this.state.groups[group][key], this.ctx.currentTime, 0.02);
    }

    setMacro(name, v) {
      v = clamp(v, 0, 1);
      this.state.macros[name] = v;
      if (!this.nodes) return;
      const t = this.ctx.currentTime;
      const n = this.nodes;
      switch (name) {
        case 'delayTime': {
          const beats = 0.5 + v * 1.5;
          n.echo.delay.delayTime.setTargetAtTime(this._beat() * beats, t, 0.04);
          break;
        }
        case 'feedback':
          n.echo.feedback.gain.setTargetAtTime(v * 0.9, t, 0.03);
          break;
        case 'filterFreq': {
          const hz = 300 * Math.pow(8000 / 300, v);
          n.echo.autoFilter.frequency.setTargetAtTime(hz, t, 0.03);
          break;
        }
        case 'reverbSend':
          n.reverb.revBus.gain.setTargetAtTime(v, t, 0.03);
          break;
        case 'selfFeedback':
          n.dub.selfFb.gain.setTargetAtTime(v * 0.6, t, 0.03);
          break;
        case 'punch':
          if (v > 0.5) this.triggerPunch(true);
          else this.triggerPunch(false);
          break;
        case 'killAllSends':
          this.killAllSends(v > 0.5);
          break;
        default:
          break;
      }
    }

    killAllSends(on) {
      if (!this.nodes) return;
      const t = this.ctx.currentTime;
      if (on) {
        this._killSendsLatch = true;
        this.state.macros.killAllSends = 1;
        for (const id of GROUPS) {
          this.nodes.groups[id].sendA.gain.setTargetAtTime(0, t, 0.02);
          this.nodes.groups[id].sendB.gain.setTargetAtTime(0, t, 0.02);
          this.nodes.groups[id].sendC.gain.setTargetAtTime(0, t, 0.02);
          this.state.groups[id].sendA = 0;
          this.state.groups[id].sendB = 0;
          this.state.groups[id].sendC = 0;
        }
      } else {
        this._killSendsLatch = false;
        this.state.macros.killAllSends = 0;
      }
    }

    triggerPunch(on) {
      if (!this.nodes) return;
      const t = this.ctx.currentTime;
      this.state.macros.punch = on ? 1 : 0;
      if (on) {
        // Filter ride + feedback bump
        const prevF = this.state.macros.filterFreq;
        const prevFb = this.state.macros.feedback;
        this._punchPrev = { filterFreq: prevF, feedback: prevFb };
        this.setMacro('filterFreq', Math.max(0.15, prevF - 0.35));
        this.setMacro('feedback', Math.min(0.95, prevFb + 0.2));
        // Boost group C/D sends briefly
        for (const id of ['C', 'D']) {
          this.nodes.groups[id].sendA.gain.setTargetAtTime(
            Math.min(1, this.state.groups[id].sendA + 0.4),
            t,
            0.02
          );
        }
      } else if (this._punchPrev) {
        this.setMacro('filterFreq', this._punchPrev.filterFreq);
        this.setMacro('feedback', this._punchPrev.feedback);
        for (const id of ['C', 'D']) {
          if (!this._killSendsLatch) {
            this.nodes.groups[id].sendA.gain.setTargetAtTime(this.state.groups[id].sendA, t, 0.05);
          }
        }
        this._punchPrev = null;
      }
    }

    _applyAll() {
      this.setBpm(this.bpm);
      this.setSwing(this.swing);
      this.setDivision(this.division);
      this.setMaster(this.state.master);
      this.setLimiter(this.masterLimiterOn);
      for (const id of GROUPS) {
        this.setGroupLevel(id, this.state.groups[id].level);
        this.setGroupMute(id, this.state.groups[id].muted);
        if (!this._killSendsLatch) {
          this.nodes.groups[id].sendA.gain.value = this.state.groups[id].sendA;
          this.nodes.groups[id].sendB.gain.value = this.state.groups[id].sendB;
          this.nodes.groups[id].sendC.gain.value = this.state.groups[id].sendC;
        }
      }
      for (const k of Object.keys(this.state.macros)) {
        if (k === 'killAllSends' || k === 'punch') continue;
        this.setMacro(k, this.state.macros[k]);
      }
    }

    start() {
      if (this.playing) return;
      this.playing = true;
      this.nextNoteTime = this.ctx.currentTime + 0.05;
      this.currentStep = 0;
      this.schedulerTimer = setInterval(() => this._scheduler(), this.lookahead);
    }

    stop() {
      this.playing = false;
      if (this.schedulerTimer) {
        clearInterval(this.schedulerTimer);
        this.schedulerTimer = null;
      }
      this.stopSiren();
      this.triggerPunch(false);
      this._stopAllLoops();
      if (this.onStep) this.onStep(-1);
    }

    toggle() {
      if (this.playing) this.stop();
      else this.start();
      return this.playing;
    }

    _scheduler() {
      while (this.nextNoteTime < this.ctx.currentTime + this.scheduleAhead) {
        this._scheduleStep(this.currentStep, this.nextNoteTime);
        if (this.onStep) this.onStep(this.currentStep);
        let dur = this._stepDuration();
        // Swing on odd 16th-feel steps when division is 16 or 32
        if (this.swing > 0 && this.currentStep % 2 === 1) {
          dur *= 1 + this.swing * 0.55;
        } else if (this.swing > 0 && this.currentStep % 2 === 0) {
          dur *= 1 - this.swing * 0.25;
        }
        this.nextNoteTime += dur;
        const stepsPerBar = this.division === 8 ? 8 : this.division === 32 ? 32 : 16;
        this.currentStep = (this.currentStep + 1) % stepsPerBar;
      }
    }

    _scheduleStep(step, time) {
      // Map transport steps onto 16-slot patterns
      let patStep = step % STEPS;
      if (this.division === 8) patStep = (step * 2) % STEPS;
      else if (this.division === 32) patStep = Math.floor(step / 2) % STEPS;
      for (const g of GROUPS) {
        const grp = this.state.groups[g];
        if (grp.muted) continue;
        const pattern = grp.patterns[grp.pattern];
        const hits = pattern[patStep] || [];
        for (const padIndex of hits) {
          this.triggerPad(g, padIndex, time, false);
        }
      }
    }

    _dest(group) {
      return this.nodes.groups[group].input;
    }

    _padKey(group, padIndex) {
      return group + ':' + padIndex;
    }

    triggerPad(group, padIndex, time, fromUI) {
      if (!this.nodes) return;
      const pad = this.state.groups[group].pads[padIndex];
      if (!pad) return;
      time = time == null ? this.ctx.currentTime : time;
      const key = this._padKey(group, padIndex);
      const custom = this.customBuffers[key];

      if (pad.mode === 'loop' && fromUI) {
        if (this.loopVoices[key]) {
          this._stopLoop(key);
          return;
        }
      }

      if (custom) {
        this._playBuffer(group, pad, custom, time, key, fromUI);
        return;
      }

      const def = SOUND_BY_ID[pad.soundId] || SOUND_BY_ID.kick;
      this._synth(def, group, pad, time, key, fromUI);
    }

    _playBuffer(group, pad, buf, time, key, fromUI) {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const rate = Math.pow(2, (pad.pitch - 0.5) * 2); // ±1 octave
      src.playbackRate.value = rate;
      const g = this.ctx.createGain();
      g.gain.value = pad.amp;
      src.connect(g);
      g.connect(this._dest(group));
      if (pad.mode === 'loop' && fromUI) {
        src.loop = true;
        src.start(time);
        this.loopVoices[key] = {
          stop: () => {
            try {
              g.gain.setTargetAtTime(0.001, this.ctx.currentTime, 0.03);
              src.stop(this.ctx.currentTime + 0.08);
            } catch (_) { /* noop */ }
            delete this.loopVoices[key];
          }
        };
      } else {
        src.start(time);
        try {
          src.stop(time + Math.min(buf.duration / rate, 4));
        } catch (_) { /* noop */ }
      }
    }

    _stopLoop(key) {
      if (this.loopVoices[key]) this.loopVoices[key].stop();
    }

    _stopAllLoops() {
      for (const key of Object.keys(this.loopVoices)) this._stopLoop(key);
    }

    _synth(def, group, pad, time, key, fromUI) {
      const amp = pad.amp;
      const pitchMul = Math.pow(2, (pad.pitch - 0.5) * 2);
      const ctx = this.ctx;
      const dest = this._dest(group);

      const out = (node, gainVal, dur) => {
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, time);
        g.gain.exponentialRampToValueAtTime(Math.max(0.001, gainVal * amp), time + 0.008);
        g.gain.exponentialRampToValueAtTime(0.001, time + dur);
        node.connect(g);
        g.connect(dest);
        return g;
      };

      switch (def.kind) {
        case 'kick': {
          const osc = ctx.createOscillator();
          osc.type = 'sine';
          const f0 = 110 * pitchMul;
          osc.frequency.setValueAtTime(f0, time);
          osc.frequency.exponentialRampToValueAtTime(42 * pitchMul, time + 0.18);
          out(osc, 1, 0.3);
          osc.start(time);
          osc.stop(time + 0.32);
          break;
        }
        case 'snare': {
          this._noiseBurst(dest, time, amp, 1800, 0.16, 0.85 * pitchMul);
          const osc = ctx.createOscillator();
          osc.type = 'triangle';
          osc.frequency.value = 220 * pitchMul;
          out(osc, 0.35, 0.1);
          osc.start(time);
          osc.stop(time + 0.12);
          break;
        }
        case 'rim': {
          const osc = ctx.createOscillator();
          osc.type = 'square';
          osc.frequency.value = 380 * pitchMul;
          out(osc, 0.4, 0.05);
          osc.start(time);
          osc.stop(time + 0.06);
          this._noiseBurst(dest, time, amp * 0.4, 2500, 0.04, 1);
          break;
        }
        case 'hat': {
          this._noiseBurst(dest, time, amp * (def.open ? 0.35 : 0.25), 7000, def.open ? 0.22 : 0.045, pitchMul);
          break;
        }
        case 'clap': {
          for (let i = 0; i < 3; i++) {
            this._noiseBurst(dest, time + i * 0.012, amp * 0.55, 1600, 0.08, pitchMul);
          }
          break;
        }
        case 'perc': {
          const osc = ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.setValueAtTime((def.tone ? 660 : 480) * pitchMul, time);
          osc.frequency.exponentialRampToValueAtTime(120 * pitchMul, time + 0.12);
          out(osc, 0.7, 0.14);
          osc.start(time);
          osc.stop(time + 0.16);
          break;
        }
        case 'tom': {
          const osc = ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(220 * pitchMul, time);
          osc.frequency.exponentialRampToValueAtTime(80 * pitchMul, time + 0.2);
          out(osc, 0.85, 0.28);
          osc.start(time);
          osc.stop(time + 0.3);
          break;
        }
        case 'shaker': {
          this._noiseBurst(dest, time, amp * 0.3, 9000, 0.08, pitchMul);
          break;
        }
        case 'bass':
        case 'sub': {
          const note = (def.note || 36);
          const osc = ctx.createOscillator();
          osc.type = def.kind === 'sub' ? 'sine' : 'sine';
          const sat = ctx.createWaveShaper();
          sat.curve = this._makeSaturationCurve(0.7);
          const g = ctx.createGain();
          osc.frequency.value = midiToFreq(note) * pitchMul;
          g.gain.setValueAtTime(0.0001, time);
          g.gain.exponentialRampToValueAtTime(0.9 * amp, time + 0.02);
          g.gain.exponentialRampToValueAtTime(0.001, time + (def.kind === 'sub' ? 0.55 : 0.42));
          osc.connect(sat);
          sat.connect(g);
          g.connect(dest);
          osc.start(time);
          osc.stop(time + 0.6);
          break;
        }
        case 'bassSlide': {
          const osc = ctx.createOscillator();
          osc.type = 'sawtooth';
          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.value = 600;
          const g = ctx.createGain();
          osc.frequency.setValueAtTime(midiToFreq(43) * pitchMul, time);
          osc.frequency.exponentialRampToValueAtTime(midiToFreq(36) * pitchMul, time + 0.28);
          g.gain.setValueAtTime(0.0001, time);
          g.gain.exponentialRampToValueAtTime(0.55 * amp, time + 0.02);
          g.gain.exponentialRampToValueAtTime(0.001, time + 0.4);
          osc.connect(lp);
          lp.connect(g);
          g.connect(dest);
          osc.start(time);
          osc.stop(time + 0.45);
          break;
        }
        case 'skank': {
          const base = def.up ? [62, 65, 69] : [60, 64, 67];
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, time);
          g.gain.exponentialRampToValueAtTime(0.55 * amp, time + 0.005);
          g.gain.exponentialRampToValueAtTime(0.001, time + 0.09);
          for (const m of base) {
            const osc = ctx.createOscillator();
            osc.type = 'square';
            osc.frequency.value = midiToFreq(m) * pitchMul;
            const lp = ctx.createBiquadFilter();
            lp.type = 'lowpass';
            lp.frequency.value = 1400;
            const og = ctx.createGain();
            og.gain.value = 0.22;
            osc.connect(lp);
            lp.connect(og);
            og.connect(g);
            osc.start(time);
            osc.stop(time + 0.1);
          }
          g.connect(dest);
          break;
        }
        case 'keys':
        case 'organ': {
          const notes = def.kind === 'organ' ? [48, 55, 60, 64] : [67, 72, 76];
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, time);
          g.gain.exponentialRampToValueAtTime(0.4 * amp, time + 0.01);
          g.gain.exponentialRampToValueAtTime(0.001, time + 0.4);
          for (const m of notes) {
            const osc = ctx.createOscillator();
            osc.type = def.kind === 'organ' ? 'sine' : 'sawtooth';
            osc.frequency.value = midiToFreq(m) * pitchMul;
            const bp = ctx.createBiquadFilter();
            bp.type = 'bandpass';
            bp.frequency.value = def.kind === 'organ' ? 700 : 900;
            const og = ctx.createGain();
            og.gain.value = 0.16;
            osc.connect(bp);
            bp.connect(og);
            og.connect(g);
            osc.start(time);
            osc.stop(time + 0.42);
          }
          g.connect(dest);
          break;
        }
        case 'lead': {
          const osc = ctx.createOscillator();
          osc.type = 'sawtooth';
          osc.frequency.value = midiToFreq(72) * pitchMul;
          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(2200, time);
          lp.frequency.exponentialRampToValueAtTime(600, time + 0.25);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, time);
          g.gain.exponentialRampToValueAtTime(0.45 * amp, time + 0.01);
          g.gain.exponentialRampToValueAtTime(0.001, time + 0.3);
          osc.connect(lp);
          lp.connect(g);
          g.connect(dest);
          osc.start(time);
          osc.stop(time + 0.32);
          break;
        }
        case 'bubble': {
          const osc = ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(880 * pitchMul, time);
          osc.frequency.exponentialRampToValueAtTime(220 * pitchMul, time + 0.2);
          out(osc, 0.5, 0.25);
          osc.start(time);
          osc.stop(time + 0.28);
          break;
        }
        case 'siren': {
          if (fromUI && pad.mode === 'loop') {
            this.startSiren(group, pad);
            this.loopVoices[key] = { stop: () => this.stopSiren() };
          } else {
            this._sirenOneShot(dest, time, amp, pitchMul);
          }
          break;
        }
        case 'horn': {
          const osc = ctx.createOscillator();
          osc.type = 'sawtooth';
          osc.frequency.value = 220 * pitchMul;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, time);
          g.gain.exponentialRampToValueAtTime(0.5 * amp, time + 0.02);
          g.gain.setValueAtTime(0.5 * amp, time + 0.15);
          g.gain.exponentialRampToValueAtTime(0.001, time + 0.35);
          osc.connect(g);
          g.connect(dest);
          osc.start(time);
          osc.stop(time + 0.4);
          break;
        }
        case 'laser': {
          const osc = ctx.createOscillator();
          osc.type = 'square';
          osc.frequency.setValueAtTime(1400 * pitchMul, time);
          osc.frequency.exponentialRampToValueAtTime(80 * pitchMul, time + 0.22);
          out(osc, 0.35, 0.25);
          osc.start(time);
          osc.stop(time + 0.28);
          break;
        }
        case 'noise': {
          this._noiseBurst(dest, time, amp * 0.5, 2000, 0.35, pitchMul);
          break;
        }
        case 'stab': {
          const notes = [60, 63, 67];
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, time);
          g.gain.exponentialRampToValueAtTime(0.5 * amp, time + 0.005);
          g.gain.exponentialRampToValueAtTime(0.001, time + 0.12);
          for (const m of notes) {
            const osc = ctx.createOscillator();
            osc.type = 'sawtooth';
            osc.frequency.value = midiToFreq(m) * pitchMul;
            const og = ctx.createGain();
            og.gain.value = 0.2;
            osc.connect(og);
            og.connect(g);
            osc.start(time);
            osc.stop(time + 0.14);
          }
          g.connect(dest);
          break;
        }
        default:
          this._noiseBurst(dest, time, amp * 0.4, 1500, 0.1, pitchMul);
      }
    }

    _noiseBurst(dest, time, amp, freq, dur, pitchMul) {
      const ctx = this.ctx;
      const len = Math.floor(ctx.sampleRate * Math.max(dur, 0.02));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = freq > 5000 ? 'highpass' : 'bandpass';
      bp.frequency.value = freq * (pitchMul || 1);
      bp.Q.value = 0.7;
      const g = ctx.createGain();
      g.gain.setValueAtTime(Math.max(0.001, amp), time);
      g.gain.exponentialRampToValueAtTime(0.001, time + dur);
      noise.connect(bp);
      bp.connect(g);
      g.connect(dest);
      noise.start(time);
      noise.stop(time + dur + 0.02);
    }

    _sirenOneShot(dest, time, amp, pitchMul) {
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(440 * pitchMul, time);
      osc.frequency.linearRampToValueAtTime(880 * pitchMul, time + 0.4);
      osc.frequency.linearRampToValueAtTime(330 * pitchMul, time + 0.9);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2200;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, time);
      g.gain.exponentialRampToValueAtTime(0.35 * amp, time + 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, time + 1.0);
      osc.connect(lp);
      lp.connect(g);
      g.connect(dest);
      osc.start(time);
      osc.stop(time + 1.05);
    }

    startSiren(group, pad) {
      if (this._sirenNodes) return;
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      const pitch = pad ? pad.pitch : 0.5;
      const amp = pad ? pad.amp : 0.7;
      const base = midiToFreq(60 + (pitch - 0.5) * 24);
      osc.frequency.value = base;
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.45;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 80;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      const g = ctx.createGain();
      g.gain.value = 0.0001;
      g.gain.exponentialRampToValueAtTime(0.35 * amp, ctx.currentTime + 0.08);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2200;
      osc.connect(lp);
      lp.connect(g);
      g.connect(this._dest(group || 'D'));
      osc.start();
      lfo.start();
      this._sirenNodes = { osc, lfo, g };
    }

    stopSiren() {
      if (!this._sirenNodes) return;
      const { osc, lfo, g } = this._sirenNodes;
      const t = this.ctx.currentTime;
      try {
        g.gain.cancelScheduledValues(t);
        g.gain.setValueAtTime(Math.max(g.gain.value, 0.001), t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
        osc.stop(t + 0.25);
        lfo.stop(t + 0.25);
      } catch (_) { /* noop */ }
      this._sirenNodes = null;
    }

    setPadAmp(group, padIndex, v) {
      this.state.groups[group].pads[padIndex].amp = clamp(v, 0, 1);
    }

    setPadPitch(group, padIndex, v) {
      this.state.groups[group].pads[padIndex].pitch = clamp(v, 0, 1);
    }

    setPadMode(group, padIndex, mode) {
      this.state.groups[group].pads[padIndex].mode = mode === 'loop' ? 'loop' : 'oneshot';
    }

    setPadSound(group, padIndex, soundId) {
      const def = SOUND_BY_ID[soundId];
      if (!def) return;
      const pad = this.state.groups[group].pads[padIndex];
      pad.soundId = soundId;
      pad.label = def.label;
      pad.customName = null;
      if (def.loopable) pad.mode = 'loop';
      else pad.mode = 'oneshot';
      delete this.customBuffers[this._padKey(group, padIndex)];
    }

    browsePadSound(group, padIndex, delta) {
      const pad = this.state.groups[group].pads[padIndex];
      const idx = SOUND_LIB.findIndex((s) => s.id === pad.soundId);
      const next = (idx + delta + SOUND_LIB.length) % SOUND_LIB.length;
      this.setPadSound(group, padIndex, SOUND_LIB[next].id);
      return SOUND_LIB[next];
    }

    togglePadStep(group, padIndex, step) {
      const pattern = this.state.groups[group].patterns[this.state.groups[group].pattern];
      const row = pattern[step];
      const i = row.indexOf(padIndex);
      if (i >= 0) row.splice(i, 1);
      else row.push(padIndex);
      return row.includes(padIndex);
    }

    async loadSample(group, padIndex, arrayBuffer, fileName) {
      if (!this.ctx) await this.init();
      const buf = await this.ctx.decodeAudioData(arrayBuffer.slice(0));
      const key = this._padKey(group, padIndex);
      this.customBuffers[key] = buf;
      const pad = this.state.groups[group].pads[padIndex];
      pad.customName = fileName || 'sample';
      pad.label = pad.customName.replace(/\.[^.]+$/, '').slice(0, 10).toUpperCase();
      return { duration: buf.duration };
    }

    getMeterLevel() {
      if (!this.nodes) return 0;
      this.nodes.meter.getByteTimeDomainData(this._meterData);
      let peak = 0;
      for (let i = 0; i < this._meterData.length; i++) {
        const v = Math.abs(this._meterData[i] - 128) / 128;
        if (v > peak) peak = v;
      }
      this._meterLevel = this._meterLevel * 0.7 + peak * 0.3;
      return this._meterLevel;
    }

    exportState() {
      return JSON.parse(JSON.stringify({
        version: 2,
        bpm: this.bpm,
        swing: this.swing,
        division: this.division,
        master: this.state.master,
        limiter: this.masterLimiterOn,
        scene: this.state.scene,
        groups: this.state.groups,
        scenes: this.state.scenes,
        macros: this.state.macros
      }));
    }

    importState(data) {
      if (!data) return;
      // v1 mixer sessions: soft-ignore incompatible track maps
      if (data.version === 2 || data.groups) {
        if (typeof data.bpm === 'number') this.setBpm(data.bpm);
        if (typeof data.swing === 'number') this.setSwing(data.swing);
        if (typeof data.division === 'number') this.setDivision(data.division);
        if (typeof data.master === 'number') this.setMaster(data.master);
        if (typeof data.limiter === 'boolean') this.setLimiter(data.limiter);
        if (data.macros) {
          for (const [k, v] of Object.entries(data.macros)) {
            if (k === 'killAllSends' || k === 'punch') this.state.macros[k] = v;
            else this.setMacro(k, v);
          }
        }
        if (data.groups) {
          for (const g of GROUPS) {
            if (!data.groups[g]) continue;
            const src = data.groups[g];
            const dst = this.state.groups[g];
            if (typeof src.level === 'number') this.setGroupLevel(g, src.level);
            if (typeof src.muted === 'boolean') this.setGroupMute(g, src.muted);
            if (typeof src.pattern === 'number') this.setGroupPattern(g, src.pattern);
            if (typeof src.sendA === 'number') this.setSend(g, 'A', src.sendA);
            if (typeof src.sendB === 'number') this.setSend(g, 'B', src.sendB);
            if (typeof src.sendC === 'number') this.setSend(g, 'C', src.sendC);
            if (Array.isArray(src.pads)) {
              for (let i = 0; i < PAD_COUNT; i++) {
                if (!src.pads[i]) continue;
                Object.assign(dst.pads[i], src.pads[i]);
              }
            }
            if (Array.isArray(src.patterns)) dst.patterns = src.patterns;
          }
        }
        if (Array.isArray(data.scenes)) this.state.scenes = data.scenes;
        if (typeof data.scene === 'number') {
          // apply scene snapshot without re-writing patterns from capture
          this.state.scene = data.scene;
        }
      } else if (typeof data.bpm === 'number') {
        this.setBpm(data.bpm);
        if (typeof data.master === 'number') this.setMaster(data.master);
      }
    }
  }

  global.DubAudioEngine = AudioEngine;
  global.DUB_GROUPS = GROUPS;
  global.DUB_PAD_COUNT = PAD_COUNT;
  global.DUB_SOUND_LIB = SOUND_LIB;
  global.DUB_DEFAULT_STATE = createDefaultState;
})(window);
