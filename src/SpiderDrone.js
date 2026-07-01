import * as THREE from 'three';
import { getSurfaceData, RADIUS } from './Asteroid.js';

// --- IK Helper functions ---
function twoBoneKnee(root, target, l1, l2, poleDir, out) {
  const t = new THREE.Vector3().subVectors(target, root);
  const dist = THREE.MathUtils.clamp(t.length(), 1e-3, l1 + l2 - 1e-3);
  const d = t.clone().normalize();
  const bend = poleDir.clone().addScaledVector(d, -poleDir.dot(d));
  if (bend.lengthSq() < 1e-6) {
    bend.set(0, 1, 0).addScaledVector(d, -d.y);
  }
  bend.normalize();
  const a = Math.acos(THREE.MathUtils.clamp((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist), -1, 1));
  out.copy(root).addScaledVector(d, Math.cos(a) * l1).addScaledVector(bend, Math.sin(a) * l1);
  return out;
}

function orientCyl(mesh, a, b, radius) {
  const ov = new THREE.Vector3().subVectors(b, a);
  const len = ov.length() || 1e-3;
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.scale.set(radius, len, radius);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), ov.normalize());
}

// Geometry Cache
const CYL_GEO = new THREE.CylinderGeometry(1, 1, 1, 6);
const JNT_GEO = new THREE.SphereGeometry(1, 8, 6);

export class SpiderDrone {
  constructor(scene, startPos, id) {
    this.scene = scene;
    this.id = id;
    
    // Locomotion parameters
    this.baseSpeed = 6.0;
    this.turnRate = 3.5;
    this.femur = 1.3;
    this.tibia = 1.3;
    this.tarsus = 0.3;
    this.legReach = 2.6;
    this.legRad = 0.08;
    this.rideClear = 1.6;
    this.stepH = 0.45;
    this.stepThresh = 0.7;
    this.maxStride = 1.4;
    this.minFoot = 0.5;

    // Movement state
    this.pos = startPos.clone();
    const sData = getSurfaceData(this.pos);
    this.pos.copy(sData.point);
    this.up = sData.normal.clone();
    this.fwd = new THREE.Vector3(0, 0, 1).cross(this.up).normalize();
    if (this.fwd.lengthSq() < 1e-4) this.fwd.set(1, 0, 0).cross(this.up).normalize();
    this.right = new THREE.Vector3().crossVectors(this.up, this.fwd).normalize();
    this.quat = new THREE.Quaternion();
    
    this.curSpeed = 0;
    this.activity = 0;
    this.gaitPhase = 0;
    this.moveDir = this.fwd.clone();
    
    // Gameplay states: 'idle', 'moving', 'mining', 'returning'
    this.state = 'idle'; 
    this.targetPos = null;
    this.miningTarget = null; // Helium-3 crystal node
    
    // Resources carrying
    this.carryingHe3 = 0; 
    this.miningTimer = 0;

    // Selection ring
    this.selected = false;
    this.selectionRing = null;

    // Main 3D Group
    this.root = new THREE.Group();
    this.scene.add(this.root);
    
    this._buildModel();
    this._initLegs();
    this.rebuild();
    this.setRoot();
  }

  _buildModel() {
    // Cyberpunk themed drone colors (metal gray + glowing accents)
    const shellMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.5, metalness: 0.7 });
    const detailMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.7, metalness: 0.3 });
    this.accentMat = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x22d3ee, emissiveIntensity: 2.0 }); // neon cyan glow
    this.cargoMat = new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x10b981, emissiveIntensity: 2.0 }); // neon green resource glow

    // Cephalothorax (Main Chassis)
    const chassis = new THREE.Mesh(JNT_GEO, shellMat);
    chassis.scale.set(0.6, 0.4, 0.8);
    chassis.castShadow = true;
    chassis.position.set(0, 0, 0);
    this.root.add(chassis);

    // Front Camera / Eye
    this.eye = new THREE.Mesh(JNT_GEO, this.accentMat);
    this.eye.scale.set(0.12, 0.12, 0.12);
    this.eye.position.set(0, 0.15, 0.75);
    this.root.add(this.eye);

    // Fangs / Miner Drills (Front)
    const drillMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.3, metalness: 0.9 });
    const leftDrill = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.3, 4), drillMat);
    leftDrill.rotation.x = Math.PI / 2;
    leftDrill.rotation.z = -0.2;
    leftDrill.position.set(-0.15, -0.1, 0.85);
    this.root.add(leftDrill);

    const rightDrill = leftDrill.clone();
    rightDrill.rotation.z = 0.2;
    rightDrill.position.x = 0.15;
    this.root.add(rightDrill);

    // Abdomen (Cargo Container on Abdomen back)
    this.abdomen = new THREE.Group();
    this.abdomen.position.set(0, 0.05, -0.65);
    this.root.add(this.abdomen);

    const abBody = new THREE.Mesh(JNT_GEO, detailMat);
    abBody.scale.set(0.5, 0.35, 0.6);
    abBody.position.set(0, 0, -0.3);
    abBody.castShadow = true;
    this.abdomen.add(abBody);

    // Resource cargo attachment mesh (grows when full)
    this.cargoMesh = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 0.35), this.cargoMat);
    this.cargoMesh.position.set(0, 0.2, -0.3);
    this.cargoMesh.visible = false;
    this.cargoMesh.castShadow = true;
    this.abdomen.add(this.cargoMesh);

    // Headlights (for space mining style)
    this.headlight = new THREE.SpotLight(0x22d3ee, 4, 12, Math.PI / 6, 0.5, 1);
    this.headlight.position.set(0, 0.15, 0.75);
    this.headlightTarget = new THREE.Object3D();
    this.headlightTarget.position.set(0, -1, 4);
    this.root.add(this.headlightTarget);
    this.headlight.target = this.headlightTarget;
    this.root.add(this.headlight);

    // Selection Indicator Ring (drawn on the ground beneath the drone)
    const ringGeo = new THREE.RingGeometry(0.7, 0.8, 16);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, side: THREE.DoubleSide, transparent: true, opacity: 0 });
    this.selectionRing = new THREE.Mesh(ringGeo, ringMat);
    this.selectionRing.position.set(0, -this.rideClear + 0.05, 0);
    this.root.add(this.selectionRing);
  }

  _initLegs() {
    const femurMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.6, metalness: 0.6 });
    const tibiaMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.6, metalness: 0.6 });
    const jointMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.5, metalness: 0.8 });

    // 6 legs: tripod layout
    const specs = [
      { az: 0.52, off: 0.0 },   // Front Right
      { az: 1.57, off: 0.5 },   // Mid Right
      { az: 2.62, off: 0.0 },   // Back Right
      { az: -2.62, off: 0.5 },  // Back Left
      { az: -1.57, off: 0.0 },  // Mid Left
      { az: -0.52, off: 0.5 },  // Front Left
    ];

    const rHip = 0.55; 
    const rHome = 1.7;

    this.legs = [];
    for (let i = 0; i < specs.length; i++) {
      const s = specs[i];
      const ox = Math.sin(s.az);
      const oz = Math.cos(s.az);

      const hipLocal = new THREE.Vector3(ox * rHip, -0.05, oz * rHip);
      const homeLocal = new THREE.Vector3(ox * rHome, -this.rideClear, oz * rHome);

      const L = {
        index: i,
        hip: hipLocal,
        home: homeLocal,
        off: s.off,
        pole: new THREE.Vector3(ox * 0.7, 1.0, oz * 0.7).normalize(),
        femurM: new THREE.Mesh(CYL_GEO, femurMat),
        tibiaM: new THREE.Mesh(CYL_GEO, tibiaMat),
        tarsusM: new THREE.Mesh(CYL_GEO, tibiaMat),
        kneeM: new THREE.Mesh(JNT_GEO, jointMat),
        hipM: new THREE.Mesh(JNT_GEO, jointMat),
        plant: new THREE.Vector3(),
        from: new THREE.Vector3(),
        to: new THREE.Vector3(),
        surfN: new THREE.Vector3(0, 1, 0),
        toN: new THREE.Vector3(0, 1, 0),
        t: 1.0,
        stepping: false,
        lift: this.stepH
      };

      L.femurM.castShadow = L.tibiaM.castShadow = L.tarsusM.castShadow = true;
      L.kneeM.scale.setScalar(0.12);
      L.hipM.scale.setScalar(0.15);

      this.scene.add(L.femurM, L.tibiaM, L.tarsusM, L.kneeM, L.hipM);
      this.legs.push(L);
    }
  }

  select(val) {
    this.selected = val;
    this.selectionRing.material.opacity = val ? 0.9 : 0;
    
    // Change eye color depending on selection
    if (this.selected) {
      this.eye.material = this.accentMat;
    } else {
      if (this.carryingHe3 > 0) {
        this.eye.material = this.cargoMat;
      } else {
        this.eye.material = new THREE.MeshStandardMaterial({ color: 0xeab308, emissive: 0xeab308, emissiveIntensity: 1.0 }); // yellow when unselected
      }
    }
  }

  setCommand(type, target) {
    if (type === 'move') {
      this.state = 'moving';
      this.targetPos = target.clone();
      this.miningTarget = null;
    } else if (type === 'mine') {
      this.state = 'moving';
      this.miningTarget = target;
      this.targetPos = target.position.clone();
    } else if (type === 'deliver') {
      this.state = 'moving';
      this.targetPos = target.clone();
      this.miningTarget = null;
    }
  }

  rebuild() {
    // Ensure orthonormal basis relative to the planet-centered normal (up)
    const r = new THREE.Vector3().crossVectors(this.up, this.fwd).normalize();
    this.fwd.crossVectors(r, this.up).normalize();
    this.right.copy(r);

    this.quat.setFromRotationMatrix(new THREE.Matrix4().makeBasis(this.right, this.up, this.fwd));
  }

  setRoot() {
    const bodyOrigin = this.pos.clone().addScaledVector(this.up, this.rideClear);
    this.root.position.copy(bodyOrigin);
    this.root.quaternion.copy(this.quat);
    this.root.updateMatrixWorld(true);

    // Align selection ring to surface normal directly below drone
    this.selectionRing.position.set(0, -this.rideClear + 0.05, 0);
  }

  update(dt, landerPos, otherDrones = []) {
    // 1) Handle behavior state machine
    if (this.state === 'moving' && this.targetPos) {
      const dist = this.pos.distanceTo(this.targetPos);
      if (dist < 2.5) {
        // Reached destination
        this.curSpeed = 0;
        if (this.miningTarget) {
          this.state = 'mining';
          this.miningTimer = 0;
        } else if (this.carryingHe3 > 0 && this.pos.distanceTo(landerPos) < 5) {
          // Deposit resource
          this.state = 'idle';
          this.targetPos = null;
          // Notify system of resource delivery
          window.dispatchEvent(new CustomEvent('he3-delivered', { detail: { amount: this.carryingHe3 } }));
          this.carryingHe3 = 0;
          this.cargoMesh.visible = false;
          this.select(this.selected); // reset eye color
        } else {
          this.state = 'idle';
          this.targetPos = null;
        }
      } else {
        // Navigate towards target
        // Calculate tangent direction along sphere
        const dirToTarget = new THREE.Vector3().subVectors(this.targetPos, this.pos);
        // Project onto local tangent plane
        const moveTangent = dirToTarget.clone().addScaledVector(this.up, -dirToTarget.dot(this.up)).normalize();
        
        // Steering: apply repulsion from nearby drones to avoid stacking
        const repulsion = new THREE.Vector3();
        for (const other of otherDrones) {
          if (other.id === this.id) continue;
          const d = this.pos.distanceTo(other.pos);
          if (d < 2.2) {
            repulsion.add(new THREE.Vector3().subVectors(this.pos, other.pos).normalize().multiplyScalar((2.2 - d) * 3));
          }
        }
        // Project repulsion to tangent plane
        repulsion.addScaledVector(this.up, -repulsion.dot(this.up));
        moveTangent.add(repulsion).normalize();

        // Target angle compared to forward
        const angle = moveTangent.dot(this.fwd);
        const sign = moveTangent.dot(this.right) > 0 ? 1 : -1;
        const turnAngle = Math.acos(THREE.MathUtils.clamp(angle, -1, 1));
        
        if (turnAngle > 0.05) {
          const maxTurn = this.turnRate * dt;
          const actualTurn = Math.min(turnAngle, maxTurn) * sign;
          this.fwd.applyAxisAngle(this.up, actualTurn).normalize();
        }

        // Apply movement
        this.curSpeed = THREE.MathUtils.lerp(this.curSpeed, this.baseSpeed, 0.15);
        this.pos.addScaledVector(this.fwd, this.curSpeed * dt);
        
        // Project back to planet surface
        const sData = getSurfaceData(this.pos);
        this.pos.copy(sData.point);
        this.up.copy(sData.normal);
      }
    } else if (this.state === 'mining') {
      this.curSpeed = 0;
      if (!this.miningTarget || this.miningTarget.depleted) {
        // Crystal depleted, find a new one or return to base
        this.state = 'moving';
        this.targetPos = landerPos.clone();
        this.miningTarget = null;
      } else {
        // Mining activity
        this.miningTimer += dt;
        
        // Play mining animation (stab drills down and up)
        const drillAngle = Math.sin(this.miningTimer * 20.0) * 0.12;
        this.eye.rotation.y = drillAngle;

        if (this.miningTimer >= 2.0) {
          // Extract resource
          const extracted = this.miningTarget.mine(15);
          this.carryingHe3 = extracted;
          this.cargoMesh.visible = true;
          // Scale cargo mesh based on fill amount
          this.cargoMesh.scale.setScalar(0.5 + (this.carryingHe3 / 30.0) * 0.7);
          
          this.state = 'moving';
          this.targetPos = landerPos.clone(); // head home to deposit
          
          // Log event
          window.dispatchEvent(new CustomEvent('game-log', {
            detail: { text: `Drone carrying Helium-3 back to Lander.`, type: 'mining' }
          }));
        }
      }
    } else {
      this.curSpeed = 0;
    }

    this.activity = this.curSpeed / this.baseSpeed;
    this.rebuild();
    this.setRoot();

    // 2) Update Abdomen Waist articulation (subtle organic trailing)
    const abTarget = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.05 + Math.sin(performance.now() * 0.005) * 0.04);
    this.abdomen.quaternion.slerp(abTarget, 0.1);

    // 3) Update Legs
    this._updateLegs(dt);
  }

  _updateLegs(dt) {
    const act = Math.max(this.activity, 0.0001);
    const freq = 3.0 * act;
    if (act > 0.1) {
      this.gaitPhase = (this.gaitPhase + dt * freq) % 1.0;
    }

    const duty = 0.65;
    const swingDur = (1 - duty) / Math.max(freq, 0.6);
    const stride = THREE.MathUtils.clamp((this.curSpeed / Math.max(freq, 0.5)) * 0.7, 0.2, this.maxStride);
    const maxReach = this.femur + this.tibia + this.tarsus;

    let swinging = 0;
    const reqs = [];

    // Evaluate legs that need stepping
    for (let i = 0; i < 6; i++) {
      const L = this.legs[i];
      if (L.stepping) {
        swinging++;
        continue;
      }

      const homeW = this.root.localToWorld(L.home.clone());
      const hg = getSurfaceData(homeW);
      L._home = hg.point;

      const hipW = this.root.localToWorld(L.hip.clone());
      const distToFoot = hipW.distanceTo(L.plant);
      const reachFrac = distToFoot / maxReach;

      const dHome = L.plant.distanceTo(hg.point);
      const legPhase = (this.gaitPhase + L.off) % 1.0;
      const phaseDue = act > 0.1 && legPhase > duty;

      // Triggers for stepping
      if (phaseDue || dHome > this.stepThresh || reachFrac > 0.95) {
        reqs.push({
          index: i,
          priority: dHome * 0.5 + (phaseDue ? 1.0 : 0) + (reachFrac > 0.95 ? 2.0 : 0)
        });
      }
    }

    reqs.sort((a, b) => b.priority - a.priority);

    // Limit simultaneous swings to preserve tripod balance
    const maxConc = 3; 
    for (const q of reqs) {
      if (swinging >= maxConc) break;
      const i = q.index;
      const L = this.legs[i];

      // Cruse rule: do not step if immediate neighbors are stepping
      const nextIdx = (i + 1) % 6;
      const prevIdx = (i + 5) % 6;
      if (this.legs[nextIdx].stepping || this.legs[prevIdx].stepping) {
        continue; 
      }

      // Determine step target on surface, projected forward in motion direction
      const stepTarget = L._home.clone().addScaledVector(this.fwd, stride);
      const hData = getSurfaceData(stepTarget);

      L.stepping = true;
      L.t = 0;
      L.from.copy(L.plant);
      L.to.copy(hData.point);
      L.toN.copy(hData.normal);
      swinging++;
    }

    // Step animation and IK solver
    for (let i = 0; i < 6; i++) {
      const L = this.legs[i];
      if (L.stepping) {
        L.t += dt / swingDur;
        const t = THREE.MathUtils.clamp(L.t, 0, 1);
        
        // Linear path
        L.plant.lerpVectors(L.from, L.to, t);
        // Vertical arc along normal
        const arc = L.lift * Math.sin(Math.PI * t);
        L.plant.addScaledVector(L.toN, arc);

        if (t >= 1) {
          L.stepping = false;
          L.plant.copy(L.to);
          L.surfN.copy(L.toN);
        }
      }

      const hipW = this.root.localToWorld(L.hip.clone());
      const normalAxis = L.surfN.clone().lerp(this.up, 0.3).normalize();
      
      // Calculate ankle above footprint along local normal
      let ankle = L.plant.clone().addScaledVector(normalAxis, this.tarsus);
      
      // Constraint solver (reach guard)
      const vectorToAnkle = ankle.clone().sub(hipW);
      const distToAnkle = vectorToAnkle.length();
      const maxR = maxReach - 0.05;
      if (distToAnkle > maxR) {
        ankle.copy(hipW).addScaledVector(vectorToAnkle.normalize(), maxR);
      }

      // Joint IK solve
      const knee = new THREE.Vector3();
      const poleW = L.pole.clone().applyQuaternion(this.root.quaternion).normalize();
      
      twoBoneKnee(hipW, ankle, this.femur, this.tibia, poleW, knee);

      // Re-orient leg cylinder meshes
      orientCyl(L.femurM, hipW, knee, this.legRad);
      orientCyl(L.tibiaM, knee, ankle, this.legRad * 0.85);
      orientCyl(L.tarsusM, ankle, L.plant, this.legRad * 0.65);

      L.kneeM.position.copy(knee);
      L.hipM.position.copy(hipW);
    }
  }

  destroy() {
    this.scene.remove(this.root);
    for (const L of this.legs) {
      this.scene.remove(L.femurM, L.tibiaM, L.tarsusM, L.kneeM, L.hipM);
    }
    this.scene.remove(this.selectionRing);
  }
}
