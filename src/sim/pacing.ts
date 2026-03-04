import type { AmbiencePhase, BreakDuration } from "./types";

export function getAmbiencePhase(
  elapsedSec: number,
  remainingSec: number,
  duration: BreakDuration,
): AmbiencePhase {
  if (remainingSec <= 0) {
    return "ended";
  }

  const progress = elapsedSec / duration;

  if (progress < 0.12) {
    return "opening";
  }

  if (progress < 0.52) {
    return "settled";
  }

  if (progress < 0.82) {
    return "midway";
  }

  return "closing";
}

export function getInitialEventDelay(duration: BreakDuration): [number, number] {
  if (duration === 300) {
    return [10, 24];
  }

  if (duration === 900) {
    return [12, 28];
  }

  return [16, 34];
}

export function getNextEventDelay(
  duration: BreakDuration,
  phase: AmbiencePhase,
): [number, number] {
  if (duration === 300) {
    return phase === "closing" ? [64, 94] : [42, 76];
  }

  if (duration === 900) {
    return phase === "closing" ? [58, 88] : [44, 84];
  }

  return phase === "closing" ? [70, 110] : [54, 98];
}
