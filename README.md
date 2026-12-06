# Hydra

A motion design toolkit for After Effects, bringing animations, transitions, effects, shapes, text tools and rigs into one panel.

Every action supports single-step undo with Ctrl+Z.

## Features

- **Animations** – Presets, loops and motion.
- **Transitions** – Zooms, wipes and glitches.
- **Curves** – Easing and custom curves.
- **Layout** – Align and distribute layers.
- **Shapes** – Presets, morphing and liquid glass.
- **Effects** – Glow, blur and distortion.
- **Text** – Animators and styling.
- **Rig** – Expressions and controllers.
- **Panel** – Search, favorites and shortcuts.

## Requirements

- After Effects 2022+
- JavaScript expression engine

## Installation

Hydra is an unsigned CEP extension.

**Windows:** Run `.\install.ps1` in PowerShell from the Hydra folder.

| Command | Action |
|---|---|
| `.\install.ps1` | Install |
| `.\install.ps1 -Copy` | Install a copy |
| `.\install.ps1 -Uninstall` | Uninstall |

**Manual installation:**

1. Enable `PlayerDebugMode` under `HKEY_CURRENT_USER\Software\Adobe\CSXS.11` (Windows) or run `defaults write com.adobe.CSXS.11 PlayerDebugMode 1` (macOS).
2. Copy Hydra to the Adobe CEP extensions folder.
3. Restart After Effects.

Open via **Window → Extensions → Hydra**.

## Shortcuts

| Key | Action |
|---|---|
| `/` | Search |
| `Enter` | Run selected tool |
| `1`–`8` | Switch tabs |
| `R` | Repeat action |
| Right-click | Pin tool |
| Scroll | Adjust values |

The bottom bar controls duration and easing.

## Project Structure

```text
CSXS/       Manifest
client/     Panel UI
host/       ExtendScript
install.ps1 Installer
```

## Development

Edit files and reopen Hydra. DevTools: `http://localhost:8099`.

Open `client/index.html` for browser preview.
