import { getCreatureConfig } from "../content/creatures";
import {
  EVENT_FOCUS,
  FLOOR_Y,
  SOFT_MARGIN,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from "../content/environment";
import { clamp, distance, lerp } from "../lib/math";
import { SeededRandom } from "../lib/rng";
import { assignTargetForState, getStateDuration, selectNextState } from "./behavior";
import { getAmbiencePhase, getNextEventDelay } from "./pacing";
import type {
  BehaviorState,
  CreatureRuntime,
  SceneEvent,
  SceneEventType,
  SimulationWorld,
} from "./types";

const STATE_SPEED: Record<BehaviorState, number> = {
  idle: 0.25,
  cruise: 1,
  inspect: 0.58,
  nibble: 0.34,
  rest: 0.08,
  social: 0.94,
  dart: 1.7,
};

const EVENT_COST: Record<SceneEventType, number> = {
  pairSwim: 0.92,
  bubbleChase: 0.88,
  sunbeamGather: 0.96,
  driftToShade: 0.72,
  shrimpClimb: 0.82,
};

const EVENT_COOLDOWN: Record<SceneEventType, number> = {
  pairSwim: 38,
  bubbleChase: 42,
  sunbeamGather: 52,
  driftToShade: 44,
  shrimpClimb: 64,
};

function updateWorldTiming(world: SimulationWorld, dt: number): void {
  world.elapsedSec += dt;

  if (world.sessionStatus === "running") {
    world.remainingSec = Math.max(0, world.remainingSec - dt);

    if (world.remainingSec <= 0) {
      world.sessionStatus = "ended";
    }
  }

  world.ambiencePhase = getAmbiencePhase(
    world.elapsedSec,
    world.remainingSec,
    world.breakDuration,
  );
}

function updateCooldowns(world: SimulationWorld, dt: number): void {
  for (const type of Object.keys(world.eventCooldowns) as SceneEventType[]) {
    world.eventCooldowns[type] = Math.max(0, world.eventCooldowns[type] - dt);
  }

  world.activeEvents = world.activeEvents.filter(
    (event) => world.elapsedSec - event.startAt < event.duration,
  );

  const activeIds = new Set(world.activeEvents.map((event) => event.id));
  for (const creature of world.creatures) {
    if (creature.currentEventId && !activeIds.has(creature.currentEventId)) {
      delete creature.currentEventId;
    }
  }
}

function currentEventForCreature(
  creature: CreatureRuntime,
  world: SimulationWorld,
): SceneEvent | undefined {
  return world.activeEvents.find((event) => event.id === creature.currentEventId);
}

function budgetGrowth(world: SimulationWorld, dt: number): number {
  if (world.sessionStatus === "ended") {
    return -dt * 0.02;
  }

  const base =
    world.breakDuration === 300
      ? 0.022
      : world.breakDuration === 900
        ? 0.018
        : 0.015;
  const quietBoost = Math.min(0.055, (world.quietTimeSec / 60) * 0.055);
  const openingBoost = world.elapsedSec < 25 ? 0.038 : 0;
  const closingPenalty = world.ambiencePhase === "closing" ? 0.008 : 0;

  return dt * (base + quietBoost + openingBoost - closingPenalty);
}

function chooseEventType(world: SimulationWorld, rng: SeededRandom): SceneEventType | null {
  const availableSchool = world.creatures.filter(
    (creature) =>
      creature.kind === "schoolFish" &&
      !creature.currentEventId &&
      creature.y < FLOOR_Y - 90,
  );
  const availableFish = world.creatures.filter(
    (creature) =>
      (creature.kind === "schoolFish" || creature.kind === "soloFish") &&
      !creature.currentEventId,
  );
  const shrimp = world.creatures.find(
    (creature) => creature.kind === "shrimp" && !creature.currentEventId,
  );

  const weighted: Array<{ item: SceneEventType; weight: number }> = [];

  if (availableSchool.length >= 2 && world.eventCooldowns.pairSwim <= 0) {
    weighted.push({
      item: "pairSwim",
      weight: world.elapsedSec < 35 ? 1.45 : 1.12,
    });
  }

  if (availableFish.length >= 1 && world.eventCooldowns.bubbleChase <= 0) {
    weighted.push({
      item: "bubbleChase",
      weight: world.ambiencePhase === "closing" ? 0.54 : 0.96,
    });
  }

  if (availableFish.length >= 2 && world.eventCooldowns.sunbeamGather <= 0) {
    weighted.push({
      item: "sunbeamGather",
      weight: world.ambiencePhase === "midway" ? 1.16 : 0.9,
    });
  }

  if (availableFish.length >= 1 && world.eventCooldowns.driftToShade <= 0) {
    weighted.push({
      item: "driftToShade",
      weight: world.ambiencePhase === "closing" ? 1.12 : 0.7,
    });
  }

  if (shrimp && world.eventCooldowns.shrimpClimb <= 0) {
    weighted.push({
      item: "shrimpClimb",
      weight: world.elapsedSec > 45 ? 0.78 : 0.55,
    });
  }

  if (weighted.length === 0) {
    return null;
  }

  return rng.weighted(weighted);
}

function participantsForEvent(
  type: SceneEventType,
  world: SimulationWorld,
  rng: SeededRandom,
): string[] {
  const availableSchool = world.creatures.filter(
    (creature) => creature.kind === "schoolFish" && !creature.currentEventId,
  );
  const availableFish = world.creatures.filter(
    (creature) =>
      (creature.kind === "schoolFish" || creature.kind === "soloFish") &&
      !creature.currentEventId,
  );

  switch (type) {
    case "pairSwim": {
      const first = rng.pick(availableSchool);
      const rest = availableSchool.filter((creature) => creature.id !== first.id);
      const second = rng.pick(rest);
      return [first.id, second.id];
    }
    case "bubbleChase":
      return [rng.pick(availableFish).id];
    case "sunbeamGather": {
      const first = rng.pick(availableFish);
      const secondPool = availableFish.filter((creature) => creature.id !== first.id);
      const second = rng.pick(secondPool);
      return [first.id, second.id];
    }
    case "driftToShade":
      return [rng.pick(availableFish).id];
    case "shrimpClimb":
      return [
        world.creatures.find(
          (creature) => creature.kind === "shrimp" && !creature.currentEventId,
        )!.id,
      ];
  }
}

function createSceneEvent(
  type: SceneEventType,
  world: SimulationWorld,
  rng: SeededRandom,
): SceneEvent {
  const duration =
    type === "pairSwim"
      ? rng.range(8, 11)
      : type === "bubbleChase"
        ? rng.range(8, 12)
        : type === "sunbeamGather"
          ? rng.range(12, 16)
          : type === "driftToShade"
            ? rng.range(10, 14)
            : rng.range(14, 20);
  const focus = EVENT_FOCUS[type];

  return {
    id: `${type}-${Math.round(world.elapsedSec * 10)}`,
    type,
    startAt: world.elapsedSec,
    duration,
    participants: participantsForEvent(type, world, rng),
    cooldownKey: type,
    focusX: focus.x + rng.range(-24, 24),
    focusY: focus.y + rng.range(-16, 16),
  };
}

function applyEvent(event: SceneEvent, world: SimulationWorld): void {
  world.activeEvents.push(event);
  world.totalInterestingMoments += 1;
  world.lastEventAt = world.elapsedSec;
  world.quietTimeSec = 0;
  world.eventBudget = clamp(world.eventBudget - EVENT_COST[event.type], 0, 1.5);
  world.eventCooldowns[event.type] = EVENT_COOLDOWN[event.type];

  for (const participantId of event.participants) {
    const creature = world.creatures.find((entry) => entry.id === participantId);
    if (!creature) {
      continue;
    }

    creature.currentEventId = event.id;
    creature.previousState = creature.currentState;
    creature.currentState =
      event.type === "pairSwim" || event.type === "sunbeamGather"
        ? "social"
        : event.type === "bubbleChase"
          ? "dart"
          : event.type === "driftToShade"
            ? "rest"
            : "inspect";
    creature.stateTimeLeft = Math.max(creature.stateTimeLeft, event.duration);
  }
}

function maybeTriggerEvent(world: SimulationWorld, rng: SeededRandom): boolean {
  if (world.sessionStatus === "ended") {
    return false;
  }

  if (world.activeEvents.length >= 2) {
    return false;
  }

  const overdue = world.quietTimeSec >= 92;
  const due = world.elapsedSec >= world.nextEventAt || overdue;

  if (!due || world.eventBudget < 0.84) {
    return false;
  }

  const type = chooseEventType(world, rng);

  if (!type) {
    world.nextEventAt = world.elapsedSec + 8;
    return false;
  }

  applyEvent(createSceneEvent(type, world, rng), world);
  const nextDelay = getNextEventDelay(world.breakDuration, world.ambiencePhase);
  world.nextEventAt = world.elapsedSec + rng.range(nextDelay[0], nextDelay[1]);
  return true;
}

function assignEventTarget(
  creature: CreatureRuntime,
  event: SceneEvent,
  world: SimulationWorld,
): void {
  const order = event.participants.indexOf(creature.id);
  const eventAge = world.elapsedSec - event.startAt;
  const progress = clamp(eventAge / Math.max(event.duration, 0.1), 0, 1);
  const focusX = event.focusX ?? EVENT_FOCUS[event.type].x;
  const focusY = event.focusY ?? EVENT_FOCUS[event.type].y;

  switch (event.type) {
    case "pairSwim":
      creature.targetX = clamp(focusX + progress * 120 + order * 30 - 15, SOFT_MARGIN, WORLD_WIDTH - SOFT_MARGIN);
      creature.targetY = clamp(focusY + (order === 0 ? -12 : 12), SOFT_MARGIN, FLOOR_Y - 20);
      return;
    case "bubbleChase":
      creature.targetX = clamp(focusX + Math.sin(eventAge * 1.4 + creature.bobPhase) * 18, SOFT_MARGIN, WORLD_WIDTH - SOFT_MARGIN);
      creature.targetY = clamp(focusY - progress * 180, SOFT_MARGIN + 24, FLOOR_Y - 40);
      return;
    case "sunbeamGather":
      creature.targetX = clamp(focusX + (order === 0 ? -30 : 34), SOFT_MARGIN, WORLD_WIDTH - SOFT_MARGIN);
      creature.targetY = clamp(focusY + Math.sin(eventAge * 1.2 + order) * 24, SOFT_MARGIN, FLOOR_Y - 80);
      return;
    case "driftToShade":
      creature.targetX = clamp(focusX + Math.sin(eventAge + creature.bobPhase) * 20, SOFT_MARGIN, WORLD_WIDTH - SOFT_MARGIN);
      creature.targetY = clamp(focusY + Math.cos(eventAge * 0.7) * 14, SOFT_MARGIN, FLOOR_Y - 80);
      return;
    case "shrimpClimb":
      creature.targetX = clamp(focusX + progress * 45, SOFT_MARGIN, WORLD_WIDTH - SOFT_MARGIN);
      creature.targetY = clamp(focusY + 90 - progress * 145, FLOOR_Y - 150, FLOOR_Y - 12);
      return;
  }
}

function stepBehavior(
  creature: CreatureRuntime,
  world: SimulationWorld,
  rng: SeededRandom,
  dt: number,
): boolean {
  const activeEvent = currentEventForCreature(creature, world);

  if (activeEvent) {
    assignEventTarget(creature, activeEvent, world);
    return false;
  }

  creature.stateTimeLeft -= dt;
  creature.energy = clamp(
    creature.energy +
      (creature.currentState === "rest" || creature.currentState === "idle" ? 0.03 : -0.02) *
        dt,
    0.18,
    1,
  );

  const reachedTarget = distance(
    creature.x,
    creature.y,
    creature.targetX,
    creature.targetY,
  ) < 22;

  if (creature.stateTimeLeft > 0 && !reachedTarget) {
    return false;
  }

  if (creature.stateTimeLeft > 0 && reachedTarget) {
    assignTargetForState(creature, world, rng);
    return false;
  }

  const nextState = selectNextState(creature, world, rng);
  creature.stateRepeatCount =
    nextState === creature.currentState ? creature.stateRepeatCount + 1 : 0;
  creature.previousState = creature.currentState;
  creature.currentState = nextState;
  creature.stateTimeLeft = getStateDuration(creature, nextState, rng);
  assignTargetForState(creature, world, rng);

  return true;
}

function moveCreature(
  creature: CreatureRuntime,
  world: SimulationWorld,
  dt: number,
): void {
  const config = getCreatureConfig(creature.configId);
  const event = currentEventForCreature(creature, world);
  const dx = creature.targetX - creature.x;
  const dy = creature.targetY - creature.y;
  const magnitude = Math.max(0.001, Math.hypot(dx, dy));
  const desiredSpeed =
    config.swimSpeed *
    STATE_SPEED[creature.currentState] *
    (event ? 1.18 : 1) *
    (creature.kind === "snail" ? 0.45 : 1);
  const desiredVx = (dx / magnitude) * desiredSpeed;
  const desiredVy = (dy / magnitude) * desiredSpeed;
  const turnRate =
    creature.kind === "snail"
      ? 0.04
      : creature.kind === "shrimp"
        ? 0.12
        : creature.currentState === "dart"
          ? 0.17
          : 0.08;
  const swayX =
    Math.sin(world.elapsedSec * 0.9 + creature.bobPhase) *
    (creature.kind === "snail" ? 0.8 : 3.8);
  const swayY =
    Math.sin(world.elapsedSec * 1.35 + creature.bobPhase * 1.5) *
    (creature.kind === "shrimp" ? 1.8 : 4.2);

  creature.vx = lerp(creature.vx, desiredVx + swayX, turnRate);
  creature.vy = lerp(creature.vy, desiredVy + swayY, turnRate);

  if (creature.kind === "shrimp" || creature.kind === "snail") {
    creature.vy *= 0.6;
  }

  if (creature.x < SOFT_MARGIN + 20) {
    creature.vx += (SOFT_MARGIN + 20 - creature.x) * 0.03;
  }
  if (creature.x > WORLD_WIDTH - SOFT_MARGIN - 20) {
    creature.vx -= (creature.x - (WORLD_WIDTH - SOFT_MARGIN - 20)) * 0.03;
  }
  if (creature.y < SOFT_MARGIN + 20) {
    creature.vy += (SOFT_MARGIN + 20 - creature.y) * 0.02;
  }
  if (creature.y > FLOOR_Y - 16) {
    creature.vy -= (creature.y - (FLOOR_Y - 16)) * 0.03;
  }

  creature.x = clamp(creature.x + creature.vx * dt, SOFT_MARGIN, WORLD_WIDTH - SOFT_MARGIN);
  creature.y = clamp(
    creature.y + creature.vy * dt,
    SOFT_MARGIN,
    creature.kind === "schoolFish" || creature.kind === "soloFish"
      ? WORLD_HEIGHT - 92
      : FLOOR_Y - 8,
  );
  creature.facing = creature.vx >= 0 ? 1 : -1;
}

function applyRepulsion(world: SimulationWorld): void {
  for (let index = 0; index < world.creatures.length; index += 1) {
    for (let otherIndex = index + 1; otherIndex < world.creatures.length; otherIndex += 1) {
      const creature = world.creatures[index]!;
      const other = world.creatures[otherIndex]!;
      const gap = distance(creature.x, creature.y, other.x, other.y);
      const minGap = (creature.size + other.size) * 26;

      if (gap === 0 || gap > minGap) {
        continue;
      }

      const push = ((minGap - gap) / minGap) * 5.5;
      const nx = (creature.x - other.x) / gap;
      const ny = (creature.y - other.y) / gap;

      creature.x = clamp(creature.x + nx * push, SOFT_MARGIN, WORLD_WIDTH - SOFT_MARGIN);
      creature.y = clamp(creature.y + ny * push, SOFT_MARGIN, FLOOR_Y - 12);
      other.x = clamp(other.x - nx * push, SOFT_MARGIN, WORLD_WIDTH - SOFT_MARGIN);
      other.y = clamp(other.y - ny * push, SOFT_MARGIN, FLOOR_Y - 12);
    }
  }
}

export function updateWorld(world: SimulationWorld, dt: number): void {
  const rng = new SeededRandom(world.rngState);
  updateWorldTiming(world, dt);
  updateCooldowns(world, dt);
  world.quietTimeSec += dt;
  world.eventBudget = clamp(world.eventBudget + budgetGrowth(world, dt), 0, 1.5);

  maybeTriggerEvent(world, rng);

  for (const creature of world.creatures) {
    stepBehavior(creature, world, rng, dt);
    moveCreature(creature, world, dt);
  }

  applyRepulsion(world);
  world.rngState = rng.state;
}
