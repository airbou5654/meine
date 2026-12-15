# Dub Reggae Console

Standalone **Windows Electron** desktop app — an EP–40 Riddim–inspired compact performance sampler/composer for reggae, dub, and dancehall. Offline, touchscreen-first, no browser chrome.

> Software homage to the Teenage Engineering EP–40 workflow (groups, pads, scenes/patterns, MAIN/SOUND/TEMPO). Not affiliated with Teenage Engineering; no trademarked logos or sample libraries.

## Requirements

- [Node.js](https://nodejs.org/) **18+** (LTS recommended) for Windows
- npm (bundled with Node.js)

## Install

```bash
npm install
```

## Run (dev)

```bash
npm start
```

Opens a native Electron window (not a browser). Tap **PLAY** or a **SCENE** to hear the sequenced riddim. Hit pads for one-shots.

## Build Windows .exe

```bash
npm run build
```

Outputs to `dist/`:

| Artifact | Description |
|----------|-------------|
| `Dub Reggae Console-1.1.0-x64.exe` | NSIS installer |
| `Dub Reggae Console-1.1.0-portable.exe` | Portable single .exe |

Install or run the portable build on Windows — no internet and no browser required.

> **On Windows:** `npm run build` produces the installers directly into `dist/`.
> **On macOS/Linux:** install Wine (including 32-bit/`wine32`) to cross-build, or build on a Windows machine. If code-signing tooling complains on Linux, run `CSC_IDENTITY_AUTO_DISCOVERY=false npm run build`.

## Performance quick guide

### Layout
- **Groups A–D** — each has level, mute, 4 patterns, and 12 pad sounds
- **12 pads** — also playable from the number row / numpad
- **Scenes 1–6** — recall pattern/mute/level snapshots per group
- **MAIN / SOUND / TEMPO** (+ **SHIFT**)
- **Assignable fader** (default: selected group level) + **Knob X / Y**
- Live FX: tape echo, dark reverb, feedback dub, filter ride, **KILL SENDS**, **PUNCH FX**, **SIREN**

### Modes
| Mode | Knob X | Knob Y | − / + |
|------|--------|--------|-------|
| MAIN | Feedback | Filter | Prev/next pattern |
| SOUND | Amp | Pitch | Browse built-in sounds |
| TEMPO | BPM (68–84) | Swing | Nudge BPM |

### Workflow tips
1. **PLAY** — sequencer runs group patterns with swing.
2. Tap **SCENE 1** for a one-drop riddim; **SHIFT+SCENE** captures the current state into that scene.
3. **SHIFT+group** mutes/unmutes a group.
4. **SOUND** → select a pad → X/Y for amp/pitch → −/+ to change synth sound.
5. Drag **WAV/MP3** onto a pad to replace it with a sample (in-session).
6. Raise **FB** / ride **Y filter** / hold **PUNCH FX** for dub wash; **KILL SENDS** (or **Space**) zeros sends while tails ring.
7. **ASSIGN** cycles the fader between group level, master, echo send, filter, feedback, reverb.

### Keyboard

| Key | Action |
|-----|--------|
| `1`–`0`, `-`, `=` or numpad | Trigger pads 1–12 |
| `A` `B` `C` `D` | Select group |
| `Shift`+`A`–`D` | Mute/unmute group |
| `Space` | Kill All Sends |

### MIDI Out

Toggle **MIDI** in the status strip. Group levels, macros, BPM/swing, and fader/knobs map to **CC on channel 1** (see footer when MIDI is on).

## Settings storage

Session + presets save as JSON in the Electron **userData** folder via preload IPC (not `localStorage`), and restore on reopen.

## Project layout

```
main.js          Electron main process + session IPC
preload.js       Secure bridge for save/load/fullscreen
renderer/        HTML / CSS / Web Audio / MIDI UI
package.json     Scripts + electron-builder Windows targets
```
