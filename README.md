# Astraeus-9: Procedural Asteroid Miner

Astraeus-9 is a real-time strategy (RTS) colony management simulation set on a procedurally generated spherical asteroid. Build solar arrays, deploy radar domes, and manage a team of Inverse Kinematics (IK) animated spider drones to harvest Helium-3, expand your power grid, and grow your extraterrestrial outpost.

![Astraeus-9 Gameplay Preview](src/assets/hero.png)

---

## Key Features

### 🌌 Procedural Spherical Terrain
* **Dynamic Geometry:** Generated using **Fractional Brownian Motion (fBm)** and a 3D Perlin noise helper to map elevations, ridges, and valleys.
* **Crater Carving:** Math-driven carving functions procedurally indent the asteroid surface with flat-bottomed impact craters.
* **Landing Zone Flattening:** The North Pole region is mathematically smoothed and flattened to host the core Lander colony module.
* **Surface Projection & Normals:** Custom raycasting tools project 3D coordinates onto the asteroid surface to compute the precise normal vectors, allowing drones and structures to orient themselves correctly relative to the sphere.

### 🕷️ Inverse Kinematics (IK) Spider Drones
* **Procedural Animation:** Drones utilize an analytical **2-bone Inverse Kinematics (IK) solver** to adjust their multi-jointed leg configurations dynamically over uneven terrain. Drones walk naturally over hills, slopes, and crater ridges.
* **State Machine:** Drones operate on a real-time behavioral state machine (`idle`, `moving`, `mining`, `returning`).
* **Visual Status Indicators:** Cylindrical joints and chassis feature glowing neon emissive shaders. Drones glow cyan when active and transition to green when carrying a payload of Helium-3.

### 🏭 Colony Construction Deck
* **Lander (Colony Hub):** The starting module, complete with rotating solar flaps, telemetry beacons, and flashing hazard lights. Drones return to the Lander to deposit harvested resources.
* **Solar Arrays (⚡ Cost: 50 He3):** Multi-panel structures angled to capture solar radiation, adding **+10 MW** of power to the colony grid.
* **Radar Domes (📡 Cost: 100 He3):** High-tech scanning facilities with rotating sensor arrays that sweep the asteroid to locate buried crystal clusters.
* **Drone Fabricators (🏭 Cost: 150 He3):** Advanced robotic manufacturing bays equipped with robotic arms that fabricate new spider drones (each costing **30 He3** to construct).

### 🎛️ Procedural Synthesized Audio
To bypass static audio assets, Astraeus-9 uses the browser's native **Web Audio API (`AudioContext`)** to synthesize sound effects dynamically on the fly:
* **UI Click:** A rapid sine wave decay.
* **Order Confirm:** A rising triangle-wave arpeggio (C5 ➔ E5 ➔ G5).
* **Warning Buzzer:** An aggressive dual sawtooth frequency drop modulated by a lowpass filter.
* **Chirp telemetry:** Rapid double-ping sine waves indicating pathfinding commands.
* **Drone Fabrication:** Multi-stage effect consisting of white-noise bandpass-filtered welding sparks, followed by a detuned dual-oscillator pitch sweep up.

### 🧪 Neon Cyberpunk Styling & Post-Processing
* **Bloom glow:** Integrated **UnrealBloomPass** via Three.js post-processing (`EffectComposer`) to make emissive neon components pop out against the darkness of space.
* **Star Field & Nebula:** A custom `Points` cloud spawning random colored space dust (cyan, magenta, white) orbiting the asteroid.
* **Glassmorphic HUD:** A semi-transparent neon UI that adapts to screen sizes and includes a collapsing mechanic (press `H` to toggle HUD).

---

## Technical Stack

* **Core Engine:** [Three.js](https://threejs.org/) (WebGL 3D Library)
* **Build System:** [Vite](https://vite.dev/) (Fast frontend build tool)
* **Language:** Vanilla JavaScript ES Module syntax
* **Styling:** CSS3 Custom Variables, Flexbox, Grid, and Glassmorphism effects
* **Sound:** Web Audio API & HTML5 Audio

---

## Getting Started

### Prerequisites
Make sure you have [Node.js](https://nodejs.org/) installed on your machine.

### Installation

1. Clone the repository and navigate to the project directory:
   ```bash
   cd asteroid-mining-rts
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Start the local Vite development server:
   ```bash
   npm run dev
   ```

4. Open the local address provided by Vite (usually `http://localhost:5173`) in your web browser.

### Building for Production

To build the project into static files located in the `dist` directory:
```bash
npm run build
```

To preview the built production bundle locally:
```bash
npm run preview
```

---

## Game Controls & Interface Guide

| Control | Action |
|---|---|
| **Left-Click + Drag** | Draw a Selection Box around Spider Drones |
| **Left-Click** | Select a single drone or building |
| **Right-Click** | Issue pathfinding, mining, or deposit commands |
| **Right-Drag** | Pan the camera's focus target |
| **Mouse Wheel** | Zoom camera in and out |
| **W A S D** or **Arrow Keys** | Orbit camera around the asteroid |
| **H Key** | Hide/Show HUD overlay |
| **Escape Key** | Cancel building construction |

### Construction Loop
1. Select a structure from the **Construction Deck** sidebar (Solar Array, Radar, Fabricator).
2. Hover over the asteroid surface. A **ghost placement preview** shows where the structure will be built.
   * **Green preview:** Space is empty, and you have enough Helium-3. Click to build.
   * **Red preview:** Area overlaps with another building, or you lack the Helium-3 resources.
3. Left-click to place the structure, or press **Escape** to cancel.

---

## Code Architecture

* [main.js](file:///home/stephen/projects/threejs/asteroid-mining-rts/src/main.js): Handles the WebGL renderer lifecycle, scene creation, input tracking (raycasting, box selections), UI rendering, and the core game loop.
* [Asteroid.js](file:///home/stephen/projects/threejs/asteroid-mining-rts/src/Asteroid.js): Generates the procedural asteroid mesh using 3D noise (fBm) and computes surface projections/normals.
* [SpiderDrone.js](file:///home/stephen/projects/threejs/asteroid-mining-rts/src/SpiderDrone.js): Manages the state machine, pathfinding, and Inverse Kinematics leg locomotion for the robotic units.
* [Structures.js](file:///home/stephen/projects/threejs/asteroid-mining-rts/src/Structures.js): Contains building blueprints (Lander, Solar, Radar, Fab) and handles placement validation.
* [Resources.js](file:///home/stephen/projects/threejs/asteroid-mining-rts/src/Resources.js): Manages crystal clusters spawning, depletion scaling, and resource nodes tracking.
* [SoundManager.js](file:///home/stephen/projects/threejs/asteroid-mining-rts/src/SoundManager.js): Generates audio on the fly using synthesizers created with the Web Audio API.
* [PostProcessing.js](file:///home/stephen/projects/threejs/asteroid-mining-rts/src/PostProcessing.js): Configures the Unreal Bloom pass and rendering pipeline.
