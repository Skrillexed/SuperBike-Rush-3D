import { LoadedCustomBikeSource } from './models/customBikeLoader';

const DB_NAME = 'superbike_rush_custom_bike';
const DB_VERSION = 1;
const STORE_NAME = 'bike';
const ACTIVE_KEY = 'active';

interface PersistedCustomBikeRecord {
  label: string;
  modelData: ArrayBuffer;
  isGltfJson: boolean;
  resourceFiles: { key: string; blob: Blob }[];
  extraTextureFiles: { name: string; blob: Blob }[];
  yawOffsetRad: number;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

/**
 * Persists the full imported 3D bike (model, .bin buffers, textures, and yaw flip angle)
 * in IndexedDB so large .glb/.zip/.gltf packs survive refreshes and quitting the game.
 */
export async function saveCustomBikeSource(source: LoadedCustomBikeSource): Promise<void> {
  try {
    const db = await openDb();
    const record: PersistedCustomBikeRecord = {
      label: source.label,
      modelData: source.modelData.slice(0),
      isGltfJson: source.isGltfJson,
      resourceFiles: Array.from(source.resourceFiles.entries()).map(([key, blob]) => ({
        key,
        blob,
      })),
      extraTextureFiles: source.extraTextureFiles.map((t) => ({ name: t.name, blob: t.blob })),
      yawOffsetRad: source.yawOffsetRad ?? 0,
    };
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record, ACTIVE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to save custom bike'));
    });
    db.close();
  } catch {
    // Silently ignore storage quota / private browsing errors
  }
}

export async function loadCustomBikeSource(): Promise<LoadedCustomBikeSource | null> {
  try {
    const db = await openDb();
    const record = await new Promise<PersistedCustomBikeRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(ACTIVE_KEY);
      req.onsuccess = () => resolve(req.result as PersistedCustomBikeRecord | undefined);
      req.onerror = () => reject(req.error ?? new Error('Failed to read custom bike'));
    });
    db.close();
    if (!record || !record.modelData) return null;

    const resourceFiles = new Map<string, Blob>();
    for (const entry of record.resourceFiles ?? []) {
      resourceFiles.set(entry.key, entry.blob);
    }

    return {
      label: record.label,
      modelData: record.modelData.slice(0),
      isGltfJson: Boolean(record.isGltfJson),
      resourceFiles,
      extraTextureFiles: record.extraTextureFiles ?? [],
      yawOffsetRad: typeof record.yawOffsetRad === 'number' ? record.yawOffsetRad : 0,
    };
  } catch {
    return null;
  }
}

export async function clearSavedCustomBike(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(ACTIVE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to clear custom bike'));
    });
    db.close();
  } catch {
    // ignore
  }
}
