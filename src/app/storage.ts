import { createSeed } from "../lib/rng";
import type { BreakDuration } from "../sim";

const STORAGE_KEY = "relax-aquarium.preferences.v1";

export interface StoredPreferences {
  soundEnabled: boolean;
  lastBreakDuration: BreakDuration;
  lastSeed: number;
  totalViewedSec: number;
}

export const DEFAULT_PREFERENCES: StoredPreferences = {
  soundEnabled: false,
  lastBreakDuration: 300,
  lastSeed: createSeed(),
  totalViewedSec: 0,
};

export function loadStoredPreferences(): StoredPreferences {
  if (typeof window === "undefined") {
    return DEFAULT_PREFERENCES;
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return DEFAULT_PREFERENCES;
    }

    const parsed = JSON.parse(raw) as Partial<StoredPreferences>;
    const duration = parsed.lastBreakDuration;

    return {
      soundEnabled: Boolean(parsed.soundEnabled),
      lastBreakDuration:
        duration === 300 || duration === 900 || duration === 1800
          ? duration
          : DEFAULT_PREFERENCES.lastBreakDuration,
      lastSeed:
        typeof parsed.lastSeed === "number" && Number.isFinite(parsed.lastSeed)
          ? parsed.lastSeed
          : DEFAULT_PREFERENCES.lastSeed,
      totalViewedSec:
        typeof parsed.totalViewedSec === "number" && Number.isFinite(parsed.totalViewedSec)
          ? parsed.totalViewedSec
          : 0,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function saveStoredPreferences(preferences: StoredPreferences): void {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
  } catch {
    // Ignore storage failures and keep the ambient experience uninterrupted.
  }
}
