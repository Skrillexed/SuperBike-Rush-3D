import * as THREE from 'three';
import { RiderConfig } from '../types';
import { createGalaxySuitTexture } from '../textures';

export interface BuiltRider {
  root: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArmGroup: THREE.Group;
  rightArmGroup: THREE.Group;
  updateConfig: (cfg: RiderConfig) => void;
  setPose: (pose: 'standing' | 'riding' | 'tucked' | 'cockpit' | 'peg_stand') => void;
  setWalkCycle: (phase: number, strength: number) => void;
  dispose: () => void;
}

let sharedGalaxyTex: THREE.CanvasTexture | null = null;

function getVisorColor(tint: RiderConfig['visorTint']): { color: number; metal: number; op: number } {
  switch (tint) {
    case 'clear':
      return { color: 0xcbd5e1, metal: 0.25, op: 0.42 };
    case 'iridium_blue':
      return { color: 0x38bdf8, metal: 0.96, op: 0.92 };
    case 'iridium_red':
      return { color: 0xf43f5e, metal: 0.96, op: 0.92 };
    default:
      return { color: 0x0e1116, metal: 0.85, op: 0.96 };
  }
}

export function buildRider(config: RiderConfig, anisotropy = 4): BuiltRider {
  if (!sharedGalaxyTex) sharedGalaxyTex = createGalaxySuitTexture(anisotropy);

  const root = new THREE.Group();
  root.name = 'superbike_rider';

  const suitMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(config.suitPrimaryColor),
    roughness: 0.58,
    metalness: 0.14,
  });
  const suitAccentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(config.suitAccentColor),
    roughness: 0.42,
    metalness: 0.22,
  });
  const helmetMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(config.helmetColor),
    roughness: 0.16,
    metalness: 0.55,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: 0x0e1116,
    roughness: 0.06,
    metalness: 0.88,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.95,
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(config.gloveColor),
    roughness: 0.65,
    metalness: 0.15,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(config.bootColor),
    roughness: 0.45,
    metalness: 0.3,
  });
  const knuckleMat = new THREE.MeshStandardMaterial({
    color: 0x16191f,
    roughness: 0.28,
    metalness: 0.72,
  });

  // Pelvis / Hips
  const hips = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.22), suitMat);
  hips.position.set(0, 0.96, 0);
  hips.castShadow = true;
  root.add(hips);

  // Legs (Left & Right)
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.12, 0.92, 0);
  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.12, 0.92, 0);
  root.add(leftLegPivot, rightLegPivot);

  const legLowerLeft = new THREE.Group();
  const legLowerRight = new THREE.Group();
  for (const [pivot, lower, s] of [
    [leftLegPivot, legLowerLeft, -1],
    [rightLegPivot, legLowerRight, 1],
  ] as const) {
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.28, 6, 12), suitMat);
    thigh.position.set(0, -0.22, 0);
    thigh.castShadow = true;
    pivot.add(thigh);

    const kneeSlider = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 0.06), suitAccentMat);
    kneeSlider.position.set(s * 0.065, -0.38, -0.05);
    pivot.add(kneeSlider);

    lower.position.set(0, -0.44, 0);
    pivot.add(lower);

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.26, 6, 12), suitMat);
    shin.position.set(0, -0.18, 0);
    shin.castShadow = true;
    lower.add(shin);

    // Boot
    const bootUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.07, 0.22, 12), bootMat);
    bootUpper.position.set(0, -0.30, 0);
    lower.add(bootUpper);
    const bootFoot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.26), bootMat);
    bootFoot.position.set(0, -0.42, -0.06);
    bootFoot.castShadow = true;
    lower.add(bootFoot);
    const toeSlider = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.035, 0.06), suitAccentMat);
    toeSlider.position.set(s * 0.055, -0.43, -0.14);
    lower.add(toeSlider);
  }

  // Torso group
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 1.04, 0);
  root.add(torsoGroup);

  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.185, 0.28, 8, 16), suitMat);
  chest.scale.set(1.06, 1, 0.72);
  chest.position.set(0, 0.26, 0);
  chest.castShadow = true;
  torsoGroup.add(chest);

  // Chest racing chevron accent panel
  const chestStripe = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.09, 0.27), suitAccentMat);
  chestStripe.position.set(0, 0.34, -0.01);
  torsoGroup.add(chestStripe);

  // Aero back speed hump
  const hump = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.22, 6, 12), suitAccentMat);
  hump.position.set(0, 0.34, 0.14);
  hump.rotation.x = 0.22;
  hump.castShadow = true;
  torsoGroup.add(hump);

  // Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.072, 0.10, 12), knuckleMat);
  neck.position.set(0, 0.50, 0);
  torsoGroup.add(neck);

  // Helmet / Head group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.62, 0);
  torsoGroup.add(headGroup);

  const helmetShell = new THREE.Mesh(new THREE.SphereGeometry(0.145, 20, 16), helmetMat);
  helmetShell.scale.set(0.94, 1.0, 1.12);
  helmetShell.castShadow = true;
  headGroup.add(helmetShell);

  const chinBar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.14), helmetMat);
  chinBar.position.set(0, -0.07, -0.10);
  headGroup.add(chinBar);

  // Aero rear helmet spoiler
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.032, 0.12), suitAccentMat);
  spoiler.position.set(0, 0.055, 0.15);
  spoiler.rotation.x = -0.35;
  headGroup.add(spoiler);

  // Curved visor
  const visorGeo = new THREE.CylinderGeometry(0.146, 0.142, 0.105, 20, 1, true, Math.PI * 0.68, Math.PI * 0.64);
  const visor = new THREE.Mesh(visorGeo, visorMat);
  visor.position.set(0, 0.01, -0.025);
  headGroup.add(visor);

  // Arms & Gloves
  const leftArmGroup = new THREE.Group();
  leftArmGroup.position.set(-0.24, 0.42, 0);
  const rightArmGroup = new THREE.Group();
  rightArmGroup.position.set(0.24, 0.42, 0);
  torsoGroup.add(leftArmGroup, rightArmGroup);

  const leftForearm = new THREE.Group();
  const rightForearm = new THREE.Group();
  for (const [arm, forearm, s] of [
    [leftArmGroup, leftForearm, -1],
    [rightArmGroup, rightForearm, 1],
  ] as const) {
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 12), suitAccentMat);
    arm.add(shoulder);

    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.22, 6, 10), suitMat);
    upperArm.position.set(0, -0.15, 0);
    upperArm.castShadow = true;
    arm.add(upperArm);

    forearm.position.set(0, -0.29, 0);
    arm.add(forearm);

    const lowerArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.20, 6, 10), suitMat);
    lowerArm.position.set(0, -0.13, 0);
    lowerArm.castShadow = true;
    forearm.add(lowerArm);

    // Glove cuff + hand + knuckle armor
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.048, 0.09, 10), gloveMat);
    cuff.position.set(0, -0.22, 0);
    forearm.add(cuff);
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.11, 0.058), gloveMat);
    palm.position.set(0, -0.30, -0.01);
    forearm.add(palm);
    const knuckles = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.032, 0.035), knuckleMat);
    knuckles.position.set(0, -0.285, -0.038);
    forearm.add(knuckles);
    const accentBand = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.018, 0.062), suitAccentMat);
    accentBand.position.set(0, -0.24, 0);
    accentBand.rotation.z = s * 0.12;
    forearm.add(accentBand);
  }

  const updateConfig = (cfg: RiderConfig) => {
    helmetMat.color.set(cfg.helmetColor);
    const v = getVisorColor(cfg.visorTint);
    visorMat.color.setHex(v.color);
    visorMat.metalness = v.metal;
    visorMat.opacity = v.op;
    visorMat.needsUpdate = true;

    if (cfg.suitStyle === 'galaxy_limited' && sharedGalaxyTex) {
      suitMat.color.set(0xffffff);
      suitMat.map = sharedGalaxyTex;
      suitMat.roughness = 0.42;
      suitMat.metalness = 0.3;
    } else if (cfg.suitStyle === 'stealth_carbon') {
      suitMat.color.set(cfg.suitPrimaryColor);
      suitMat.map = null;
      suitMat.roughness = 0.38;
      suitMat.metalness = 0.35;
    } else {
      suitMat.color.set(cfg.suitPrimaryColor);
      suitMat.map = null;
      suitMat.roughness = 0.62;
      suitMat.metalness = 0.12;
    }
    suitMat.needsUpdate = true;

    suitAccentMat.color.set(cfg.suitAccentColor);
    gloveMat.color.set(cfg.gloveColor);
    bootMat.color.set(cfg.bootColor);
    spoiler.visible = cfg.helmetStyle !== 'street_fighter';
    hump.visible = cfg.suitStyle !== 'stealth_carbon';
  };

  const setPose = (pose: 'standing' | 'riding' | 'tucked' | 'cockpit' | 'peg_stand') => {
    if (pose === 'standing') {
      root.position.set(0, 0, 0);
      torsoGroup.visible = true;
      headGroup.visible = true;
      hips.visible = true;
      leftLegPivot.visible = true;
      rightLegPivot.visible = true;

      torsoGroup.rotation.set(0, 0, 0);
      headGroup.rotation.set(0, 0, 0);
      leftLegPivot.rotation.set(0, 0, -0.04);
      rightLegPivot.rotation.set(0, 0, 0.04);
      legLowerLeft.rotation.set(0, 0, 0);
      legLowerRight.rotation.set(0, 0, 0);
      leftArmGroup.rotation.set(0.08, 0, -0.14);
      rightArmGroup.rotation.set(0.08, 0, 0.14);
      leftForearm.rotation.set(0.22, 0, 0);
      rightForearm.rotation.set(0.22, 0, 0);
    } else if (pose === 'peg_stand') {
      // Standing upright on the bike footpegs/seat while moving!
      root.position.set(0, -0.58, 0.08);
      torsoGroup.visible = true;
      headGroup.visible = true;
      hips.visible = true;
      leftLegPivot.visible = true;
      rightLegPivot.visible = true;

      torsoGroup.rotation.set(-0.14, 0, 0);
      headGroup.rotation.set(0.14, 0, 0);
      leftLegPivot.rotation.set(0.32, -0.08, -0.14);
      rightLegPivot.rotation.set(0.32, 0.08, 0.14);
      legLowerLeft.rotation.set(-0.46, 0, 0);
      legLowerRight.rotation.set(-0.46, 0, 0);
      leftArmGroup.rotation.set(0.24, 0.06, -0.46);
      rightArmGroup.rotation.set(0.24, -0.06, 0.46);
      leftForearm.rotation.set(0.38, -0.12, 0);
      rightForearm.rotation.set(0.38, 0.12, 0);
    } else if (pose === 'riding' || pose === 'tucked') {
      const isTuck = pose === 'tucked';
      root.position.set(0, isTuck ? -1.08 : -1.02, 0.14);
      torsoGroup.visible = true;
      headGroup.visible = true;
      hips.visible = true;
      leftLegPivot.visible = true;
      rightLegPivot.visible = true;

      torsoGroup.rotation.set(isTuck ? -1.02 : -0.72, 0, 0);
      headGroup.rotation.set(isTuck ? 0.90 : 0.62, 0, 0);
      leftLegPivot.rotation.set(1.08, 0.10, -0.22);
      rightLegPivot.rotation.set(1.08, -0.10, 0.22);
      legLowerLeft.rotation.set(-1.52, 0, 0);
      legLowerRight.rotation.set(-1.52, 0, 0);
      leftArmGroup.rotation.set(isTuck ? 1.55 : 1.38, 0.08, -0.14);
      rightArmGroup.rotation.set(isTuck ? 1.55 : 1.38, -0.08, 0.14);
      leftForearm.rotation.set(isTuck ? 0.68 : 0.56, 0.18, 0);
      rightForearm.rotation.set(isTuck ? 0.68 : 0.56, -0.18, 0);
    } else {
      // Cockpit view: hide head & torso so camera never clips inside helmet,
      // keep gloved hands & forearms visibly gripping the clip-on bars!
      root.position.set(0, -1.06, 0.12);
      torsoGroup.visible = true;
      chest.visible = false;
      chestStripe.visible = false;
      hump.visible = false;
      neck.visible = false;
      headGroup.visible = false;
      hips.visible = false;
      leftLegPivot.visible = false;
      rightLegPivot.visible = false;

      torsoGroup.rotation.set(-0.78, 0, 0);
      leftArmGroup.rotation.set(1.36, 0.08, -0.14);
      rightArmGroup.rotation.set(1.36, -0.08, 0.14);
      leftForearm.rotation.set(0.54, 0.18, 0);
      rightForearm.rotation.set(0.54, -0.18, 0);
      return;
    }

    chest.visible = true;
    chestStripe.visible = true;
    hump.visible = true;
    neck.visible = true;
  };

  const setWalkCycle = (phase: number, strength: number) => {
    const s = Math.max(0, Math.min(1, strength));
    const swing = Math.sin(phase) * 0.42 * s;
    const kneeL = Math.max(0, Math.sin(phase)) * 0.48 * s;
    const kneeR = Math.max(0, -Math.sin(phase)) * 0.48 * s;
    leftLegPivot.rotation.set(swing, 0, -0.04);
    rightLegPivot.rotation.set(-swing, 0, 0.04);
    legLowerLeft.rotation.set(-kneeL, 0, 0);
    legLowerRight.rotation.set(-kneeR, 0, 0);
    leftArmGroup.rotation.set(0.08 - swing * 0.65, 0, -0.14);
    rightArmGroup.rotation.set(0.08 + swing * 0.65, 0, 0.14);
    leftForearm.rotation.set(0.22 + Math.abs(swing) * 0.25, 0, 0);
    rightForearm.rotation.set(0.22 + Math.abs(swing) * 0.25, 0, 0);
    torsoGroup.rotation.set(-0.05 * s, Math.sin(phase) * 0.05 * s, 0);
  };

  updateConfig(config);
  setPose('standing');

  const dispose = () => {
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry.dispose();
      }
    });
    suitMat.dispose();
    suitAccentMat.dispose();
    helmetMat.dispose();
    visorMat.dispose();
    gloveMat.dispose();
    bootMat.dispose();
    knuckleMat.dispose();
  };

  return {
    root,
    torsoGroup,
    headGroup,
    leftArmGroup,
    rightArmGroup,
    updateConfig,
    setPose,
    setWalkCycle,
    dispose,
  };
}
