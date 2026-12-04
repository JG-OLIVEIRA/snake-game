# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

A classic Snake game in plain **HTML, CSS and JavaScript** that runs in the browser. It has no build step, framework, package manager or tests. Requirements come from `.llm/prd.md` (in Portuguese) and the parent `../README.md`: light color palette, a saved high score, more speed per level, and pause.

## Running

Open `index.html` directly in a browser, or serve the folder with `python3 -m http.server` and visit `http://localhost:8000`. If Node is installed, `node --check game.js` gives a quick syntax check.

## Architecture

- `index.html` holds the scoreboard (`#score`, `#high-score`, `#level`), the 400×400 `<canvas>` and an `#overlay` for messages. `game.js` looks these elements up by id.
- `style.css` holds the light theme. The canvas drawing colors are separate, in the `COLORS` object in `game.js`.
- `game.js` is one non-module script built around a state machine: `state` is `'ready' | 'running' | 'paused' | 'over'`. A `setTimeout` is rescheduled after every `tick()`, so speed changes take effect on the next tick. Key presses go into the `nextDirections` queue (at most 3), which blocks 180° reversals and keeps fast inputs from being lost.
- **Level and speed:** `level = 1 + floor(score / POINTS_PER_LEVEL)` with 5 points per level. The tick interval is `max(MIN_TICK_MS, BASE_TICK_MS - (level - 1) * TICK_STEP_MS)`, which is 150 ms at level 1, drops 12 ms per level and stops at 60 ms. All of these are constants at the top of `game.js`.
- **High score:** it is stored in `localStorage` under `snakeHighScore` and saved when a game ends. Reads and writes are wrapped in `try/catch`.

## Conventions

This is one project in `data-engineering-lab/claude-code/`, a course folder of small projects built with Claude Code (the others are `../word-cup` and `../calculadora-python`). UI text, code comments and READMEs are in **Portuguese (pt-BR)**: keep them that way. If the game's features change, update the project table in `../README.md` to match.
