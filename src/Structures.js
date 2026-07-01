import * as THREE from 'three';
import { getSurfaceData } from './Asteroid.js';

// Geometry caches
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(1, 1, 1, 12);
const SPHERE = new THREE.SphereGeometry(1, 12, 10);

export class Structure {
  constructor(scene, type, position) {
    this.scene = scene;
    this.type = type; // 'lander', 'solar', 'radar', 'fabricator'
    
    // Project onto surface
    const sData = getSurfaceData(position);
    this.position = sData.point.clone();
    this.normal = sData.normal.clone();

    this.group = new THREE.Group();
    this.group.position.copy(this.position);

    // Orient with surface normal
    const up = new THREE.Vector3(0, 1, 0);
    const quat = new THREE.Quaternion().setFromUnitVectors(up, this.normal);
    this.group.quaternion.copy(quat);

    this.selected = false;
    this.selectionRing = null;

    this._buildMesh();
    this.scene.add(this.group);
  }

  _buildMesh() {
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.4, metalness: 0.8 });
    const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.6, metalness: 0.6 });
    
    // Emissive glowing materials for styling
    this.cyanGlow = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x22d3ee, emissiveIntensity: 2.0 });
    this.magentaGlow = new THREE.MeshStandardMaterial({ color: 0xff3bd4, emissive: 0xff3bd4, emissiveIntensity: 2.0 });
    this.yellowGlow = new THREE.MeshStandardMaterial({ color: 0xeab308, emissive: 0xeab308, emissiveIntensity: 2.0 });

    if (this.type === 'lander') {
      // Lander: A pyramid pod base with four legs and a glowing beacon
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 2.0, 1.8, 4), metalMat);
      base.position.y = 0.9;
      base.castShadow = base.receiveShadow = true;
      this.group.add(base);

      // Top antenna beacon
      const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.2, 4), metalMat);
      antenna.position.set(0, 2.2, 0);
      this.group.add(antenna);

      const beacon = new THREE.Mesh(SPHERE, this.magentaGlow);
      beacon.scale.setScalar(0.22);
      beacon.position.set(0, 2.8, 0);
      this.group.add(beacon);

      // Spot beacon light
      const beaconLight = new THREE.PointLight(0xff3bd4, 2.0, 10);
      beaconLight.position.set(0, 2.8, 0);
      this.group.add(beaconLight);

      // Visual solar flaps on the side
      const panel = new THREE.Mesh(BOX, this.cyanGlow);
      panel.scale.set(1.5, 0.08, 0.65);
      panel.position.set(1.2, 0.8, 0);
      panel.rotation.z = 0.4;
      this.group.add(panel);

      const panel2 = panel.clone();
      panel2.position.x = -1.2;
      panel2.rotation.z = -0.4;
      this.group.add(panel2);

    } else if (this.type === 'solar') {
      // Solar Array: Multi-panel panel bank generating power
      const stand = new THREE.Mesh(CYLINDER, darkMetalMat);
      stand.scale.set(0.15, 1.0, 0.15);
      stand.position.y = 0.5;
      stand.castShadow = true;
      this.group.add(stand);

      // Panel support grid
      const support = new THREE.Mesh(BOX, metalMat);
      support.scale.set(2.4, 0.1, 0.2);
      support.position.set(0, 1.0, 0);
      this.group.add(support);

      // Actual solar panels (highly reflective dark blue with glowing magenta rims)
      const panelMat = new THREE.MeshStandardMaterial({ color: 0x0a0f1d, roughness: 0.1, metalness: 0.9, emissive: 0xff3bd4, emissiveIntensity: 0.5 });
      for (let i = -1; i <= 1; i++) {
        const panel = new THREE.Mesh(BOX, panelMat);
        panel.scale.set(0.65, 0.05, 1.25);
        panel.position.set(i * 0.8, 1.05, 0);
        panel.rotation.x = 0.35; // angled up
        panel.castShadow = true;
        this.group.add(panel);
        
        // Emissive wire strips
        const wire = new THREE.Mesh(BOX, this.magentaGlow);
        wire.scale.set(0.04, 0.06, 1.25);
        wire.position.set(i * 0.8, 1.06, 0);
        wire.rotation.x = 0.35;
        this.group.add(wire);
      }

    } else if (this.type === 'radar') {
      // Radar Dome: Dome core with a rotating radar mesh
      const base = new THREE.Mesh(SPHERE, darkMetalMat);
      base.scale.set(1.1, 0.85, 1.1);
      base.position.y = 0.45;
      base.castShadow = base.receiveShadow = true;
      this.group.add(base);

      // Ring lines on dome
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.04, 8, 24), this.cyanGlow);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.45;
      this.group.add(ring);

      // Radar dish group for rotation
      this.dishGroup = new THREE.Group();
      this.dishGroup.position.set(0, 1.0, 0);
      this.group.add(this.dishGroup);

      const pivot = new THREE.Mesh(CYLINDER, metalMat);
      pivot.scale.set(0.12, 0.3, 0.12);
      this.dishGroup.add(pivot);

      // Cone shape as a radar dish
      const dish = new THREE.Mesh(new THREE.ConeGeometry(0.8, 0.3, 10), metalMat);
      dish.rotation.x = -Math.PI / 3; // angled upwards/forward
      dish.position.set(0, 0.25, 0);
      dish.castShadow = true;
      this.dishGroup.add(dish);

      // Laser emitter inside dish
      const emitter = new THREE.Mesh(SPHERE, this.cyanGlow);
      emitter.scale.setScalar(0.15);
      emitter.position.set(0, 0.38, 0.1);
      this.dishGroup.add(emitter);

    } else if (this.type === 'fabricator') {
      // Fabricator: Factory base with smoking vents and a glowing assembly pit
      const base = new THREE.Mesh(BOX, darkMetalMat);
      base.scale.set(1.8, 1.0, 1.8);
      base.position.y = 0.5;
      base.castShadow = base.receiveShadow = true;
      this.group.add(base);

      // Assembly bay (yellow glow)
      const bay = new THREE.Mesh(BOX, this.yellowGlow);
      bay.scale.set(1.2, 0.1, 1.2);
      bay.position.set(0, 1.01, 0);
      this.group.add(bay);

      // Two smokestacks
      const stack1 = new THREE.Mesh(CYLINDER, metalMat);
      stack1.scale.set(0.2, 1.2, 0.2);
      stack1.position.set(-0.6, 1.1, -0.6);
      stack1.castShadow = true;
      this.group.add(stack1);

      const stack2 = stack1.clone();
      stack2.position.set(0.6, 1.1, -0.6);
      this.group.add(stack2);
      
      // Fab glowing strips
      const strip = new THREE.Mesh(BOX, this.yellowGlow);
      strip.scale.set(0.1, 0.8, 1.82);
      strip.position.set(0.91, 0.5, 0);
      this.group.add(strip);

      const strip2 = strip.clone();
      strip2.position.x = -0.91;
      this.group.add(strip2);
    }

    // Selection Ring (initially transparent)
    const ringGeo = new THREE.RingGeometry(1.6, 1.7, 16);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xff3bd4, side: THREE.DoubleSide, transparent: true, opacity: 0 });
    this.selectionRing = new THREE.Mesh(ringGeo, ringMat);
    this.selectionRing.position.set(0, 0.05, 0);
    this.group.add(this.selectionRing);
  }

  select(val) {
    this.selected = val;
    this.selectionRing.material.opacity = val ? 0.95 : 0;
  }

  update(dt) {
    // Spin radar dish if radar dome
    if (this.type === 'radar' && this.dishGroup) {
      this.dishGroup.rotation.y += dt * 1.5;
    }
  }

  destroy() {
    this.scene.remove(this.group);
  }
}

/**
 * Creates a visual hologram/ghost structure at mouse cursor during build placement
 */
export class GhostStructure {
  constructor(scene) {
    this.scene = scene;
    this.type = null;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    // Ghost materials
    this.validMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.4, wireframe: true });
    this.invalidMat = new THREE.MeshBasicMaterial({ color: 0xff3bd4, transparent: true, opacity: 0.4, wireframe: true });

    this.visible = false;
  }

  setType(type) {
    this.type = type;
    
    // Clear old children
    while (this.group.children.length > 0) {
      const c = this.group.children[0];
      this.group.remove(c);
    }

    // Build matching dummy shape
    if (type === 'solar') {
      const stand = new THREE.Mesh(CYLINDER, this.validMat);
      stand.scale.set(0.15, 1.0, 0.15);
      stand.position.y = 0.5;
      this.group.add(stand);

      const support = new THREE.Mesh(BOX, this.validMat);
      support.scale.set(2.4, 0.1, 0.2);
      support.position.set(0, 1.0, 0);
      this.group.add(support);

      for (let i = -1; i <= 1; i++) {
        const panel = new THREE.Mesh(BOX, this.validMat);
        panel.scale.set(0.65, 0.05, 1.25);
        panel.position.set(i * 0.8, 1.05, 0);
        panel.rotation.x = 0.35;
        this.group.add(panel);
      }
    } else if (type === 'radar') {
      const base = new THREE.Mesh(SPHERE, this.validMat);
      base.scale.set(1.1, 0.85, 1.1);
      base.position.y = 0.45;
      this.group.add(base);
      
      const dish = new THREE.Mesh(new THREE.ConeGeometry(0.8, 0.3, 10), this.validMat);
      dish.rotation.x = -Math.PI / 3;
      dish.position.set(0, 1.25, 0);
      this.group.add(dish);
    } else if (type === 'fabricator') {
      const base = new THREE.Mesh(BOX, this.validMat);
      base.scale.set(1.8, 1.0, 1.8);
      base.position.y = 0.5;
      this.group.add(base);
      
      const stack = new THREE.Mesh(CYLINDER, this.validMat);
      stack.scale.set(0.2, 1.2, 0.2);
      stack.position.set(-0.6, 1.1, -0.6);
      this.group.add(stack);
      const stack2 = stack.clone();
      stack2.position.x = 0.6;
      this.group.add(stack2);
    }
  }

  show(position, normal, isValid) {
    this.visible = true;
    this.group.visible = true;
    this.group.position.copy(position);

    const up = new THREE.Vector3(0, 1, 0);
    const quat = new THREE.Quaternion().setFromUnitVectors(up, normal);
    this.group.quaternion.copy(quat);

    // Update colors based on validity
    const mat = isValid ? this.validMat : this.invalidMat;
    this.group.traverse(c => {
      if (c instanceof THREE.Mesh) {
        c.material = mat;
      }
    });
  }

  hide() {
    this.visible = false;
    this.group.visible = false;
  }

  destroy() {
    this.scene.remove(this.group);
  }
}
