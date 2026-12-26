import * as THREE from 'three';
import { EnvironmentInfo, TimeOfDayMode, WeatherMode } from '../types';
import {
  createCurbTexture,
  createCheckerTexture,
  createGantrySignTexture,
  createRoadTexture,
} from '../textures';

export interface RoadSample {
  x: number;
  y: number;
  tangentX: number;
}

/**
 * Pure deterministic road curve + elevation spline.
 * Ensures road mesh, barriers, props, traffic, and player align with zero drift.
 */
export function sampleRoadSpline(env: EnvironmentInfo, s: number): RoadSample {
  const amp = env.hasCurves ? env.curveAmp : 0;
  const x =
    Math.sin(s * 0.0038) * 14 * amp +
    Math.sin(s * 0.0092 + 1.1) * 5.2 * amp;
  const tangentX =
    Math.cos(s * 0.0038) * 14 * amp * 0.0038 +
    Math.cos(s * 0.0092 + 1.1) * 5.2 * amp * 0.0092;
  const y = env.hasElevation
    ? Math.sin(s * 0.0065) * 3.4 + Math.cos(s * 0.014) * 1.1
    : 0;
  return { x, y, tangentX };
}

export interface WorldController {
  group: THREE.Group;
  update: (playerS: number, dt: number) => void;
  setAtmosphere: (time: TimeOfDayMode, weather: WeatherMode) => void;
  dispose: () => void;
}

interface SceneryProp {
  obj: THREE.Object3D;
  sOffset: number;
  sideX: number;
  yOffset: number;
}

const SLICE_LENGTH = 8.0;
const SLICE_COUNT = 52; // ~416 m visible ahead + behind

export function buildEnvironmentWorld(
  scene: THREE.Scene,
  env: EnvironmentInfo,
  timeOfDay: TimeOfDayMode,
  weather: WeatherMode,
  anisotropy: number,
  isLowQuality: boolean,
): WorldController {
  const group = new THREE.Group();
  group.name = `world_${env.id}`;
  scene.add(group);

  // Lighting handles inside world
  const hemiLight = new THREE.HemisphereLight(0xc8dcf0, 0x3b4036, 0.85);
  group.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff4e0, 1.45);
  sunLight.position.set(28, 48, 22);
  if (!isLowQuality) {
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 140;
    const d = 32;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.03;
  }
  group.add(sunLight);

  // ===== ATMOSPHERIC GLSL SKY DOME =====
  const skyUniforms = {
    uTopColor: { value: new THREE.Color(0x283e56) },
    uHorizonColor: { value: new THREE.Color(0x8395a8) },
    uSunColor: { value: new THREE.Color(0xfff4d6) },
    uSunDir: { value: new THREE.Vector3(0.35, 0.28, -0.88).normalize() },
    uTime: { value: 0 },
    uCloudStrength: { value: 0.28 },
  };
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform float uTime;
      uniform float uCloudStrength;
      varying vec3 vWorldDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      void main() {
        float h = clamp(vWorldDir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.52));

        // Soft drifting cloud layer
        if (vWorldDir.y > 0.02 && uCloudStrength > 0.01) {
          vec2 uv = vWorldDir.xz / (vWorldDir.y + 0.18) * 1.45 + vec2(uTime * 0.008, uTime * 0.004);
          float n = noise(uv) * 0.6 + noise(uv * 2.3 + 4.1) * 0.4;
          float cloudMask = smoothstep(0.42, 0.85, n) * smoothstep(0.02, 0.25, vWorldDir.y);
          col = mix(col, mix(uHorizonColor, vec3(0.95, 0.96, 0.98), 0.45), cloudMask * uCloudStrength);
        }

        // Crisp sun / moon halo glow
        float sunAmt = max(dot(normalize(vWorldDir), uSunDir), 0.0);
        col += uSunColor * pow(sunAmt, 14.0) * 0.28;
        col += uSunColor * pow(sunAmt, 220.0) * 1.15;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(520, 28, 16), skyMat);
  group.add(skyDome);

  // Road texture
  let roadTex = createRoadTexture(env.id, anisotropy, weather === 'rain');
  const roadMat = new THREE.MeshStandardMaterial({
    map: roadTex,
    roughness: weather === 'rain' ? 0.24 : 0.82,
    metalness: weather === 'rain' ? 0.22 : 0.06,
  });

  // Ground terrain skirt material
  const groundColor =
    env.id === 'coastal'
      ? 0xc2b280
      : env.id === 'mountain'
        ? 0x3a4d33
        : env.id === 'circuit'
          ? 0x3f6231
          : env.id === 'night'
            ? 0x0d1218
            : 0x354530;
  const groundMat = new THREE.MeshStandardMaterial({
    color: groundColor,
    roughness: 0.95,
    metalness: 0.02,
  });

  // Ocean plane for Coastal Highway
  let oceanMesh: THREE.Mesh | null = null;
  let oceanMat: THREE.MeshPhysicalMaterial | null = null;
  if (env.id === 'coastal') {
    oceanMat = new THREE.MeshPhysicalMaterial({
      color: 0x0c4a6e,
      roughness: 0.14,
      metalness: 0.35,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
    });
    oceanMesh = new THREE.Mesh(new THREE.PlaneGeometry(240, SLICE_LENGTH * SLICE_COUNT), oceanMat);
    oceanMesh.rotation.x = -Math.PI / 2;
    oceanMesh.position.set(132, -2.6, -150);
    group.add(oceanMesh);
  }

  // Reusable ribbon meshes per slice so curves & elevation bend seamlessly
  const roadHalfW = env.roadWidth * 0.5;
  const roadGeo = new THREE.PlaneGeometry(env.roadWidth, SLICE_LENGTH + 0.15, 1, 1);
  roadGeo.rotateX(-Math.PI / 2);

  const groundGeo = new THREE.PlaneGeometry(180, SLICE_LENGTH + 0.4, 1, 1);
  groundGeo.rotateX(-Math.PI / 2);

  const railMat = new THREE.MeshStandardMaterial({
    color: env.id === 'circuit' ? 0xe5e7eb : 0x9ca3af,
    metalness: 0.72,
    roughness: 0.38,
  });
  const railGeo = new THREE.BoxGeometry(0.28, 0.58, SLICE_LENGTH + 0.1);
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x6b7280,
    roughness: 0.88,
    metalness: 0.04,
  });
  const concreteGeo = new THREE.BoxGeometry(0.55, 0.85, SLICE_LENGTH + 0.1);

  const curbTex = env.id === 'circuit' ? createCurbTexture() : null;
  const curbMat = curbTex
    ? new THREE.MeshStandardMaterial({ map: curbTex, roughness: 0.7 })
    : null;
  const curbGeo = new THREE.BoxGeometry(0.9, 0.12, SLICE_LENGTH + 0.1);

  const slices: {
    group: THREE.Group;
    sBase: number;
    leftRail: THREE.Mesh;
    rightRail: THREE.Mesh;
  }[] = [];

  for (let i = 0; i < SLICE_COUNT; i++) {
    const sg = new THREE.Group();
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;
    sg.add(roadMesh);

    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.position.y = -0.14;
    if (env.id === 'coastal') {
      groundMesh.position.x = -82;
    }
    sg.add(groundMesh);

    // Barriers / Curbs
    const leftRail = new THREE.Mesh(
      env.id === 'circuit' && curbMat ? curbGeo : env.id === 'highway' || env.id === 'night' ? concreteGeo : railGeo,
      env.id === 'circuit' && curbMat ? curbMat : env.id === 'highway' || env.id === 'night' ? concreteMat : railMat,
    );
    leftRail.position.set(-roadHalfW - 0.55, env.id === 'circuit' ? 0.02 : 0.36, 0);
    leftRail.receiveShadow = true;
    sg.add(leftRail);

    const rightRail = new THREE.Mesh(
      env.id === 'circuit' && curbMat ? curbGeo : railGeo,
      env.id === 'circuit' && curbMat ? curbMat : railMat,
    );
    rightRail.position.set(roadHalfW + 0.55, env.id === 'circuit' ? 0.02 : 0.32, 0);
    rightRail.receiveShadow = true;
    sg.add(rightRail);

    group.add(sg);
    slices.push({ group: sg, sBase: (i - 6) * SLICE_LENGTH, leftRail, rightRail });
  }

  // ===== SCENERY PROPS (Power towers, trees, streetlights, gantries, grandstands, mountains) =====
  const props: SceneryProp[] = [];
  const totalSpan = SLICE_COUNT * SLICE_LENGTH;
  const startS = -6 * SLICE_LENGTH;

  // Shared materials for props
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3621, roughness: 0.94 });
  const leafDarkMat = new THREE.MeshStandardMaterial({ color: 0x244229, roughness: 0.88 });
  const leafLightMat = new THREE.MeshStandardMaterial({ color: 0x365c36, roughness: 0.86 });
  const mountainMat = new THREE.MeshStandardMaterial({
    color: env.id === 'night' ? 0x111827 : env.id === 'coastal' ? 0x6b7280 : 0x374151,
    roughness: 0.96,
  });
  const towerMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.65, roughness: 0.55 });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.72, roughness: 0.4 });
  const lampBulbMat = new THREE.MeshBasicMaterial({
    color: timeOfDay === 'night' ? 0xffe4a1 : 0xe2e8f0,
  });

  const makeTree = (isPalm: boolean): THREE.Group => {
    const t = new THREE.Group();
    if (isPalm) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 6.2, 6), trunkMat);
      trunk.position.y = 3.1;
      t.add(trunk);
      for (let f = 0; f < 5; f++) {
        const frond = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.12, 3.2), leafLightMat);
        frond.position.y = 6.2;
        frond.rotation.y = (f / 5) * Math.PI * 2;
        frond.rotation.x = 0.38;
        t.add(frond);
      }
    } else {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 2.8, 6), trunkMat);
      trunk.position.y = 1.4;
      t.add(trunk);
      const cone1 = new THREE.Mesh(new THREE.ConeGeometry(2.1, 4.4, 7), leafDarkMat);
      cone1.position.y = 4.2;
      t.add(cone1);
      const cone2 = new THREE.Mesh(new THREE.ConeGeometry(1.5, 3.6, 7), leafLightMat);
      cone2.position.y = 6.2;
      t.add(cone2);
    }
    const sc = 0.8 + Math.random() * 0.65;
    t.scale.setScalar(sc);
    return t;
  };

  const makeStreetLight = (side: number): THREE.Group => {
    const p = new THREE.Group();
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 8.2, 6), poleMat);
    mast.position.y = 4.1;
    p.add(mast);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.12), poleMat);
    arm.position.set(-side * 1.1, 8.0, 0);
    p.add(arm);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.14, 0.32), lampBulbMat);
    head.position.set(-side * 2.1, 7.88, 0);
    p.add(head);
    return p;
  };

  const makePowerTower = (): THREE.Group => {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.9, 17, 4), towerMat);
    base.position.y = 8.5;
    g.add(base);
    const cross1 = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.45, 0.45), towerMat);
    cross1.position.y = 13.5;
    g.add(cross1);
    const cross2 = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.4, 0.4), towerMat);
    cross2.position.y = 16.2;
    g.add(cross2);
    return g;
  };

  // Populate trees & roadside details along span
  for (let s = 0; s < totalSpan; s += 16) {
    // Left side trees / mountain cliffs
    if (env.id !== 'circuit') {
      const treeL = makeTree(env.id === 'coastal');
      group.add(treeL);
      props.push({
        obj: treeL,
        sOffset: startS + s,
        sideX: -roadHalfW - 6 - Math.random() * 14,
        yOffset: 0,
      });
    }
    // Right side trees (unless coastal ocean)
    if (env.id !== 'coastal' && env.id !== 'circuit') {
      const treeR = makeTree(false);
      group.add(treeR);
      props.push({
        obj: treeR,
        sOffset: startS + s + 6,
        sideX: roadHalfW + 6 + Math.random() * 14,
        yOffset: 0,
      });
    }
    // Occasional distant mountains
    if (s % 48 === 0) {
      const mtn = new THREE.Mesh(
        new THREE.ConeGeometry(22 + Math.random() * 16, 26 + Math.random() * 18, 6),
        mountainMat,
      );
      group.add(mtn);
      props.push({
        obj: mtn,
        sOffset: startS + s,
        sideX: env.id === 'coastal' ? -48 - Math.random() * 18 : (s % 96 === 0 ? -1 : 1) * (42 + Math.random() * 20),
        yOffset: -1,
      });
    }
  }

  // Streetlights (Highway, Night, Coastal)
  if (env.id === 'highway' || env.id === 'night' || env.id === 'coastal') {
    for (let s = 0; s < totalSpan; s += 32) {
      const lampR = makeStreetLight(1);
      group.add(lampR);
      props.push({ obj: lampR, sOffset: startS + s, sideX: roadHalfW + 1.8, yOffset: 0 });
      if (env.id === 'night' || env.id === 'highway') {
        const lampL = makeStreetLight(-1);
        group.add(lampL);
        props.push({ obj: lampL, sOffset: startS + s + 16, sideX: -roadHalfW - 1.8, yOffset: 0 });
      }
    }
  }

  // Utility power towers + sagging overhead power lines (matching gameplay video!)
  if (env.id === 'highway' || env.id === 'night') {
    const wireMat = new THREE.LineBasicMaterial({
      color: 0x1e293b,
      transparent: true,
      opacity: 0.72,
    });
    for (let s = 0; s < totalSpan; s += 80) {
      const tower = makePowerTower();
      // Attach sagging power line span ahead toward next tower
      for (const sideX of [-4.6, 4.6]) {
        const pts: THREE.Vector3[] = [];
        for (let k = 0; k <= 10; k++) {
          const t = k / 10;
          const sag = Math.sin(t * Math.PI) * 2.6;
          pts.push(new THREE.Vector3(sideX, 13.5 - sag, -t * 80));
        }
        const wireGeo = new THREE.BufferGeometry().setFromPoints(pts);
        tower.add(new THREE.Line(wireGeo, wireMat));
      }
      group.add(tower);
      props.push({ obj: tower, sOffset: startS + s, sideX: -roadHalfW - 11.5, yOffset: 0 });
    }
  }

  // Roadside guardrail reflector posts for high-speed depth perception
  const reflectorPostGeo = new THREE.BoxGeometry(0.08, 0.92, 0.08);
  const reflectorMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const postBodyMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55 });
  for (let s = 0; s < totalSpan; s += 16) {
    const post = new THREE.Group();
    const body = new THREE.Mesh(reflectorPostGeo, postBodyMat);
    body.position.y = 0.46;
    const ref = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.14, 0.10), reflectorMat);
    ref.position.y = 0.78;
    post.add(body, ref);
    group.add(post);
    props.push({ obj: post, sOffset: startS + s, sideX: roadHalfW + 0.92, yOffset: 0 });
  }

  // Overhead highway gantry signs
  if (env.id === 'highway' || env.id === 'night' || env.id === 'coastal') {
    const signTex = createGantrySignTexture(
      env.id === 'coastal' ? 'BAYSIDE VIADUCT' : 'MILLBROOK EXPWY',
      env.id === 'night' ? 'EXIT 35 · HARBORVIEW 2 KM' : 'EXIT 35 · HARBORVIEW 1 MI',
    );
    const signMat = new THREE.MeshBasicMaterial({ map: signTex });
    for (let i = 0; i < 2; i++) {
      const gantry = new THREE.Group();
      const postGeo = new THREE.CylinderGeometry(0.18, 0.22, 8.2, 8);
      const pL = new THREE.Mesh(postGeo, towerMat);
      pL.position.set(-roadHalfW - 1.2, 4.1, 0);
      const pR = new THREE.Mesh(postGeo, towerMat);
      pR.position.set(roadHalfW + 1.2, 4.1, 0);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(env.roadWidth + 2.8, 0.38, 0.38), towerMat);
      beam.position.y = 7.8;
      const signBoard = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.2, 0.16), [
        towerMat, towerMat, towerMat, towerMat, signMat, signMat,
      ]);
      signBoard.position.set(-2.0, 7.6, 0);
      gantry.add(pL, pR, beam, signBoard);
      group.add(gantry);
      props.push({ obj: gantry, sOffset: startS + 90 + i * 208, sideX: 0, yOffset: 0 });
    }
  }

  // Circuit grandstands & start/finish checkered gantry
  if (env.id === 'circuit') {
    const checkerTex = createCheckerTexture();
    const arch = new THREE.Group();
    const postGeo = new THREE.BoxGeometry(0.7, 7.8, 0.9);
    const pL = new THREE.Mesh(postGeo, concreteMat);
    pL.position.set(-roadHalfW - 1.3, 3.9, 0);
    const pR = new THREE.Mesh(postGeo, concreteMat);
    pR.position.set(roadHalfW + 1.3, 3.9, 0);
    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(env.roadWidth + 3.4, 1.5, 0.7),
      new THREE.MeshBasicMaterial({ map: checkerTex }),
    );
    banner.position.y = 7.2;
    arch.add(pL, pR, banner);
    group.add(arch);
    props.push({ obj: arch, sOffset: startS + 160, sideX: 0, yOffset: 0 });

    const standMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.72 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 });
    for (let s = 0; s < totalSpan; s += 96) {
      const stand = new THREE.Group();
      const tier = new THREE.Mesh(new THREE.BoxGeometry(9, 6.2, 34), standMat);
      tier.position.y = 3.1;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.4, 36), roofMat);
      roof.position.set(1.2, 8.2, 0);
      stand.add(tier, roof);
      group.add(stand);
      props.push({ obj: stand, sOffset: startS + s, sideX: -roadHalfW - 11, yOffset: 0 });
    }
  }

  // ===== RAIN PARTICLE SYSTEM =====
  const rainCount = isLowQuality ? 400 : 1200;
  const rainPositions = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i++) {
    rainPositions[i * 3] = (Math.random() - 0.5) * 44;
    rainPositions[i * 3 + 1] = Math.random() * 20;
    rainPositions[i * 3 + 2] = -Math.random() * 55 + 8;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = new THREE.PointsMaterial({
    color: 0xcbd5e1,
    size: 0.14,
    transparent: true,
    opacity: weather === 'rain' ? 0.55 : 0,
    depthWrite: false,
  });
  const rainPoints = new THREE.Points(rainGeo, rainMat);
  rainPoints.visible = weather === 'rain';
  group.add(rainPoints);

  const setAtmosphere = (tod: TimeOfDayMode, w: WeatherMode) => {
    let skyHex = 0x64748b; // overcast highway day matching video mood
    let fogDensity = 0.0052;
    let sunIntensity = 1.45;
    let hemiIntensity = 0.85;
    let sunColor = 0xfff3dc;

    if (tod === 'night') {
      skyHex = 0x070b14;
      fogDensity = 0.0072;
      sunIntensity = 0.25;
      hemiIntensity = 0.24;
      sunColor = 0x93c5fd;
      lampBulbMat.color.setHex(0xffd27d);
      skyUniforms.uTopColor.value.setHex(0x030712);
      skyUniforms.uHorizonColor.value.setHex(0x111b2e);
      skyUniforms.uSunColor.value.setHex(0xbfdbfe);
      skyUniforms.uSunDir.value.set(-0.25, 0.36, -0.88).normalize();
      skyUniforms.uCloudStrength.value = 0.14;
    } else if (tod === 'dusk') {
      skyHex = 0xc96b45;
      fogDensity = 0.0046;
      sunIntensity = 1.25;
      hemiIntensity = 0.65;
      sunColor = 0xffb36b;
      lampBulbMat.color.setHex(0xffe4a1);
      skyUniforms.uTopColor.value.setHex(0x1e2b4e);
      skyUniforms.uHorizonColor.value.setHex(0xe8834d);
      skyUniforms.uSunColor.value.setHex(0xffd28a);
      skyUniforms.uSunDir.value.set(0.45, 0.14, -0.88).normalize();
      skyUniforms.uCloudStrength.value = 0.32;
    } else {
      // Day
      skyHex =
        env.id === 'circuit'
          ? 0x8cb4db
          : env.id === 'mountain'
            ? 0x9cc0e3
            : 0x7b8b9c; // moody crisp expressway overcast sky
      fogDensity = w === 'overcast' ? 0.0062 : w === 'rain' ? 0.0085 : 0.0044;
      sunIntensity = w === 'clear' ? 1.75 : w === 'overcast' ? 1.15 : 0.72;
      hemiIntensity = w === 'clear' ? 0.92 : 0.75;
      sunColor = w === 'clear' ? 0xfff6e5 : 0xdbe4ee;
      lampBulbMat.color.setHex(0xe2e8f0);
      skyUniforms.uTopColor.value.setHex(
        w === 'rain' ? 0x26313e : w === 'overcast' ? 0x3f4e60 : 0x2563a8,
      );
      skyUniforms.uHorizonColor.value.setHex(
        w === 'rain' ? 0x455261 : w === 'overcast' ? 0x90a0b0 : 0xbdd4eb,
      );
      skyUniforms.uSunColor.value.setHex(w === 'clear' ? 0xfff8dc : 0xdbeafe);
      skyUniforms.uSunDir.value.set(0.35, 0.32, -0.88).normalize();
      skyUniforms.uCloudStrength.value = w === 'clear' ? 0.22 : 0.42;
    }

    if (w === 'rain') {
      fogDensity = Math.max(fogDensity, 0.0088);
      if (tod === 'day') skyHex = 0x3b4654;
    }

    scene.background = new THREE.Color(skyHex);
    scene.fog = new THREE.FogExp2(skyHex, fogDensity);
    sunLight.intensity = sunIntensity;
    sunLight.color.setHex(sunColor);
    hemiLight.intensity = hemiIntensity;
    rainPoints.visible = w === 'rain';
    rainMat.opacity = w === 'rain' ? 0.52 : 0;

    // Update road wetness gloss
    const wet = w === 'rain';
    roadMat.roughness = wet ? 0.22 : 0.82;
    roadMat.metalness = wet ? 0.24 : 0.06;
    const newTex = createRoadTexture(env.id, anisotropy, wet);
    roadMat.map = newTex;
    roadMat.needsUpdate = true;
    roadTex.dispose();
    roadTex = newTex;
  };

  setAtmosphere(timeOfDay, weather);

  const update = (playerS: number, dt: number) => {
    const playerSample = sampleRoadSpline(env, playerS);
    skyUniforms.uTime.value += dt;

    // Scroll road texture smoothly (handles forward AND backward U-turn travel!)
    roadTex.offset.y = ((playerS / (SLICE_LENGTH * 1.45)) % 1 + 1) % 1;

    // Recycle road slices relative to playerS
    for (let i = 0; i < slices.length; i++) {
      const slice = slices[i];
      let relS = ((slice.sBase - playerS) % totalSpan + totalSpan) % totalSpan - 6 * SLICE_LENGTH;
      const worldS = playerS + relS;
      const sample = sampleRoadSpline(env, worldS);
      slice.group.position.set(
        sample.x - playerSample.x,
        sample.y - playerSample.y,
        -relS,
      );
      // Slight yaw so straight slices hug curves seamlessly
      slice.group.rotation.y = -Math.atan(sample.tangentX);
    }

    // Recycle scenery props cleanly
    for (let i = 0; i < props.length; i++) {
      const prop = props[i];
      const relS = ((prop.sOffset - playerS) % totalSpan + totalSpan) % totalSpan - 6 * SLICE_LENGTH;
      const worldS = playerS + relS;
      const sample = sampleRoadSpline(env, worldS);
      prop.obj.position.set(
        sample.x - playerSample.x + prop.sideX,
        sample.y - playerSample.y + prop.yOffset,
        -relS,
      );
      prop.obj.rotation.y = -Math.atan(sample.tangentX);
    }

    // Keep sun light anchored around player for crisp shadows
    sunLight.position.set(24, 42, 16);

    // Animate rain streaks falling rapidly toward rider
    if (rainPoints.visible) {
      const attr = rainGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < rainCount; i++) {
        arr[i * 3 + 1] -= 26 * dt;
        arr[i * 3 + 2] += 38 * dt;
        if (arr[i * 3 + 1] < 0) arr[i * 3 + 1] = 20;
        if (arr[i * 3 + 2] > 10) arr[i * 3 + 2] = -46;
      }
      attr.needsUpdate = true;
    }
  };

  const dispose = () => {
    scene.remove(group);
    roadTex.dispose();
    curbTex?.dispose();
    roadGeo.dispose();
    groundGeo.dispose();
    railGeo.dispose();
    concreteGeo.dispose();
    curbGeo.dispose();
    rainGeo.dispose();
    roadMat.dispose();
    groundMat.dispose();
    railMat.dispose();
    concreteMat.dispose();
    curbMat?.dispose();
    oceanMat?.dispose();
    rainMat.dispose();
    skyDome.geometry.dispose();
    skyMat.dispose();
  };

  return { group, update, setAtmosphere, dispose };
}
