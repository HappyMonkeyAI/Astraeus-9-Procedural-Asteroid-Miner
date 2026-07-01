import * as THREE from 'three';
import { getSurfaceData, RADIUS } from './Asteroid.js';

export class CrystalNode {
  constructor(scene, position, amount = 100) {
    this.scene = scene;
    this.amount = amount;
    this.maxAmount = amount;
    this.depleted = false;

    // Project onto asteroid surface and find normal
    const sData = getSurfaceData(position);
    this.position = sData.point.clone();
    this.normal = sData.normal.clone();

    // Group for holding crystals and light
    this.meshGroup = new THREE.Group();
    this.meshGroup.position.copy(this.position);
    
    // Align group to surface normal
    const up = new THREE.Vector3(0, 1, 0);
    const quat = new THREE.Quaternion().setFromUnitVectors(up, this.normal);
    this.meshGroup.quaternion.copy(quat);

    this._buildMesh();
    this.scene.add(this.meshGroup);
  }

  _buildMesh() {
    // Cyberpunk emissive neon cyan/green crystal material
    this.material = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0ea5e9,
      emissiveIntensity: 3.5, // strong glow
      roughness: 0.1,
      metalness: 0.9
    });

    // Create a cluster of crystal shafts (hexagonal prisms/cones)
    const shaftGeo = new THREE.ConeGeometry(0.25, 1.2, 5);
    shaftGeo.translate(0, 0.6, 0); // shift origin to base

    const count = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < count; i++) {
      const shaft = new THREE.Mesh(shaftGeo, this.material);
      
      // Random tilt and scale
      const tilt = 0.1 + Math.random() * 0.45;
      const rot = Math.random() * Math.PI * 2;
      const heightScale = 0.6 + Math.random() * 0.8;
      const widthScale = 0.6 + Math.random() * 0.5;

      shaft.scale.set(widthScale, heightScale, widthScale);
      shaft.rotation.set(0, rot, 0);
      shaft.rotation.z = tilt; // tilt outward
      shaft.castShadow = true;

      this.meshGroup.add(shaft);
    }

    // Add a point light at the center of the crystal to cast glows on nearby objects
    this.light = new THREE.PointLight(0x0ea5e9, 2.5, 6);
    this.light.position.set(0, 0.4, 0);
    this.meshGroup.add(this.light);
  }

  mine(rate) {
    if (this.depleted) return 0;
    
    const mined = Math.min(this.amount, rate);
    this.amount -= mined;

    // Scale meshGroup based on remaining resource percentage
    const scale = 0.3 + 0.7 * (this.amount / this.maxAmount);
    this.meshGroup.scale.setScalar(scale);
    
    // Dim the light intensity as resources deplete
    this.light.intensity = 2.5 * (this.amount / this.maxAmount);

    if (this.amount <= 0) {
      this.depleted = true;
      this.destroy();
      
      window.dispatchEvent(new CustomEvent('game-log', {
        detail: { text: "Helium-3 Crystal node depleted.", type: 'system' }
      }));
    }

    return mined;
  }

  destroy() {
    this.scene.remove(this.meshGroup);
    this.light.dispose();
    this.material.dispose();
  }
}

export class ResourcesManager {
  constructor(scene) {
    this.scene = scene;
    this.nodes = [];
    this.spawnTimer = 0;
  }

  // Populate the asteroid with crystal nodes in craters
  spawnInitialNodes(count = 7) {
    let attempts = 0;
    while (this.nodes.length < count && attempts < 500) {
      attempts++;
      // Generate random point on unit sphere
      const dir = new THREE.Vector3(
        Math.random() * 2 - 1,
        Math.random() * 2 - 1,
        Math.random() * 2 - 1
      ).normalize();

      const sData = getSurfaceData(dir);
      
      // Crystals only spawn in craters (where height is low)
      // and not too close to the Lander (North pole: dir.y ~ 1)
      if (sData.height < -1.2 && dir.y < 0.75) {
        // Check proximity to existing nodes
        let farEnough = true;
        for (const n of this.nodes) {
          if (n.position.distanceTo(sData.point) < 8.0) {
            farEnough = false;
            break;
          }
        }

        if (farEnough) {
          const node = new CrystalNode(this.scene, sData.point, 100);
          this.nodes.push(node);
        }
      }
    }
  }

  update(dt) {
    // Periodically spawn new crystals if they run low
    if (this.nodes.length < 5) {
      this.spawnTimer += dt;
      if (this.spawnTimer > 10.0) { // spawn check every 10 seconds
        this.spawnTimer = 0;
        this.spawnInitialNodes(this.nodes.length + 1);
        
        window.dispatchEvent(new CustomEvent('game-log', {
          detail: { text: "New Helium-3 signature detected in craters.", type: 'system' }
        }));
      }
    }

    // Clean up depleted nodes
    this.nodes = this.nodes.filter(n => {
      if (n.depleted) return false;
      return true;
    });
  }
}
