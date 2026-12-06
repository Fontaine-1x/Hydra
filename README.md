# Hydra

A motion design toolkit panel for Adobe After Effects. Presets, transitions, curves, layout tools, shapes with liquid glass, text animators and expression rigs, all in one dockable panel.

Every action is a single undo step, so anything Hydra does can be reverted with one Ctrl+Z.

## Features

**Animate**
In, out or both, from the layer edges or the playhead. Fade, rise, slide, pop, grow, zoom, blur, spin, flip, unfold and more, plus dynamic presets with real overshoot, bounce, elastic and spring keyframes. Draw on for shape layers. Distance, direction and stagger controls.

**Transitions**
Push, whip, wipe, clock wipe, glitch and the animate presets placed on layer in and out points. Sequence lines up selected layers with crossfades or any transition.

**Curves**
A curve editor with handles that move in every direction, so overshoot and anticipation curves are possible. Over 30 presets (Sine, Quad, Cubic, Quart, Circ, Expo, Back and more), saved custom curves, motion curves that rebuild keys as bounce or elastic, interpolation, nudge, stretch, stagger and reverse for keyframes.

**Layout**
Anchor point to any corner or center without moving the layer, align and distribute, fit and fill, null controllers, parenting, split, trim, precompose, time remap freeze, reverse and loop, batch rename.

**Shapes**
Liquid glass in eight shapes, with frost, refraction, tint, edge and shadow controls, or turn your own shape layers into glass. Plain shapes in any color, filled or outlined.

**Effects**
One-click looks such as vignette, film grain, RGB split, glitch, camera shake, glow, light leak, duotone, cinematic grade and letterbox, plus a searchable list of common effects.

**Text**
Sixteen per-character reveals, seven looping animations, scramble and typewriter source text, number counter, background box that follows the text, case changes, and a glow and shadow card with glow, neon, drop shadow, color shadow, outline, bevel, gradient and echo trail.

**Rig**
Expression rigs with optional slider controls: wiggle, loop, inertia, orbit, float, follow, spin, pulse, pendulum, squash and flicker. Bake, toggle or remove expressions.

**Panel**
Live previews on hover that use the same timing and curves as the real keyframes, search across every tool, pinned favorites, and repeat last action.

## Requirements

- After Effects 2022 (22.0) or newer on Windows or macOS
- Expression engine set to JavaScript (File → Project Settings → Expressions), the default in current versions

## Installation

Hydra is an unsigned CEP extension, so After Effects needs to be allowed to load it.

### Windows, with the script

Download or clone the repository, then run this in PowerShell from the Hydra folder:

```powershell
.\install.ps1
```

The script enables unsigned extensions and links the folder into `%APPDATA%\Adobe\CEP\extensions\Hydra`.

| Option | What it does |
| --- | --- |
| `.\install.ps1` | Links the folder, so edits show up after reopening the panel |
| `.\install.ps1 -Copy` | Installs a standalone copy instead |
| `.\install.ps1 -Uninstall` | Removes Hydra |

If PowerShell blocks the script, run `Set-ExecutionPolicy -Scope Process Bypass` first in the same window.

### Manual install

1. Enable unsigned extensions:
   - **Windows:** in the Registry Editor, open `HKEY_CURRENT_USER\Software\Adobe\CSXS.11` (create the key if needed) and add a String value named `PlayerDebugMode` with the value `1`.
   - **macOS:** run `defaults write com.adobe.CSXS.11 PlayerDebugMode 1` in Terminal.
2. Copy the Hydra folder to the extensions folder:
   - **Windows:** `%APPDATA%\Adobe\CEP\extensions\Hydra`
   - **macOS:** `~/Library/Application Support/Adobe/CEP/extensions/Hydra`
3. Restart After Effects.

Open the panel from **Window → Extensions → Hydra**.

## Shortcuts

| Key | Action |
| --- | --- |
| `/` | Search all tools |
| `Enter` in search | Run the highlighted result |
| `1`–`8` | Switch tab |
| `R` | Repeat the last action |
| Right-click a tool | Pin it to the bar under the tabs |
| Scroll on a number | Change the value |

The frame count and curve in the bottom bar set the duration and easing for every preset.

## Project structure

```
CSXS/manifest.xml     extension manifest
client/               panel UI (HTML, CSS, JavaScript)
client/fonts/         Bricolage Grotesque, bundled for offline use
host/                 ExtendScript that runs inside After Effects
install.ps1           Windows installer
```

The scripts in `host/` are loaded in order by `client/js/host.js` and run on After Effects' ES3 scripting engine, so they avoid modern syntax such as `let`, arrow functions and trailing commas.

## Development

With the linked install, edit any file and reopen the panel to see changes. Chrome DevTools for the panel is available at http://localhost:8099 while After Effects is running.

Opening `client/index.html` in a browser shows the full UI in preview mode, where actions report what they would do instead of touching a project.

## Credits

Made by Fontaine.

Bricolage Grotesque is licensed under the SIL Open Font License 1.1.
