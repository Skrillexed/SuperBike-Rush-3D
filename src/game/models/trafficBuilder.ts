import * as THREE from 'three';
import { createContactShadowTexture } from '../textures';

let sharedVehicleShadowTex: THREE.CanvasTexture | null = null;

export type TrafficVehicleKind = 'sedan' | 'coupe' | 'pickup' | 'truck' | 'bike';

export interface TrafficVehicle {
  group: THREE.Group;
  kind: TrafficVehicleKind;
  wheels: THREE.Mesh[];
  laneIndex: number;
  targetLaneIndex: number;
  laneXOffset: number;
  roadZ: number; // world-relative Z ahead/behind player
  speedMs: number;
  baseSpeedMs: number;
  halfWidth: number;
  halfLength: number;
  nearMissAwarded: boolean;
  isRacer?: boolean;
  brakeLightMat: THREE.MeshBasicMaterial;
}

const CAR_COLORS = [
  0x1e3a8a, // deep blue
  0x991b1b, // crimson
  0x374151, // slate grey
  0xd1d5db, // silver
  0x065f46, // forest green
  0x111827, // jet black
  0x0284c7, // azure blue
  0xb45309, // bronze
  0xf8fafc, // white
];

export function buildTrafficVehicle(
  kind: TrafficVehicleKind,
  isNight: boolean,
  customColor?: number,
): {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  halfWidth: number;
  halfLength: number;
  brakeLightMat: THREE.MeshBasicMaterial;
} {
  if (!sharedVehicleShadowTex) sharedVehicleShadowTex = createContactShadowTexture();
  const group = new THREE.Group();
  const wheels: THREE.Mesh[] = [];
  const color = customColor ?? CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)];

  // Soft grounded contact shadow underneath vehicle
  const shW = kind === 'bike' ? 1.1 : kind === 'truck' ? 3.2 : 2.55;
  const shL = kind === 'bike' ? 2.4 : kind === 'truck' ? 9.4 : 5.6;
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(shW, shL).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: sharedVehicleShadowTex,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    }),
  );
  shadowPlane.position.y = 0.025;
  group.add(shadowPlane);

  const bodyMat = new THREE.MeshStandardMaterial({
    color,
    metalness: kind === 'truck' ? 0.18 : 0.62,
    roughness: kind === 'truck' ? 0.65 : 0.28,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.9,
    roughness: 0.15,
  });
  const wheelMat = new THREE.MeshStandardMaterial({
    color: 0x16181c,
    roughness: 0.88,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xbec4ce,
    metalness: 0.85,
    roughness: 0.25,
  });
  const headlightMat = new THREE.MeshBasicMaterial({
    color: isNight ? 0xfff8dc : 0xe2e8f0,
  });
  const brakeLightMat = new THREE.MeshBasicMaterial({
    color: isNight ? 0xff2233 : 0xdc2626,
  });

  let halfWidth = 0.95;
  let halfLength = 2.25;

  const addWheel = (x: number, y: number, z: number, r: number, w: number) => {
    const g = new THREE.CylinderGeometry(r, r, w, 14);
    g.rotateZ(Math.PI / 2);
    const m = new THREE.Mesh(g, wheelMat);
    m.position.set(x, y, z);
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.55, r * 0.55, w + 0.02, 10).rotateZ(Math.PI / 2),
      rimMat,
    );
    m.add(hub);
    group.add(m);
    wheels.push(m);
  };

  if (kind === 'sedan' || kind === 'coupe') {
    const bodyH = kind === 'coupe' ? 0.48 : 0.58;
    const len = kind === 'coupe' ? 4.2 : 4.5;
    halfWidth = 0.94;
    halfLength = len * 0.5;

    const lower = new THREE.Mesh(new THREE.BoxGeometry(1.86, bodyH, len), bodyMat);
    lower.position.y = 0.58;
    lower.castShadow = true;
    lower.receiveShadow = true;
    group.add(lower);

    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.62, kind === 'coupe' ? 0.46 : 0.56, len * 0.54),
      bodyMat,
    );
    cabin.position.set(0, 0.58 + bodyH * 0.5 + 0.24, 0.25);
    cabin.castShadow = true;
    group.add(cabin);

    const windows = new THREE.Mesh(
      new THREE.BoxGeometry(1.65, kind === 'coupe' ? 0.36 : 0.44, len * 0.48),
      glassMat,
    );
    windows.position.set(0, 0.58 + bodyH * 0.5 + 0.24, 0.25);
    group.add(windows);

    // Headlights (front -Z) & Taillights (rear +Z)
    for (const s of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.05), headlightMat);
      hl.position.set(s * 0.64, 0.62, -halfLength - 0.01);
      group.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.15, 0.05), brakeLightMat);
      tl.position.set(s * 0.64, 0.64, halfLength + 0.01);
      group.add(tl);
    }

    addWheel(-0.88, 0.34, -1.35, 0.34, 0.24);
    addWheel(0.88, 0.34, -1.35, 0.34, 0.24);
    addWheel(-0.88, 0.34, 1.35, 0.34, 0.24);
    addWheel(0.88, 0.34, 1.35, 0.34, 0.24);
  } else if (kind === 'pickup') {
    halfWidth = 1.02;
    halfLength = 2.65;
    const lower = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.68, 5.2), bodyMat);
    lower.position.y = 0.72;
    lower.castShadow = true;
    group.add(lower);

    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.68, 2.0), bodyMat);
    cab.position.set(0, 1.36, -0.55);
    cab.castShadow = true;
    group.add(cab);

    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.91, 0.50, 1.72), glassMat);
    glass.position.set(0, 1.38, -0.55);
    group.add(glass);

    const bedInterior = new THREE.Mesh(
      new THREE.BoxGeometry(1.76, 0.15, 2.2),
      new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.92 }),
    );
    bedInterior.position.set(0, 1.02, 1.35);
    group.add(bedInterior);

    for (const s of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 0.05), headlightMat);
      hl.position.set(s * 0.74, 0.78, -2.62);
      group.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.05), brakeLightMat);
      tl.position.set(s * 0.88, 0.80, 2.62);
      group.add(tl);
    }

    addWheel(-0.98, 0.42, -1.6, 0.42, 0.28);
    addWheel(0.98, 0.42, -1.6, 0.42, 0.28);
    addWheel(-0.98, 0.42, 1.55, 0.42, 0.28);
    addWheel(0.98, 0.42, 1.55, 0.42, 0.28);
  } else if (kind === 'truck') {
    halfWidth = 1.25;
    halfLength = 4.2;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.25, 1.95, 2.1), bodyMat);
    cab.position.set(0, 1.45, -2.95);
    cab.castShadow = true;
    group.add(cab);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.78, 0.08), glassMat);
    windshield.position.set(0, 1.88, -3.99);
    group.add(windshield);

    const cargo = new THREE.Mesh(
      new THREE.BoxGeometry(2.42, 2.75, 5.8),
      new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.72, metalness: 0.1 }),
    );
    cargo.position.set(0, 1.95, 1.15);
    cargo.castShadow = true;
    group.add(cargo);

    for (const s of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.06), headlightMat);
      hl.position.set(s * 0.82, 0.72, -4.02);
      group.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.20, 0.06), brakeLightMat);
      tl.position.set(s * 0.88, 0.72, 4.06);
      group.add(tl);
    }

    addWheel(-1.12, 0.48, -2.85, 0.48, 0.32);
    addWheel(1.12, 0.48, -2.85, 0.48, 0.32);
    addWheel(-1.12, 0.48, 1.7, 0.48, 0.34);
    addWheel(1.12, 0.48, 1.7, 0.48, 0.34);
    addWheel(-1.12, 0.48, 2.9, 0.48, 0.34);
    addWheel(1.12, 0.48, 2.9, 0.48, 0.34);
  } else {
    // AI Motorcycle (used in Highway traffic AND Circuit Racing rivals!)
    halfWidth = 0.42;
    halfLength = 1.05;
    const fairing = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.42, 1.35), bodyMat);
    fairing.position.set(0, 0.72, -0.1);
    fairing.castShadow = true;
    group.add(fairing);

    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.28, 0.44), bodyMat);
    nose.position.set(0, 0.84, -0.68);
    nose.rotation.x = 0.35;
    group.add(nose);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.48), bodyMat);
    tail.position.set(0, 0.90, 0.65);
    tail.rotation.x = -0.25;
    group.add(tail);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.05), brakeLightMat);
    tl.position.set(0, 0.92, 0.90);
    group.add(tl);

    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.05), headlightMat);
    hl.position.set(0, 0.82, -0.90);
    group.add(hl);

    // Simplified tucked rider silhouette
    const torso = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.17, 0.32, 6, 10),
      new THREE.MeshStandardMaterial({ color: 0x181b22, roughness: 0.65 }),
    );
    torso.position.set(0, 1.15, 0.12);
    torso.rotation.x = -0.68;
    torso.castShadow = true;
    group.add(torso);

    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.145, 14, 12),
      new THREE.MeshStandardMaterial({ color, roughness: 0.2, metalness: 0.5 }),
    );
    helmet.position.set(0, 1.40, -0.14);
    helmet.castShadow = true;
    group.add(helmet);

    addWheel(0, 0.31, -0.70, 0.31, 0.13);
    addWheel(0, 0.32, 0.68, 0.32, 0.19);
  }

  return { group, wheels, halfWidth, halfLength, brakeLightMat };
}
