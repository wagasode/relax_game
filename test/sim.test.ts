import { describe, expect, it } from "vitest";
import { getStateWeights, createWorld, getAmbiencePhase, updateWorld } from "../src/sim";

function advanceWorld(world: ReturnType<typeof createWorld>, durationSec: number): void {
  const step = 1 / 15;
  const iterations = Math.floor(durationSec / step);

  for (let index = 0; index < iterations; index += 1) {
    updateWorld(world, step);
  }
}

function collectEventTimeline(seed: number): string[] {
  const world = createWorld(300, seed);
  const step = 1 / 15;
  const seen = new Set<string>();
  const timeline: string[] = [];

  for (let index = 0; index < 300 / step; index += 1) {
    updateWorld(world, step);

    for (const event of world.activeEvents) {
      if (seen.has(event.id)) {
        continue;
      }

      seen.add(event.id);
      timeline.push(
        `${Math.round(event.startAt)}:${event.type}:${event.participants.join(",")}`,
      );
    }
  }

  return timeline;
}

describe("simulation pacing", () => {
  it("suppresses repeating the same state too often", () => {
    const world = createWorld(300, 1234);
    const creature = world.creatures[3]!;
    creature.currentState = "rest";
    creature.stateRepeatCount = 0;
    const baseline = getStateWeights(creature, world).rest;

    creature.stateRepeatCount = 3;
    const suppressed = getStateWeights(creature, world).rest;

    expect(suppressed).toBeLessThan(baseline);
  });

  it("maps ambience phases across a session", () => {
    expect(getAmbiencePhase(0, 300, 300)).toBe("opening");
    expect(getAmbiencePhase(60, 240, 300)).toBe("settled");
    expect(getAmbiencePhase(190, 110, 300)).toBe("midway");
    expect(getAmbiencePhase(270, 30, 300)).toBe("closing");
    expect(getAmbiencePhase(300, 0, 300)).toBe("ended");
  });

  it("rebuilds event budget during quiet stretches", () => {
    const world = createWorld(300, 99);
    world.eventBudget = 0;
    world.nextEventAt = 9999;

    advanceWorld(world, 28);

    expect(world.eventBudget).toBeGreaterThan(0.7);
  });

  it("replays the same event sequence for the same seed", () => {
    expect(collectEventTimeline(2026)).toEqual(collectEventTimeline(2026));
  });

  it("keeps visible motion from going flat for ten seconds", () => {
    const world = createWorld(300, 4455);
    let quietRun = 0;
    let previousPositions = world.creatures.map((creature) => ({
      x: creature.x,
      y: creature.y,
    }));
    const seen = new Set<string>();

    for (let second = 0; second < 300; second += 1) {
      advanceWorld(world, 1);

      const movement = world.creatures.reduce((total, creature, index) => {
        const previous = previousPositions[index]!;
        return total + Math.hypot(creature.x - previous.x, creature.y - previous.y);
      }, 0);

      let sawFreshEvent = false;
      for (const event of world.activeEvents) {
        if (!seen.has(event.id)) {
          seen.add(event.id);
          sawFreshEvent = true;
        }
      }

      if (movement > 44 || sawFreshEvent) {
        quietRun = 0;
      } else {
        quietRun += 1;
      }

      expect(quietRun).toBeLessThan(10);
      previousPositions = world.creatures.map((creature) => ({
        x: creature.x,
        y: creature.y,
      }));
    }
  });

  it("keeps creatures inside the aquarium and spreads major events out", () => {
    const timeline = collectEventTimeline(8080);
    const starts = timeline.map((entry) => Number.parseInt(entry.split(":")[0]!, 10));
    const world = createWorld(300, 8080);
    advanceWorld(world, 300);

    expect(timeline.length).toBeGreaterThanOrEqual(2);

    for (let index = 1; index < starts.length; index += 1) {
      expect(starts[index]! - starts[index - 1]!).toBeGreaterThanOrEqual(20);
    }

    for (const creature of world.creatures) {
      expect(creature.x).toBeGreaterThanOrEqual(68);
      expect(creature.x).toBeLessThanOrEqual(1132);
      expect(creature.y).toBeGreaterThanOrEqual(68);
      expect(creature.y).toBeLessThanOrEqual(642);
    }
  });
});
