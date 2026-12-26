import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import JSZip from 'jszip';
import { BikeSpec } from '../types';
import { BuiltBike } from './bikeBuilder';
import { createContactShadowTexture } from '../textures';

export interface LoadedCustomBikeSource {
  label: string;
  modelData: ArrayBuffer;
  isGltfJson: boolean;
  /** Map of normalized lowercase paths and basenames -> Blob for .bin & texture files */
  resourceFiles: Map<string, Blob>;
  /** Any extra loose texture files selected alongside a .glb */
  extraTextureFiles: { name: string; blob: Blob }[];
  /** Optional user orientation adjustment in radians (e.g. Math.PI to flip 180°) */
  yawOffsetRad?: number;
}

export interface CustomBikeBuildResult {
  bike: BuiltBike;
  riggedParts: string[];
  textureCount: number;
}

const IMAGE_EXT_RE = /\.(png|jpe?g|webp|bmp|gif|avif)$/i;
const BIN_EXT_RE = /\.bin$/i;

function normalizePathKey(raw: string): string {
  let clean = raw.replace(/\\/g, '/').trim();
  // Strip query string / hash
  clean = clean.split('?')[0].split('#')[0];
  try {
    clean = decodeURIComponent(clean);
  } catch {
    // keep raw if malformed URI encoding
  }
  while (clean.startsWith('./')) clean = clean.slice(2);
  while (clean.startsWith('/')) clean = clean.slice(1);
  // Collapse redundant slashes and simple parent segments
  const parts: string[] = [];
  for (const seg of clean.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      parts.pop();
    } else {
      parts.push(seg);
    }
  }
  return parts.join('/').toLowerCase();
}

function getBaseName(pathStr: string): string {
  const norm = normalizePathKey(pathStr);
  const idx = norm.lastIndexOf('/');
  return idx >= 0 ? norm.slice(idx + 1) : norm;
}

function guessMimeType(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.bmp')) return 'image/bmp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.avif')) return 'image/avif';
  if (lower.endsWith('.bin')) return 'application/octet-stream';
  if (lower.endsWith('.gltf')) return 'model/gltf+json';
  if (lower.endsWith('.glb')) return 'model/gltf-binary';
  return 'application/octet-stream';
}

function addResourceEntry(map: Map<string, Blob>, rawPath: string, blob: Blob): void {
  const fullKey = normalizePathKey(rawPath);
  if (fullKey && !map.has(fullKey)) {
    map.set(fullKey, blob);
  }
  const baseKey = getBaseName(rawPath);
  if (baseKey && !map.has(baseKey)) {
    map.set(baseKey, blob);
  }
}

function lookupResource(map: Map<string, Blob>, requestedUrl: string): Blob | null {
  const fullKey = normalizePathKey(requestedUrl);
  if (!fullKey) return null;
  if (map.has(fullKey)) return map.get(fullKey)!;

  // Progressively strip leading directories (e.g. "models/textures/a.png" -> "textures/a.png")
  let slice = fullKey;
  while (slice.includes('/')) {
    slice = slice.slice(slice.indexOf('/') + 1);
    if (map.has(slice)) return map.get(slice)!;
  }

  // Final fallback: basename match ("textures/bike_diff.png" -> "bike_diff.png")
  const base = getBaseName(fullKey);
  if (base && map.has(base)) return map.get(base)!;

  return null;
}

/**
 * Accepts a .zip archive, a single .glb/.gltf file, or a multi-file selection
 * containing .gltf + .bin + texture images (.png/.jpg/.webp), and packages it
 * into a reusable LoadedCustomBikeSource with every external asset indexed.
 */
export async function resolveCustomBikeSource(
  filesInput: FileList | File[],
): Promise<LoadedCustomBikeSource> {
  const files = Array.from(filesInput);
  if (files.length === 0) {
    throw new Error('No file selected.');
  }

  const zipFile = files.find((f) => f.name.toLowerCase().endsWith('.zip'));
  if (zipFile) {
    const zip = await JSZip.loadAsync(await zipFile.arrayBuffer());
    const entries: { path: string; entry: JSZip.JSZipObject }[] = [];
    zip.forEach((relativePath, entry) => {
      if (entry.dir) return;
      if (relativePath.includes('__MACOSX/')) return;
      if (getBaseName(relativePath).startsWith('._')) return;
      entries.push({ path: relativePath, entry });
    });

    const glbEntry = entries.find((e) => e.path.toLowerCase().endsWith('.glb'));
    const gltfEntry = entries.find((e) => e.path.toLowerCase().endsWith('.gltf'));
    const modelEntry = glbEntry ?? gltfEntry;

    if (!modelEntry) {
      throw new Error('No .glb or .gltf bike model found inside that .zip file.');
    }

    const modelData = await modelEntry.entry.async('arraybuffer');
    const isGltfJson = modelEntry.path.toLowerCase().endsWith('.gltf');
    const resourceFiles = new Map<string, Blob>();
    const extraTextureFiles: { name: string; blob: Blob }[] = [];

    for (const item of entries) {
      if (item === modelEntry) continue;
      if (!IMAGE_EXT_RE.test(item.path) && !BIN_EXT_RE.test(item.path)) continue;
      const bytes = await item.entry.async('arraybuffer');
      const blob = new Blob([bytes], { type: guessMimeType(item.path) });
      addResourceEntry(resourceFiles, item.path, blob);
      if (IMAGE_EXT_RE.test(item.path)) {
        extraTextureFiles.push({ name: getBaseName(item.path), blob });
      }
    }

    return {
      label: zipFile.name,
      modelData,
      isGltfJson,
      resourceFiles,
      extraTextureFiles,
    };
  }

  // Loose single or multi-file selection
  const glbFile = files.find((f) => f.name.toLowerCase().endsWith('.glb'));
  const gltfFile = files.find((f) => f.name.toLowerCase().endsWith('.gltf'));
  const modelFile = glbFile ?? gltfFile;

  if (!modelFile) {
    throw new Error('Select a .zip pack, a .glb file, or a .gltf file together with its textures.');
  }

  const modelData = await modelFile.arrayBuffer();
  const isGltfJson = modelFile.name.toLowerCase().endsWith('.gltf');
  const resourceFiles = new Map<string, Blob>();
  const extraTextureFiles: { name: string; blob: Blob }[] = [];

  for (const f of files) {
    if (f === modelFile) continue;
    const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
    const typedBlob = f.type ? f : new Blob([await f.arrayBuffer()], { type: guessMimeType(f.name) });
    addResourceEntry(resourceFiles, rel, typedBlob);
    if (f.name !== rel) {
      addResourceEntry(resourceFiles, f.name, typedBlob);
    }
    if (IMAGE_EXT_RE.test(f.name)) {
      extraTextureFiles.push({ name: f.name, blob: typedBlob });
    }
  }

  return {
    label: modelFile.name,
    modelData,
    isGltfJson,
    resourceFiles,
    extraTextureFiles,
  };
}

function classifyTextureSlot(
  filename: string,
): 'map' | 'normalMap' | 'roughnessMap' | 'metalnessMap' | 'emissiveMap' | 'aoMap' {
  const n = filename.toLowerCase();
  if (/normal|nrm|_norm\b/.test(n)) return 'normalMap';
  if (/rough/.test(n)) return 'roughnessMap';
  if (/metal/.test(n)) return 'metalnessMap';
  if (/emissive|emit|glow/.test(n)) return 'emissiveMap';
  if (/\bao\b|occlusion|ambient/.test(n)) return 'aoMap';
  return 'map';
}

function loadTextureFromBlob(blob: Blob, anisotropy: number, isColor: boolean): Promise<THREE.Texture> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const loader = new THREE.TextureLoader();
    loader.load(
      url,
      (tex) => {
        URL.revokeObjectURL(url);
        tex.flipY = false; // glTF UV convention
        tex.anisotropy = anisotropy;
        tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        tex.needsUpdate = true;
        resolve(tex);
      },
      undefined,
      () => {
        URL.revokeObjectURL(url);
        reject(new Error('Failed to decode texture image.'));
      },
    );
  });
}

/**
 * Applies user-selected texture image files (.png/.jpg/.webp) onto an active
 * custom bike's materials based on filename hints (albedo/normal/rough/metal/etc).
 */
export async function applyTexturesToBikeRoot(
  bikeRoot: THREE.Object3D,
  files: { name: string; blob: Blob }[],
  anisotropy = 4,
  overwriteExisting = true,
): Promise<number> {
  if (files.length === 0) return 0;

  const loadedBySlot = new Map<
    'map' | 'normalMap' | 'roughnessMap' | 'metalnessMap' | 'emissiveMap' | 'aoMap',
    THREE.Texture
  >();

  for (const f of files) {
    if (!IMAGE_EXT_RE.test(f.name)) continue;
    const slot = classifyTextureSlot(f.name);
    if (loadedBySlot.has(slot)) continue;
    const isColor = slot === 'map' || slot === 'emissiveMap';
    try {
      const tex = await loadTextureFromBlob(f.blob, anisotropy, isColor);
      loadedBySlot.set(slot, tex);
    } catch {
      // skip unreadable image file
    }
  }

  if (loadedBySlot.size === 0) return 0;

  const applied = new Set<THREE.Texture>();
  bikeRoot.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    if (obj.name === 'custom_bike_helper') return;
    const mesh = obj as THREE.Mesh;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      const std = mat as THREE.MeshStandardMaterial;
      if (!std || !('isMeshStandardMaterial' in std)) continue;
      for (const [slot, tex] of loadedBySlot.entries()) {
        if (!overwriteExisting && std[slot]) continue;
        std[slot] = tex;
        if (slot === 'emissiveMap') {
          std.emissive.setHex(0xffffff);
          std.emissiveIntensity = Math.max(std.emissiveIntensity, 1.5);
        }
        if (slot === 'map') {
          std.color.setHex(0xffffff);
        }
        std.needsUpdate = true;
        applied.add(tex);
      }
    }
  });

  // Dispose any decoded texture that wasn't applied to any material
  for (const tex of loadedBySlot.values()) {
    if (!applied.has(tex)) tex.dispose();
  }

  return applied.size;
}

function wrapGroupInCenteredPivot(
  targets: THREE.Object3D[],
  anchorBox: THREE.Box3,
  parentForPivot: THREE.Object3D,
): THREE.Group {
  parentForPivot.updateWorldMatrix(true, true);

  const worldCenter = new THREE.Vector3();
  anchorBox.getCenter(worldCenter);

  const localCenter = parentForPivot.worldToLocal(worldCenter.clone());
  const pivot = new THREE.Group();
  pivot.position.copy(localCenter);
  parentForPivot.add(pivot);

  for (const t of targets) {
    t.updateWorldMatrix(true, false);
    pivot.attach(t);
  }
  return pivot;
}

function matchesAny(name: string, patterns: RegExp[]): boolean {
  return patterns.some((p) => p.test(name));
}

const FRONT_WHEEL_PATTERNS = [
  /front.*(wheel|tire|tyre|rim|roue|rueda)/i,
  /(wheel|tire|tyre|rim|roue|rueda).*front/i,
  /wheel[_-]?f(?![a-z])/i,
  /(?<![a-z])f[_-]?wheel/i,
  /(?<![a-z])fr[_-]?wheel/i,
  /avant.*roue|roue.*avant/i,
  /delanter.*rueda|rueda.*delanter/i,
  /vorderrad/i,
];

const REAR_WHEEL_PATTERNS = [
  /(rear|back).*(wheel|tire|tyre|rim|roue|rueda)/i,
  /(wheel|tire|tyre|rim|roue|rueda).*(rear|back)/i,
  /wheel[_-]?r(?![a-z])/i,
  /(?<![a-z])r[_-]?wheel/i,
  /(?<![a-z])rr[_-]?wheel/i,
  /arrier.*roue|roue.*arrier/i,
  /traser.*rueda|rueda.*traser/i,
  /hinterrad/i,
];

const GENERIC_WHEEL_PATTERNS = [
  /wheel/i,
  /tire/i,
  /tyre/i,
  /\brim\b/i,
  /spoke/i,
  /roue/i,
  /rueda/i,
];

const NON_SPIN_PART_PATTERNS = [
  /caliper/i,
  /fork/i,
  /fender/i,
  /mudguard/i,
  /swingarm/i,
  /chain/i,
  /exhaust/i,
  /muffler/i,
  /shock/i,
  /frame/i,
  /fairing/i,
  /body/i,
  /tank/i,
  /seat/i,
  /headlight/i,
  /taillight/i,
  /mirror/i,
  /handlebar/i,
  /cockpit/i,
  /dash/i,
  /stand/i,
];

const FORK_PATTERNS = [
  /handlebar/i,
  /fork/i,
  /triple.*clamp/i,
  /steering/i,
  /clip.?on/i,
];

const KICKSTAND_PATTERNS = [/kickstand/i, /side.?stand/i, /\bstand\b/i];

/**
 * Parses a LoadedCustomBikeSource (.zip, .glb, or .gltf + .bin + textures),
 * resolves all external texture & binary URLs via LoadingManager Blob URLs,
 * normalizes scale/orientation/ground contact, and auto-rigs named parts.
 */
export function buildCustomBikeFromSource(
  source: LoadedCustomBikeSource,
  _spec: BikeSpec,
  _dashTexture: THREE.Texture,
  anisotropy = 4,
): Promise<CustomBikeBuildResult> {
  return new Promise((resolve, reject) => {
    const createdBlobUrls = new Map<string, string>();
    const cleanupUrls = () => {
      for (const u of createdBlobUrls.values()) {
        URL.revokeObjectURL(u);
      }
      createdBlobUrls.clear();
    };

    const manager = new THREE.LoadingManager();
    manager.setURLModifier((url) => {
      if (url.startsWith('blob:') || url.startsWith('data:')) {
        return url;
      }
      const key = normalizePathKey(url);
      if (createdBlobUrls.has(key)) {
        return createdBlobUrls.get(key)!;
      }
      const blob = lookupResource(source.resourceFiles, url);
      if (blob) {
        const blobUrl = URL.createObjectURL(blob);
        createdBlobUrls.set(key, blobUrl);
        return blobUrl;
      }
      return url;
    });

    const loader = new GLTFLoader(manager);
    // Pass a cloned ArrayBuffer for .glb or decoded UTF-8 text for .gltf
    const parseInput: ArrayBuffer | string = source.isGltfJson
      ? new TextDecoder().decode(source.modelData)
      : source.modelData.slice(0);

    loader.parse(
      parseInput,
      '',
      async (gltf) => {
        try {
          const riggedParts: string[] = [];
          const model = gltf.scene;
          model.name = 'custom_imported_bike';

          const importedMeshes: THREE.Mesh[] = [];
          const disposedMats = new Set<THREE.Material>();
          const disposedTexs = new Set<THREE.Texture>();
          const seenTextures = new Set<THREE.Texture>();

          // Enable shadows and balanced PBR response on all imported meshes
          model.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              const mesh = obj as THREE.Mesh;
              importedMeshes.push(mesh);
              mesh.castShadow = true;
              mesh.receiveShadow = true;
              const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
              for (const m of mats) {
                const std = m as THREE.MeshStandardMaterial;
                if (!std) continue;
                if (typeof std.envMapIntensity === 'number') {
                  std.envMapIntensity = 1.15;
                }
                for (const tex of [
                  std.map,
                  std.normalMap,
                  std.roughnessMap,
                  std.metalnessMap,
                  std.emissiveMap,
                  std.aoMap,
                ]) {
                  if (tex) {
                    seenTextures.add(tex);
                    tex.anisotropy = anisotropy;
                    tex.needsUpdate = true;
                  }
                }
              }
            }
          });

          // If the model had no textures embedded/linked and loose textures were provided, apply them!
          let extraAppliedCount = 0;
          if (seenTextures.size === 0 && source.extraTextureFiles.length > 0) {
            extraAppliedCount = await applyTexturesToBikeRoot(
              model,
              source.extraTextureFiles,
              anisotropy,
              false,
            );
          }

          // Measure raw bounds and auto-orient longest horizontal axis along -Z/+Z
          const rawBox = new THREE.Box3().setFromObject(model);
          const rawSize = new THREE.Vector3();
          const rawCenter = new THREE.Vector3();
          rawBox.getSize(rawSize);
          rawBox.getCenter(rawCenter);

          if (rawSize.lengthSq() < 1e-6) {
            cleanupUrls();
            reject(new Error('Imported 3D model is empty.'));
            return;
          }

          const normalizeGroup = new THREE.Group();
          normalizeGroup.add(model);

          // Rotate 90° around Y if bike length lies along X instead of Z
          let autoYaw = 0;
          if (rawSize.x > rawSize.z * 1.15) {
            autoYaw = Math.PI / 2;
          }
          model.rotation.y = autoYaw;
          normalizeGroup.updateMatrixWorld(true);

          // Auto-flip 180° if named front/rear wheels indicate the bike is facing +Z (backwards)
          let probeFront: THREE.Object3D | null = null;
          let probeRear: THREE.Object3D | null = null;
          model.traverse((obj) => {
            if (!obj.name || obj === model) return;
            if (!probeFront && matchesAny(obj.name, FRONT_WHEEL_PATTERNS)) probeFront = obj;
            else if (!probeRear && matchesAny(obj.name, REAR_WHEEL_PATTERNS)) probeRear = obj;
          });
          if (probeFront && probeRear) {
            const fc = new THREE.Box3().setFromObject(probeFront).getCenter(new THREE.Vector3());
            const rc = new THREE.Box3().setFromObject(probeRear).getCenter(new THREE.Vector3());
            if (fc.z > rc.z) {
              autoYaw += Math.PI;
            }
          }

          // Apply any manual user flip/rotation offset before scaling & rigging
          model.rotation.y = autoYaw + (source.yawOffsetRad ?? 0);
          normalizeGroup.updateMatrixWorld(true);

          // Scale uniformly to ~2.08m superbike length
          const alignedBox = new THREE.Box3().setFromObject(normalizeGroup);
          const alignedSize = new THREE.Vector3();
          alignedBox.getSize(alignedSize);

          const lengthScale = alignedSize.z > 0.01 ? 2.08 / alignedSize.z : 1;
          const heightScale = alignedSize.y > 0.01 ? 1.18 / alignedSize.y : 1;
          const uniformScale = Math.min(lengthScale, heightScale * 1.25);
          normalizeGroup.scale.setScalar(uniformScale);
          normalizeGroup.updateMatrixWorld(true);

          // Center horizontally on X/Z and place bottom of tires cleanly at y = 0
          const finalBox = new THREE.Box3().setFromObject(normalizeGroup);
          const finalCenter = new THREE.Vector3();
          finalBox.getCenter(finalCenter);
          normalizeGroup.position.set(
            -finalCenter.x,
            -finalBox.min.y,
            -finalCenter.z,
          );
          normalizeGroup.updateMatrixWorld(true);

          // Standard BuiltBike rig hierarchy matching bikeBuilder.ts
          const root = new THREE.Group();
          root.name = 'custom_superbike_root';

          // Soft grounded contact shadow underneath the imported bike
          const shadowTex = createContactShadowTexture();
          const shadowMat = new THREE.MeshBasicMaterial({
            map: shadowTex,
            transparent: true,
            opacity: 0.72,
            depthWrite: false,
          });
          const shadowMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 2.55), shadowMat);
          shadowMesh.name = 'custom_bike_helper';
          shadowMesh.rotation.x = -Math.PI / 2;
          shadowMesh.position.y = 0.015;
          root.add(shadowMesh);

          const leanPivot = new THREE.Group();
          root.add(leanPivot);

          const chassisGroup = new THREE.Group();
          chassisGroup.position.set(0, 0.56, 0);
          leanPivot.add(chassisGroup);

          normalizeGroup.position.y -= 0.56;
          chassisGroup.add(normalizeGroup);
          root.updateMatrixWorld(true);

          // Default empty rig pivots
          const frontForkPivot = new THREE.Group();
          frontForkPivot.position.set(0, 0.36, -0.56);
          chassisGroup.add(frontForkPivot);

          const frontWheelLower = new THREE.Group();
          frontWheelLower.position.set(0, -0.49, 0);
          frontForkPivot.add(frontWheelLower);

          let frontWheelMesh = new THREE.Group();
          frontWheelLower.add(frontWheelMesh);

          const rearSwingarmPivot = new THREE.Group();
          rearSwingarmPivot.position.set(0, -0.18, 0.25);
          chassisGroup.add(rearSwingarmPivot);

          let rearWheelMesh = new THREE.Group();
          rearSwingarmPivot.add(rearWheelMesh);

          const kickstandPivot = new THREE.Group();
          kickstandPivot.position.set(-0.18, -0.32, 0.05);
          chassisGroup.add(kickstandPivot);

          // Compute world bounds for every imported mesh so we can rig complete wheel assemblies
          interface MeshInfo {
            mesh: THREE.Mesh;
            box: THREE.Box3;
            size: THREE.Vector3;
            center: THREE.Vector3;
            namePath: string;
          }
          const meshInfos: MeshInfo[] = importedMeshes.map((mesh) => {
            mesh.updateWorldMatrix(true, false);
            const box = new THREE.Box3().setFromObject(mesh);
            const size = new THREE.Vector3();
            const center = new THREE.Vector3();
            box.getSize(size);
            box.getCenter(center);
            let namePath = mesh.name || '';
            let p = mesh.parent;
            while (p && p !== model && p !== normalizeGroup) {
              if (p.name) namePath = `${p.name}/${namePath}`;
              p = p.parent;
            }
            return { mesh, box, size, center, namePath };
          });

          const isWheelSized = (info: MeshInfo) =>
            info.size.y >= 0.34 &&
            info.size.y <= 0.80 &&
            info.size.z >= 0.34 &&
            info.size.z <= 0.80 &&
            info.size.y / Math.max(0.001, info.size.z) >= 0.72 &&
            info.size.y / Math.max(0.001, info.size.z) <= 1.38 &&
            info.size.x <= info.size.z * 0.82 &&
            Math.abs(info.center.x) < 0.22;

          const findAnchorWheel = (half: 'front' | 'rear'): MeshInfo | null => {
            const zMatch = (c: THREE.Vector3) => (half === 'front' ? c.z < -0.25 : c.z > 0.25);
            const namedPatterns = half === 'front' ? FRONT_WHEEL_PATTERNS : REAR_WHEEL_PATTERNS;

            // 1. Prefer explicitly named front/rear wheel meshes that are wheel-sized
            const named = meshInfos.filter(
              (info) =>
                !matchesAny(info.namePath, NON_SPIN_PART_PATTERNS) &&
                matchesAny(info.namePath, namedPatterns) &&
                zMatch(info.center) &&
                info.size.y >= 0.18 &&
                info.size.z >= 0.18 &&
                info.size.y <= 0.85 &&
                info.size.z <= 0.85,
            );
            if (named.length > 0) {
              named.sort((a, b) => b.size.y * b.size.z - a.size.y * a.size.z);
              return named[0];
            }

            // 2. Next prefer generic "wheel/tire/rim" names in the right half
            const generic = meshInfos.filter(
              (info) =>
                !matchesAny(info.namePath, NON_SPIN_PART_PATTERNS) &&
                matchesAny(info.namePath, GENERIC_WHEEL_PATTERNS) &&
                zMatch(info.center) &&
                info.size.y >= 0.25 &&
                info.size.z >= 0.25 &&
                info.size.y <= 0.85 &&
                info.size.z <= 0.85,
            );
            if (generic.length > 0) {
              generic.sort((a, b) => b.size.y * b.size.z - a.size.y * a.size.z);
              return generic[0];
            }

            // 3. Geometric fallback: detect circular tire/wheel meshes touching ground
            const geoCandidates = meshInfos.filter(
              (info) =>
                !matchesAny(info.namePath, NON_SPIN_PART_PATTERNS) &&
                zMatch(info.center) &&
                isWheelSized(info) &&
                info.box.min.y < 0.18,
            );
            if (geoCandidates.length > 0) {
              geoCandidates.sort((a, b) => {
                const aScore = (1 - Math.abs(1 - a.size.y / a.size.z)) * a.size.y;
                const bScore = (1 - Math.abs(1 - b.size.y / b.size.z)) * b.size.y;
                return bScore - aScore;
              });
              return geoCandidates[0];
            }
            return null;
          };

          const collectWheelAssembly = (
            anchor: MeshInfo,
            claimed: Set<THREE.Object3D>,
          ): THREE.Object3D[] => {
            const parts: THREE.Object3D[] = [];
            for (const info of meshInfos) {
              if (claimed.has(info.mesh)) continue;
              if (info.mesh !== anchor.mesh && matchesAny(info.namePath, NON_SPIN_PART_PATTERNS)) {
                continue;
              }
              const dy = Math.abs(info.center.y - anchor.center.y);
              const dz = Math.abs(info.center.z - anchor.center.z);
              const dx = Math.abs(info.center.x - anchor.center.x);
              const fitsWheel =
                info.size.y <= Math.max(0.80, anchor.size.y * 1.12) &&
                info.size.z <= Math.max(0.80, anchor.size.z * 1.12) &&
                info.size.x <= 0.48;
              if (info.mesh === anchor.mesh || (dy < 0.14 && dz < 0.14 && dx < 0.24 && fitsWheel)) {
                parts.push(info.mesh);
                claimed.add(info.mesh);
              }
            }
            return parts;
          };

          const claimedMeshes = new Set<THREE.Object3D>();

          // Search for named kickstand / fork objects first (before wheels detach from them)
          let foundFork: THREE.Object3D | null = null;
          let foundKickstand: THREE.Object3D | null = null;
          normalizeGroup.traverse((obj) => {
            if (!obj.name || obj === normalizeGroup || obj === model) return;
            if (!foundFork && matchesAny(obj.name, FORK_PATTERNS)) {
              foundFork = obj;
            } else if (!foundKickstand && matchesAny(obj.name, KICKSTAND_PATTERNS)) {
              foundKickstand = obj;
            }
          });

          const rearAnchor = findAnchorWheel('rear');
          if (rearAnchor) {
            const rearParts = collectWheelAssembly(rearAnchor, claimedMeshes);
            if (rearParts.length > 0) {
              rearSwingarmPivot.remove(rearWheelMesh);
              rearWheelMesh = wrapGroupInCenteredPivot(rearParts, rearAnchor.box, rearSwingarmPivot);
              riggedParts.push('Rear Wheel');
            }
          }

          if (foundFork) {
            const forkObj = foundFork as THREE.Object3D;
            const fBox = new THREE.Box3().setFromObject(forkObj);
            const fCenter = new THREE.Vector3();
            fBox.getCenter(fCenter);
            const localF = chassisGroup.worldToLocal(fCenter.clone());
            frontForkPivot.position.copy(localF);
            frontForkPivot.attach(forkObj);
            riggedParts.push('Front Fork/Bars');
          }

          const frontAnchor = findAnchorWheel('front');
          if (frontAnchor) {
            const frontParts = collectWheelAssembly(frontAnchor, claimedMeshes);
            if (frontParts.length > 0) {
              frontWheelLower.remove(frontWheelMesh);
              frontWheelMesh = wrapGroupInCenteredPivot(frontParts, frontAnchor.box, frontWheelLower);
              riggedParts.push('Front Wheel');
            }
          }

          if (foundKickstand) {
            const standObj = foundKickstand as THREE.Object3D;
            const sBox = new THREE.Box3().setFromObject(standObj);
            const topPivot = new THREE.Vector3(
              (sBox.min.x + sBox.max.x) * 0.5,
              sBox.max.y,
              (sBox.min.z + sBox.max.z) * 0.5,
            );
            const localS = chassisGroup.worldToLocal(topPivot.clone());
            kickstandPivot.position.copy(localS);
            kickstandPivot.attach(standObj);
            riggedParts.push('Kickstand');
          }

          // Keep custom imported bike 100% pure: no artificial speedometer, brake light, or exhaust flame meshes attached.
          const brakeLightMat = new THREE.MeshStandardMaterial({ color: 0xdc2626 });

          // Invisible night road headlight beam (no visible mesh added to the model)
          const headlightSpot = new THREE.SpotLight(0xf8fafc, 6, 48, Math.PI / 5, 0.6, 1.15);
          headlightSpot.position.set(0, 0.26, -0.92);
          headlightSpot.target.position.set(0, -0.5, -18);
          chassisGroup.add(headlightSpot, headlightSpot.target);

          // Unattached dummy refs purely to satisfy the shared BuiltBike interface
          const flameMat = new THREE.MeshBasicMaterial({ visible: false });
          const exhaustFlame = new THREE.Mesh(new THREE.BufferGeometry(), flameMat);
          const dashDummyMat = new THREE.MeshBasicMaterial({ visible: false });
          const dashboardMesh = new THREE.Mesh(new THREE.BufferGeometry(), dashDummyMat);

          const handlebarLeftGrip = new THREE.Object3D();
          handlebarLeftGrip.position.set(-0.34, 0.36, -0.34);
          const handlebarRightGrip = new THREE.Object3D();
          handlebarRightGrip.position.set(0.34, 0.36, -0.34);
          frontForkPivot.add(handlebarLeftGrip, handlebarRightGrip);

          const riderMount = new THREE.Group();
          riderMount.position.set(0, 0.36, 0.14);
          chassisGroup.add(riderMount);

          const dispose = () => {
            cleanupUrls();
            for (const m of importedMeshes) {
              m.geometry?.dispose();
              const mats = Array.isArray(m.material) ? m.material : [m.material];
              for (const mat of mats) {
                if (!mat || disposedMats.has(mat)) continue;
                disposedMats.add(mat);
                const std = mat as THREE.MeshStandardMaterial;
                for (const tex of [
                  std.map,
                  std.normalMap,
                  std.roughnessMap,
                  std.metalnessMap,
                  std.emissiveMap,
                  std.aoMap,
                ]) {
                  if (tex && !disposedTexs.has(tex)) {
                    disposedTexs.add(tex);
                    tex.dispose();
                  }
                }
                mat.dispose();
              }
            }
            shadowMesh.geometry.dispose();
            shadowMat.dispose();
            shadowTex.dispose();
            brakeLightMat.dispose();
            exhaustFlame.geometry.dispose();
            flameMat.dispose();
            dashboardMesh.geometry.dispose();
            dashDummyMat.dispose();
          };

          resolve({
            bike: {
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
              headlightMats: [],
              headlightSpot,
              exhaustFlame,
              dashboardMesh,
              handlebarLeftGrip,
              handlebarRightGrip,
              riderMount,
              dispose,
            },
            riggedParts,
            textureCount: seenTextures.size + extraAppliedCount,
          });
        } catch (err) {
          cleanupUrls();
          reject(err instanceof Error ? err : new Error('Failed to rig imported 3D bike.'));
        }
      },
      (error) => {
        cleanupUrls();
        reject(
          error instanceof Error
            ? error
            : new Error('Could not parse model. Try selecting the .zip pack, .glb, or .gltf + .bin + textures together.'),
        );
      },
    );
  });
}
