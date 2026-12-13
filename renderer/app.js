/**
 * Dub Reggae Console — UI controller (touch + keyboard)
 */
(function () {
  'use strict';

  const TRACK_META = [
    { id: 'drums', label: 'DRUMS' },
    { id: 'bass', label: 'BASS' },
    { id: 'skank', label: 'SKANK' },
    { id: 'keys', label: 'KEYS' },
    { id: 'vox', label: 'VOX/SIREN' }
  ];

  const MACROS = [
    { id: 'delayTime', label: 'DELAY TIME' },
    { id: 'feedback', label: 'FEEDBACK' },
    { id: 'filterFreq', label: 'FILTER FREQ' },
    { id: 'reverbSend', label: 'REVERB SEND' },
    { id: 'selfFeedback', label: 'SELF-FEEDBACK' },
    { id: 'bassKill', label: 'BASS KILL' },
    { id: 'sirenPitch', label: 'SIREN PITCH' },
    { id: 'killAllSends', label: 'KILL ALL SENDS', danger: true }
  ];

  const SENDS = [
    { bus: 'A', label: 'SEND A ECHO', key: 'sendA' },
    { bus: 'B', label: 'SEND B REV', key: 'sendB' },
    { bus: 'C', label: 'SEND C DUB', key: 'sendC' }
  ];

  const engine = new DubAudioEngine();
  const midi = new DubMidiOut();

  const state = {
    presets: {},
    activePreset: 'Default',
    sampleLabels: {},
    ready: false
  };

  const els = {};

  function $(id) {
    return document.getElementById(id);
  }

  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => t.classList.remove('show'), 2200);
  }

  function pct(v) {
    return Math.round(clamp01(v) * 100);
  }

  function clamp01(v) {
    return Math.max(0, Math.min(1, v));
  }

  // —— Multi-touch pointer tracking (independent pointers per control) ——
  const activePointers = new Map();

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

    function onDown(e) {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      activePointers.set(e.pointerId, { kind: 'fader', el, setValue, paint });
      const v = valueFromY(e.clientY);
      setValue(v);
      paint(v);
    }

    function onMove(e) {
      const rec = activePointers.get(e.pointerId);
      if (!rec || rec.el !== el) return;
      e.preventDefault();
      const v = valueFromY(e.clientY);
      setValue(v);
      paint(v);
    }

    function onUp(e) {
      activePointers.delete(e.pointerId);
    }

    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);

    el._paint = paint;
    paint(getValue());
  }

  function bindHorizontalKnob(el, getValue, setValue) {
    const fill = el.querySelector('.h-knob-fill');
    const thumb = el.querySelector('.h-knob-thumb');

    function paint(v) {
      const p = clamp01(v) * 100;
      fill.style.width = p + '%';
      thumb.style.left = p + '%';
    }

    function valueFromX(clientX) {
      const rect = el.getBoundingClientRect();
      return clamp01((clientX - rect.left) / rect.width);
    }

    function onDown(e) {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      activePointers.set(e.pointerId, { kind: 'hknob', el });
      const v = valueFromX(e.clientX);
      setValue(v);
      paint(v);
    }

    function onMove(e) {
      if (!activePointers.has(e.pointerId)) return;
      e.preventDefault();
      const v = valueFromX(e.clientX);
      setValue(v);
      paint(v);
    }

    function onUp(e) {
      activePointers.delete(e.pointerId);
    }

    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
    el._paint = paint;
    paint(getValue());
  }

  function bindMacroKnob(el, getValue, setValue) {
    const pointer = el.querySelector('.pointer');
    let startY = 0;
    let startV = 0;

    function paint(v) {
      const angle = -135 + clamp01(v) * 270;
      pointer.style.transform = `rotate(${angle}deg)`;
    }

    function onDown(e) {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      startY = e.clientY;
      startV = getValue();
      activePointers.set(e.pointerId, { kind: 'macro', el, startY, startV });
    }

    function onMove(e) {
      const rec = activePointers.get(e.pointerId);
      if (!rec || rec.el !== el) return;
      e.preventDefault();
      const dy = rec.startY - e.clientY;
      const v = clamp01(rec.startV + dy / 140);
      setValue(v);
      paint(v);
    }

    function onUp(e) {
      activePointers.delete(e.pointerId);
    }

    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
    el._paint = paint;
    paint(getValue());
  }

  function buildChannels() {
    const root = $('channels');
    root.innerHTML = '';

    for (const meta of TRACK_META) {
      const st = engine.trackState[meta.id];
      const ch = document.createElement('article');
      ch.className = 'channel';
      ch.dataset.track = meta.id;
      ch.innerHTML = `
        <div class="channel-header">
          <span class="channel-name">${meta.label}</span>
          <span class="channel-sample" data-sample="${meta.id}">synth</span>
        </div>
        <div class="channel-body">
          <div class="fader-col">
            <div class="v-fader" data-fader="${meta.id}">
              <div class="v-fader-fill"></div>
              <div class="v-fader-thumb"></div>
            </div>
            <div class="fader-val" data-fader-val="${meta.id}">${pct(st.vol)}</div>
            <div class="btn-row">
              <button class="track-btn mute ${st.mute ? 'active' : ''}" data-mute="${meta.id}" type="button">M</button>
              <button class="track-btn solo ${st.solo ? 'active' : ''}" data-solo="${meta.id}" type="button">S</button>
            </div>
          </div>
          <div class="sends"></div>
        </div>
        ${meta.id === 'vox' ? '<button class="siren-btn" id="siren-trig" type="button">SIREN</button>' : ''}
      `;

      const sendsEl = ch.querySelector('.sends');
      for (const s of SENDS) {
        const row = document.createElement('div');
        row.className = 'send-row';
        row.innerHTML = `
          <span class="send-label">${s.label}</span>
          <div class="h-knob" data-send="${meta.id}" data-bus="${s.bus}">
            <div class="h-knob-fill"></div>
            <div class="h-knob-thumb"></div>
          </div>
          <span class="send-val" data-send-val="${meta.id}-${s.bus}">${pct(st[s.key])}</span>
        `;
        sendsEl.appendChild(row);
      }

      root.appendChild(ch);

      const fader = ch.querySelector(`[data-fader="${meta.id}"]`);
      bindVerticalFader(
        fader,
        () => engine.trackState[meta.id].vol,
        (v) => {
          engine.setTrackVol(meta.id, v);
          ch.querySelector(`[data-fader-val="${meta.id}"]`).textContent = pct(v);
          midi.sendCC(`${meta.id}.vol`, v);
          schedulePersist();
        }
      );

      for (const s of SENDS) {
        const knob = ch.querySelector(`[data-send="${meta.id}"][data-bus="${s.bus}"]`);
        bindHorizontalKnob(
          knob,
          () => engine.trackState[meta.id][s.key],
          (v) => {
            engine.setSend(meta.id, s.bus, v);
            ch.querySelector(`[data-send-val="${meta.id}-${s.bus}"]`).textContent = pct(v);
            midi.sendCC(`${meta.id}.${s.key}`, v);
            schedulePersist();
            refreshSendUI(meta.id);
          }
        );
      }
    }
  }

  function refreshSendUI(trackId) {
    // after kill-all, paints may need sync
    const ch = document.querySelector(`.channel[data-track="${trackId}"]`);
    if (!ch) return;
    for (const s of SENDS) {
      const knob = ch.querySelector(`[data-send="${trackId}"][data-bus="${s.bus}"]`);
      const val = engine.trackState[trackId][s.key];
      if (knob && knob._paint) knob._paint(val);
      const readout = ch.querySelector(`[data-send-val="${trackId}-${s.bus}"]`);
      if (readout) readout.textContent = pct(val);
    }
  }

  function refreshAllSends() {
    for (const m of TRACK_META) refreshSendUI(m.id);
  }

  function buildMacros() {
    const root = $('macros');
    root.innerHTML = '';
    for (const m of MACROS) {
      const wrap = document.createElement('div');
      wrap.className = 'macro' + (m.danger ? ' danger' : '');
      wrap.innerHTML = `
        <div class="macro-label">${m.label}</div>
        <div class="macro-knob" data-macro="${m.id}"><div class="pointer"></div></div>
        <div class="macro-val" data-macro-val="${m.id}">${formatMacro(m.id, engine.macros[m.id])}</div>
      `;
      root.appendChild(wrap);
      const knob = wrap.querySelector('.macro-knob');
      bindMacroKnob(
        knob,
        () => engine.macros[m.id],
        (v) => {
          if (m.id === 'killAllSends') {
            const on = v > 0.5;
            engine.killAllSends(on);
            engine.macros.killAllSends = on ? 1 : 0;
            paintMacro('killAllSends');
            refreshAllSends();
            midi.sendCC('macro.killAllSends', on ? 1 : 0);
            toast(on ? 'Kill All Sends — tails ringing' : 'Sends armed');
          } else {
            engine.setMacro(m.id, v);
            wrap.querySelector(`[data-macro-val="${m.id}"]`).textContent = formatMacro(m.id, v);
            midi.sendCC(`macro.${m.id}`, v);
          }
          schedulePersist();
        }
      );
    }
  }

  function formatMacro(id, v) {
    if (id === 'killAllSends') return v > 0.5 ? 'ON' : 'OFF';
    if (id === 'feedback' || id === 'selfFeedback' || id === 'reverbSend') return pct(v) + '%';
    if (id === 'filterFreq') {
      const hz = Math.round(300 * Math.pow(8000 / 300, v));
      return hz + 'Hz';
    }
    if (id === 'delayTime') {
      const beats = (0.5 + v * 1.5).toFixed(2);
      return beats + 'bt';
    }
    return pct(v);
  }

  function paintMacro(id) {
    const knob = document.querySelector(`[data-macro="${id}"]`);
    const val = engine.macros[id];
    if (knob && knob._paint) knob._paint(val);
    const readout = document.querySelector(`[data-macro-val="${id}"]`);
    if (readout) readout.textContent = formatMacro(id, val);
  }

  function paintAllFromEngine() {
    $('bpm').value = engine.bpm;
    $('bpm-val').textContent = String(engine.bpm);
    const master = engine.nodes ? engine.nodes.masterGain.gain.value : 0.8;
    $('master-vol').value = Math.round(master * 100);
    $('master-vol-val').textContent = String(Math.round(master * 100));
    $('limiter-btn').classList.toggle('active', engine.masterLimiterOn);

    for (const m of TRACK_META) {
      const ch = document.querySelector(`.channel[data-track="${m.id}"]`);
      if (!ch) continue;
      const fader = ch.querySelector(`[data-fader="${m.id}"]`);
      if (fader && fader._paint) fader._paint(engine.trackState[m.id].vol);
      ch.querySelector(`[data-fader-val="${m.id}"]`).textContent = pct(engine.trackState[m.id].vol);
      ch.querySelector(`[data-mute="${m.id}"]`).classList.toggle('active', engine.trackState[m.id].mute);
      ch.querySelector(`[data-solo="${m.id}"]`).classList.toggle('active', engine.trackState[m.id].solo);
      refreshSendUI(m.id);
      const sample = ch.querySelector(`[data-sample="${m.id}"]`);
      sample.textContent = state.sampleLabels[m.id] || 'synth';
    }
    for (const m of MACROS) paintMacro(m.id);
    updateSceneUI();
  }

  function updateSceneUI() {
    document.querySelectorAll('.scene-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.scene === engine.scene);
    });
  }

  async function ensureAudio() {
    await engine.init();
    await engine.resume();
    state.ready = true;
  }

  async function startTransport() {
    await ensureAudio();
    const playing = engine.toggle();
    const btn = $('transport-btn');
    btn.textContent = playing ? 'STOP' : 'START';
    btn.classList.toggle('playing', playing);
    if (playing) toast('Riddim rolling');
  }

  // —— Presets / session persistence via preload IPC ——
  function collectSession() {
    return {
      version: 1,
      bpm: engine.bpm,
      master: Number($('master-vol').value) / 100,
      limiter: engine.masterLimiterOn,
      tracks: JSON.parse(JSON.stringify(engine.trackState)),
      macros: { ...engine.macros },
      scene: engine.scene,
      presets: state.presets,
      activePreset: state.activePreset,
      sampleLabels: state.sampleLabels,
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
    if (data.presets) state.presets = data.presets;
    if (data.activePreset) state.activePreset = data.activePreset;
    if (data.sampleLabels) state.sampleLabels = data.sampleLabels;
    engine.importState(data);
    if (typeof data.master === 'number') {
      engine.setMaster(data.master);
      $('master-vol').value = Math.round(data.master * 100);
      $('master-vol-val').textContent = String(Math.round(data.master * 100));
    }
    if (data.scene) {
      engine.scene = null;
      engine.setScene(data.scene);
    }
    refreshPresetSelect();
    paintAllFromEngine();
  }

  function refreshPresetSelect() {
    const sel = $('preset-select');
    const names = Object.keys(state.presets);
    if (!names.includes('Default')) {
      state.presets.Default = {
        bpm: 74,
        master: 0.8,
        limiter: true,
        tracks: JSON.parse(JSON.stringify(DUB_DEFAULTS.tracks)),
        macros: { ...DUB_DEFAULTS.macros }
      };
    }
    sel.innerHTML = '';
    for (const name of Object.keys(state.presets).sort()) {
      const opt = document.createElement('option');
      opt.value = name;
      opt.textContent = name;
      if (name === state.activePreset) opt.selected = true;
      sel.appendChild(opt);
    }
  }

  function savePreset() {
    const name = prompt('Preset name', state.activePreset || 'Live');
    if (!name) return;
    state.presets[name] = {
      bpm: engine.bpm,
      master: Number($('master-vol').value) / 100,
      limiter: engine.masterLimiterOn,
      tracks: JSON.parse(JSON.stringify(engine.trackState)),
      macros: { ...engine.macros }
    };
    state.activePreset = name;
    refreshPresetSelect();
    persistNow();
    toast('Saved preset: ' + name);
  }

  function loadPreset(name) {
    const p = state.presets[name];
    if (!p) return;
    state.activePreset = name;
    engine.importState(p);
    if (typeof p.master === 'number') {
      engine.setMaster(p.master);
      $('master-vol').value = Math.round(p.master * 100);
      $('master-vol-val').textContent = String(Math.round(p.master * 100));
    }
    paintAllFromEngine();
    persistNow();
    toast('Loaded: ' + name);
  }

  // —— Drag & drop samples ——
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

    document.querySelectorAll('.channel').forEach((ch) => {
      ch.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.stopPropagation();
        ch.classList.add('drag-over');
        overlay.hidden = true;
      });
      ch.addEventListener('dragleave', () => ch.classList.remove('drag-over'));
      ch.addEventListener('drop', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        ch.classList.remove('drag-over');
        overlay.hidden = true;
        const file = e.dataTransfer.files && e.dataTransfer.files[0];
        if (!file) return;
        const ok = /\.(wav|mp3|ogg|flac)$/i.test(file.name) || /audio\//.test(file.type);
        if (!ok) {
          toast('Drop WAV or MP3');
          return;
        }
        await ensureAudio();
        const track = ch.dataset.track;
        const buf = await file.arrayBuffer();
        await engine.loadSample(track, buf);
        state.sampleLabels[track] = file.name;
        ch.querySelector(`[data-sample="${track}"]`).textContent = file.name;
        schedulePersist();
        toast(track.toUpperCase() + ' ← ' + file.name);
      });
    });
  }

  // —— Keyboard performance ——
  function setupKeyboard() {
    const muteMap = { Digit1: 'drums', Digit2: 'bass', Digit3: 'skank', Digit4: 'keys' };

    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;

      if (muteMap[e.code]) {
        const id = muteMap[e.code];
        const next = !engine.trackState[id].mute;
        engine.setMute(id, next);
        document.querySelector(`[data-mute="${id}"]`).classList.toggle('active', next);
        schedulePersist();
        return;
      }

      if (e.code === 'KeyQ' || e.code === 'KeyW') {
        const delta = e.code === 'KeyQ' ? 0.08 : -0.08;
        const v = clamp01(engine.trackState.skank.sendA + delta);
        engine.setSend('skank', 'A', v);
        refreshSendUI('skank');
        midi.sendCC('skank.sendA', v);
        schedulePersist();
        return;
      }

      if (e.code === 'KeyA' || e.code === 'KeyS') {
        const delta = e.code === 'KeyS' ? 0.05 : -0.05;
        const v = clamp01(engine.macros.filterFreq + delta);
        engine.setMacro('filterFreq', v);
        paintMacro('filterFreq');
        midi.sendCC('macro.filterFreq', v);
        schedulePersist();
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        const on = !(engine.macros.killAllSends > 0.5);
        engine.killAllSends(on);
        paintMacro('killAllSends');
        refreshAllSends();
        midi.sendCC('macro.killAllSends', on ? 1 : 0);
        toast(on ? 'Kill All Sends' : 'Sends armed');
        schedulePersist();
      }
    });
  }

  function setupUI() {
    buildChannels();
    buildMacros();
    setupDragDrop();
    setupKeyboard();

    $('bpm').addEventListener('input', (e) => {
      const bpm = Number(e.target.value);
      engine.setBpm(bpm);
      $('bpm-val').textContent = String(bpm);
      midi.sendCC('bpm', (bpm - 68) / (84 - 68));
      schedulePersist();
    });

    $('master-vol').addEventListener('input', (e) => {
      const v = Number(e.target.value) / 100;
      engine.setMaster(v);
      $('master-vol-val').textContent = e.target.value;
      midi.sendCC('master', v);
      schedulePersist();
    });

    $('limiter-btn').addEventListener('click', () => {
      engine.setLimiter(!engine.masterLimiterOn);
      $('limiter-btn').classList.toggle('active', engine.masterLimiterOn);
      schedulePersist();
    });

    $('transport-btn').addEventListener('click', () => startTransport());

    document.querySelectorAll('.scene-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await ensureAudio();
        if (!engine.playing) {
          engine.start();
          $('transport-btn').textContent = 'STOP';
          $('transport-btn').classList.add('playing');
        }
        engine.setScene(btn.dataset.scene);
        updateSceneUI();
        schedulePersist();
      });
    });

    document.getElementById('channels').addEventListener('click', (e) => {
      const mute = e.target.closest('[data-mute]');
      if (mute) {
        const id = mute.dataset.mute;
        const next = !engine.trackState[id].mute;
        engine.setMute(id, next);
        mute.classList.toggle('active', next);
        schedulePersist();
        return;
      }
      const solo = e.target.closest('[data-solo]');
      if (solo) {
        const id = solo.dataset.solo;
        const next = !engine.trackState[id].solo;
        engine.setSolo(id, next);
        solo.classList.toggle('active', next);
        schedulePersist();
      }
    });

    const sirenBtn = () => document.getElementById('siren-trig');
    document.getElementById('channels').addEventListener('pointerdown', async (e) => {
      if (!e.target.closest('#siren-trig')) return;
      await ensureAudio();
      engine.startSiren();
      sirenBtn().classList.add('active');
    });
    document.getElementById('channels').addEventListener('pointerup', (e) => {
      if (!e.target.closest('#siren-trig') && e.target.id !== 'siren-trig') return;
      engine.stopSiren();
      const b = sirenBtn();
      if (b) b.classList.remove('active');
    });
    document.getElementById('channels').addEventListener('pointerleave', (e) => {
      if (e.target && e.target.id === 'siren-trig') {
        engine.stopSiren();
        e.target.classList.remove('active');
      }
    });

    $('preset-save').addEventListener('click', savePreset);
    $('preset-load').addEventListener('click', () => {
      loadPreset($('preset-select').value);
    });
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
          $('midi-map-text').textContent = midi.mapText();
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

    // meter raf
    function tickMeter() {
      if (engine.nodes) {
        const level = engine.getMeterLevel();
        $('master-meter-fill').style.width = Math.min(100, level * 160) + '%';
      }
      requestAnimationFrame(tickMeter);
    }
    requestAnimationFrame(tickMeter);

    // First gesture starts audio (Windows touch / click)
    const unlock = async () => {
      await ensureAudio();
      window.removeEventListener('pointerdown', unlock);
    };
    window.addEventListener('pointerdown', unlock, { once: true });
  }

  async function boot() {
    setupUI();
    refreshPresetSelect();
    $('midi-map-text').textContent = midi.mapText();

    if (window.dubAPI) {
      const saved = await window.dubAPI.loadSession();
      if (saved) {
        applySession(saved);
        toast('Session restored');
      }
      const fs = await window.dubAPI.isFullscreen();
      $('fullscreen-btn').classList.toggle('active', fs);
    }

    // Auto-init graph so START is instant; resume on gesture
    try {
      await engine.init();
    } catch (err) {
      console.error(err);
    }
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
