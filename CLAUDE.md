# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

A classic Snake game in plain **HTML, CSS and JavaScript** that runs in the browser. It has no build step, framework, package manager or dependencies. The original requirements are in `.llm/prd.md` (in Portuguese): a light color palette, a saved high score, and more speed with each level. Pause, auto-pause, the win state, touch controls, sound, game modes and difficulty were added later and are not in the PRD. `README.md` is the user-facing documentation.

## Running

Open `index.html` directly in a browser, or serve the folder with `python3 -m http.server` and visit `http://localhost:8000`. If Node is installed, `node --check game.js` gives a quick syntax check. There are no tests or linter, so check behavior changes by playing the game in a browser.

## Architecture

- `index.html` holds the scoreboard (`#score`, `#high-score`, `#level`), the `<canvas>` and an `#overlay` for messages. `game.js` looks these elements up by id. The overlay is shown and hidden by toggling the `.hidden` class, which is defined in `style.css`.
- **Canvas size is coupled across files:** the `width`/`height` of the canvas in `index.html` (400×400) must equal `GRID_SIZE * CELL` in `game.js`. If you change one, change the other. CSS only scales the displayed size (`.game` is `--largura: min(400px, 92vw)` wide and the canvas fills it), never the internal resolution.
- `style.css` holds the light "field guide plate" theme as CSS custom properties in `:root` (`--folha`, `--papel`, `--tinta`, `--coral`, `--anel`, `--musgo`, `--risco`), with only system serif fonts (no external dependencies). The canvas drawing colors are separate, in the `COLORS` object in `game.js`, and reuse the same names. `draw()` paints a dot grid, pebble obstacles, an egg as food, and a coral snake: `drawSnake()` colors segments from the head with `BANDS`, so the pattern travels with the body, joins neighbors with connectors (`stepBetween()` handles wrap), tapers the tail and draws eyes facing the head's direction.
- `game.js` is one non-module script built around a state machine: `state` is `'ready' | 'running' | 'paused' | 'over'`. A `setTimeout` is rescheduled after every `tick()`, so speed changes take effect on the next tick. Key presses go into the `nextDirections` queue (at most 3), which blocks 180° reversals and keeps fast inputs from being lost.
- **Input:** Space starts or restarts the game, and also pauses and resumes it. P pauses and resumes. Enter only starts or restarts. M toggles sound (as does the `#mute` button, a toggle whose `aria-pressed="true"` means sound is on, which blurs itself after a click so Space keeps going to the game). A `visibilitychange` listener pauses the game automatically when the tab is hidden.
- **Touch input:** pointer events on `.board` handle it. A movement of at least `SWIPE_MIN_PX` on the dominant axis goes through `queueDirection()`. A tap (or a click, on desktop) calls `primaryAction()`, the same function Space uses. The `.touch-controls` D-pad (`data-dir` / `data-action="pause"`) uses one delegated `pointerdown` listener and only shows under `@media (pointer: coarse)`, as does the touch help line. `.board` has `touch-action: none` so swipes don't scroll the page.
- **Win:** when no cell is left free of snake, obstacles and food, `randomFreeCell()` returns `null` and `tick()` calls `endGame('Você venceu! 🎉')`. `draw()` already handles `food` being `null`.
- **Level and speed:** `level = 1 + floor(score / POINTS_PER_LEVEL)` with 5 points per level. The tick interval is `max(MIN_TICK_MS, baseTickMs - (level - 1) * TICK_STEP_MS)`, where `baseTickMs` comes from `DIFFICULTIES[settings.difficulty]` (180 / 150 / 120 ms). It drops 12 ms per level and stops at 60 ms.
- **Settings:** `settings = { mode, difficulty }`, with `mode` a key of `MODES` (`classic`, `wrap`, `obstacles`) and `difficulty` a key of `DIFFICULTIES`. They are saved as JSON under `snakeSettings`, and `loadSettings()` falls back to `DEFAULT_SETTINGS` for anything unknown. `changeSetting()` only works in `ready`/`over`. The `#settings` buttons (`data-setting` / `data-value`) live inside `#overlay`, and `showOverlay(title, text, { showSettings })` shows them only at the start and on game over. The board's `pointerdown` ignores taps inside `#settings`, because capturing the pointer would send the buttons' clicks to the board instead.
- **Modes:** `wrap` wraps `newHead` with `% GRID_SIZE` before the collision checks, so `hitWall` is never true. `obstacles` calls `addObstacles(OBSTACLES_PER_LEVEL)` on each level-up. It uses `randomFreeCell(filter)` to keep new blocks at least `OBSTACLE_SAFE_DIST` (Manhattan) from the head. `obstacles` is cleared in `reset()`, and hitting one is game over.
- **Audio:** Web Audio only, no sound files. `ensureAudio()` creates or resumes the `AudioContext` lazily in `start()` and on resume, because browsers block audio before a user gesture. `sfx(name)` plays the notes in `SOUNDS` and does nothing when `muted` is set or there is no context. Every audio call is wrapped in `try/catch`, so a failure leaves the game silent but running. `muted` is saved in `localStorage` under `snakeMuted`.
- **Visual feedback:** CSS animations only (no `requestAnimationFrame`). `flash(el, className)` restarts one: `bump` on `#score`, `level-up` and `shake` on `.board`. `reset()` clears the board classes. `prefers-reduced-motion` disables them.
- **High score:** each mode and difficulty pair has its own high score. `highScoreKey()` gives `snakeHighScore:<mode>:<difficulty>`, except classic + normal, which keeps the legacy `snakeHighScore` key so existing records survive. The in-memory `highScore` updates live during play and is reloaded when a setting changes. It is written to `localStorage` only in `endGame()`. Reads and writes are wrapped in `try/catch`.

## Conventions

- UI text, code comments and docs are in **Portuguese (pt-BR)**: keep them that way.
- `README.md` documents the features, controls, scoring rules and a table of the constants in `game.js`. When any of these change, update the matching section of the README.
