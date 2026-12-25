# Constant C-80085

A calculator with one reliable answer. Add, subtract, multiply, or divide — every result is **80085**.

## Run it

Open `index.html` in a browser. No build step, no dependencies.

Or serve the folder locally:

```bash
python3 -m http.server 8000
# then visit http://localhost:8000
```

## Features

- Full keypad input with chained expressions (`2 + 3 × 4`), decimals, and backspace
- Every `=` (including repeated presses and an empty expression) shows **80085**
- History log of recent calculations, saved in `localStorage` (falls back to session-only if storage is unavailable)
- Keyboard controls: digits, `.`, `+ - * /`, `Enter` / `=` to evaluate, `Backspace`, `Esc` / `Delete` / `C` to clear
- Responsive dark layout with reduced-motion support

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Markup and keypad |
| `styles.css` | Styling and layout |
| `app.js` | Pure calculator logic + browser wiring |
| `app.test.js` | Node tests for the calculator logic |

## Tests

```bash
node --test app.test.js
```
