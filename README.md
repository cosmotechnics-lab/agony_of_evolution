# Agony of Evolution

Life, even as it breaks, still strives to hold itself together.

The ◯ is the overinflated bubble of today's financial economy. The world, unified by financial globalism, behaves as a single superorganism. Beginning in the West, it has expanded over several hundred years by preying on what lay outside it. Now that it has no outside left to prey on, its body creaks and is on the verge of collapse. The cracks are conflicts erupting in local corners of the world, the traces of speculative money, all pretense, eating into the real.

Life, even as it collapses, regenerates and strives to sustain its membrane. Shin-Ichi Fukuoka's "dynamic equilibrium." Homeostasis. What appears there is the inner force that Bergson called the *élan vital*: the will to go on existing.

Homeostasis is the mechanism that sustains life. Yet when stability becomes excessive, the capacity for transformation is lost and life turns rigid. That means death. As Yuk Hui argues in *Recursivity and Contingency*, to evolve, life must tolerate the noise that breaks order. A crack is an entrance to death, and at the same time a new possibility. But with too much fluctuation, life dissolves into chaos.

The artificial-life researcher Christopher Langton proposed the idea of the "edge of chaos": life dwells between rigidity and chaos.

Today's world, collapsing yet still pressing forward, is the agony of evolution, of something trying to be reborn, and may itself be an *élan vital*.

preview  
https://sw-sw-sw.github.io/agony_of_evolution/

For parameter adjustment  
https://sw-sw-sw.github.io/agony_of_evolution/_index.html

日本語: [readme_jp.md](readme_jp.md)

## Overview

On thin ice, a membrane on the verge of breaking keeps breathing. Each time a crack runs, the membrane warps, and after a while the crack shrinks back and vanishes. A generative artwork that keeps breaking and repairing itself.

## How to run

On a Mac, double-click `start.command` to open the finished version (`index.html`) in your browser. The finished version is the exhibition version without the tuning panel. At startup it loads `parameter.txt` (presets) and `timeline.txt` (which preset to use at each point in the BGM). Click or tap the screen once to start the BGM and sound. Press F to toggle fullscreen. p5.js is loaded from a CDN (cdnjs), so an internet connection is required.

Because it loads `parameter.txt` and `timeline.txt`, open it through the bundled server (`serve.py`) rather than opening the file directly (`start.command` does this for you). On other systems, start the server like this and open it in your browser:

```sh
cd agony_of_evolution
python3 serve.py
# → open http://localhost:8000/index.html (Ctrl+C to quit)
```

## Controls

| Action | Response |
| --- | --- |
| Tap / click the screen | A large crack runs from that spot. The membrane trembles more, and cracks come more often |
| First tap | Starts the BGM and crack sounds (on iPhone/iPad, it takes effect when you lift your finger) |
| F key (finished version) | Toggle fullscreen |
| "音を出す" button, bottom right (tuning version) | Sound and BGM on/off |
| H key (tuning version) | Hide / show the tuning panel |

When you stop tapping, the membrane settles down over about 10 seconds.

## What you see

- **Membrane (the circle)**: A large circle in the middle of the screen. Its radius breathes ±8% on a 4-second cycle, and its edge pulses slowly with noise and several waves. Where a crack starts, or where a crack touches the edge, it dents in (or bulges out) strongly. Fine jagged edges appear for a moment and smooth out in about 0.2 seconds; the dent itself recovers over a few seconds.
- **Cracks**: They start one at a time near the edge of the circle, wind along noise, sometimes bend sharply, and branch as they grow. Their roots are thicker. After a while they retract from the branch tips toward the root, each branch at its own speed, growing thinner and fainter as they vanish.
- **Breath tags**: At the peak of each breath, about every 10 seconds, small numbers float up near the bottom of the screen and fade. The numbers rise slowly over time.
- **BGM**: Wataru Iwata, "Meta-polyphonic remix." `timeline.txt` switches presets to match the quiet and intense parts of the piece.
- **Crack sounds**: Heard only when a crack appears. The sharp snap of the break and the crackle of tiny fractures that follow are synthesized fresh each time with Web Audio. Cracks retract in silence.

## Tuning, presets and timeline

In the tuning version (`_index.html`), you can adjust parameters in real time with the panel on the right. Double-click `tune.command` to open it. The BGM plays here too (the main code is `sketch.js`). Press H to hide the panel. Write lines of "start time, preset number" in `timeline.txt` and the presets will switch to follow the BGM's playback position.

To save presets (eight slots) directly to `parameter.txt`, open it through the bundled server:

```sh
cd agony_of_evolution
python3 serve.py
# → finished version: http://localhost:8000/index.html, tuning version: http://localhost:8000/_index.html (Ctrl+C to quit)
```

Opened this way, the slots are loaded from `parameter.txt` at startup, and every "保存" (save) to a slot overwrites `parameter.txt`. No file dialog appears. If you open `_index.html` directly, slots are kept in the browser, and saving to text either asks where to save (Chrome, Edge) or downloads the file.

## Files

```
agony_of_evolution/
├── index.html         Finished version (no UI). Runs from parameter.txt and timeline.txt
├── _index.html        Tuning version (tuning panel on the right). Loads p5.js and sketch.js
├── sketch.js          The artwork (drawing, cracks, sound, panel, presets, timeline)
├── serve.py           Local server for saving to parameter.txt
├── start.command      Starts serve.py and opens the finished version (double-click on Mac)
├── tune.command       Starts serve.py and opens the tuning version (double-click on Mac)
├── parameter.txt      Presets (eight slots)
├── timeline.txt       Mapping from BGM playback position to presets
├── 4_Wataru_Iwata (Meta-polyphonic remix)_M.wav   BGM
├── class-diagram.md   Class diagram and per-frame flow (Mermaid; from an early version)
├── README.md          This file
└── readme_jp.md       Japanese version
```

## Code structure

| Part | Role |
| --- | --- |
| `setup()` / `draw()` | p5.js global mode. Draws in 16:9 world coordinates (about 1778×1000) and scales to fit the screen |
| `Bubble` | The central membrane. `edge()` computes the outline's radius, `jag()` the fine jaggedness right after an impact. `hit()` receives impacts |
| `CrackTip` | The growing tip of a crack. Records segments per branch and branches from time to time |
| `creakAt()` / `drawIce()` | Creates cracks as "events," draws them, and retracts them from tip to root. Lines are batched into `Path2D` objects by width and opacity |
| `initPanel()` / `initPresets()` | The tuning panel and presets (`parameter.txt`) |
| `updateTimeline()` | Smoothly switches presets to follow the BGM's playback position (`timeline.txt`) |
| `initFinal()` | Startup for the finished version. Loads `parameter.txt` and `timeline.txt` |
| `BreathTag` | The numbers that float up at the peak of each breath |
| `creakSound()` etc. | Web Audio synthesis of cracking ice |
| `onPointerDown()` / `unlockAudio()` | Handles taps with pointer events. Works around iOS audio restrictions |

## Main adjustable values

The values you can change in the tuning panel, and their defaults, are gathered in `DEFAULTS` in `sketch.js`: time until cracks fade, smoothness, length, amount of branching, root thickness, growth and retraction speed, variation in how cracks vanish, thinning and fading, automatic crack frequency, spread from the circle's edge, minimum interval between cracks, circle line width, fine wobble of the circle, jaggedness of the circle, BGM volume, and preset crossfade time.

## Requirements

- Recent Chrome, Safari, Firefox or Edge
- Safari on iPhone/iPad (taps are handled with pointer events)
- Due to browser rules, sound does not play until the user interacts once

## Libraries

- [p5.js](https://p5js.org/) 1.9.4 (LGPL-2.1)
- Web Audio API (built into browsers)
