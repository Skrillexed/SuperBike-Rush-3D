import * as THREE from 'three';
import { BikeSpec } from '../types';
import {
  createCarbonFiberTexture,
  createTireTreadTexture,
  createContactShadowTexture,
} from '../textures';

export interface BuiltBike {
  root: THREE.Group;
  leanPivot: THREE.Group;
  chassisGroup: THREE.Group;
  frontForkPivot: THREE.Group; // steers on Y
  frontWheelLower: THREE.Group; // fork suspension Y
  frontWheelMesh: THREE.Group; // spins on X
  rearSwingarmPivot: THREE.Group;
  rearWheelMesh: THREE.Group; // spins on X
  kickstandPivot: THREE.Group;
  brakeLightMat: THREE.MeshStandardMaterial;
  headlightMats: THREE.MeshStandardMaterial[];
  headlightSpot: THREE.SpotLight;
  exhaustFlame: THREE.Mesh;
  dashboardMesh: THREE.Mesh;
  handlebarLeftGrip: THREE.Object3D;
  handlebarRightGrip: THREE.Object3D;
  riderMount: THREE.Group;
  dispose: () => void;
}

let sharedCarbonTex: THREE.CanvasTexture | null = null;
let sharedTreadTex: THREE.CanvasTexture | null = null;
let sharedShadowTex: THREE.CanvasTexture | null = null;

function getSharedTextures(anisotropy: number) {
  if (!sharedCarbonTex) sharedCarbonTex = createCarbonFiberTexture(anisotropy);
  if (!sharedTreadTex) sharedTreadTex = createTireTreadTexture(anisotropy);
  if (!sharedShadowTex) sharedShadowTex = createContactShadowTexture();
  return {
    carbon: sharedCarbonTex,
    tread: sharedTreadTex,
    shadow: sharedShadowTex,
  };
}

function buildWheel(
  radius: number,
  width: number,
  rimColor: string,
  accentColor: string,
  treadTex: THREE.CanvasTexture,
  isFront: boolean,
): THREE.Group {
  const wheel = new THREE.Group();

  // Tire profile using LatheGeometry for authentic rounded sportbike crown
  const profile: THREE.Vector2[] = [];
  const halfW = width * 0.5;
  const rimR = radius * 0.68;
  const steps = 12;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps; // 0..1 across width
    const y = (t - 0.5) * width;
    const crown = Math.sin(t * Math.PI);
    const r = rimR + (radius - rimR) * Math.pow(crown, 0.55);
    profile.push(new THREE.Vector2(r, y));
  }
  const tireGeo = new THREE.LatheGeometry(profile, 28);
  tireGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x1e2024,
    map: treadTex,
    roughness: 0.86,
    metalness: 0.05,
  });
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  wheel.add(tire);

  // Outer rim barrel
  const rimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(rimColor),
    roughness: 0.28,
    metalness: 0.88,
  });
  const barrelGeo = new THREE.CylinderGeometry(rimR, rimR, width * 0.72, 24, 1, true);
  barrelGeo.rotateZ(Math.PI / 2);
  wheel.add(new THREE.Mesh(barrelGeo, rimMat));

  // Rim pinstripe accent ring (both sides)
  const stripeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentColor),
    roughness: 0.35,
    metalness: 0.65,
  });
  const stripeGeo = new THREE.TorusGeometry(rimR * 0.99, 0.008, 6, 32);
  stripeGeo.rotateY(Math.PI / 2);
  for (const s of [-1, 1]) {
    const st = new THREE.Mesh(stripeGeo, stripeMat);
    st.position.x = s * halfW * 0.74;
    wheel.add(st);
  }

  // Hub & 10 Y-spokes
  const hubGeo = new THREE.CylinderGeometry(0.065, 0.065, width * 0.86, 16);
  hubGeo.rotateZ(Math.PI / 2);
  wheel.add(new THREE.Mesh(hubGeo, rimMat));

  const spokeGeo = new THREE.BoxGeometry(0.022, rimR * 0.92, 0.024);
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const spoke = new THREE.Mesh(spokeGeo, rimMat);
    spoke.position.y = Math.cos(angle) * rimR * 0.48;
    spoke.position.z = Math.sin(angle) * rimR * 0.48;
    spoke.rotation.x = angle;
    wheel.add(spoke);

    const spokeB = new THREE.Mesh(spokeGeo, rimMat);
    spokeB.position.y = Math.cos(angle + 0.14) * rimR * 0.48;
    spokeB.position.z = Math.sin(angle + 0.14) * rimR * 0.48;
    spokeB.rotation.x = angle + 0.24;
    wheel.add(spokeB);
  }

  // Brake rotors (dual front, single rear)
  const rotorMat = new THREE.MeshStandardMaterial({
    color: 0xbec5cf,
    roughness: 0.24,
    metalness: 0.92,
  });
  const carrierMat = new THREE.MeshStandardMaterial({
    color: 0xd4af37,
    roughness: 0.3,
    metalness: 0.88,
  });
  const rotorSides = isFront ? [-1, 1] : [1];
  const rotorR = isFront ? 0.165 : 0.125;
  for (const s of rotorSides) {
    const discGeo = new THREE.RingGeometry(rotorR * 0.62, rotorR, 28);
    discGeo.rotateY(Math.PI / 2);
    const discMat = rotorMat.clone();
    discMat.side = THREE.DoubleSide;
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.position.x = s * (halfW * 0.82);
    wheel.add(disc);

    const carrierGeo = new THREE.RingGeometry(0.055, rotorR * 0.64, 16);
    carrierGeo.rotateY(Math.PI / 2);
    const cMat = carrierMat.clone();
    cMat.side = THREE.DoubleSide;
    const carrier = new THREE.Mesh(carrierGeo, cMat);
    carrier.position.x = s * (halfW * 0.81);
    wheel.add(carrier);
  }

  return wheel;
}

export function buildSuperbike(
  spec: BikeSpec,
  dashboardTexture: THREE.CanvasTexture,
  anisotropy = 4,
): BuiltBike {
  const tex = getSharedTextures(anisotropy);
  const root = new THREE.Group();
  root.name = `bike_${spec.id}`;

  // Contact shadow grounding plane
  const shadowGeo = new THREE.PlaneGeometry(1.4, 2.55);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: tex.shadow,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.position.y = 0.008;
  root.add(shadowMesh);

  // Lean pivot rests at tire contact patch on Y = 0
  const leanPivot = new THREE.Group();
  root.add(leanPivot);

  // Chassis group (pitches during braking dive & acceleration squat)
  const chassisGroup = new THREE.Group();
  chassisGroup.position.set(0, 0.56, 0);
  leanPivot.add(chassisGroup);

  // Shared materials calibrated for realistic superbike PBR finish
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(spec.primaryColor),
    metalness: 0.62,
    roughness: 0.24,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const secondaryMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(spec.secondaryColor),
    metalness: 0.38,
    roughness: 0.36,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.carbon,
    metalness: 0.35,
    roughness: 0.34,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(spec.frameColor),
    metalness: 0.68,
    roughness: 0.28,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(spec.accentColor),
    metalness: 0.55,
    roughness: 0.28,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1e2228,
    metalness: 0.85,
    roughness: 0.35,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xdbe2eb,
    metalness: 0.96,
    roughness: 0.14,
  });
  const forkMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(spec.forkColor),
    metalness: 0.92,
    roughness: 0.18,
  });
  const seatMat = new THREE.MeshStandardMaterial({
    color: 0x141619,
    metalness: 0.05,
    roughness: 0.92,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x202733,
    transparent: true,
    opacity: 0.48,
    roughness: 0.06,
    metalness: 0.1,
    clearcoat: 1.0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // ===== 1. ENGINE BLOCK & UNDERBELLY PAN =====
  const engineBlock = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.48), darkMetalMat);
  engineBlock.position.set(0, -0.09, -0.06);
  engineBlock.castShadow = true;
  chassisGroup.add(engineBlock);

  // Sculpted radiator core in front of engine
  const radiator = new THREE.Mesh(
    new THREE.BoxGeometry(0.31, 0.26, 0.045),
    new THREE.MeshStandardMaterial({ color: 0x3b424d, metalness: 0.7, roughness: 0.55 }),
  );
  radiator.position.set(0, -0.04, -0.34);
  radiator.rotation.x = 0.28;
  chassisGroup.add(radiator);

  // Underbelly chin pan (extruded wedge)
  const bellyShape = new THREE.Shape();
  bellyShape.moveTo(-0.32, -0.26);
  bellyShape.lineTo(0.28, -0.26);
  bellyShape.lineTo(0.38, -0.1);
  bellyShape.lineTo(-0.22, -0.06);
  bellyShape.closePath();
  const bellyGeo = new THREE.ExtrudeGeometry(bellyShape, {
    depth: 0.36,
    bevelEnabled: true,
    bevelSize: 0.015,
    bevelThickness: 0.015,
    bevelSegments: 2,
  });
  bellyGeo.translate(0, 0, -0.18);
  bellyGeo.rotateY(-Math.PI / 2);
  const bellyMesh = new THREE.Mesh(bellyGeo, secondaryMat);
  bellyMesh.castShadow = true;
  chassisGroup.add(bellyMesh);

  // ===== 2. EXPOSED FRAME (Trellis / Twin-Spar) =====
  for (const s of [-1, 1]) {
    const sparCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.12, 0.26, -0.42),
      new THREE.Vector3(s * 0.20, 0.16, -0.12),
      new THREE.Vector3(s * 0.18, 0.02, 0.18),
    ]);
    const spar = new THREE.Mesh(new THREE.TubeGeometry(sparCurve, 12, 0.022, 8, false), frameMat);
    spar.castShadow = true;
    chassisGroup.add(spar);

    // Lower trellis brace
    const braceCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.12, 0.10, -0.40),
      new THREE.Vector3(s * 0.19, 0.06, -0.05),
      new THREE.Vector3(s * 0.17, -0.06, 0.18),
    ]);
    chassisGroup.add(new THREE.Mesh(new THREE.TubeGeometry(braceCurve, 10, 0.016, 8, false), frameMat));

    // Footpeg & rearset bracket
    const rearset = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.08, 0.12), darkMetalMat);
    rearset.position.set(s * 0.21, -0.05, 0.26);
    chassisGroup.add(rearset);
    const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.09, 8), chromeMat);
    peg.rotation.z = Math.PI / 2;
    peg.position.set(s * 0.25, -0.07, 0.28);
    chassisGroup.add(peg);
  }

  // ===== 3. SCULPTED FUEL TANK & RIDER SEAT =====
  const tankShape = new THREE.Shape();
  tankShape.moveTo(-0.36, 0.22);
  tankShape.bezierCurveTo(-0.22, 0.44, 0.08, 0.46, 0.24, 0.28);
  tankShape.lineTo(0.28, 0.16);
  tankShape.lineTo(-0.34, 0.14);
  tankShape.closePath();
  const tankGeo = new THREE.ExtrudeGeometry(tankShape, {
    depth: 0.30,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 4,
  });
  tankGeo.translate(0, 0, -0.15);
  tankGeo.rotateY(-Math.PI / 2);
  const tankMesh = new THREE.Mesh(tankGeo, bodyMat);
  tankMesh.castShadow = true;
  chassisGroup.add(tankMesh);

  // Tank top accent stripe & fuel cap
  const tankStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.36), accentMat);
  tankStripe.position.set(0, 0.425, -0.05);
  tankStripe.rotation.x = 0.06;
  chassisGroup.add(tankStripe);
  const fuelCap = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.048, 0.015, 16), chromeMat);
  fuelCap.position.set(0, 0.44, -0.13);
  chassisGroup.add(fuelCap);

  // Rider seat pad
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.055, 0.36), seatMat);
  seat.position.set(0, 0.23, 0.29);
  seat.rotation.x = -0.12;
  chassisGroup.add(seat);

  // ===== 4. SHARP TAIL SECTION & LED TAILLIGHT =====
  const tailShape = new THREE.Shape();
  tailShape.moveTo(0.28, 0.16);
  tailShape.lineTo(0.86, 0.36);
  tailShape.lineTo(0.90, 0.41);
  tailShape.lineTo(0.56, 0.42);
  tailShape.lineTo(0.32, 0.26);
  tailShape.closePath();
  const tailGeo = new THREE.ExtrudeGeometry(tailShape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelSize: 0.025,
    bevelThickness: 0.03,
    bevelSegments: 3,
  });
  tailGeo.translate(0, 0, -0.12);
  tailGeo.rotateY(-Math.PI / 2);
  const tailMesh = new THREE.Mesh(tailGeo, bodyMat);
  tailMesh.castShadow = true;
  chassisGroup.add(tailMesh);

  // Rear seat pillion cowl
  const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.24), secondaryMat);
  cowl.position.set(0, 0.39, 0.62);
  cowl.rotation.x = -0.22;
  chassisGroup.add(cowl);

  // Dual LED brake/taillight strips
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0xff1e2d,
    emissive: 0xff1020,
    emissiveIntensity: 1.4,
    roughness: 0.15,
    metalness: 0.1,
  });
  for (const s of [-1, 1]) {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.022, 0.035), brakeLightMat);
    tl.position.set(s * 0.062, 0.39, 0.89);
    tl.rotation.z = s * 0.22;
    chassisGroup.add(tl);
  }
  const plateBracket = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.012), darkMetalMat);
  plateBracket.position.set(0, 0.25, 0.90);
  plateBracket.rotation.x = 0.55;
  chassisGroup.add(plateBracket);

  // ===== 5. AGGRESSIVE FRONT FAIRING, HEADLIGHTS, WINDSCREEN & WINGLETS =====
  const fairingShape = new THREE.Shape();
  fairingShape.moveTo(-0.76, 0.12); // sharp nose tip
  fairingShape.lineTo(-0.56, 0.32); // brow
  fairingShape.lineTo(-0.24, 0.34); // tank join
  fairingShape.lineTo(-0.18, 0.06);
  fairingShape.lineTo(-0.46, -0.06);
  fairingShape.closePath();
  const fairingGeo = new THREE.ExtrudeGeometry(fairingShape, {
    depth: 0.42,
    bevelEnabled: true,
    bevelSize: 0.032,
    bevelThickness: 0.045,
    bevelSegments: 3,
  });
  fairingGeo.translate(0, 0, -0.21);
  fairingGeo.rotateY(-Math.PI / 2);
  const fairingMesh = new THREE.Mesh(fairingGeo, bodyMat);
  fairingMesh.castShadow = true;
  chassisGroup.add(fairingMesh);

  // Sculpted side fairing cheek blades (gives iconic broad front 3/4 silhouette)
  for (const s of [-1, 1]) {
    const sideBladeShape = new THREE.Shape();
    sideBladeShape.moveTo(-0.70, 0.11);
    sideBladeShape.lineTo(-0.48, 0.31);
    sideBladeShape.lineTo(-0.08, 0.24);
    sideBladeShape.lineTo(-0.12, -0.14);
    sideBladeShape.lineTo(-0.44, -0.15);
    sideBladeShape.closePath();
    const sbGeo = new THREE.ExtrudeGeometry(sideBladeShape, {
      depth: 0.04,
      bevelEnabled: true,
      bevelSize: 0.015,
      bevelThickness: 0.015,
      bevelSegments: 2,
    });
    sbGeo.rotateY(-Math.PI / 2);
    const sideBlade = new THREE.Mesh(sbGeo, bodyMat);
    sideBlade.position.set(s * 0.245, 0, 0);
    sideBlade.rotation.y = s * -0.16;
    sideBlade.rotation.z = s * -0.08;
    sideBlade.castShadow = true;
    chassisGroup.add(sideBlade);

    // Side fairing vent accent stripe
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.14, 0.22), accentMat);
    vent.position.set(s * 0.275, 0.08, -0.32);
    vent.rotation.x = 0.28;
    chassisGroup.add(vent);

    // Recessed dark headlight scoop cavity (matches reference screenshot!)
    const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.068, 0.08), new THREE.MeshStandardMaterial({ color: 0x050608, roughness: 0.85 }));
    scoop.position.set(s * 0.125, 0.19, -0.74);
    scoop.rotation.z = s * 0.18;
    scoop.rotation.y = s * 0.15;
    chassisGroup.add(scoop);

    // Subtle mirror stalks
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.018, 0.028), carbonMat);
    stalk.position.set(s * 0.27, 0.40, -0.50);
    stalk.rotation.z = s * 0.36;
    chassisGroup.add(stalk);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.042, 0.022), darkMetalMat);
    mirror.position.set(s * 0.35, 0.44, -0.50);
    chassisGroup.add(mirror);
  }

  // Dual LED Headlight projectors
  const headlightMats: THREE.MeshStandardMaterial[] = [];
  for (const s of [-1, 1]) {
    const hlMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xe0f2fe,
      emissiveIntensity: 3.2,
      roughness: 0.1,
    });
    headlightMats.push(hlMat);
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.024, 0.022), hlMat);
    hl.position.set(s * 0.125, 0.185, -0.778);
    hl.rotation.z = s * 0.18;
    hl.rotation.y = s * 0.15;
    chassisGroup.add(hl);
  }

  // Real directional SpotLight cone illuminating night highway road ahead
  const headlightSpot = new THREE.SpotLight(0xfff7ed, 0, 58, Math.PI / 5.5, 0.55, 1.3);
  headlightSpot.position.set(0, 0.22, -0.82);
  headlightSpot.target.position.set(0, -1.6, -24);
  chassisGroup.add(headlightSpot);
  chassisGroup.add(headlightSpot.target);

  // Tall double-bubble tinted windscreen
  const windGeo = new THREE.CylinderGeometry(0.20, 0.26, 0.42, 20, 1, true, Math.PI * 0.18, Math.PI * 0.64);
  windGeo.rotateY(Math.PI);
  const windMesh = new THREE.Mesh(windGeo, glassMat);
  windMesh.position.set(0, 0.43, -0.46);
  windMesh.rotation.x = 0.72;
  windMesh.renderOrder = 3;
  chassisGroup.add(windMesh);

  // Center ram-air brow ridge (gives sinister superbike face)
  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.055, 0.18), carbonMat);
  brow.position.set(0, 0.25, -0.72);
  brow.rotation.x = 0.35;
  chassisGroup.add(brow);

  // Aerodynamic carbon winglets (distinct styling per bike!)
  const wingW =
    spec.wingStyle === 'biplane'
      ? 0.22
      : spec.wingStyle === 'aggressive'
        ? 0.20
        : spec.wingStyle === 'carbon_gp'
          ? 0.19
          : spec.wingStyle === 'compact'
            ? 0.09
            : 0.16;
  for (const s of [-1, 1]) {
    const wingMat = spec.wingStyle === 'tricolor' ? accentMat : carbonMat;
    const upperWing = new THREE.Mesh(new THREE.BoxGeometry(wingW, 0.016, 0.13), wingMat);
    upperWing.position.set(s * (0.28 + wingW * 0.35), 0.14, -0.60);
    upperWing.rotation.z = s * -0.14;
    upperWing.rotation.x = 0.22;
    upperWing.castShadow = true;
    chassisGroup.add(upperWing);

    // Wing endplate
    const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.075, 0.13), carbonMat);
    endplate.position.set(s * (0.28 + wingW * 0.85), 0.145, -0.60);
    chassisGroup.add(endplate);

    // Lower biplane wing on aggressive/H2-R/Pantera/GP bikes
    if (spec.wingStyle === 'aggressive' || spec.wingStyle === 'biplane' || spec.wingStyle === 'carbon_gp') {
      const lowerWing = new THREE.Mesh(new THREE.BoxGeometry(wingW * 0.88, 0.015, 0.10), carbonMat);
      lowerWing.position.set(s * (0.27 + wingW * 0.3), -0.02, -0.56);
      lowerWing.rotation.z = s * -0.22;
      lowerWing.rotation.x = 0.18;
      chassisGroup.add(lowerWing);
    }
  }

  // ===== 6. LIVE COCKPIT TFT DASHBOARD =====
  const dashHousing = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.115, 0.032), darkMetalMat);
  dashHousing.position.set(0, 0.37, -0.45);
  dashHousing.rotation.x = -0.65;
  chassisGroup.add(dashHousing);

  const dashScreenGeo = new THREE.PlaneGeometry(0.195, 0.095);
  const dashScreenMat = new THREE.MeshBasicMaterial({
    map: dashboardTexture,
    toneMapped: false,
  });
  const dashboardMesh = new THREE.Mesh(dashScreenGeo, dashScreenMat);
  dashboardMesh.position.set(0, 0.373, -0.432);
  dashboardMesh.rotation.x = -0.65;
  chassisGroup.add(dashboardMesh);

  // ===== 7. FRONT STEERING FORK, TRIPLE CLAMP, HANDLEBARS & FRONT WHEEL =====
  const frontForkPivot = new THREE.Group();
  frontForkPivot.position.set(0, 0.25, -0.42);
  frontForkPivot.rotation.x = 0.36; // ~21° rake angle
  chassisGroup.add(frontForkPivot);

  // Upper & lower triple clamps
  const clampGeo = new THREE.BoxGeometry(0.26, 0.024, 0.075);
  const topClamp = new THREE.Mesh(clampGeo, darkMetalMat);
  topClamp.position.set(0, 0.12, -0.04);
  frontForkPivot.add(topClamp);
  const botClamp = new THREE.Mesh(clampGeo, darkMetalMat);
  botClamp.position.set(0, -0.04, -0.04);
  frontForkPivot.add(botClamp);

  // Anodized steering stem nut (iconic emerald/red/blue highlight seen in cockpit video!)
  const stemNut = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.028, 6), accentMat);
  stemNut.position.set(0, 0.135, -0.03);
  frontForkPivot.add(stemNut);

  // Anodized fork preload caps
  for (const s of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.02, 12), accentMat);
    cap.position.set(s * 0.105, 0.135, -0.045);
    frontForkPivot.add(cap);

    // Upper inverted USD fork tube
    const outerTube = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.024, 0.36, 12), forkMat);
    outerTube.position.set(s * 0.105, -0.05, -0.045);
    outerTube.castShadow = true;
    frontForkPivot.add(outerTube);
  }

  // Clip-on handlebars + rubber grips + levers + anchor objects for rider hands
  const handlebarLeftGrip = new THREE.Object3D();
  const handlebarRightGrip = new THREE.Object3D();
  for (const s of [-1, 1]) {
    const clipGroup = new THREE.Group();
    clipGroup.position.set(s * 0.12, 0.10, -0.02);
    clipGroup.rotation.y = s * -0.26;
    clipGroup.rotation.z = s * -0.14;
    frontForkPivot.add(clipGroup);

    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.21, 10), darkMetalMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.x = s * 0.10;
    clipGroup.add(bar);

    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.12, 12), seatMat);
    grip.rotation.z = Math.PI / 2;
    grip.position.x = s * 0.155;
    clipGroup.add(grip);

    // Brake/clutch lever blade
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.009, 0.014), chromeMat);
    lever.position.set(s * 0.145, -0.005, -0.042);
    lever.rotation.y = s * 0.15;
    clipGroup.add(lever);

    // Switchgear cube
    const sw = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.048, 0.045), darkMetalMat);
    sw.position.x = s * 0.08;
    clipGroup.add(sw);

    // Tiny starter/mode indicator dot
    const btn = new THREE.Mesh(
      new THREE.BoxGeometry(0.012, 0.012, 0.012),
      s === 1 ? brakeLightMat : accentMat,
    );
    btn.position.set(s * 0.08, 0.008, 0.025);
    clipGroup.add(btn);

    if (s === -1) {
      handlebarLeftGrip.position.set(s * 0.155, 0, 0);
      clipGroup.add(handlebarLeftGrip);
    } else {
      handlebarRightGrip.position.set(s * 0.155, 0, 0);
      clipGroup.add(handlebarRightGrip);
    }
  }

  // Lower sliding fork assembly + front wheel + sculpted fender
  const frontWheelLower = new THREE.Group();
  frontWheelLower.position.set(0, -0.49, -0.045);
  frontForkPivot.add(frontWheelLower);

  for (const s of [-1, 1]) {
    const stanchion = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.28, 12), chromeMat);
    stanchion.position.set(s * 0.105, 0.14, 0);
    frontWheelLower.add(stanchion);

    // Radial brake caliper
    const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.075, 0.065), darkMetalMat);
    caliper.position.set(s * 0.082, 0.01, 0.13);
    frontWheelLower.add(caliper);
  }

  // Front fender hugging the tire
  const fenderGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.155, 18, 1, true, -0.9, 1.8);
  fenderGeo.rotateZ(Math.PI / 2);
  const fenderMat = spec.id === 'aprilla_rsv4x' ? carbonMat : bodyMat;
  const fender = new THREE.Mesh(fenderGeo, fenderMat);
  fender.rotation.x = -0.36;
  fender.castShadow = true;
  frontWheelLower.add(fender);

  const frontWheelMesh = buildWheel(0.31, 0.128, spec.wheelColor, spec.accentColor, tex.tread, true);
  frontWheelLower.add(frontWheelMesh);

  // ===== 8. REAR SWINGARM, WHEEL & EXHAUST =====
  const rearSwingarmPivot = new THREE.Group();
  rearSwingarmPivot.position.set(0, -0.10, 0.14);
  chassisGroup.add(rearSwingarmPivot);

  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.075, 0.58), darkMetalMat);
    arm.position.set(s * 0.135, -0.06, 0.28);
    arm.rotation.x = 0.22;
    arm.castShadow = true;
    rearSwingarmPivot.add(arm);
  }
  const rearShock = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.26, 12), accentMat);
  rearShock.position.set(0, 0.05, 0.14);
  rearShock.rotation.x = 0.45;
  rearSwingarmPivot.add(rearShock);

  const rearWheelMesh = buildWheel(0.325, 0.195, spec.wheelColor, spec.accentColor, tex.tread, false);
  rearWheelMesh.position.set(0, -0.13, 0.58);
  rearSwingarmPivot.add(rearWheelMesh);

  // Exhaust system tailored per bike
  const pipeMat = new THREE.MeshStandardMaterial({
    color: 0x9aa3af,
    metalness: 0.94,
    roughness: 0.24,
  });
  let flamePos = new THREE.Vector3(0.24, 0.06, 0.86);
  if (spec.exhaustType === 'dual_high') {
    for (const s of [-1, 1]) {
      const can = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.48, 14), chromeMat);
      can.rotation.x = Math.PI / 2 - 0.24;
      can.position.set(s * 0.23, 0.02, 0.56);
      chassisGroup.add(can);
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.08, 14), carbonMat);
      tip.rotation.x = Math.PI / 2 - 0.24;
      tip.position.set(s * 0.23, 0.075, 0.80);
      chassisGroup.add(tip);
    }
    flamePos.set(0.23, 0.09, 0.88);
  } else if (spec.exhaustType === 'underbelly') {
    const bellyCan = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.34), pipeMat);
    bellyCan.position.set(0.11, -0.22, 0.18);
    chassisGroup.add(bellyCan);
    flamePos.set(0.16, -0.22, 0.42);
  } else if (spec.exhaustType === 'stubby_gp') {
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.036, 0.28, 14), carbonMat);
    can.rotation.x = Math.PI / 2 - 0.35;
    can.position.set(0.21, -0.06, 0.42);
    chassisGroup.add(can);
    flamePos.set(0.21, 0.0, 0.58);
  } else {
    // Classic side cannon (H2-R / BMW M1000RRX)
    const header = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.38, 10), pipeMat);
    header.rotation.x = Math.PI / 2 - 0.15;
    header.position.set(0.19, -0.14, 0.24);
    chassisGroup.add(header);
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.045, 0.48, 14), carbonMat);
    can.rotation.x = Math.PI / 2 - 0.26;
    can.position.set(0.24, 0.0, 0.58);
    can.castShadow = true;
    chassisGroup.add(can);
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.06, 14), chromeMat);
    tip.rotation.x = Math.PI / 2 - 0.26;
    tip.position.set(0.24, 0.065, 0.82);
    chassisGroup.add(tip);
    flamePos.set(0.24, 0.09, 0.90);
  }

  // Exhaust backfire / nitro flame cone
  const flameGeo = new THREE.ConeGeometry(0.055, 0.38, 12);
  flameGeo.rotateX(Math.PI / 2);
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const exhaustFlame = new THREE.Mesh(flameGeo, flameMat);
  exhaustFlame.position.copy(flamePos);
  chassisGroup.add(exhaustFlame);

  // ===== 9. FUNCTIONAL KICKSTAND =====
  const kickstandPivot = new THREE.Group();
  kickstandPivot.position.set(-0.18, -0.22, 0.06);
  chassisGroup.add(kickstandPivot);
  const standLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.01, 0.34, 8), darkMetalMat);
  standLeg.position.set(0, 0, 0.16);
  standLeg.rotation.x = Math.PI / 2;
  kickstandPivot.add(standLeg);
  const standFoot = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.012, 0.055), darkMetalMat);
  standFoot.position.set(0, 0, 0.33);
  kickstandPivot.add(standFoot);

  // Rider mount anchor (moves with chassis lean/pitch)
  const riderMount = new THREE.Group();
  riderMount.position.set(0, 0.24, 0.20);
  chassisGroup.add(riderMount);

  const dispose = () => {
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => {
          // Do not dispose shared textures
          if (m && m !== dashScreenMat) m.dispose();
        });
      }
    });
    dashScreenMat.dispose();
  };

  return {
    root,
    leanPivot,
    chassisGroup,
    frontForkPivot,
    frontWheelLower,
    frontWheelMesh,
    rearSwingarmPivot,
    rearWheelMesh,
    kickstandPivot,
    brakeLightMat,
    headlightMats,
    headlightSpot,
    exhaustFlame,
    dashboardMesh,
    handlebarLeftGrip,
    handlebarRightGrip,
    riderMount,
    dispose,
  };
}
