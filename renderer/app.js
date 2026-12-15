/**
 * Dub Reggae Console — EP-40-inspired UI controller
 */
(function () {
  'use strict';

  const FADER_ASSIGNS = [
    { id: 'group', label: 'GROUP LVL' },
    { id: 'master', label: 'MASTER' },
    { id: 'echo', label: 'ECHO SEND' },
    { id: 'filter', label: 'FILTER' },
    { id: 'feedback', label: 'FEEDBACK' },
    { id: 'reverb', label: 'REVERB' }
  ];

  const engine = new DubAudioEngine();
  const midi = new DubMidiOut();

  const ui = {
    mode: 'main', // main | sound | tempo
    group: 'A',
    selectedPad: 0,
    shift: false,
    faderAssign: 0,
    presets: {},
    activePreset: 'Default',
    ready: false
  };

  const activePointers = new Map();

  function $(id) {
    return document.getElementById(id);
  }

  function clamp01(v) {
    return Math.max(0, Math.min(1, v));
  }

  function pct(v) {
    return Math.round(clamp01(v) * 100);
  }

  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => t.classList.remove('show'), 2200);
  }

  function currentGroup() {
    return engine.state.groups[ui.group];
  }

  function currentPad() {
    return currentGroup().pads[ui.selectedPad];
  }

  // —— Pointer helpers ——
  function bindVerticalFader(el, getValue, setValue) {
    const fill = el.querySelector('.v-fader-fill');
    const thumb = el.querySelector('.v-fader-thumb');

    function paint(v) {
      const p = clamp01(v) * 100;
      fill.style.height = p + '%';
      thumb.style.bottom = p + '%';
    }

    function valueFromY(clientY) {
      const rect = el.getBoundingClientRect();
      return clamp01(1 - (clientY - rect.top) / rect.height);
    }

    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      activePointers.set(e.pointerId, { el });
      const v = valueFromY(e.clientY);
      setValue(v);
      paint(v);
    });
    el.addEventListener('pointermove', (e) => {
      if (!activePointers.has(e.pointerId)) return;
      e.preventDefault();
      const v = valueFromY(e.clientY);
      setValue(v);
      paint(v);
    });
    const up = (e) => activePointers.delete(e.pointerId);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el._paint = paint;
    paint(getValue());
  }

  function bindMacroKnob(el, getValue, setValue) {
    const pointer = el.querySelector('.pointer');
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      activePointers.set(e.pointerId, {
        el,
        startY: e.clientY,
        startV: getValue()
      });
    });
    el.addEventListener('pointermove', (e) => {
      const rec = activePointers.get(e.pointerId);
      if (!rec || rec.el !== el) return;
      e.preventDefault();
      const v = clamp01(rec.startV + (rec.startY - e.clientY) / 140);
      setValue(v);
      paintKnob(el, v);
    });
    const up = (e) => activePointers.delete(e.pointerId);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el._paint = (v) => paintKnob(el, v);
    paintKnob(el, getValue());
  }

  function paintKnob(el, v) {
    const pointer = el.querySelector('.pointer');
    const angle = -135 + clamp01(v) * 270;
    pointer.style.transform = `rotate(${angle}deg)`;
  }

  // —— Build pads / steps ——
  function buildPads() {
    const root = $('pads');
    root.innerHTML = '';
    for (let i = 0; i < 12; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pad';
      btn.dataset.pad = String(i);
      btn.innerHTML = `
        <span class="pad-num">${i + 1}</span>
        <span class="pad-name"></span>
        <span class="pad-meta"></span>
      `;
      root.appendChild(btn);

      btn.addEventListener('pointerdown', async (e) => {
        e.preventDefault();
        btn.setPointerCapture(e.pointerId);
        await ensureAudio();
        ui.selectedPad = i;
        refreshPads();
        updateDisplay();
        if (ui.mode === 'sound' && ui.shift) {
          // shift+pad in sound: toggle loop mode
          const pad = currentPad();
          engine.setPadMode(ui.group, i, pad.mode === 'loop' ? 'oneshot' : 'loop');
          refreshPads();
          toast(pad.mode === 'loop' ? 'Loop mode' : 'One-shot');
          schedulePersist();
          return;
        }
        engine.triggerPad(ui.group, i, null, true);
        btn.classList.add('hit');
        midi.sendCC('knobX', currentPad().amp);
      });
      btn.addEventListener('pointerup', () => btn.classList.remove('hit'));
      btn.addEventListener('pointercancel', () => btn.classList.remove('hit'));
    }
  }

  function buildSteps() {
    const root = $('step-row');
    root.innerHTML = '';
    for (let i = 0; i < 16; i++) {
      const led = document.createElement('div');
      led.className = 'step-led' + (i % 4 === 0 ? ' beat' : '');
      led.dataset.step = String(i);
      root.appendChild(led);
    }
  }

  function refreshPads() {
    const grp = currentGroup();
    document.querySelectorAll('.pad').forEach((btn) => {
      const i = Number(btn.dataset.pad);
      const pad = grp.pads[i];
      btn.classList.toggle('selected', i === ui.selectedPad);
      btn.classList.toggle('loop-on', pad.mode === 'loop');
      btn.querySelector('.pad-name').textContent = pad.label;
      const meta = pad.customName
        ? 'SMP'
        : pad.soundId.toUpperCase();
      btn.querySelector('.pad-meta').textContent =
        meta + ' · A' + pct(pad.amp) + ' · P' + pct(pad.pitch);
    });
  }

  function refreshGroups() {
    document.querySelectorAll('.group-btn').forEach((btn) => {
      const g = btn.dataset.group;
      btn.classList.toggle('active', g === ui.group);
      btn.classList.toggle('muted', engine.state.groups[g].muted);
    });
  }

  function refreshScenesPatterns() {
    document.querySelectorAll('[data-scene]').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.scene) === engine.state.scene);
    });
    const pat = currentGroup().pattern;
    document.querySelectorAll('[data-pattern]').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.pattern) === pat);
    });
    document.querySelectorAll('[data-div]').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.div) === engine.division);
    });
  }

  function refreshModes() {
    document.querySelectorAll('.mode-btn[data-mode]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mode === ui.mode);
    });
    $('shift-btn').classList.toggle('active', ui.shift);
  }

  function faderAssign() {
    return FADER_ASSIGNS[ui.faderAssign];
  }

  function getFaderValue() {
    const a = faderAssign().id;
    if (a === 'group') return currentGroup().level;
    if (a === 'master') return engine.state.master;
    if (a === 'echo') return currentGroup().sendA;
    if (a === 'filter') return engine.state.macros.filterFreq;
    if (a === 'feedback') return engine.state.macros.feedback;
    if (a === 'reverb') return engine.state.macros.reverbSend;
    return 0.5;
  }

  function setFaderValue(v) {
    const a = faderAssign().id;
    if (a === 'group') {
      engine.setGroupLevel(ui.group, v);
      midi.sendCC('group.' + ui.group + '.level', v);
    } else if (a === 'master') {
      engine.setMaster(v);
      midi.sendCC('master', v);
    } else if (a === 'echo') {
      engine.setSend(ui.group, 'A', v);
    } else if (a === 'filter') {
      engine.setMacro('filterFreq', v);
      midi.sendCC('macro.filterFreq', v);
      updateKnobReadouts();
    } else if (a === 'feedback') {
      engine.setMacro('feedback', v);
      midi.sendCC('macro.feedback', v);
      $('feedback-slider').value = String(pct(v));
      $('fb-val').textContent = String(pct(v));
    } else if (a === 'reverb') {
      engine.setMacro('reverbSend', v);
      midi.sendCC('macro.reverbSend', v);
      $('reverb-slider').value = String(pct(v));
      $('rev-val').textContent = String(pct(v));
    }
    midi.sendCC('fader', v);
    $('fader-val').textContent = String(pct(v));
    schedulePersist();
    updateDisplay();
  }

  function getKnobX() {
    if (ui.mode === 'sound') return currentPad().amp;
    if (ui.mode === 'tempo') return (engine.bpm - 68) / (84 - 68);
    return engine.state.macros.feedback;
  }

  function setKnobX(v) {
    if (ui.mode === 'sound') {
      engine.setPadAmp(ui.group, ui.selectedPad, v);
      refreshPads();
    } else if (ui.mode === 'tempo') {
      engine.setBpm(Math.round(68 + v * (84 - 68)));
      midi.sendCC('bpm', v);
    } else {
      engine.setMacro('feedback', v);
      midi.sendCC('macro.feedback', v);
      $('feedback-slider').value = String(pct(v));
      $('fb-val').textContent = String(pct(v));
    }
    midi.sendCC('knobX', v);
    updateKnobReadouts();
    updateDisplay();
    schedulePersist();
  }

  function getKnobY() {
    if (ui.mode === 'sound') return currentPad().pitch;
    if (ui.mode === 'tempo') return engine.swing;
    return engine.state.macros.filterFreq;
  }

  function setKnobY(v) {
    if (ui.mode === 'sound') {
      engine.setPadPitch(ui.group, ui.selectedPad, v);
      refreshPads();
    } else if (ui.mode === 'tempo') {
      engine.setSwing(v);
      midi.sendCC('swing', v);
    } else {
      engine.setMacro('filterFreq', v);
      midi.sendCC('macro.filterFreq', v);
    }
    midi.sendCC('knobY', v);
    updateKnobReadouts();
    updateDisplay();
    schedulePersist();
  }

  function updateKnobReadouts() {
    const xLabel = $('knob-x-label');
    const yLabel = $('knob-y-label');
    if (ui.mode === 'sound') {
      xLabel.textContent = 'X · AMP';
      yLabel.textContent = 'Y · PITCH';
      $('knob-x-val').textContent = pct(getKnobX()) + '%';
      $('knob-y-val').textContent = pct(getKnobY()) + '%';
    } else if (ui.mode === 'tempo') {
      xLabel.textContent = 'X · BPM';
      yLabel.textContent = 'Y · SWING';
      $('knob-x-val').textContent = String(engine.bpm);
      $('knob-y-val').textContent = pct(engine.swing) + '%';
    } else {
      xLabel.textContent = 'X · FEEDBACK';
      yLabel.textContent = 'Y · FILTER';
      $('knob-x-val').textContent = pct(engine.state.macros.feedback) + '%';
      const hz = Math.round(300 * Math.pow(8000 / 300, engine.state.macros.filterFreq));
      $('knob-y-val').textContent = hz + 'Hz';
    }
    const kx = $('knob-x');
    const ky = $('knob-y');
    if (kx._paint) kx._paint(getKnobX());
    if (ky._paint) ky._paint(getKnobY());
  }

  function updateDisplay() {
    $('disp-bpm').textContent = String(engine.bpm);
    $('disp-scene').textContent = 'SC' + (engine.state.scene + 1);
    $('disp-pattern').textContent = 'P' + (currentGroup().pattern + 1);
    $('icon-play').textContent = engine.playing ? '▶' : '■';
    $('icon-play').classList.toggle('on', engine.playing);
    $('icon-group').textContent = ui.group;
    $('icon-mode').textContent = ui.mode.toUpperCase();
    $('icon-swing').textContent = 'SW' + pct(engine.swing);
    $('icon-fx').textContent = faderAssign().label.slice(0, 6);
    let detail = 'GROUP ' + ui.group;
    if (ui.mode === 'sound') {
      detail += ' · PAD ' + (ui.selectedPad + 1) + ' · ' + currentPad().label;
    } else if (ui.mode === 'tempo') {
      detail += ' · ' + engine.bpm + ' BPM · SWING ' + pct(engine.swing);
    } else {
      detail += ' · ' + faderAssign().label;
    }
    $('disp-detail').textContent = detail;
    $('fader-label').textContent = faderAssign().label;

    const hints = {
      main: 'MAIN · pads play · scenes/patterns · SHIFT+group mutes · ASSIGN cycles fader',
      sound: 'SOUND · select pad · X amp / Y pitch · −/+ browse sounds · drop WAV on pad',
      tempo: 'TEMPO · X BPM (68–84) · Y swing · −/+ nudge BPM · DIV sets step grid'
    };
    $('hint').textContent = hints[ui.mode];
  }

  function paintFader() {
    const el = $('assign-fader');
    const v = getFaderValue();
    if (el._paint) el._paint(v);
    $('fader-val').textContent = String(pct(v));
  }

  function paintAll() {
    refreshGroups();
    refreshScenesPatterns();
    refreshModes();
    refreshPads();
    paintFader();
    updateKnobReadouts();
    updateDisplay();
    $('limiter-btn').classList.toggle('active', engine.masterLimiterOn);
    $('kill-btn').classList.toggle('active', engine.state.macros.killAllSends > 0.5);
    $('punch-btn').classList.toggle('active', engine.state.macros.punch > 0.5);
    $('feedback-slider').value = String(pct(engine.state.macros.feedback));
    $('fb-val').textContent = String(pct(engine.state.macros.feedback));
    $('reverb-slider').value = String(pct(engine.state.macros.reverbSend));
    $('rev-val').textContent = String(pct(engine.state.macros.reverbSend));
    $('dub-slider').value = String(pct(engine.state.macros.selfFeedback));
    $('dub-val').textContent = String(pct(engine.state.macros.selfFeedback));
    const btn = $('transport-btn');
    btn.textContent = engine.playing ? 'STOP' : 'PLAY';
    btn.classList.toggle('playing', engine.playing);
  }

  async function ensureAudio() {
    await engine.init();
    await engine.resume();
    ui.ready = true;
  }

  // —— Persist ——
  function collectSession() {
    return {
      ...engine.exportState(),
      presets: ui.presets,
      activePreset: ui.activePreset,
      ui: {
        mode: ui.mode,
        group: ui.group,
        selectedPad: ui.selectedPad,
        faderAssign: ui.faderAssign
      },
      midiEnabled: midi.enabled
    };
  }

  let persistTimer = null;
  function schedulePersist() {
    clearTimeout(persistTimer);
    persistTimer = setTimeout(persistNow, 400);
  }

  async function persistNow() {
    if (!window.dubAPI) return;
    try {
      await window.dubAPI.saveSession(collectSession());
    } catch (err) {
      console.error(err);
    }
  }

  function applySession(data) {
    if (!data) return;
    if (data.presets) ui.presets = data.presets;
    if (data.activePreset) ui.activePreset = data.activePreset;
    engine.importState(data);
    if (data.ui) {
      if (data.ui.mode) ui.mode = data.ui.mode;
      if (data.ui.group) ui.group = data.ui.group;
      if (typeof data.ui.selectedPad === 'number') ui.selectedPad = data.ui.selectedPad;
      if (typeof data.ui.faderAssign === 'number') ui.faderAssign = data.ui.faderAssign;
    }
    refreshPresetSelect();
    paintAll();
  }

  function refreshPresetSelect() {
    const sel = $('preset-select');
    if (!ui.presets.Default) {
      ui.presets.Default = engine.exportState();
    }
    sel.innerHTML = '';
    for (const name of Object.keys(ui.presets).sort()) {
      const opt = document.createElement('option');
      opt.value = name;
      opt.textContent = name;
      if (name === ui.activePreset) opt.selected = true;
      sel.appendChild(opt);
    }
  }

  function savePreset() {
    const name = prompt('Preset name', ui.activePreset || 'Live');
    if (!name) return;
    ui.presets[name] = engine.exportState();
    ui.activePreset = name;
    refreshPresetSelect();
    persistNow();
    toast('Saved: ' + name);
  }

  function loadPreset(name) {
    const p = ui.presets[name];
    if (!p) return;
    ui.activePreset = name;
    engine.importState(p);
    paintAll();
    persistNow();
    toast('Loaded: ' + name);
  }

  // —— Drag drop ——
  function setupDragDrop() {
    const overlay = $('drop-overlay');
    window.addEventListener('dragenter', (e) => {
      e.preventDefault();
      overlay.hidden = false;
    });
    window.addEventListener('dragover', (e) => {
      e.preventDefault();
      overlay.hidden = false;
    });
    window.addEventListener('dragleave', (e) => {
      if (e.relatedTarget == null) overlay.hidden = true;
    });
    window.addEventListener('drop', (e) => {
      e.preventDefault();
      overlay.hidden = true;
    });

    $('pads').addEventListener('dragover', (e) => {
      const pad = e.target.closest('.pad');
      if (!pad) return;
      e.preventDefault();
      e.stopPropagation();
      pad.classList.add('drag-over');
      overlay.hidden = true;
    });
    $('pads').addEventListener('dragleave', (e) => {
      const pad = e.target.closest('.pad');
      if (pad) pad.classList.remove('drag-over');
    });
    $('pads').addEventListener('drop', async (e) => {
      const padEl = e.target.closest('.pad');
      if (!padEl) return;
      e.preventDefault();
      e.stopPropagation();
      padEl.classList.remove('drag-over');
      overlay.hidden = true;
      const file = e.dataTransfer.files && e.dataTransfer.files[0];
      if (!file) return;
      const ok = /\.(wav|mp3|ogg|flac)$/i.test(file.name) || /audio\//.test(file.type);
      if (!ok) {
        toast('Drop WAV or MP3');
        return;
      }
      await ensureAudio();
      ui.mode = 'sound';
      ui.selectedPad = Number(padEl.dataset.pad);
      const buf = await file.arrayBuffer();
      await engine.loadSample(ui.group, ui.selectedPad, buf, file.name);
      refreshModes();
      refreshPads();
      updateDisplay();
      schedulePersist();
      toast('Pad ' + (ui.selectedPad + 1) + ' ← ' + file.name);
    });
  }

  // —— Keyboard / numpad ——
  function setupKeyboard() {
    const numMap = {
      Numpad7: 0, Numpad8: 1, Numpad9: 2,
      Numpad4: 3, Numpad5: 4, Numpad6: 5,
      Numpad1: 6, Numpad2: 7, Numpad3: 8,
      Numpad0: 9, NumpadDecimal: 10, NumpadEnter: 11,
      Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3,
      Digit5: 4, Digit6: 5, Digit7: 6, Digit8: 7,
      Digit9: 8, Digit0: 9, Minus: 10, Equal: 11
    };

    window.addEventListener('keydown', async (e) => {
      if (e.repeat) return;
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;

      if (e.code === 'Space') {
        e.preventDefault();
        const on = !(engine.state.macros.killAllSends > 0.5);
        engine.killAllSends(on);
        paintAll();
        midi.sendCC('macro.killAllSends', on ? 1 : 0);
        toast(on ? 'Kill All Sends' : 'Sends armed');
        schedulePersist();
        return;
      }

      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        ui.shift = true;
        refreshModes();
        return;
      }

      if (e.code === 'KeyA' || e.code === 'KeyB' || e.code === 'KeyC' || e.code === 'KeyD') {
        const g = e.code.replace('Key', '');
        if (ui.shift) {
          engine.toggleGroupMute(g);
          refreshGroups();
          schedulePersist();
        } else {
          ui.group = g;
          refreshGroups();
          refreshPads();
          refreshScenesPatterns();
          paintFader();
          updateDisplay();
        }
        return;
      }

      if (numMap[e.code] != null) {
        await ensureAudio();
        const i = numMap[e.code];
        ui.selectedPad = i;
        refreshPads();
        engine.triggerPad(ui.group, i, null, true);
        const padEl = document.querySelector(`.pad[data-pad="${i}"]`);
        if (padEl) {
          padEl.classList.add('hit');
          setTimeout(() => padEl.classList.remove('hit'), 120);
        }
        updateDisplay();
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        ui.shift = false;
        refreshModes();
      }
    });
  }

  function setupUI() {
    buildPads();
    buildSteps();
    setupDragDrop();
    setupKeyboard();

    engine.onStep = (step) => {
      document.querySelectorAll('.step-led').forEach((led, i) => {
        const steps = engine.division === 8 ? 8 : 16;
        const active = step >= 0 && (i === (step % steps) || (engine.division === 8 && i === step * 2));
        led.classList.toggle('on', !!active);
      });
    };

    bindVerticalFader($('assign-fader'), getFaderValue, setFaderValue);
    bindMacroKnob($('knob-x'), getKnobX, setKnobX);
    bindMacroKnob($('knob-y'), getKnobY, setKnobY);

    document.querySelectorAll('.group-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const g = btn.dataset.group;
        if (ui.shift) {
          engine.toggleGroupMute(g);
          toast('Group ' + g + (engine.state.groups[g].muted ? ' muted' : ' on'));
        } else {
          ui.group = g;
        }
        refreshGroups();
        refreshPads();
        refreshScenesPatterns();
        paintFader();
        updateKnobReadouts();
        updateDisplay();
        schedulePersist();
      });
    });

    document.querySelectorAll('.mode-btn[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.mode = btn.dataset.mode;
        refreshModes();
        updateKnobReadouts();
        updateDisplay();
      });
    });

    $('shift-btn').addEventListener('click', () => {
      ui.shift = !ui.shift;
      refreshModes();
    });

    $('minus-btn').addEventListener('click', async () => {
      await ensureAudio();
      if (ui.mode === 'sound') {
        engine.browsePadSound(ui.group, ui.selectedPad, -1);
        refreshPads();
        updateDisplay();
        toast(currentPad().label);
      } else if (ui.mode === 'tempo') {
        engine.setBpm(engine.bpm - 1);
        updateKnobReadouts();
        updateDisplay();
      } else {
        const p = (currentGroup().pattern + 3) % 4;
        engine.setGroupPattern(ui.group, p);
        refreshScenesPatterns();
        updateDisplay();
      }
      schedulePersist();
    });

    $('plus-btn').addEventListener('click', async () => {
      await ensureAudio();
      if (ui.mode === 'sound') {
        engine.browsePadSound(ui.group, ui.selectedPad, 1);
        refreshPads();
        updateDisplay();
        toast(currentPad().label);
      } else if (ui.mode === 'tempo') {
        engine.setBpm(engine.bpm + 1);
        updateKnobReadouts();
        updateDisplay();
      } else {
        const p = (currentGroup().pattern + 1) % 4;
        engine.setGroupPattern(ui.group, p);
        refreshScenesPatterns();
        updateDisplay();
      }
      schedulePersist();
    });

    document.querySelectorAll('[data-scene]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await ensureAudio();
        const idx = Number(btn.dataset.scene);
        if (ui.shift) {
          engine.captureScene(idx);
          toast('Scene ' + (idx + 1) + ' captured');
        } else {
          if (!engine.playing) {
            engine.start();
            $('transport-btn').textContent = 'STOP';
            $('transport-btn').classList.add('playing');
          }
          engine.setScene(idx);
        }
        paintAll();
        schedulePersist();
      });
    });

    document.querySelectorAll('[data-pattern]').forEach((btn) => {
      btn.addEventListener('click', () => {
        engine.setGroupPattern(ui.group, Number(btn.dataset.pattern));
        refreshScenesPatterns();
        updateDisplay();
        schedulePersist();
      });
    });

    document.querySelectorAll('[data-div]').forEach((btn) => {
      btn.addEventListener('click', () => {
        engine.setDivision(Number(btn.dataset.div));
        refreshScenesPatterns();
        updateDisplay();
        schedulePersist();
      });
    });

    $('fader-assign-btn').addEventListener('click', () => {
      ui.faderAssign = (ui.faderAssign + 1) % FADER_ASSIGNS.length;
      paintFader();
      updateDisplay();
      toast('Fader → ' + faderAssign().label);
      schedulePersist();
    });

    $('transport-btn').addEventListener('click', async () => {
      await ensureAudio();
      const playing = engine.toggle();
      $('transport-btn').textContent = playing ? 'STOP' : 'PLAY';
      $('transport-btn').classList.toggle('playing', playing);
      updateDisplay();
      if (playing) toast('Riddim rolling');
    });

    $('limiter-btn').addEventListener('click', () => {
      engine.setLimiter(!engine.masterLimiterOn);
      $('limiter-btn').classList.toggle('active', engine.masterLimiterOn);
      schedulePersist();
    });

    $('kill-btn').addEventListener('click', () => {
      const on = !(engine.state.macros.killAllSends > 0.5);
      engine.killAllSends(on);
      $('kill-btn').classList.toggle('active', on);
      midi.sendCC('macro.killAllSends', on ? 1 : 0);
      toast(on ? 'Kill All Sends — tails ringing' : 'Sends armed');
      schedulePersist();
    });

    $('punch-btn').addEventListener('pointerdown', async () => {
      await ensureAudio();
      engine.triggerPunch(true);
      $('punch-btn').classList.add('active');
      midi.sendCC('macro.punch', 1);
      updateKnobReadouts();
    });
    const punchUp = () => {
      engine.triggerPunch(false);
      $('punch-btn').classList.remove('active');
      midi.sendCC('macro.punch', 0);
      updateKnobReadouts();
      schedulePersist();
    };
    $('punch-btn').addEventListener('pointerup', punchUp);
    $('punch-btn').addEventListener('pointerleave', punchUp);
    $('punch-btn').addEventListener('pointercancel', punchUp);

    $('siren-btn').addEventListener('pointerdown', async () => {
      await ensureAudio();
      engine.startSiren('D', engine.state.groups.D.pads[0]);
      $('siren-btn').classList.add('active');
    });
    const sirenUp = () => {
      engine.stopSiren();
      $('siren-btn').classList.remove('active');
    };
    $('siren-btn').addEventListener('pointerup', sirenUp);
    $('siren-btn').addEventListener('pointerleave', sirenUp);
    $('siren-btn').addEventListener('pointercancel', sirenUp);

    $('feedback-slider').addEventListener('input', (e) => {
      const v = Number(e.target.value) / 100;
      engine.setMacro('feedback', v);
      $('fb-val').textContent = e.target.value;
      updateKnobReadouts();
      schedulePersist();
    });
    $('reverb-slider').addEventListener('input', (e) => {
      const v = Number(e.target.value) / 100;
      engine.setMacro('reverbSend', v);
      $('rev-val').textContent = e.target.value;
      schedulePersist();
    });
    $('dub-slider').addEventListener('input', (e) => {
      const v = Number(e.target.value) / 100;
      engine.setMacro('selfFeedback', v);
      $('dub-val').textContent = e.target.value;
      midi.sendCC('macro.selfFeedback', v);
      schedulePersist();
    });

    $('preset-save').addEventListener('click', savePreset);
    $('preset-load').addEventListener('click', () => loadPreset($('preset-select').value));
    $('preset-select').addEventListener('change', (e) => loadPreset(e.target.value));

    $('midi-toggle').addEventListener('click', async () => {
      try {
        if (midi.enabled) {
          midi.disable();
          $('midi-toggle').classList.remove('active');
          $('midi-map').hidden = true;
          toast('MIDI out off');
        } else {
          const name = await midi.enable();
          $('midi-toggle').classList.add('active');
          $('midi-map').hidden = false;
          $('midi-map').textContent = midi.mapText();
          toast('MIDI → ' + name);
        }
        schedulePersist();
      } catch (err) {
        toast(String(err.message || err));
      }
    });

    $('fullscreen-btn').addEventListener('click', async () => {
      if (window.dubAPI) {
        const on = await window.dubAPI.toggleFullscreen();
        $('fullscreen-btn').classList.toggle('active', on);
      } else if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        $('fullscreen-btn').classList.add('active');
      } else {
        await document.exitFullscreen();
        $('fullscreen-btn').classList.remove('active');
      }
    });

    function tickMeter() {
      if (engine.nodes) {
        $('master-meter-fill').style.width = Math.min(100, engine.getMeterLevel() * 160) + '%';
      }
      requestAnimationFrame(tickMeter);
    }
    requestAnimationFrame(tickMeter);

    window.addEventListener('pointerdown', async function unlock() {
      await ensureAudio();
      window.removeEventListener('pointerdown', unlock);
    }, { once: true });
  }

  async function boot() {
    setupUI();
    refreshPresetSelect();
    $('midi-map').textContent = midi.mapText();
    paintAll();

    if (window.dubAPI) {
      const saved = await window.dubAPI.loadSession();
      if (saved && (saved.version === 2 || saved.groups)) {
        applySession(saved);
        toast('Session restored');
      } else if (saved) {
        // old mixer session — keep BPM/master only
        engine.importState(saved);
        paintAll();
        toast('Upgraded session');
      }
      const fs = await window.dubAPI.isFullscreen();
      $('fullscreen-btn').classList.toggle('active', fs);
    }

    try {
      await engine.init();
    } catch (err) {
      console.error(err);
    }
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
