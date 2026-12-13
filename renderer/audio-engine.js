/**
 * Dub Reggae Console — Web Audio engine
 * Synthesized one-drop riddim + tape echo / reverb / feedback dub returns.
 */
(function (global) {
  'use strict';

  const TRACKS = ['drums', 'bass', 'skank', 'keys', 'vox'];

  const DEFAULTS = {
    bpm: 74,
    master: 0.8,
    limiter: true,
    tracks: {
      drums: { vol: 0.85, mute: false, solo: false, sendA: 0.05, sendB: 0.1, sendC: 0 },
      bass: { vol: 0.9, mute: false, solo: false, sendA: 0, sendB: 0.05, sendC: 0 },
      skank: { vol: 0.7, mute: false, solo: false, sendA: 0.35, sendB: 0.15, sendC: 0 },
      keys: { vol: 0.55, mute: false, solo: false, sendA: 0.2, sendB: 0.25, sendC: 0 },
      vox: { vol: 0.6, mute: false, solo: false, sendA: 0.15, sendB: 0.2, sendC: 0.05 }
    },
    macros: {
      delayTime: 0.5, // dotted 1/4 relative index (mapped)
      feedback: 0.65,
      filterFreq: 0.55, // ~2.5k mid
      reverbSend: 0.35,
      selfFeedback: 0,
      bassKill: 0,
      sirenPitch: 0.5,
      killAllSends: 0
    }
  };

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function midiToFreq(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.playing = false;
      this.bpm = DEFAULTS.bpm;
      this.schedulerTimer = null;
      this.nextNoteTime = 0;
      this.current16th = 0;
      this.lookahead = 25;
      this.scheduleAhead = 0.12;
      this.samples = {}; // track -> AudioBuffer
      this.trackState = JSON.parse(JSON.stringify(DEFAULTS.tracks));
      this.macros = { ...DEFAULTS.macros };
      this.scene = null;
      this.masterLimiterOn = true;
      this._meterLevel = 0;
      this._killSendsLatch = false;
      this._savedSends = null;
      this._sirenNodes = null;
      this.nodes = null;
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

      // Master
      const masterGain = ctx.createGain();
      masterGain.gain.value = DEFAULTS.master;

      const masterLimiter = ctx.createDynamicsCompressor();
      masterLimiter.threshold.value = -6;
      masterLimiter.knee.value = 4;
      masterLimiter.ratio.value = 12;
      masterLimiter.attack.value = 0.003;
      masterLimiter.release.value = 0.12;

      const meter = ctx.createAnalyser();
      meter.fftSize = 256;
      this._meterData = new Uint8Array(meter.frequencyBinCount);

      // Per-track gains + sends
      const tracks = {};
      for (const id of TRACKS) {
        const input = ctx.createGain();
        input.gain.value = 1;
        const vol = ctx.createGain();
        vol.gain.value = this.trackState[id].vol;
        const mute = ctx.createGain();
        mute.gain.value = 1;
        const sendA = ctx.createGain();
        sendA.gain.value = this.trackState[id].sendA;
        const sendB = ctx.createGain();
        sendB.gain.value = this.trackState[id].sendB;
        const sendC = ctx.createGain();
        sendC.gain.value = this.trackState[id].sendC;

        input.connect(vol);
        vol.connect(mute);
        mute.connect(masterGain);
        // post-fader sends
        mute.connect(sendA);
        mute.connect(sendB);
        mute.connect(sendC);

        tracks[id] = { input, vol, mute, sendA, sendB, sendC };
      }

      // —— RETURN A: Tape Echo ——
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

      // Wow/flutter LFO on delay time
      const wow = ctx.createOscillator();
      wow.type = 'sine';
      wow.frequency.value = 0.35;
      const wowGain = ctx.createGain();
      wowGain.gain.value = 0.0018;
      wow.start();
      wow.connect(wowGain);
      wowGain.connect(delay.delayTime);

      const echoOut = ctx.createGain();
      echoOut.gain.value = 1;
      const echoLim = ctx.createDynamicsCompressor();
      echoLim.threshold.value = -8;
      echoLim.knee.value = 6;
      echoLim.ratio.value = 10;
      echoLim.attack.value = 0.002;
      echoLim.release.value = 0.15;

      for (const id of TRACKS) tracks[id].sendA.connect(echoIn);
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

      // —— RETURN B: Reverb ——
      const revIn = ctx.createGain();
      const convolver = ctx.createConvolver();
      convolver.buffer = this._makeImpulse(2.5);
      const revLP = ctx.createBiquadFilter();
      revLP.type = 'lowpass';
      revLP.frequency.value = 3500;
      const revOut = ctx.createGain();
      revOut.gain.value = 1;
      const revBus = ctx.createGain();
      revBus.gain.value = this.macros.reverbSend;
      const revLim = ctx.createDynamicsCompressor();
      revLim.threshold.value = -10;
      revLim.ratio.value = 8;
      revLim.attack.value = 0.005;
      revLim.release.value = 0.2;

      for (const id of TRACKS) tracks[id].sendB.connect(revIn);
      revIn.connect(convolver);
      convolver.connect(revLP);
      revLP.connect(revOut);
      revOut.connect(revBus);
      revBus.connect(revLim);
      revLim.connect(masterGain);

      // —— RETURN C: Feedback Dub ——
      const dubIn = ctx.createGain();
      const dubDelay = ctx.createDelay(1.5);
      dubDelay.delayTime.value = this._eighth() * 3; // dotted 1/8 feel
      const selfFb = ctx.createGain();
      selfFb.gain.value = 0;
      const dubLP = ctx.createBiquadFilter();
      dubLP.type = 'lowpass';
      dubLP.frequency.value = 4000;
      const dubOut = ctx.createGain();
      const dubLim = ctx.createDynamicsCompressor();
      dubLim.threshold.value = -8;
      dubLim.ratio.value = 12;
      dubLim.attack.value = 0.002;
      dubLim.release.value = 0.12;

      for (const id of TRACKS) tracks[id].sendC.connect(dubIn);
      dubIn.connect(dubDelay);
      dubDelay.connect(dubLP);
      dubLP.connect(selfFb);
      selfFb.connect(dubDelay);
      dubDelay.connect(dubOut);
      dubOut.connect(dubLim);
      dubLim.connect(masterGain);

      // Bass kill (HPF on bass track post vol)
      const bassKill = ctx.createBiquadFilter();
      bassKill.type = 'highpass';
      bassKill.frequency.value = 20;
      // reconnect bass: vol -> bassKill -> mute
      tracks.bass.vol.disconnect();
      tracks.bass.vol.connect(bassKill);
      bassKill.connect(tracks.bass.mute);

      masterGain.connect(masterLimiter);
      masterLimiter.connect(meter);
      meter.connect(ctx.destination);

      this.nodes = {
        masterGain,
        masterLimiter,
        meter,
        tracks,
        echo: { echoIn, autoFilter, delay, feedback, echoOut, echoLim },
        reverb: { revIn, convolver, revLP, revOut, revBus, revLim },
        dub: { dubIn, dubDelay, selfFb, dubOut, dubLim },
        bassKill,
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
          // dark long tail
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

    setBpm(bpm) {
      this.bpm = clamp(bpm, 68, 84);
      if (this.nodes) {
        const t = this.ctx.currentTime;
        this.nodes.echo.delay.delayTime.setTargetAtTime(this._dottedQuarter(), t, 0.05);
        this.nodes.dub.dubDelay.delayTime.setTargetAtTime(this._eighth() * 3, t, 0.05);
      }
    }

    setMaster(v) {
      if (!this.nodes) return;
      this.nodes.masterGain.gain.setTargetAtTime(clamp(v, 0, 1), this.ctx.currentTime, 0.02);
    }

    setLimiter(on) {
      this.masterLimiterOn = !!on;
      if (!this.nodes) return;
      // soft bypass by raising threshold when off
      this.nodes.masterLimiter.threshold.value = on ? -6 : 0;
      this.nodes.masterLimiter.ratio.value = on ? 12 : 1.5;
    }

    setTrackVol(id, v) {
      this.trackState[id].vol = clamp(v, 0, 1);
      if (!this.nodes) return;
      this.nodes.tracks[id].vol.gain.setTargetAtTime(this.trackState[id].vol, this.ctx.currentTime, 0.02);
      this._refreshMuteSolo();
    }

    setMute(id, on) {
      this.trackState[id].mute = !!on;
      this._refreshMuteSolo();
    }

    setSolo(id, on) {
      this.trackState[id].solo = !!on;
      this._refreshMuteSolo();
    }

    _refreshMuteSolo() {
      if (!this.nodes) return;
      const anySolo = TRACKS.some((id) => this.trackState[id].solo);
      const t = this.ctx.currentTime;
      for (const id of TRACKS) {
        const st = this.trackState[id];
        let g = 1;
        if (st.mute) g = 0;
        else if (anySolo && !st.solo) g = 0;
        this.nodes.tracks[id].mute.gain.setTargetAtTime(g, t, 0.01);
      }
    }

    setSend(id, bus, v) {
      const key = bus === 'A' ? 'sendA' : bus === 'B' ? 'sendB' : 'sendC';
      this.trackState[id][key] = clamp(v, 0, 1);
      if (!this.nodes || this._killSendsLatch) return;
      this.nodes.tracks[id][key].gain.setTargetAtTime(this.trackState[id][key], this.ctx.currentTime, 0.02);
    }

    setMacro(name, v) {
      v = clamp(v, 0, 1);
      this.macros[name] = v;
      if (!this.nodes) return;
      const t = this.ctx.currentTime;
      const n = this.nodes;

      switch (name) {
        case 'delayTime': {
          // map 0..1 to 1/8 .. dotted 1/2 of beat
          const beats = 0.5 + v * 1.5; // 0.5–2 beats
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
        case 'bassKill': {
          const hz = 20 + v * 380; // up to ~400Hz kill
          n.bassKill.frequency.setTargetAtTime(hz, t, 0.04);
          break;
        }
        case 'sirenPitch':
          // applied live when siren runs
          if (this._sirenNodes) {
            const base = midiToFreq(60 + (v - 0.5) * 24);
            this._sirenNodes.osc.frequency.setTargetAtTime(base, t, 0.05);
          }
          break;
        case 'killAllSends':
          if (v > 0.5) this.killAllSends(true);
          else this.killAllSends(false);
          break;
        default:
          break;
      }
    }

    killAllSends(on) {
      if (!this.nodes) return;
      const t = this.ctx.currentTime;
      if (on) {
        if (!this._killSendsLatch) {
          this._savedSends = {};
          for (const id of TRACKS) {
            this._savedSends[id] = {
              A: this.trackState[id].sendA,
              B: this.trackState[id].sendB,
              C: this.trackState[id].sendC
            };
          }
        }
        this._killSendsLatch = true;
        this.macros.killAllSends = 1;
        for (const id of TRACKS) {
          this.nodes.tracks[id].sendA.gain.setTargetAtTime(0, t, 0.02);
          this.nodes.tracks[id].sendB.gain.setTargetAtTime(0, t, 0.02);
          this.nodes.tracks[id].sendC.gain.setTargetAtTime(0, t, 0.02);
          this.trackState[id].sendA = 0;
          this.trackState[id].sendB = 0;
          this.trackState[id].sendC = 0;
        }
      } else {
        this._killSendsLatch = false;
        this.macros.killAllSends = 0;
        // leave sends at zero (tails already ringing); user can raise again
      }
    }

    _applyAll() {
      this.setBpm(this.bpm);
      for (const id of TRACKS) {
        this.setTrackVol(id, this.trackState[id].vol);
        for (const bus of ['A', 'B', 'C']) {
          const key = 'send' + bus;
          if (!this._killSendsLatch) {
            this.nodes.tracks[id][key].gain.value = this.trackState[id][key];
          }
        }
      }
      this._refreshMuteSolo();
      for (const k of Object.keys(this.macros)) {
        if (k === 'killAllSends') continue;
        this.setMacro(k, this.macros[k]);
      }
      this.setLimiter(this.masterLimiterOn);
    }

    start() {
      if (this.playing) return;
      this.playing = true;
      this.nextNoteTime = this.ctx.currentTime + 0.05;
      this.current16th = 0;
      this.schedulerTimer = setInterval(() => this._scheduler(), this.lookahead);
    }

    stop() {
      this.playing = false;
      if (this.schedulerTimer) {
        clearInterval(this.schedulerTimer);
        this.schedulerTimer = null;
      }
      this.stopSiren();
    }

    toggle() {
      if (this.playing) this.stop();
      else this.start();
      return this.playing;
    }

    _scheduler() {
      while (this.nextNoteTime < this.ctx.currentTime + this.scheduleAhead) {
        this._scheduleBeat(this.current16th, this.nextNoteTime);
        const step = this._beat() / 4; // 16ths
        this.nextNoteTime += step;
        this.current16th = (this.current16th + 1) % 16;
      }
    }

    _scheduleBeat(step, time) {
      // Scene gating
      const scene = this.scene;
      const allow = {
        drums: true,
        bass: true,
        skank: true,
        keys: true,
        vox: false
      };
      if (scene === 'intro') {
        allow.drums = step % 8 === 0;
        allow.bass = false;
        allow.skank = false;
        allow.keys = step === 0;
      } else if (scene === 'riddim') {
        allow.keys = step % 8 === 0;
      } else if (scene === 'verse') {
        allow.keys = true;
      } else if (scene === 'dubout') {
        allow.drums = step === 4 || step === 12; // rim only feel via synth later
        allow.bass = step % 4 === 0;
        allow.skank = true;
        allow.keys = false;
      } else if (scene === 'siren') {
        allow.drums = false;
        allow.bass = false;
        allow.skank = false;
        allow.keys = false;
        allow.vox = true;
      } else if (scene === 'drop') {
        allow.drums = false;
        allow.bass = step === 0;
        allow.skank = false;
        allow.keys = false;
      }

      if (allow.drums) this._playDrums(step, time);
      if (allow.bass) this._playBass(step, time);
      if (allow.skank) this._playSkank(step, time);
      if (allow.keys) this._playKeys(step, time);
    }

    _dest(track) {
      return this.nodes.tracks[track].input;
    }

    _playSampleOncePerBar(track, step, time) {
      const buf = this.samples[track];
      if (!buf) return false;
      // Dropped loops fire on bar start only (not every 16th)
      if (step !== 0) return true;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const barLen = this._beat() * 4;
      // Stretch-free: play natural rate; stop at next bar if longer
      const g = this.ctx.createGain();
      g.gain.value = 1;
      src.connect(g);
      g.connect(this._dest(track));
      src.start(time);
      try {
        src.stop(time + Math.min(buf.duration, barLen * 1.05));
      } catch (_) { /* noop */ }
      return true;
    }

    _playDrums(step, time) {
      if (this._playSampleOncePerBar('drums', step, time)) return;
      // one-drop: kick on 3 (step 8), snare/rim on 2 & 4 (4,12), hats on 8ths (even)
      if (step === 8) this._kick(time);
      if (step === 4 || step === 12) this._snare(time, step === 12 ? 0.7 : 0.85);
      if (step % 2 === 0) this._hat(time, step % 4 === 0 ? 0.25 : 0.15);
    }

    _kick(time) {
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(110, time);
      osc.frequency.exponentialRampToValueAtTime(42, time + 0.18);
      g.gain.setValueAtTime(1, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.28);
      osc.connect(g);
      g.connect(this._dest('drums'));
      osc.start(time);
      osc.stop(time + 0.3);
    }

    _snare(time, amp) {
      const ctx = this.ctx;
      const len = Math.floor(ctx.sampleRate * 0.18);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1800;
      bp.Q.value = 0.6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(amp, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.16);
      // rim body
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = 220;
      const og = ctx.createGain();
      og.gain.setValueAtTime(amp * 0.35, time);
      og.gain.exponentialRampToValueAtTime(0.001, time + 0.08);
      noise.connect(bp);
      bp.connect(g);
      g.connect(this._dest('drums'));
      osc.connect(og);
      og.connect(this._dest('drums'));
      noise.start(time);
      noise.stop(time + 0.18);
      osc.start(time);
      osc.stop(time + 0.1);
    }

    _hat(time, amp) {
      const ctx = this.ctx;
      const len = Math.floor(ctx.sampleRate * 0.05);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 7000;
      const g = ctx.createGain();
      g.gain.setValueAtTime(amp, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.04);
      noise.connect(hp);
      hp.connect(g);
      g.connect(this._dest('drums'));
      noise.start(time);
      noise.stop(time + 0.05);
    }

    _playBass(step, time) {
      if (this._playSampleOncePerBar('bass', step, time)) return;
      // roots pattern: root on 1, fifth on & of 2, octave ghost on 3
      const pattern = {
        0: 36, // C2
        6: 43, // G2
        8: 36,
        12: 38 // D2
      };
      if (!(step in pattern)) return;
      const note = pattern[step];
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const sat = ctx.createWaveShaper();
      sat.curve = this._makeSaturationCurve(0.7);
      const g = ctx.createGain();
      const f = midiToFreq(note);
      osc.frequency.setValueAtTime(f, time);
      g.gain.setValueAtTime(0.0001, time);
      g.gain.exponentialRampToValueAtTime(0.9, time + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.42);
      osc.connect(sat);
      sat.connect(g);
      g.connect(this._dest('bass'));
      osc.start(time);
      osc.stop(time + 0.45);
    }

    _playSkank(step, time) {
      if (![2, 6, 10, 14].includes(step)) return;
      if (this.samples.skank) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.samples.skank;
        const g = this.ctx.createGain();
        g.gain.value = 0.9;
        src.connect(g);
        g.connect(this._dest('skank'));
        src.start(time);
        return;
      }
      const ctx = this.ctx;
      const freqs = [midiToFreq(60), midiToFreq(64), midiToFreq(67)];
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, time);
      g.gain.exponentialRampToValueAtTime(0.55, time + 0.005);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.09);
      for (const f of freqs) {
        const osc = ctx.createOscillator();
        osc.type = 'square';
        osc.frequency.value = f;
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
      g.connect(this._dest('skank'));
    }

    _playKeys(step, time) {
      if (step !== 0 && step !== 8) return;
      if (step === 8 && this.scene === 'riddim') return;
      if (this.samples.keys) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.samples.keys;
        const g = this.ctx.createGain();
        g.gain.value = 0.85;
        src.connect(g);
        g.connect(this._dest('keys'));
        src.start(time);
        return;
      }
      const ctx = this.ctx;
      const notes = step === 0 ? [67, 72, 76] : [65, 69, 72];
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, time);
      g.gain.exponentialRampToValueAtTime(0.45, time + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.35);
      for (const m of notes) {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = midiToFreq(m);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 900;
        bp.Q.value = 2;
        const og = ctx.createGain();
        og.gain.value = 0.18;
        osc.connect(bp);
        bp.connect(og);
        og.connect(g);
        osc.start(time);
        osc.stop(time + 0.38);
      }
      g.connect(this._dest('keys'));
    }

    startSiren() {
      if (this._sirenNodes) return;
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      const pitch = this.macros.sirenPitch;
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
      g.gain.exponentialRampToValueAtTime(0.35, ctx.currentTime + 0.08);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2200;
      osc.connect(lp);
      lp.connect(g);
      g.connect(this._dest('vox'));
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

    async loadSample(track, arrayBuffer) {
      if (!this.ctx) await this.init();
      const buf = await this.ctx.decodeAudioData(arrayBuffer.slice(0));
      this.samples[track] = buf;
      return { duration: buf.duration, channels: buf.numberOfChannels };
    }

    clearSample(track) {
      delete this.samples[track];
    }

    setScene(name) {
      if (this.scene === name) {
        this.scene = null;
        this.stopSiren();
        return null;
      }
      this.scene = name;
      if (name === 'siren') this.startSiren();
      else this.stopSiren();
      return this.scene;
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
      return {
        bpm: this.bpm,
        master: this.nodes ? this.nodes.masterGain.gain.value : DEFAULTS.master,
        limiter: this.masterLimiterOn,
        tracks: JSON.parse(JSON.stringify(this.trackState)),
        macros: { ...this.macros },
        scene: this.scene,
        sampleNames: Object.keys(this.samples)
      };
    }

    importState(state) {
      if (!state) return;
      if (typeof state.bpm === 'number') this.setBpm(state.bpm);
      if (typeof state.master === 'number') this.setMaster(state.master);
      if (typeof state.limiter === 'boolean') this.setLimiter(state.limiter);
      if (state.tracks) {
        for (const id of TRACKS) {
          if (!state.tracks[id]) continue;
          Object.assign(this.trackState[id], state.tracks[id]);
          this.setTrackVol(id, this.trackState[id].vol);
          this.setMute(id, this.trackState[id].mute);
          this.setSolo(id, this.trackState[id].solo);
          this.setSend(id, 'A', this.trackState[id].sendA);
          this.setSend(id, 'B', this.trackState[id].sendB);
          this.setSend(id, 'C', this.trackState[id].sendC);
        }
      }
      if (state.macros) {
        for (const [k, v] of Object.entries(state.macros)) this.setMacro(k, v);
      }
    }
  }

  global.DubAudioEngine = AudioEngine;
  global.DUB_TRACKS = TRACKS;
  global.DUB_DEFAULTS = DEFAULTS;
})(window);
