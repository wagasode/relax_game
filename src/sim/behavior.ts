import { INTEREST_POINTS, FLOOR_Y, SOFT_MARGIN, WORLD_HEIGHT, WORLD_WIDTH } from "../content/environment";
import { getCreatureConfig } from "../content/creatures";
import { clamp, distance } from "../lib/math";
import { SeededRandom } from "../lib/rng";
import type {
  BehaviorState,
  CreatureRuntime,
  SimulationWorld,
} from "./types";

const DEFAULT_STATE_WEIGHTS: Record<BehaviorState, number> = {
  idle: 1.05,
  cruise: 1.75,
  inspect: 1.15,
  nibble: 0.8,
  rest: 0.7,
  social: 0.95,
  dart: 0.28,
};

const VALID_STATES = Object.keys(DEFAULT_STATE_WEIGHTS) as BehaviorState[];

export function getStateWeights(
  creature: CreatureRuntime,
  world: SimulationWorld,
): Record<BehaviorState, number> {
  const config = getCreatureConfig(creature.configId);
  const weights = { ...DEFAULT_STATE_WEIGHTS };
  const depthRatio = creature.y / world.height;
  const nearbyPeers = world.creatures.filter(
    (peer) =>
      peer.id !== creature.id &&
      distance(creature.x, creature.y, peer.x, peer.y) < 180,
  ).length;

  for (const [state, weight] of Object.entries(config.stateWeights)) {
    weights[state as BehaviorState] = weight;
  }

  if (creature.kind === "schoolFish") {
    weights.social += 0.4 + nearbyPeers * 0.2;
    weights.cruise += 0.2;
  }

  if (creature.kind === "soloFish") {
    weights.rest += 0.3;
    weights.nibble += depthRatio > 0.6 ? 0.4 : 0;
  }

  if (creature.kind === "shrimp") {
    weights.inspect += 0.7;
    weights.nibble += 0.6;
    weights.social *= 0.15;
    weights.dart *= 0.1;
  }

  if (creature.kind === "snail") {
    weights.rest += 1.1;
    weights.cruise *= 0.15;
    weights.social *= 0.08;
    weights.dart *= 0.02;
  }

  switch (config.temperament) {
    case "shy":
      weights.rest += 0.5;
      weights.inspect += 0.25;
      weights.dart += 0.08;
      break;
    case "curious":
      weights.inspect += 0.5;
      weights.dart += 0.12;
      break;
    case "lazy":
      weights.rest += 0.55;
      weights.idle += 0.25;
      weights.dart *= 0.55;
      break;
    case "social":
      weights.social += 0.6;
      break;
  }

  if (depthRatio > 0.72) {
    weights.nibble += 0.35;
    weights.inspect += 0.15;
  }

  if (depthRatio < 0.3) {
    weights.rest *= 0.65;
  }

  if (world.activeEvents.length > 0) {
    weights.inspect += 0.18;
    weights.dart += 0.06;
  }

  if (creature.stateRepeatCount > 0) {
    const repeatPenalty = Math.max(0.18, 1 - creature.stateRepeatCount * 0.32);
    weights[creature.currentState] *= repeatPenalty;
  }

  if (creature.energy < 0.35) {
    weights.rest += 0.8;
    weights.idle += 0.25;
    weights.dart *= 0.35;
  }

  return weights;
}

export function selectNextState(
  creature: CreatureRuntime,
  world: SimulationWorld,
  rng: SeededRandom,
): BehaviorState {
  const weights = getStateWeights(creature, world);
  const entries = VALID_STATES.map((state) => ({
    item: state,
    weight: Math.max(0.01, weights[state]),
  }));

  return rng.weighted(entries);
}

export function getStateDuration(
  creature: CreatureRuntime,
  state: BehaviorState,
  rng: SeededRandom,
): number {
  const config = getCreatureConfig(creature.configId);
  const range = config.stateDurations[state] ?? [3.5, 6.5];
  return rng.range(range[0], range[1]);
}

export function assignTargetForState(
  creature: CreatureRuntime,
  world: SimulationWorld,
  rng: SeededRandom,
): void {
  const config = getCreatureConfig(creature.configId);
  const minY = config.preferredDepth[0] * WORLD_HEIGHT;
  const maxY = config.preferredDepth[1] * WORLD_HEIGHT;
  const peers = world.creatures.filter(
    (peer) => peer.id !== creature.id && peer.kind === creature.kind,
  );

  const pickFeature = (...kinds: Array<(typeof INTEREST_POINTS)[number]["kind"]>) => {
    const candidates = INTEREST_POINTS.filter((point) => kinds.includes(point.kind));
    const nearest = candidates
      .map((point) => ({
        point,
        score:
          distance(creature.x, creature.y, point.x, point.y) -
          rng.range(0, point.radius * 0.45),
      }))
      .sort((left, right) => left.score - right.score)[0]?.point;

    return nearest ?? rng.pick(candidates);
  };

  const setTarget = (x: number, y: number, interestTargetId?: string) => {
    creature.targetX = clamp(x, SOFT_MARGIN, WORLD_WIDTH - SOFT_MARGIN);
    creature.targetY = clamp(y, SOFT_MARGIN, FLOOR_Y - 14);

    if (interestTargetId) {
      creature.interestTargetId = interestTargetId;
    } else {
      delete creature.interestTargetId;
    }
  };

  if (creature.kind === "shrimp") {
    if (creature.currentState === "inspect" || creature.currentState === "nibble") {
      const focus = pickFeature("driftwood", "rock", "floor");
      setTarget(
        focus.x + rng.range(-20, 20),
        clamp(focus.y + rng.range(-18, 12), FLOOR_Y - 108, FLOOR_Y - 10),
        focus.id,
      );
      return;
    }

    setTarget(
      rng.range(120, WORLD_WIDTH - 120),
      clamp(rng.range(FLOOR_Y - 68, FLOOR_Y - 12), FLOOR_Y - 92, FLOOR_Y - 8),
    );
    return;
  }

  if (creature.kind === "snail") {
    const wallSide = rng.chance(0.35);
    if (wallSide) {
      setTarget(
        rng.chance(0.5) ? SOFT_MARGIN + 12 : WORLD_WIDTH - SOFT_MARGIN - 12,
        rng.range(FLOOR_Y - 140, FLOOR_Y - 22),
      );
      return;
    }

    const restPoint = pickFeature("rock", "floor");
    setTarget(
      restPoint.x + rng.range(-18, 18),
      clamp(restPoint.y + rng.range(-20, 8), FLOOR_Y - 128, FLOOR_Y - 10),
      restPoint.id,
    );
    return;
  }

  switch (creature.currentState) {
    case "idle":
      setTarget(
        creature.x + rng.range(-90, 90),
        clamp(creature.y + rng.range(-48, 48), minY, maxY),
      );
      return;
    case "cruise":
      setTarget(
        rng.range(120, WORLD_WIDTH - 120),
        rng.range(minY, maxY),
      );
      return;
    case "inspect": {
      const focus = pickFeature("plant", "rock", "driftwood", "bubble");
      setTarget(
        focus.x + rng.range(-42, 42),
        clamp(focus.y + rng.range(-38, 38), minY, maxY),
        focus.id,
      );
      return;
    }
    case "nibble": {
      const focus = pickFeature("rock", "floor", "driftwood");
      setTarget(
        focus.x + rng.range(-28, 28),
        clamp(focus.y + rng.range(-32, 6), minY, maxY),
        focus.id,
      );
      return;
    }
    case "rest": {
      const focus = pickFeature("shade", "plant", "rock");
      setTarget(
        focus.x + rng.range(-36, 36),
        clamp(focus.y + rng.range(-24, 24), minY, maxY),
        focus.id,
      );
      return;
    }
    case "social": {
      const nearestPeer = peers
        .map((peer) => ({
          peer,
          gap: distance(creature.x, creature.y, peer.x, peer.y),
        }))
        .sort((left, right) => left.gap - right.gap)[0]?.peer;

      if (nearestPeer) {
        setTarget(
          nearestPeer.x + rng.range(-60, 60),
          clamp(nearestPeer.y + rng.range(-28, 28), minY, maxY),
        );
        return;
      }

      setTarget(
        creature.x + rng.range(-110, 110),
        clamp(creature.y + rng.range(-40, 40), minY, maxY),
      );
      return;
    }
    case "dart":
      setTarget(
        rng.chance(0.5)
          ? rng.range(WORLD_WIDTH * 0.15, WORLD_WIDTH * 0.3)
          : rng.range(WORLD_WIDTH * 0.7, WORLD_WIDTH * 0.85),
        rng.range(minY, maxY),
      );
      return;
  }
}
