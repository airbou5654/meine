# Dub Reggae Console

Standalone **Windows Electron** desktop app for live dub reggae performance. Offline, touchscreen-first, no browser chrome.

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

Opens a native Electron window (not a browser). Click **START** or tap a scene to hear the synthesized one-drop riddim.

## Build Windows .exe

```bash
npm run build
```

Outputs to `dist/`:

| Artifact | Description |
|----------|-------------|
| `Dub Reggae Console-1.0.0-x64.exe` | NSIS installer |
| `Dub Reggae Console-1.0.0-portable.exe` | Portable single .exe |

Install or run the portable build on Windows — no internet and no browser required.

> **On Windows:** `npm run build` produces the installers directly into `dist/`.
> **On macOS/Linux:** install Wine (including 32-bit/`wine32`) to cross-build, or build on a Windows machine. If code-signing tooling complains on Linux, run `CSC_IDENTITY_AUTO_DISCOVERY=false npm run build`.

## Performance quick guide

1. **START** — synthesized riddim (kick on 3, snare on 2/4, hats, bass, skank, keys).
2. **Scenes** — Intro / Riddim In / Verse / Dub Out / Siren Break / Bass Drop (tap again to clear).
3. Raise **Skank → Send A Echo** — tape echo tails (BPM-synced dotted feel).
4. Sweep **Filter Freq** while the tail rings.
5. **Kill All Sends** (or **Space**) — stops new send energy; existing delay/reverb tails finish.
6. Drag **WAV/MP3** from Explorer onto any channel strip to replace the synth for that track.

### Keyboard

| Key | Action |
|-----|--------|
| `1` `2` `3` `4` | Mute Drums / Bass / Skank / Keys |
| `Q` / `W` | Skank Send A up / down |
| `A` / `S` | Filter Freq down / up |
| `Space` | Kill All Sends |

### MIDI Out

Toggle **MIDI** in the top bar. Faders, sends, and macros map to **CC on channel 1** (map listed in the dub bus when MIDI is on) for Ableton Live or other DAWs.

## Settings storage

Presets and last session are saved as JSON in the Electron **userData** folder via IPC (not `localStorage`), and restored on reopen.

## Project layout

```
main.js          Electron main process + session IPC
preload.js       Secure bridge for save/load/fullscreen
renderer/        HTML / CSS / Web Audio / MIDI UI
package.json     Scripts + electron-builder Windows targets
```
