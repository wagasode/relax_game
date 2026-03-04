import type { CreatureConfig } from "../sim/types";

export interface CreatureVisual {
  bodyColor: string;
  accentColor: string;
  finColor: string;
  scale: number;
}

export const CREATURE_CONFIGS: CreatureConfig[] = [
  {
    id: "schoolfish-a",
    kind: "schoolFish",
    temperament: "social",
    swimSpeed: 72,
    preferredDepth: [0.22, 0.58],
    stateDurations: {
      idle: [3.5, 6],
      cruise: [5, 9],
      inspect: [4, 7],
      social: [4, 7],
      dart: [1.6, 2.8],
    },
    stateWeights: {
      cruise: 2.2,
      social: 1.8,
      inspect: 1.2,
      rest: 0.4,
    },
  },
  {
    id: "schoolfish-b",
    kind: "schoolFish",
    temperament: "curious",
    swimSpeed: 70,
    preferredDepth: [0.26, 0.62],
    stateDurations: {
      idle: [3.5, 5.8],
      cruise: [4.6, 8],
      inspect: [4.2, 7.4],
      social: [3.8, 6.2],
      dart: [1.4, 2.6],
    },
    stateWeights: {
      cruise: 2.1,
      inspect: 1.7,
      social: 1.2,
      dart: 0.55,
    },
  },
  {
    id: "schoolfish-c",
    kind: "schoolFish",
    temperament: "shy",
    swimSpeed: 66,
    preferredDepth: [0.2, 0.54],
    stateDurations: {
      idle: [4, 7],
      cruise: [4.6, 8.6],
      inspect: [3.4, 5.8],
      rest: [4.5, 8],
      social: [3.5, 6.1],
    },
    stateWeights: {
      cruise: 1.9,
      rest: 1.1,
      inspect: 1.2,
      dart: 0.3,
    },
  },
  {
    id: "solofish-d",
    kind: "soloFish",
    temperament: "lazy",
    swimSpeed: 46,
    preferredDepth: [0.35, 0.78],
    stateDurations: {
      idle: [5, 8.4],
      cruise: [5.2, 9.5],
      inspect: [4.8, 7.8],
      nibble: [4.5, 7.8],
      rest: [6.5, 10.2],
    },
    stateWeights: {
      cruise: 1.5,
      inspect: 1.2,
      nibble: 1.1,
      rest: 1.35,
      dart: 0.15,
    },
  },
  {
    id: "shrimp-e",
    kind: "shrimp",
    temperament: "curious",
    swimSpeed: 22,
    preferredDepth: [0.7, 0.95],
    stateDurations: {
      idle: [5.5, 9.2],
      inspect: [6, 10],
      nibble: [5.5, 9],
      rest: [6.5, 11],
    },
    stateWeights: {
      idle: 0.8,
      inspect: 1.9,
      nibble: 1.65,
      rest: 0.75,
      cruise: 0.25,
    },
  },
  {
    id: "snail-f",
    kind: "snail",
    temperament: "lazy",
    swimSpeed: 8,
    preferredDepth: [0.78, 0.98],
    stateDurations: {
      idle: [7, 12],
      inspect: [8, 12],
      rest: [9, 14],
      nibble: [8, 12],
    },
    stateWeights: {
      idle: 0.8,
      inspect: 1.15,
      nibble: 0.7,
      rest: 2.4,
      cruise: 0.12,
      dart: 0.01,
    },
  },
];

export const CREATURE_VISUALS: Record<string, CreatureVisual> = {
  "schoolfish-a": {
    bodyColor: "#ffd3a8",
    accentColor: "#ff8c7f",
    finColor: "#fff0d6",
    scale: 0.92,
  },
  "schoolfish-b": {
    bodyColor: "#f9c56c",
    accentColor: "#f27a6c",
    finColor: "#fff1cf",
    scale: 0.88,
  },
  "schoolfish-c": {
    bodyColor: "#f4d8bb",
    accentColor: "#e89b89",
    finColor: "#fff7e6",
    scale: 0.86,
  },
  "solofish-d": {
    bodyColor: "#ffddb5",
    accentColor: "#f0ae7f",
    finColor: "#fff4df",
    scale: 1.2,
  },
  "shrimp-e": {
    bodyColor: "#f0b99a",
    accentColor: "#c87468",
    finColor: "#ffe8dd",
    scale: 0.74,
  },
  "snail-f": {
    bodyColor: "#d0be9d",
    accentColor: "#8c7154",
    finColor: "#f2e7d5",
    scale: 0.68,
  },
};

export const CREATURE_CONFIG_BY_ID = Object.fromEntries(
  CREATURE_CONFIGS.map((config) => [config.id, config] as const),
) as Record<string, CreatureConfig>;

export function getCreatureConfig(configId: string): CreatureConfig {
  const config = CREATURE_CONFIG_BY_ID[configId];

  if (!config) {
    throw new Error(`Unknown creature config: ${configId}`);
  }

  return config;
}

export function getCreatureVisual(configId: string): CreatureVisual {
  const visual = CREATURE_VISUALS[configId];

  if (!visual) {
    throw new Error(`Unknown creature visual: ${configId}`);
  }

  return visual;
}
