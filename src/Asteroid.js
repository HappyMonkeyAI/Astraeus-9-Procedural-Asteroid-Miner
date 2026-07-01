import * as THREE from 'three';

// --- Perlin 3D Noise Helper ---
const p = new Uint8Array(512);
const permutation = [ 151,160,137,91,90,15,
  131,13,201,95,96,53,194,233, 7,225,140,36,103,30,69,142,8,99,37,240,21,10,23,
  190, 6,148,247,120,234,75,0,26,197,62,94,252,219,203,117,35,11,32,57,177,33,
  88,237,149,56,87,174,20,125,136,171,168, 68,175,74,165,71,134,139,48,27,166,
  77,146,158,231,83,111,229,122, 60,211,133,230,220,105,92,41,55,46,245,40,244,
  102,143,54, 65,25,63,161, 1,216,80,73,209,76,132,187,208, 89,18,169,200,196,
  135,130,116,188,159,86,164,100,109,198,173,186, 3,64,52,217,226,250,124,123,
  5,202,38,147,118,126,255,82,85,212,207,206, 59,227,47,16,58,17,182,189,28,42,
  223,183,170,213,119,248,152, 2,44,154,163, 70,221,153,101,155,167, 43,172,9,
  129,22,39,253, 19,98,108,110,79,113,224,232,178,185, 112,104,218,246,97,228,
  251,34,242,193,238,210,144,12,191,179,162,241, 81,51,145,235,249,14,239,107,
  49,192,214, 31,181,199,106,157,184, 84,204,176,115,121,50,45,127, 4,150,254,
  138,236,205,93,222,114,67,29,24,72,243,141,128,195,78,66,215,61,156,180
];
for (let i = 0; i < 256; i++) p[256 + i] = p[i] = permutation[i];

function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
function lerp(t, a, b) { return a + t * (b - a); }
function grad(hash, x, y, z) {
  const h = hash & 15;
  const u = h < 8 ? x : y;
  const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
  return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
}
function noise3D(x, y, z) {
  const X = Math.floor(x) & 255;
  const Y = Math.floor(y) & 255;
  const Z = Math.floor(z) & 255;
  x -= Math.floor(x);
  y -= Math.floor(y);
  z -= Math.floor(z);
  const u = fade(x);
  const v = fade(y);
  const w = fade(z);
  const A = p[X] + Y, AA = p[A] + Z, AB = p[A + 1] + Z, B = p[X + 1] + Y, BA = p[B] + Z, BB = p[B + 1] + Z;
  return lerp(w, lerp(v, lerp(u, grad(p[AA], x, y, z),
                                 grad(p[BA], x - 1, y, z)),
                         lerp(u, grad(p[AB], x, y - 1, z),
                                 grad(p[BB], x - 1, y - 1, z))),
                 lerp(v, lerp(u, grad(p[AA + 1], x, y, z - 1),
                                 grad(p[BA + 1], x - 1, y, z - 1)),
                         lerp(u, grad(p[AB + 1], x, y - 1, z - 1),
                                 grad(p[BB + 1], x - 1, y - 1, z - 1))));
}

function fbm(x, y, z, octaves = 3) {
  let val = 0;
  let amp = 1.0;
  let freq = 1.0;
  let sumAmp = 0;
  for (let i = 0; i < octaves; i++) {
    val += amp * noise3D(x * freq, y * freq, z * freq);
    sumAmp += amp;
    amp *= 0.55;
    freq *= 2.1;
  }
  return val / sumAmp;
}

// Asteroid configuration
export const RADIUS = 35;

export function getDisplacement(dir) {
  // 1) Mountain/ridge noise
  const mountainNoise = fbm(dir.x * 2.0, dir.y * 2.0, dir.z * 2.0, 3);
  let h = mountainNoise * 3.5;

  // 2) Crater noise (carves out circular craters)
  const craterNoise = noise3D(dir.x * 1.5 + 50, dir.y * 1.5 + 50, dir.z * 1.5 + 50);
  if (craterNoise > 0.12) {
    // Carve crater
    const t = (craterNoise - 0.12) / 0.88;
    // Flat bottom crater shape
    const depth = -4.5 * Math.sin(t * Math.PI);
    h += depth;
  }

  // Smooth crater edges and ridges at the Lander region (North pole: dir.y ~ 1)
  const landerDist = Math.acos(Math.max(-1, Math.min(1, dir.dot(new THREE.Vector3(0, 1, 0)))));
  if (landerDist < 0.5) {
    // Flatten Lander zone for buildings
    const t = landerDist / 0.5; // 0 (north pole) to 1
    const flatWeight = THREE.MathUtils.smoothstep(t, 0, 1);
    h = h * flatWeight; 
  }

  return h;
}

const EPS = 0.02;

/**
 * Given any position in 3D space, projects it onto the asteroid surface
 * and calculates the surface coordinate and exact local normal.
 */
export function getSurfaceData(pos) {
  const dir = pos.clone().normalize();
  const h = getDisplacement(dir);
  const surfacePoint = dir.clone().multiplyScalar(RADIUS + h);

  // Numerical normal: find two orthogonal tangents to dir
  const tangent1 = new THREE.Vector3();
  if (Math.abs(dir.y) < 0.9) {
    tangent1.crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
  } else {
    tangent1.crossVectors(dir, new THREE.Vector3(1, 0, 0)).normalize();
  }
  const tangent2 = new THREE.Vector3().crossVectors(dir, tangent1).normalize();

  // Nudge directions in tangents
  const d1 = dir.clone().addScaledVector(tangent1, EPS).normalize();
  const d2 = dir.clone().addScaledVector(tangent2, EPS).normalize();

  const p1 = d1.clone().multiplyScalar(RADIUS + getDisplacement(d1));
  const p2 = d2.clone().multiplyScalar(RADIUS + getDisplacement(d2));

  // Surface tangents
  const v1 = p1.sub(surfacePoint);
  const v2 = p2.sub(surfacePoint);

  const normal = new THREE.Vector3().crossVectors(v2, v1).normalize();
  // Ensure normal points outward
  if (normal.dot(dir) < 0) normal.negate();

  return {
    point: surfacePoint,
    normal: normal,
    height: h
  };
}

export class Asteroid {
  constructor(scene) {
    this.scene = scene;
    this.mesh = null;
    this._buildMesh();
  }

  _buildMesh() {
    // 1) Geometry
    // We use a detailed icosahedron sphere for smooth contours
    const detail = 60; 
    const geometry = new THREE.IcosahedronGeometry(RADIUS, detail);

    // Deform vertices based on displacement
    const posAttr = geometry.attributes.position;
    const tempPos = new THREE.Vector3();
    const colors = [];

    // Colors mapping
    const colorPeak = new THREE.Color(0x708090);    // Light slate gray
    const colorRock = new THREE.Color(0x2d3748);    // Charcoal dark gray
    const colorCrater = new THREE.Color(0x111622);  // Deep space obsidian
    const colorVein = new THREE.Color(0x00ffcc);    // Glowing cyan resource lines

    for (let i = 0; i < posAttr.count; i++) {
      tempPos.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i));
      const sData = getSurfaceData(tempPos);
      
      posAttr.setXYZ(i, sData.point.x, sData.point.y, sData.point.z);

      // Procedural color based on height/slope
      const h = sData.height; // ranges roughly from -4.5 to +3.5
      let col = new THREE.Color();
      if (h < -1.5) {
        // Deep crater floor - blend dark obsidian with green-cyan veins
        const t = Math.abs(h + 1.5) / 3.0; // 0 to 1
        col.copy(colorCrater).lerp(colorVein, t * 0.15); // subtle glow veins in cracks
      } else if (h < 0.8) {
        // Regular slopes
        const t = (h + 1.5) / 2.3;
        col.copy(colorCrater).lerp(colorRock, t);
      } else {
        // High peaks
        const t = Math.min(1, (h - 0.8) / 2.7);
        col.copy(colorRock).lerp(colorPeak, t);
      }

      // Nudge color based on local slope
      const slope = 1.0 - sData.normal.dot(tempPos.normalize()); // higher = steeper
      if (slope > 0.15) {
        col.multiplyScalar(0.78); // darken steep cliffs for shadow depth
      }

      colors.push(col.r, col.g, col.b);
    }

    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();

    // 2) Material
    const material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.25,
      flatShading: false,
    });

    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;

    // Add wireframe details for technical retro look
    const wireMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.08,
      wireframe: true
    });
    const wireMesh = new THREE.Mesh(geometry, wireMat);
    this.mesh.add(wireMesh);

    this.scene.add(this.mesh);
  }
}
