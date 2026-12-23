# Talha Atif, portfolio

[![Publish](https://github.com/talha-atif/talha-atif.github.io/actions/workflows/deploy.yml/badge.svg)](https://github.com/talha-atif/talha-atif.github.io/actions/workflows/deploy.yml)

**Live site: [talha-atif.github.io](https://talha-atif.github.io)**

An interactive portfolio built as a 3D workbench. Seven instruments share one cable, and the visitor's cursor is the signal that runs through it. Each instrument stands for a part of my work, and each one can be used.

[![The workbench: a joystick, heat map, fault finder, cyber range, pathfinder, arcade cabinet and cockpit panel joined by a yellow cable](public/share.jpg)](https://talha-atif.github.io)

## What you can do on it

| Instrument | Try this |
| --- | --- |
| Heat map | Switch between two ways of drawing live data and compare the measured cost of each |
| Break the bench | Pull out a cable, then run a built-in test that finds the cause |
| Fault finder | Inject a fault into the signal and watch it get flagged |
| Cyber range | Run a scripted attack and see it caught in the log |
| Pathfinder | Compare A*, breadth-first and depth-first search on a board you can edit |
| Arcade | Play against a simple rule-based player |
| Cockpit | Fly an artificial horizon and a dial with the cursor |

| Break the bench | Heat map, dark mode |
| --- | --- |
| ![A diagnosis after a cable was pulled out](docs/break-the-bench.jpg) | ![The heat map section in dark mode](docs/heat-map-dark.jpg) |

## How it works

- **One signal, many readers.** Pointer input is sampled 30 times a second into plain mutable state. The instruments read it inside the render loop, so moving the cursor doesn't re-render React.
- **The heat map comparison is real.** One mode repaints every cell on each update. The other shifts the existing pixels and draws only the new line. The time shown on the page is measured live in the visitor's browser.
- **The built-in test really diagnoses.** A monitor watches for missing pulses and sees only symptoms. The full test then checks each cable and each instrument separately to find the cause.
- **No stutter on first scroll.** Shaders, textures and geometry go to the graphics card during loading, and the loading screen reports that actual progress.
- **Almost everything is generated in code**, from the instruments and their labels to the wood grain, the sunlight and the sounds. The one exception is the shape of the race cars, reduced from a 58 MB model to 0.3 MB.

## Accessibility

- Works without 3D: every section stays readable, and the main demos run as flat versions on the page.
- Respects the reduced motion setting, and motion can be paused at any time.
- The controls on the page work with a keyboard.
- Light and dark mode.

## Built with

React, TypeScript, Three.js, React Three Fiber, drei and Vite. Type is set in Archivo and B612, a typeface designed for aircraft cockpit screens.

## Run it locally

Requires Node.js 22 or newer.

```bash
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts a local server with live reload |
| `npm run build` | Checks types and writes the finished site to `dist/` |
| `npm run preview` | Serves the finished build locally |

Every push to `main` is built and published to GitHub Pages by [GitHub Actions](.github/workflows/deploy.yml).

## Project structure

```text
index.html         Loading screen and link preview tags
src/
  App.tsx          Page text and controls
  signal.ts        The cursor signal every instrument reads
  heatmap.ts       Heat map, both drawing modes
  loading.ts       Reports loading progress
  ui.ts            State shared by the page and the 3D scene
  styles.css       Layout, type and both color palettes
  demos/           Logic of the other instruments, independent of the 3D scene
  scene/           The bench: instruments, cables, camera and lighting
```

## Notes

The demos were written for this site and are not code from my previous employers. The cockpit instruments are original drawings. This project is not affiliated with Garmin or Microsoft.

## Credits

The race cars use the 3D model ["F1 2022 concept car"](https://sketchfab.com/3d-models/f1-2022-concept-car-47bd9f66d55141958e09b7c75edfdab4) by [The 3D Dude](https://sketchfab.com/The_3D_Dude), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). It was simplified and repainted for this site. This site is not affiliated with any racing team.

## Contact

Talha Atif, software engineer in C++ and real-time systems. The contact section is at the [end of the site](https://talha-atif.github.io/#contact), or find me on [LinkedIn](https://linkedin.com/in/talhaatif).
