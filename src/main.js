import './style.css';
import * as THREE from 'three';
import { Asteroid, getSurfaceData, RADIUS } from './Asteroid.js';
import { SpiderDrone } from './SpiderDrone.js';
import { CrystalNode, ResourcesManager } from './Resources.js';
import { Structure, GhostStructure } from './Structures.js';
import { setupPostProcessing } from './PostProcessing.js';
import soundManager from './SoundManager.js';

// --- Game Settings & Variables ---
let scene, camera, renderer, composer;
let asteroid;
let resourcesManager;
let ghostStructure;

const drones = [];
const structures = [];

// Game stats
let helium3 = 120;
let totalPower = 20; // Lander gives 20 MW base
let consumedPower = 0;
let maxDrones = 8;

// Colony statistics selectors
const he3ValEl = document.getElementById('he3-val');
const powerValEl = document.getElementById('power-val');
const powerMaxEl = document.getElementById('power-max');
const droneValEl = document.getElementById('drone-val');
const droneMaxEl = document.getElementById('drone-max');
const logPanelEl = document.getElementById('log-panel');
const detailsPanelEl = document.getElementById('details-panel');
const selectionDetailsEl = document.getElementById('selection-details');
const actionDeckEl = document.getElementById('action-deck');
const btnSpawnDroneEl = document.getElementById('btn-spawn-drone');

// Building buttons
const btnSolarEl = document.getElementById('btn-solar');
const btnRadarEl = document.getElementById('btn-radar');
const btnFabEl = document.getElementById('btn-fabricator');
const placementGuideEl = document.getElementById('placement-guide');
const placingStructureNameEl = document.getElementById('placing-structure-name');

// Audio toggle buttons
const btnToggleMusicEl = document.getElementById('btn-toggle-music');
const btnToggleSfxEl = document.getElementById('btn-toggle-sfx');

// Camera control parameters (custom orbital camera around center)
let cameraDistance = 75;
let cameraTheta = 0; // horizontal angle
let cameraPhi = Math.PI / 3; // vertical angle (0 to PI)
const minDistance = 45;
const maxDistance = 110;
const cameraTarget = new THREE.Vector3(0, 0, 0);
const targetCameraTarget = new THREE.Vector3(0, 0, 0);

// Input tracking
let isDraggingCamera = false;
let previousMousePosition = { x: 0, y: 0 };
let isLeftMouseDown = false;
let isRightMouseDown = false;
let rightClickMoved = false;
let rightClickStart = { x: 0, y: 0 };
const keysPressed = {};
const selectionStart = { x: 0, y: 0 };
const selectionEnd = { x: 0, y: 0 };
const selectionBoxDiv = document.createElement('div');
selectionBoxDiv.className = 'selection-box hidden';
document.body.appendChild(selectionBoxDiv);

// Roster Selector
const rosterListEl = document.getElementById('roster-list');

// Building placement state
let activeBuildType = null; // 'solar', 'radar', 'fabricator'
let isPlacingStructure = false;

// Selection tracking
let selectedDrones = [];
let selectedStructure = null;

// Unique ID counters
let droneIdCounter = 0;

// --- Initialize Engine ---
function init() {
  const container = document.getElementById('app');

  // 1) Renderer Setup
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  container.appendChild(renderer.domElement);

  // 2) Scene & Camera Setup
  scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x020408, 0.005);
  
  camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 1, 400);
  updateCameraPosition();

  // 3) Post Processing Bloom setup
  const pp = setupPostProcessing(renderer, scene, camera);
  composer = pp.composer;

  // 4) Environment Lighting
  const hemiLight = new THREE.HemisphereLight(0x6d28d9, 0x0f172a, 0.6);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfffaed, 2.5);
  sunLight.position.set(60, 80, 50);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 250;
  
  const dSide = 55;
  sunLight.shadow.camera.left = -dSide;
  sunLight.shadow.camera.right = dSide;
  sunLight.shadow.camera.top = dSide;
  sunLight.shadow.camera.bottom = -dSide;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.03;
  scene.add(sunLight);

  const cyanFill = new THREE.DirectionalLight(0x22d3ee, 0.85);
  cyanFill.position.set(-60, -20, -50);
  scene.add(cyanFill);

  const magentaFill = new THREE.DirectionalLight(0xff3bd4, 0.45);
  magentaFill.position.set(40, -40, 60);
  scene.add(magentaFill);

  // 5) Stars Particles (Nebula Atmosphere)
  const starsGeo = new THREE.BufferGeometry();
  const starsCount = 1000;
  const starsPositions = [];
  const starsColors = [];
  
  const colorCyan = new THREE.Color(0x22d3ee);
  const colorMagenta = new THREE.Color(0xff3bd4);
  const colorWhite = new THREE.Color(0xffffff);

  for (let i = 0; i < starsCount; i++) {
    const dir = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize();
    const r = 180 + Math.random() * 70;
    const pos = dir.multiplyScalar(r);
    starsPositions.push(pos.x, pos.y, pos.z);

    const rand = Math.random();
    let col;
    if (rand < 0.25) col = colorCyan;
    else if (rand < 0.5) col = colorMagenta;
    else col = colorWhite;
    
    starsColors.push(col.r, col.g, col.b);
  }

  starsGeo.setAttribute('position', new THREE.Float32BufferAttribute(starsPositions, 3));
  starsGeo.setAttribute('color', new THREE.Float32BufferAttribute(starsColors, 3));
  
  const starsMat = new THREE.PointsMaterial({
    size: 0.85,
    vertexColors: true,
    transparent: true,
    opacity: 0.8,
    sizeAttenuation: true
  });
  
  const starField = new THREE.Points(starsGeo, starsMat);
  scene.add(starField);

  // 6) Game Elements Generation
  asteroid = new Asteroid(scene);
  resourcesManager = new ResourcesManager(scene);
  resourcesManager.spawnInitialNodes(8);

  ghostStructure = new GhostStructure(scene);

  const lander = new Structure(scene, 'lander', new THREE.Vector3(0, RADIUS + 5, 0));
  structures.push(lander);

  for (let i = 0; i < 3; i++) {
    const angle = (i * Math.PI * 2) / 3;
    const offset = new THREE.Vector3(Math.sin(angle) * 4.5, 0, Math.cos(angle) * 4.5);
    const startPos = new THREE.Vector3(0, RADIUS, 0).add(offset);
    
    const drone = new SpiderDrone(scene, startPos, ++droneIdCounter);
    drones.push(drone);
  }

  // 7) Event Listeners Setup
  setupAudio();
  setupUIEvents();
  setupInputHandlers();

  // Initial stats render
  updateHUDStats();
  updateSelectionUI();

  // Run Loop
  animate();
}

// --- Audio Setup ---
function setupAudio() {
  applyAudioStateToButtons();

  btnToggleMusicEl.addEventListener('click', () => {
    const enabled = soundManager.toggleMusic();
    btnToggleMusicEl.classList.toggle('active', enabled);
    btnToggleMusicEl.innerHTML = enabled ? '🎵 MUSIC' : '🔇 MUSIC';
  });

  btnToggleSfxEl.addEventListener('click', () => {
    const enabled = soundManager.toggleSFX();
    btnToggleSfxEl.classList.toggle('active', enabled);
    btnToggleSfxEl.innerHTML = enabled ? '🔊 SFX' : '🔇 SFX';
  });

  // Unlock audio on first user interaction
  const unlockOnInteraction = () => {
    soundManager.handleFirstInteraction();
    document.removeEventListener('click', unlockOnInteraction);
    document.removeEventListener('keydown', unlockOnInteraction);
  };
  document.addEventListener('click', unlockOnInteraction);
  document.addEventListener('keydown', unlockOnInteraction);
}

function applyAudioStateToButtons() {
  btnToggleMusicEl.classList.toggle('active', soundManager.musicOn);
  btnToggleMusicEl.innerHTML = soundManager.musicOn ? '🎵 MUSIC' : '🔇 MUSIC';

  btnToggleSfxEl.classList.toggle('active', soundManager.sfxOn);
  btnToggleSfxEl.innerHTML = soundManager.sfxOn ? '🔊 SFX' : '🔇 SFX';
}

// --- Input & Selection Handlers ---
function setupInputHandlers() {
  const canvas = renderer.domElement;

  canvas.addEventListener('contextmenu', e => e.preventDefault());

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    cameraDistance += e.deltaY * 0.045;
    cameraDistance = THREE.MathUtils.clamp(cameraDistance, minDistance, maxDistance);
    updateCameraPosition();
  }, { passive: false });

  canvas.addEventListener('mousedown', (e) => {
    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    if (e.button === 0) {
      if (isPlacingStructure) {
        tryPlaceStructure(e);
        soundManager.playClick();
      } else {
        isLeftMouseDown = true;
        selectionStart.x = mouseX;
        selectionStart.y = mouseY;
        selectionEnd.x = mouseX;
        selectionEnd.y = mouseY;
      }
    } else if (e.button === 2) {
      if (isPlacingStructure) {
        cancelStructurePlacement();
      } else {
        isRightMouseDown = true;
        rightClickStart.x = mouseX;
        rightClickStart.y = mouseY;
        rightClickMoved = false;
      }
    }
  });

  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    if (isPlacingStructure) {
      updateGhostPlacement(e);
    } else if (isLeftMouseDown) {
      selectionEnd.x = mouseX;
      selectionEnd.y = mouseY;
      
      const width = Math.abs(selectionEnd.x - selectionStart.x);
      const height = Math.abs(selectionEnd.y - selectionStart.y);
      
      if (width > 6 || height > 6) {
        selectionBoxDiv.classList.remove('hidden');
        selectionBoxDiv.style.left = `${Math.min(selectionStart.x, selectionEnd.x)}px`;
        selectionBoxDiv.style.top = `${Math.min(selectionStart.y, selectionEnd.y)}px`;
        selectionBoxDiv.style.width = `${width}px`;
        selectionBoxDiv.style.height = `${height}px`;
      }
    } else if (isRightMouseDown) {
      const dx = mouseX - rightClickStart.x;
      const dy = mouseY - rightClickStart.y;
      
      if (Math.hypot(dx, dy) > 5) {
        rightClickMoved = true;
      }

      if (rightClickMoved) {
        const deltaX = e.clientX - previousMousePosition.x;
        const deltaY = e.clientY - previousMousePosition.y;

        const localX = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
        const localY = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);

        const panSpeed = cameraDistance * 0.0016;
        cameraTarget.addScaledVector(localX, -deltaX * panSpeed);
        cameraTarget.addScaledVector(localY, deltaY * panSpeed);

        cameraTarget.clampLength(0, RADIUS * 0.85);
        targetCameraTarget.copy(cameraTarget);
        updateCameraPosition();
      }
    } else {
      if (e.buttons === 1) {
        const deltaX = e.clientX - previousMousePosition.x;
        const deltaY = e.clientY - previousMousePosition.y;

        cameraTheta += deltaX * 0.007;
        cameraPhi += deltaY * 0.007;
        cameraPhi = THREE.MathUtils.clamp(cameraPhi, 0.15, Math.PI - 0.15);

        updateCameraPosition();
      }
    }

    previousMousePosition.x = e.clientX;
    previousMousePosition.y = e.clientY;
  });

  window.addEventListener('mouseup', (e) => {
    if (e.button === 0 && isLeftMouseDown) {
      isLeftMouseDown = false;
      
      const boxWidth = Math.abs(selectionEnd.x - selectionStart.x);
      const boxHeight = Math.abs(selectionEnd.y - selectionStart.y);

      selectionBoxDiv.classList.add('hidden');

      if (boxWidth > 6 || boxHeight > 6) {
        performBoxSelection();
        soundManager.playClick();
      } else {
        performClickSelection(e);
        soundManager.playClick();
      }
    } else if (e.button === 2 && isRightMouseDown) {
      isRightMouseDown = false;
      if (!rightClickMoved) {
        commandSelectedUnits(e);
        soundManager.playMoveCommand();
      }
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      cancelStructurePlacement();
    }
    if (e.code === 'KeyH') {
      const hud = document.getElementById('hud');
      const btnToggle = document.getElementById('btn-toggle-hud');
      if (hud && btnToggle) {
        hud.classList.toggle('collapsed');
        const isCollapsed = hud.classList.contains('collapsed');
        btnToggle.innerHTML = isCollapsed ? '👁️' : '🎛️ COLLAPSE HUD';
        addGameLog(isCollapsed ? "INTERFACE MINIMIZED." : "INTERFACE RESTORED.", 'system');
        soundManager.playClick();
      }
    }
    keysPressed[e.code] = true;
  });

  window.addEventListener('keyup', (e) => {
    keysPressed[e.code] = false;
  });
}

function updateCameraPosition() {
  camera.position.x = cameraTarget.x + cameraDistance * Math.sin(cameraPhi) * Math.sin(cameraTheta);
  camera.position.y = cameraTarget.y + cameraDistance * Math.cos(cameraPhi);
  camera.position.z = cameraTarget.z + cameraDistance * Math.sin(cameraPhi) * Math.cos(cameraTheta);
  camera.lookAt(cameraTarget);
}

// Raycast against the asteroid surface
function getMouseAsteroidIntersection(e) {
  const rect = renderer.domElement.getBoundingClientRect();
  const mouse = new THREE.Vector2(
    ((e.clientX - rect.left) / rect.width) * 2 - 1,
    -((e.clientY - rect.top) / rect.height) * 2 + 1
  );

  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(mouse, camera);
  
  const intersects = raycaster.intersectObject(asteroid.mesh);
  if (intersects.length > 0) {
    return intersects[0];
  }
  return null;
}

// Click selection
function performClickSelection(e) {
  const rect = renderer.domElement.getBoundingClientRect();
  const mouse = new THREE.Vector2(
    ((e.clientX - rect.left) / rect.width) * 2 - 1,
    -((e.clientY - rect.top) / rect.height) * 2 + 1
  );

  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(mouse, camera);

  selectedDrones.forEach(d => d.select(false));
  selectedDrones = [];
  if (selectedStructure) selectedStructure.select(false);
  selectedStructure = null;

  const droneMeshes = drones.map(d => d.root.children[0]);
  const intersectsDrones = raycaster.intersectObjects(droneMeshes);

  if (intersectsDrones.length > 0) {
    const hitMesh = intersectsDrones[0].object;
    const drone = drones.find(d => d.root.children[0] === hitMesh);
    if (drone) {
      selectedDrones.push(drone);
      drone.select(true);
      updateSelectionUI();
      soundManager.playConfirm();
      return;
    }
  }

  const structureMeshes = [];
  structures.forEach(s => {
    s.group.traverse(c => {
      if (c instanceof THREE.Mesh) {
        structureMeshes.push(c);
      }
    });
  });

  const intersectsStructures = raycaster.intersectObjects(structureMeshes);
  if (intersectsStructures.length > 0) {
    let parentGroup = intersectsStructures[0].object.parent;
    while (parentGroup && !structures.some(s => s.group === parentGroup)) {
      parentGroup = parentGroup.parent;
    }

    const structure = structures.find(s => s.group === parentGroup);
    if (structure) {
      selectedStructure = structure;
      structure.select(true);
      updateSelectionUI();
      soundManager.playConfirm();
      return;
    }
  }

  updateSelectionUI();
}

// Bounding box screen space selection
function performBoxSelection() {
  selectedDrones.forEach(d => d.select(false));
  selectedDrones = [];
  if (selectedStructure) selectedStructure.select(false);
  selectedStructure = null;

  const minX = Math.min(selectionStart.x, selectionEnd.x);
  const maxX = Math.max(selectionStart.x, selectionEnd.x);
  const minY = Math.min(selectionStart.y, selectionEnd.y);
  const maxY = Math.max(selectionStart.y, selectionEnd.y);

  const rect = renderer.domElement.getBoundingClientRect();
  const screenVec = new THREE.Vector3();

  drones.forEach(d => {
    screenVec.copy(d.pos).project(camera);
    
    const px = ((screenVec.x + 1) * rect.width) / 2;
    const py = ((-screenVec.y + 1) * rect.height) / 2;

    if (px >= minX && px <= maxX && py >= minY && py <= maxY) {
      selectedDrones.push(d);
      d.select(true);
    }
  });

  updateSelectionUI();
  if (selectedDrones.length > 0) {
    soundManager.playConfirm();
  }
}

// Command selected drones
function commandSelectedUnits(e) {
  if (selectedDrones.length === 0) return;

  const hit = getMouseAsteroidIntersection(e);
  if (!hit) return;

  const clickPoint = hit.point;
  
  const raycaster = new THREE.Raycaster();
  const rect = renderer.domElement.getBoundingClientRect();
  const mouse = new THREE.Vector2(
    ((e.clientX - rect.left) / rect.width) * 2 - 1,
    -((e.clientY - rect.top) / rect.height) * 2 + 1
  );
  raycaster.setFromCamera(mouse, camera);

  const crystalMeshes = [];
  resourcesManager.nodes.forEach(n => {
    n.meshGroup.traverse(c => {
      if (c instanceof THREE.Mesh) crystalMeshes.push(c);
    });
  });

  const intersectsCrystals = raycaster.intersectObjects(crystalMeshes);
  
  if (intersectsCrystals.length > 0) {
    let pGroup = intersectsCrystals[0].object.parent;
    while (pGroup && !resourcesManager.nodes.some(n => n.meshGroup === pGroup)) {
      pGroup = pGroup.parent;
    }
    const crystalNode = resourcesManager.nodes.find(n => n.meshGroup === pGroup);

    if (crystalNode) {
      selectedDrones.forEach(d => d.setCommand('mine', crystalNode));
      addGameLog("Mining command issued to drones.", 'mining');
      return;
    }
  }

  const lander = structures.find(s => s.type === 'lander');
  const distToLander = clickPoint.distanceTo(lander.position);

  if (distToLander < 5.2) {
    selectedDrones.forEach(d => {
      if (d.carryingHe3 > 0) {
        d.setCommand('deliver', lander.position);
      } else {
        d.setCommand('move', clickPoint);
      }
    });
    addGameLog("Drones ordered to Lander command pod.", 'system');
  } else {
    selectedDrones.forEach(d => d.setCommand('move', clickPoint));
    addGameLog(`Drones pathfinding around asteroid curvature.`, 'system');
  }
}

// --- Building Placement System ---
function enterBuildMode(type) {
  selectedDrones.forEach(d => d.select(false));
  selectedDrones = [];
  if (selectedStructure) selectedStructure.select(false);
  selectedStructure = null;
  updateSelectionUI();

  activeBuildType = type;
  isPlacingStructure = true;
  
  ghostStructure.setType(type);
  
  placingStructureNameEl.textContent = type === 'solar' ? 'Solar Array' : type === 'radar' ? 'Radar Dome' : 'Drone Fabricator';
  placementGuideEl.classList.remove('hidden');

  btnSolarEl.classList.toggle('active', type === 'solar');
  btnRadarEl.classList.toggle('active', type === 'radar');
  btnFabEl.classList.toggle('active', type === 'fabricator');
}

function cancelStructurePlacement() {
  if (!isPlacingStructure) return;
  
  isPlacingStructure = false;
  activeBuildType = null;
  ghostStructure.hide();
  placementGuideEl.classList.add('hidden');

  btnSolarEl.classList.remove('active');
  btnRadarEl.classList.remove('active');
  btnFabEl.classList.remove('active');
}

function updateGhostPlacement(e) {
  const hit = getMouseAsteroidIntersection(e);
  if (hit) {
    const sData = getSurfaceData(hit.point);
    const cost = activeBuildType === 'solar' ? 50 : activeBuildType === 'radar' ? 100 : 150;
    const hasEnoughHe3 = helium3 >= cost;

    let overlaps = false;
    for (const s of structures) {
      if (s.position.distanceTo(sData.point) < 4.8) {
        overlaps = true;
        break;
      }
    }

    const isValid = hasEnoughHe3 && !overlaps;
    ghostStructure.show(sData.point, sData.normal, isValid);
  } else {
    ghostStructure.hide();
  }
}

function tryPlaceStructure(e) {
  const hit = getMouseAsteroidIntersection(e);
  if (!hit) return;

  const sData = getSurfaceData(hit.point);
  const cost = activeBuildType === 'solar' ? 50 : activeBuildType === 'radar' ? 100 : 150;

  if (helium3 < cost) {
    addGameLog("INSUFFICIENT HELIUM-3 RESERVES.", 'warn');
    cancelStructurePlacement();
    soundManager.playWarning();
    return;
  }

  for (const s of structures) {
    if (s.position.distanceTo(sData.point) < 4.8) {
      addGameLog("CONSTRUCTION CRITICAL: Overlapping zone.", 'warn');
      soundManager.playWarning();
      return;
    }
  }

  helium3 -= cost;
  
  const structure = new Structure(scene, activeBuildType, sData.point);
  structures.push(structure);

  const name = activeBuildType === 'solar' ? 'Solar Array' : activeBuildType === 'radar' ? 'Radar Dome' : 'Drone Fabricator';
  addGameLog(`${name.toUpperCase()} construct complete.`, 'build');

  // Apply power metrics
  if (activeBuildType === 'solar') {
    totalPower += 10;
  } else if (activeBuildType === 'radar') {
    consumedPower += 5;
  } else if (activeBuildType === 'fabricator') {
    consumedPower += 8;
    maxDrones += 5;
  }

  cancelStructurePlacement();
  updateHUDStats();
  soundManager.playConfirm();
}

// --- Gameplay Mechanics Hooked from Drones ---
window.addEventListener('he3-delivered', (e) => {
  const amt = e.detail.amount;
  helium3 += amt;
  addGameLog(`Delivered +${amt} He3 to Lander container.`, 'mining');
  updateHUDStats();
});

window.addEventListener('game-log', (e) => {
  addGameLog(e.detail.text, e.detail.type);
});

// --- UI / HUD Update Methods ---
function setupUIEvents() {
  btnSolarEl.addEventListener('click', () => {
    if (helium3 >= 50) enterBuildMode('solar');
    else {
      addGameLog("NEED 50 HELIUM-3 FOR SOLAR ARRAY.", 'warn');
      soundManager.playWarning();
    }
  });

  btnRadarEl.addEventListener('click', () => {
    if (helium3 >= 100) enterBuildMode('radar');
    else {
      addGameLog("NEED 100 HELIUM-3 FOR RADAR DOME.", 'warn');
      soundManager.playWarning();
    }
  });

  btnFabEl.addEventListener('click', () => {
    if (helium3 >= 150) enterBuildMode('fabricator');
    else {
      addGameLog("NEED 150 HELIUM-3 FOR DRONE FABRICATOR.", 'warn');
      soundManager.playWarning();
    }
  });

  btnSpawnDroneEl.addEventListener('click', () => {
    if (helium3 >= 30) {
      if (drones.length >= maxDrones) {
        addGameLog("COLONY MAXIMUM DRONE CAPACITY REACHED.", 'warn');
        soundManager.playWarning();
        return;
      }

      helium3 -= 30;
      
      if (selectedStructure && selectedStructure.type === 'fabricator') {
        const angle = Math.random() * Math.PI * 2;
        const offset = new THREE.Vector3(Math.sin(angle) * 3.5, 0, Math.cos(angle) * 3.5);
        const spawnPos = selectedStructure.position.clone().add(offset);
        
        const drone = new SpiderDrone(scene, spawnPos, ++droneIdCounter);
        drones.push(drone);
        
        addGameLog("New spider-drone fabricated and deployed.", 'build');
        updateHUDStats();
        updateSelectionUI();
        soundManager.playDroneBuild();
      }
    } else {
      addGameLog("NEED 30 HELIUM-3 FOR FABRICATION.", 'warn');
      soundManager.playWarning();
    }
  });

  // Toggle HUD handler
  const btnToggleHudEl = document.getElementById('btn-toggle-hud');
  const hudEl = document.getElementById('hud');
  
  if (btnToggleHudEl && hudEl) {
    btnToggleHudEl.addEventListener('click', () => {
      hudEl.classList.toggle('collapsed');
      const isCollapsed = hudEl.classList.contains('collapsed');
      btnToggleHudEl.innerHTML = isCollapsed ? '👁️' : '🎛️ COLLAPSE HUD';
      addGameLog(isCollapsed ? "INTERFACE MINIMIZED." : "INTERFACE RESTORED.", 'system');
      soundManager.playClick();
    });
  }

  // Individual roll-up sidebars handlers
  const hdrBuild = document.getElementById('hdr-build');
  const buildPanel = document.getElementById('build-panel');
  if (hdrBuild && buildPanel) {
    hdrBuild.addEventListener('click', () => {
      buildPanel.classList.toggle('rolled-up');
      soundManager.playClick();
    });
  }

  const hdrRoster = document.getElementById('hdr-roster');
  const rosterPanel = document.getElementById('roster-panel');
  if (hdrRoster && rosterPanel) {
    hdrRoster.addEventListener('click', () => {
      rosterPanel.classList.toggle('rolled-up');
      soundManager.playClick();
    });
  }

  // Controls Panel roll-up
  const hdrControls = document.getElementById('hdr-controls');
  const controlsPanel = document.getElementById('controls-panel');
  if (hdrControls && controlsPanel) {
    hdrControls.addEventListener('click', () => {
      controlsPanel.classList.toggle('rolled-up');
      soundManager.playClick();
    });
  }

  // Details Panel roll-up
  const hdrDetails = document.getElementById('hdr-details');
  const detailsPanel = document.getElementById('details-panel');
  if (hdrDetails && detailsPanel) {
    hdrDetails.addEventListener('click', () => {
      detailsPanel.classList.toggle('rolled-up');
      soundManager.playClick();
    });
  }
}

function updateHUDStats() {
  he3ValEl.textContent = helium3;
  powerValEl.textContent = consumedPower;
  powerMaxEl.textContent = totalPower;
  droneValEl.textContent = drones.length;
  droneMaxEl.textContent = maxDrones;

  btnSolarEl.disabled = helium3 < 50;
  btnRadarEl.disabled = helium3 < 100;
  btnFabEl.disabled = helium3 < 150;
}

function updateSelectionUI() {
  if (selectedDrones.length > 0) {
    actionDeckEl.classList.add('hidden');
    selectionDetailsEl.innerHTML = `
      <div class="panel-header">DRONES SELECTED (${selectedDrones.length})</div>
      <p class="panel-desc">Selected drones conforming to sphere gravity. Status: ${selectedDrones[0].state.toUpperCase()}. Carrying ${selectedDrones.reduce((sum, d) => sum + d.carryingHe3, 0)} He3 total.</p>
    `;
  } else if (selectedStructure) {
    const s = selectedStructure;
    let desc = "";
    
    if (s.type === 'lander') {
      desc = "Lander base drop-pod. Deliver raw Helium-3 crystals here to increase stockpile.";
      actionDeckEl.classList.add('hidden');
    } else if (s.type === 'solar') {
      desc = "Provides +10 MW power. Power keeps the colony grid active.";
      actionDeckEl.classList.add('hidden');
    } else if (s.type === 'radar') {
      desc = "Scans deep craters, periodically locating resource deposits.";
      actionDeckEl.classList.add('hidden');
    } else if (s.type === 'fabricator') {
      desc = "Drone manufacturing unit. Allows fabrication of new spider drones for colony expansion.";
      actionDeckEl.classList.remove('hidden');
      btnSpawnDroneEl.disabled = helium3 < 30 || drones.length >= maxDrones;
    }

    selectionDetailsEl.innerHTML = `
      <div class="panel-header">${s.type.toUpperCase()} STRUCTURE</div>
      <p class="panel-desc">${desc}</p>
    `;
  } else {
    actionDeckEl.classList.add('hidden');
    selectionDetailsEl.innerHTML = `
      <div class="panel-header">NO SELECTION</div>
      <p class="panel-desc">Left-click and drag a box or single click to select spider drones. Right-click on the asteroid to command them to pathfind, mine, or deposit resources.</p>
    `;
  }
  renderRoster();
}

function addGameLog(text, type = 'system') {
  const entry = document.createElement('div');
  entry.className = `log-entry ${type}`;
  entry.textContent = `[${new Date().toLocaleTimeString()}] ${text}`;
  logPanelEl.appendChild(entry);
  logPanelEl.scrollTop = logPanelEl.scrollHeight;

  while (logPanelEl.children.length > 25) {
    logPanelEl.removeChild(logPanelEl.firstChild);
  }
}

// --- Core Animation loop ---
const clock = new THREE.Clock();
let rosterUpdateTimer = 0;

function animate() {
  requestAnimationFrame(animate);

  const dt = Math.min(clock.getDelta(), 0.033);

  let cameraRotated = false;
  const rotSpeed = dt * 1.6;
  if (keysPressed['KeyW'] || keysPressed['ArrowUp']) {
    cameraPhi -= rotSpeed;
    cameraRotated = true;
  }
  if (keysPressed['KeyS'] || keysPressed['ArrowDown']) {
    cameraPhi += rotSpeed;
    cameraRotated = true;
  }
  if (keysPressed['KeyA'] || keysPressed['ArrowLeft']) {
    cameraTheta -= rotSpeed;
    cameraRotated = true;
  }
  if (keysPressed['KeyD'] || keysPressed['ArrowRight']) {
    cameraTheta += rotSpeed;
    cameraRotated = true;
  }

  if (cameraRotated) {
    cameraPhi = THREE.MathUtils.clamp(cameraPhi, 0.15, Math.PI - 0.15);
    updateCameraPosition();
  }

  if (cameraTarget.distanceTo(targetCameraTarget) > 0.01) {
    cameraTarget.lerp(targetCameraTarget, 0.08);
    updateCameraPosition();
  }

  rosterUpdateTimer += dt;
  if (rosterUpdateTimer >= 0.4) {
    rosterUpdateTimer = 0;
    renderRoster();
  }

  resourcesManager.update(dt);
  
  const lander = structures.find(s => s.type === 'lander');
  drones.forEach(d => {
    d.update(dt, lander.position, drones);
  });

  structures.forEach(s => {
    s.update(dt);
  });

  composer.render();
}

// Render Drone Roster panel list
function renderRoster() {
  if (!rosterListEl) return;
  
  const scrollTop = rosterListEl.scrollTop;
  rosterListEl.innerHTML = '';
  
  drones.forEach(d => {
    const item = document.createElement('div');
    const isActive = selectedDrones.includes(d);
    item.className = `roster-item ${isActive ? 'active' : ''}`;
    
    let stateClass = 'status-idle';
    if (d.state === 'moving') stateClass = 'status-moving';
    else if (d.state === 'mining') stateClass = 'status-mining';
    else if (d.state === 'returning') stateClass = 'status-returning';
    
    const carryText = d.carryingHe3 > 0 ? ` (${d.carryingHe3} He3)` : '';
    
    item.innerHTML = `
      <span class="drone-name">Drone #${d.id}</span>
      <span class="${stateClass}">${d.state}${carryText}</span>
    `;
    
    item.addEventListener('click', (e) => {
      e.stopPropagation();
      
      selectedDrones.forEach(x => x.select(false));
      if (selectedStructure) selectedStructure.select(false);
      selectedStructure = null;
      
      selectedDrones = [d];
      d.select(true);
      
      targetCameraTarget.copy(d.pos);
      
      updateSelectionUI();
      soundManager.playClick();
    });
    
    rosterListEl.appendChild(item);
  });
  
  rosterListEl.scrollTop = scrollTop;
}

// Handle window resizing
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Initialize on window load
window.onload = init;
