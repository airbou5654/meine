/**
 * Optional Web MIDI output — CC map on channel 1.
 */
(function (global) {
  'use strict';

  const CC_MAP = {
    'group.A.level': 20,
    'group.B.level': 21,
    'group.C.level': 22,
    'group.D.level': 23,
    'macro.feedback': 40,
    'macro.filterFreq': 41,
    'macro.reverbSend': 42,
    'macro.selfFeedback': 43,
    'macro.delayTime': 44,
    'macro.killAllSends': 47,
    'macro.punch': 48,
    'master': 7,
    'bpm': 16,
    'swing': 17,
    'fader': 18,
    'knobX': 19,
    'knobY': 15
  };

  class MidiOut {
    constructor() {
      this.enabled = false;
      this.output = null;
      this.access = null;
      this.channel = 0;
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
      this.output.send([0xb0 | this.channel, cc, v]);
    }
  }

  global.DubMidiOut = MidiOut;
  global.DUB_MIDI_CC = CC_MAP;
})(window);
