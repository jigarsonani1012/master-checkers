# ♟️ Master Checkers

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Three.js](https://img.shields.io/badge/Three.js-v0.186-black.svg)](https://threejs.org/)
[![WebGL](https://img.shields.io/badge/Graphics-WebGL%203D%20%2F%202D-red.svg)](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API)
[![Web Audio API](https://img.shields.io/badge/Web%20Audio-Procedural-green.svg)](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API)
[![Zero Build Setup](https://img.shields.io/badge/Setup-Zero%20Build-brightgreen.svg)]()

> A refined **3D & 2D Checkers** browser game built with Three.js ES Modules, procedural wood-grain craftsmanship, an iterative-deepening alpha-beta AI opponent, local 2-player pass-and-play, algebraic move history, and synthesized Web Audio feedback.

---

## 🌟 Key Features

### 🧠 Complete Rules & Alpha-Beta AI
- **Authentic Checkers Rules**: Enforces diagonal movement on 32 dark squares, **mandatory captures**, **continuous multi-jump chains**, back-row **King promotion** (360° diagonal move & jump), and win detection by full capture or opponent blockade.
- **3 AI Difficulty Levels**:
  - **Easy** *(depth 2)*, **Medium** *(depth 4)*, and **Hard** *(depth 6)* powered by iterative-deepening negamax alpha-beta search (`AI.search`) with capture-first move ordering and positional heuristics (advancement, center control, edge safety, back-row guard, and mobility).
- **Play with a Friend**: Local 2-player mode with customizable Gold & Dark player names and optional **Auto rotation** camera switching between turns.

### 🪵 3D Craftsmanship & Dual View Modes
- **3D Table & 2D Top-Down Views**: Switch seamlessly between an angled 3D wooden table perspective and a crisp 2D tournament view at any time (<kbd>V</kbd> or UI toggle).
- **Procedural Wood & Piece Assets**: Generates value-noise wood grain textures (`woodGrain`), beveled board frames, `LatheGeometry` pieces with crown inlays & contact shadows, captured piece trays, and particle bursts.
- **4 Board Themes**: Customize the board live between **Walnut**, **Oak**, **Ebony**, and **Cherry**.

### 📜 Match Tools, Rules Guide & Audio
- **Moves & Menu Side Drawer** (<kbd>M</kbd>): Tracks algebraic move notation (`sqName`) across both players alongside match mode, move count, restart, and menu controls.
- **4-Tab How-to-Play Guide**: Illustrated rules modal covering **Movement**, **Captures**, **Kings**, and **Strategy** with visual board diagrams.
- **Game Over Summary**: Laurel-wreath result screen showing match duration, promoted Kings, total moves, and instant Rematch.
- **Procedural Web Audio & Persistence**: Synthesizes UI clicks, piece moves, captures, crowning, and victory/defeat audio; persists theme, hints, coordinates, auto-rotation, sound, and view preferences in `localStorage` (`mc_store`).

---

## ⌨️ Controls

| Input | Action |
| :--- | :--- |
| **Mouse Click / Touch Tap** | Select a piece and tap a highlighted legal destination or capture jump |
| <kbd>V</kbd> | Toggle between **3D** table view and **2D** top-down view |
| <kbd>M</kbd> | Open / close the **Moves & Menu** side drawer |
| <kbd>R</kbd> | Restart current match |
| <kbd>Esc</kbd> | Close drawer / settings / confirmation modal or exit match |

---

## 🛠️ Technologies Used

- **Three.js (`v0.186.0`)**: ES Module WebGL renderer, PMREM equirectangular environment reflections, raycasting, `LatheGeometry` pieces, and tweened animations.
- **HTML5 Canvas 2D**: Procedural wood grain, board square inlays, coordinate labels, king emblems, and board swatches.
- **Vanilla JavaScript (ES Modules), HTML5 & CSS3**: `Cinzel` & `Outfit` Google Fonts typography, slide-out move drawer, tabbed rules modal, and `localStorage` persistence.
- **Web Audio API**: Procedural sound effect synthesis (`Audio2`).

---

## 📁 Project Structure

```text
master-checkers/
├── index.html        # Menu, difficulty/friend setup, 4-tab rules, HUD, drawer & modals
├── style.css         # Wood/gold styling, drawer transitions, rules diagrams & end-game crest
├── script.js         # Checkers rules, alpha-beta AI, 3D/2D Three.js engine, audio & UI
├── README.md         # Project documentation
├── LICENSE           # MIT License
└── .gitignore        # Git ignore rules
```

---

## 🚀 Setup & Running Locally

**Master Checkers** uses native ES Modules (`<script type="module">`) with a CDN importmap, so it should be served over HTTP rather than `file://`.

### 1. Clone the repository
```bash
git clone https://github.com/jigarsonani1012/master-checkers.git
cd master-checkers
```

### 2. Serve locally
```bash
# Using Python
python -m http.server 8000

# Using Node.js
npx serve .
```
Open `http://localhost:8000` in your browser.

---

## 📄 License

Distributed under the **MIT License**. See [`LICENSE`](LICENSE) for details.
