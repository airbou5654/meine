/**
 * Optional Web MIDI output — CC map on channel 1 for Ableton Live.
 */
(function (global) {
  'use strict';

  // Stable CC map shown in UI
  const CC_MAP = {
    'drums.vol': 20,
    'drums.sendA': 21,
    'drums.sendB': 22,
    'drums.sendC': 23,
    'bass.vol': 24,
    'bass.sendA': 25,
    'bass.sendB': 26,
    'bass.sendC': 27,
    'skank.vol': 28,
    'skank.sendA': 29,
    'skank.sendB': 30,
    'skank.sendC': 31,
    'keys.vol': 32,
    'keys.sendA': 33,
    'keys.sendB': 34,
    'keys.sendC': 35,
    'vox.vol': 36,
    'vox.sendA': 37,
    'vox.sendB': 38,
    'vox.sendC': 39,
    'macro.delayTime': 40,
    'macro.feedback': 41,
    'macro.filterFreq': 42,
    'macro.reverbSend': 43,
    'macro.selfFeedback': 44,
    'macro.bassKill': 45,
    'macro.sirenPitch': 46,
    'macro.killAllSends': 47,
    'master': 7,
    'bpm': 16
  };

  class MidiOut {
    constructor() {
      this.enabled = false;
      this.output = null;
      this.access = null;
      this.channel = 0; // channel 1
    }

    mapText() {
      return Object.entries(CC_MAP)
        .map(([k, cc]) => `${k}=CC${cc}`)
        .join(' · ');
    }

    getMap() {
      return { ...CC_MAP };
    }

    async enable() {
      if (!navigator.requestMIDIAccess) {
        throw new Error('Web MIDI not available in this environment');
      }
      this.access = await navigator.requestMIDIAccess({ sysex: false });
      const outputs = [...this.access.outputs.values()];
      this.output = outputs[0] || null;
      this.enabled = !!this.output;
      if (!this.output) throw new Error('No MIDI output device found');
      return this.output.name;
    }

    disable() {
      this.enabled = false;
      this.output = null;
    }

    sendCC(key, value01) {
      if (!this.enabled || !this.output) return;
      const cc = CC_MAP[key];
      if (cc == null) return;
      const v = Math.max(0, Math.min(127, Math.round(value01 * 127)));
      // status 0xB0 | channel
      this.output.send([0xb0 | this.channel, cc, v]);
    }
  }

  global.DubMidiOut = MidiOut;
  global.DUB_MIDI_CC = CC_MAP;
})(window);
