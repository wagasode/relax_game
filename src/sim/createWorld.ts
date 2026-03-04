import { CREATURE_CONFIGS, getCreatureVisual } from "../content/creatures";
import {
  FLOOR_Y,
  SOFT_MARGIN,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from "../content/environment";
import { clamp } from "../lib/math";
import { SeededRandom, createSeed } from "../lib/rng";
import { getInitialEventDelay, getAmbiencePhase } from "./pacing";
import type { BreakDuration, CreatureRuntime, SceneEventType, SimulationWorld, WorldState } from "./types";

const EVENT_TYPES: SceneEventType[] = [
  "pairSwim",
  "bubbleChase",
  "sunbeamGather",
  "driftToShade",
  "shrimpClimb",
];

function createCooldowns(): Record<SceneEventType, number> {
  return EVENT_TYPES.reduce(
    (cooldowns, type) => ({
      ...cooldowns,
      [type]: 0,
    }),
    {} as Record<SceneEventType, number>,
  );
}

function createCreature(
  configId: string,
  rng: SeededRandom,
): CreatureRuntime {
  const config = CREATURE_CONFIGS.find((entry) => entry.id === configId);

  if (!config) {
    throw new Error(`Unknown creature config: ${configId}`);
  }

  const visual = getCreatureVisual(configId);
  const depthMin = config.preferredDepth[0] * WORLD_HEIGHT;
  const depthMax = config.preferredDepth[1] * WORLD_HEIGHT;
  const bottomDweller = config.kind === "shrimp" || config.kind === "snail";
  const x = rng.range(SOFT_MARGIN + 40, WORLD_WIDTH - SOFT_MARGIN - 40);
  const y = bottomDweller
    ? rng.range(FLOOR_Y - 96, FLOOR_Y - 18)
    : rng.range(depthMin, depthMax);
  const initialTargetX = clamp(x + rng.range(-120, 120), SOFT_MARGIN, WORLD_WIDTH - SOFT_MARGIN);
  const initialTargetY = bottomDweller
    ? clamp(y + rng.range(-18, 18), FLOOR_Y - 110, FLOOR_Y - 10)
    : clamp(y + rng.range(-54, 54), depthMin, depthMax);
  const initialState =
    config.kind === "snail"
      ? "rest"
      : config.kind === "shrimp"
        ? rng.pick(["inspect", "nibble", "idle"] as const)
        : rng.pick(["cruise", "idle", "inspect"] as const);

  return {
    id: configId,
    configId,
    kind: config.kind,
    x,
    y,
    vx: rng.range(-14, 14),
    vy: rng.range(-8, 8),
    targetX: initialTargetX,
    targetY: initialTargetY,
    facing: rng.chance(0.5) ? 1 : -1,
    energy: rng.range(0.42, 0.92),
    sociability: rng.range(0.35, 0.98),
    currentState: initialState,
    previousState: initialState,
    stateTimeLeft: rng.range(3.5, 8.5),
    stateRepeatCount: 0,
    size: visual.scale,
    variation: rng.next(),
    bobPhase: rng.range(0, Math.PI * 2),
  };
}

export function createWorld(
  breakDuration: BreakDuration,
  seed = createSeed(),
): SimulationWorld {
  const rng = new SeededRandom(seed);
  const initialDelayRange = getInitialEventDelay(breakDuration);
  const creatures = CREATURE_CONFIGS.map((config) => createCreature(config.id, rng));

  return {
    seed,
    rngState: rng.state,
    width: WORLD_WIDTH,
    height: WORLD_HEIGHT,
    elapsedSec: 0,
    breakDuration,
    remainingSec: breakDuration,
    sessionStatus: "running",
    creatures,
    activeEvents: [],
    ambiencePhase: getAmbiencePhase(0, breakDuration, breakDuration),
    quietTimeSec: 0,
    eventBudget: 0.45,
    eventCooldowns: createCooldowns(),
    lastEventAt: -999,
    nextEventAt: rng.range(initialDelayRange[0], initialDelayRange[1]),
    totalInterestingMoments: 0,
  };
}

export function createPreviewWorld(
  breakDuration: BreakDuration,
  seed = createSeed(),
): SimulationWorld {
  const world = createWorld(breakDuration, seed);
  world.sessionStatus = "preview";
  world.eventBudget = 0.72;
  return world;
}

export function toWorldState(world: SimulationWorld): WorldState {
  return {
    seed: world.seed,
    elapsedSec: world.elapsedSec,
    breakDuration: world.breakDuration,
    remainingSec: world.remainingSec,
    sessionStatus: world.sessionStatus,
    creatures: world.creatures.map((creature) => ({ ...creature })),
    activeEvents: world.activeEvents.map((event) => ({ ...event })),
    ambiencePhase: world.ambiencePhase,
    eventBudget: world.eventBudget,
    totalInterestingMoments: world.totalInterestingMoments,
  };
}
