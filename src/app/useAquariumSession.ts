import { useCallback, useEffect, useRef, useState, startTransition } from "react";
import { createSoundscape, type Soundscape } from "../audio/soundscape";
import { createSeed } from "../lib/rng";
import {
  createPreviewWorld,
  createWorld,
  toWorldState,
  updateWorld,
  type BreakDuration,
  type SimulationWorld,
  type WorldState,
} from "../sim";
import {
  loadStoredPreferences,
  saveStoredPreferences,
  type StoredPreferences,
} from "./storage";

const FIXED_STEP = 1 / 15;
const SNAPSHOT_INTERVAL = 1 / 30;

export interface AquariumSessionController {
  world: WorldState;
  selectedDuration: BreakDuration;
  soundEnabled: boolean;
  totalViewedSec: number;
  startSession: (duration: BreakDuration) => void;
  restartSession: () => void;
  returnToMenu: () => void;
  toggleSound: () => void;
}

export function useAquariumSession(): AquariumSessionController {
  const [preferences, setPreferences] = useState<StoredPreferences>(() =>
    loadStoredPreferences(),
  );
  const preferencesRef = useRef(preferences);
  const worldRef = useRef<SimulationWorld>(
    createPreviewWorld(preferences.lastBreakDuration, preferences.lastSeed),
  );
  const [world, setWorld] = useState<WorldState>(() => toWorldState(worldRef.current));
  const audioRef = useRef<Soundscape | null>(null);
  const viewedAccumulatorRef = useRef(0);
  const endTonePlayedRef = useRef(false);

  const commitPreferences = useCallback(
    (next: StoredPreferences) => {
      preferencesRef.current = next;
      setPreferences(next);
      saveStoredPreferences(next);
    },
    [],
  );

  const publishWorld = useCallback((nextWorld: SimulationWorld) => {
    startTransition(() => {
      setWorld(toWorldState(nextWorld));
    });
  }, []);

  const syncSound = useCallback(async (enabled: boolean) => {
    try {
      await audioRef.current?.setEnabled(enabled);
    } catch {
      // Audio can be blocked until a user gesture; the toggle/start button will retry later.
    }
  }, []);

  const replaceWorld = useCallback(
    (nextWorld: SimulationWorld) => {
      worldRef.current = nextWorld;
      endTonePlayedRef.current = false;
      publishWorld(nextWorld);
    },
    [publishWorld],
  );

  const startSession = useCallback(
    (duration: BreakDuration) => {
      const seed = createSeed();
      const nextWorld = createWorld(duration, seed);
      replaceWorld(nextWorld);

      commitPreferences({
        ...preferencesRef.current,
        lastBreakDuration: duration,
        lastSeed: seed,
      });

      if (preferencesRef.current.soundEnabled) {
        void syncSound(true);
      }
    },
    [commitPreferences, replaceWorld, syncSound],
  );

  const restartSession = useCallback(() => {
    startSession(worldRef.current.breakDuration);
  }, [startSession]);

  const returnToMenu = useCallback(() => {
    replaceWorld(createPreviewWorld(preferencesRef.current.lastBreakDuration, createSeed()));
  }, [replaceWorld]);

  const toggleSound = useCallback(() => {
    const nextEnabled = !preferencesRef.current.soundEnabled;
    commitPreferences({
      ...preferencesRef.current,
      soundEnabled: nextEnabled,
    });
    void syncSound(nextEnabled);
  }, [commitPreferences, syncSound]);

  useEffect(() => {
    const soundscape = createSoundscape();
    audioRef.current = soundscape;

    if (preferencesRef.current.soundEnabled) {
      void syncSound(true);
    }

    return () => {
      soundscape.dispose();
      audioRef.current = null;
    };
  }, [syncSound]);

  useEffect(() => {
    let frameHandle = 0;
    let lastTimestamp = performance.now();
    let stepAccumulator = 0;
    let snapshotAccumulator = 0;
    let persistAccumulator = 0;

    const frame = (timestamp: number) => {
      const deltaSec = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
      lastTimestamp = timestamp;
      stepAccumulator += deltaSec;
      snapshotAccumulator += deltaSec;
      persistAccumulator += deltaSec;

      while (stepAccumulator >= FIXED_STEP) {
        const worldBefore = worldRef.current;
        const wasRunning = worldBefore.sessionStatus === "running";
        updateWorld(worldBefore, FIXED_STEP);

        if (wasRunning) {
          viewedAccumulatorRef.current += FIXED_STEP;
        }

        if (
          wasRunning &&
          worldBefore.sessionStatus === "ended" &&
          !endTonePlayedRef.current
        ) {
          endTonePlayedRef.current = true;
          void audioRef.current?.playEndTone();
        }

        if (worldBefore.sessionStatus !== "ended") {
          endTonePlayedRef.current = false;
        }

        stepAccumulator -= FIXED_STEP;
      }

      if (snapshotAccumulator >= SNAPSHOT_INTERVAL) {
        publishWorld(worldRef.current);
        snapshotAccumulator = 0;
      }

      if (persistAccumulator >= 1) {
        if (viewedAccumulatorRef.current > 0) {
          commitPreferences({
            ...preferencesRef.current,
            totalViewedSec: preferencesRef.current.totalViewedSec + viewedAccumulatorRef.current,
            lastSeed: worldRef.current.seed,
          });
          viewedAccumulatorRef.current = 0;
        }

        persistAccumulator = 0;
      }

      frameHandle = window.requestAnimationFrame(frame);
    };

    frameHandle = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(frameHandle);

      if (viewedAccumulatorRef.current > 0) {
        saveStoredPreferences({
          ...preferencesRef.current,
          totalViewedSec: preferencesRef.current.totalViewedSec + viewedAccumulatorRef.current,
          lastSeed: worldRef.current.seed,
        });
      }
    };
  }, [commitPreferences, publishWorld]);

  return {
    world,
    selectedDuration: preferences.lastBreakDuration,
    soundEnabled: preferences.soundEnabled,
    totalViewedSec: preferences.totalViewedSec,
    startSession,
    restartSession,
    returnToMenu,
    toggleSound,
  };
}
