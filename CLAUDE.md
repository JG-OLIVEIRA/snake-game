# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

A classic Snake game in plain **HTML, CSS and JavaScript** that runs in the browser. It has no build step, framework, package manager or dependencies. The original requirements are in `.llm/prd.md` (in Portuguese): a light color palette, a saved high score, and more speed with each level. Pause, auto-pause and the win state were added later and are not in the PRD. `README.md` is the user-facing documentation.

## Running

Open `index.html` directly in a browser, or serve the folder with `python3 -m http.server` and visit `http://localhost:8000`. If Node is installed, `node --check game.js` gives a quick syntax check. There are no tests or linter, so check behavior changes by playing the game in a browser.

## Architecture

- `index.html` holds the scoreboard (`#score`, `#high-score`, `#level`), the `<canvas>` and an `#overlay` for messages. `game.js` looks these elements up by id. The overlay is shown and hidden by toggling the `.hidden` class, which is defined in `style.css`.
- **Canvas size is coupled across files:** the `width`/`height` of the canvas in `index.html` (400×400) must equal `GRID_SIZE * CELL` in `game.js`. If you change one, change the other. CSS only scales the displayed size (`width: min(400px, 92vw)`), never the internal resolution.
- `style.css` holds the light theme. The canvas drawing colors are separate, in the `COLORS` object in `game.js`.
- `game.js` is one non-module script built around a state machine: `state` is `'ready' | 'running' | 'paused' | 'over'`. A `setTimeout` is rescheduled after every `tick()`, so speed changes take effect on the next tick. Key presses go into the `nextDirections` queue (at most 3), which blocks 180° reversals and keeps fast inputs from being lost.
- **Input:** Space starts or restarts the game, and also pauses and resumes it. P pauses and resumes. Enter only starts or restarts. M toggles sound (as does the `#mute` button, which blurs itself after a click so Space keeps going to the game). A `visibilitychange` listener pauses the game automatically when the tab is hidden.
- **Touch input:** pointer events on `.board` handle it. A movement of at least `SWIPE_MIN_PX` on the dominant axis goes through `queueDirection()`. A tap (or a click, on desktop) calls `primaryAction()`, the same function Space uses. The `.touch-controls` D-pad (`data-dir` / `data-action="pause"`) uses one delegated `pointerdown` listener and only shows under `@media (pointer: coarse)`, as does the touch help line. `.board` has `touch-action: none` so swipes don't scroll the page.
- **Win:** when the board is full, `randomFreeCell()` returns `null` and `tick()` calls `endGame('Você venceu! 🎉')`. `draw()` already handles `food` being `null`.
- **Level and speed:** `level = 1 + floor(score / POINTS_PER_LEVEL)` with 5 points per level. The tick interval is `max(MIN_TICK_MS, BASE_TICK_MS - (level - 1) * TICK_STEP_MS)`, which is 150 ms at level 1, drops 12 ms per level and stops at 60 ms. All of these are constants at the top of `game.js`.
- **Audio:** Web Audio only, no sound files. `ensureAudio()` creates or resumes the `AudioContext` lazily in `start()` and on resume, because browsers block audio before a user gesture. `sfx(name)` plays the notes in `SOUNDS` and does nothing when `muted` is set or there is no context. Every audio call is wrapped in `try/catch`, so a failure leaves the game silent but running. `muted` is saved in `localStorage` under `snakeMuted`.
- **Visual feedback:** CSS animations only (no `requestAnimationFrame`). `flash(el, className)` restarts one: `bump` on `#score`, `level-up` and `shake` on `.board`. `reset()` clears the board classes. `prefers-reduced-motion` disables them.
- **High score:** the in-memory `highScore` updates live during play. It is written to `localStorage` under `snakeHighScore` only in `endGame()`. Reads and writes are wrapped in `try/catch`.

## Conventions

- UI text, code comments and docs are in **Portuguese (pt-BR)**: keep them that way.
- `README.md` documents the features, controls, scoring rules and a table of the constants in `game.js`. When any of these change, update the matching section of the README.
