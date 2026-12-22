# Talha Atif, portfolio

A workbench of instruments driven by the visitor's cursor. React, TypeScript, Vite and React Three Fiber.

## Run it

You need Node 22 or newer.

    npm install
    npm run dev

`npm run build` writes the finished site to `dist/`.

## Publishing

Every push to `main` builds the site and publishes it to GitHub Pages (`.github/workflows/deploy.yml`).

## Where things are

| What | File |
| --- | --- |
| Loading screen | `index.html`, progress in `src/loading.ts` |
| Page text and controls | `src/App.tsx` |
| Colors, type, layout | `src/styles.css` |
| The cursor signal every instrument reads | `src/signal.ts` |
| Heat map, both drawing modes | `src/heatmap.ts` |
| The other demos (built-in test, faults, cyber range, search, arcade) | `src/demos/` |
| Instruments | `src/scene/instruments.tsx` |
| Instrument positions | `src/scene/layout.ts` |
| Camera position for each section | `src/scene/CameraRig.tsx` |

## Design notes

- Light is the default look, dark is the switch at the top. Both palettes are at the top of `src/styles.css`; the night lighting is in `src/scene/Scene.tsx`.
- Yellow only means signal. Red only means fault.
