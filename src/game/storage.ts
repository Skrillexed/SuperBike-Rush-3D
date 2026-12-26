import { DEFAULT_PROGRESS } from './data';
import { PersistentProgress } from './types';

const STORAGE_KEY = 'superbike_rush_3d_progress_v1';

export function loadProgress(): PersistentProgress {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_PROGRESS);
    const parsed = JSON.parse(raw) as Partial<PersistentProgress>;
    return {
      selectedBikeId: parsed.selectedBikeId ?? DEFAULT_PROGRESS.selectedBikeId,
      unlockedBikes: Array.isArray(parsed.unlockedBikes)
        ? Array.from(new Set([...DEFAULT_PROGRESS.unlockedBikes, ...parsed.unlockedBikes]))
        : [...DEFAULT_PROGRESS.unlockedBikes],
      rider: {
        ...DEFAULT_PROGRESS.rider,
        ...(parsed.rider ?? {}),
      },
      settings: {
        ...DEFAULT_PROGRESS.settings,
        ...(parsed.settings ?? {}),
      },
      totalDistanceKm:
        typeof parsed.totalDistanceKm === 'number' ? parsed.totalDistanceKm : 0,
      bestSpeedKmh: typeof parsed.bestSpeedKmh === 'number' ? parsed.bestSpeedKmh : 0,
      bestHighwayScore:
        typeof parsed.bestHighwayScore === 'number' ? parsed.bestHighwayScore : 0,
      bestTimeTrialSec:
        typeof parsed.bestTimeTrialSec === 'number' ? parsed.bestTimeTrialSec : null,
      bestCircuitLapSec:
        typeof parsed.bestCircuitLapSec === 'number' ? parsed.bestCircuitLapSec : null,
    };
  } catch {
    return structuredClone(DEFAULT_PROGRESS);
  }
}

export function saveProgress(progress: PersistentProgress): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors
  }
}
