export type BreakDuration = 300 | 900 | 1800;

export type CreatureKind = "schoolFish" | "soloFish" | "shrimp" | "snail";

export type Temperament = "shy" | "curious" | "lazy" | "social";

export type BehaviorState =
  | "idle"
  | "cruise"
  | "inspect"
  | "nibble"
  | "rest"
  | "social"
  | "dart";

export type SceneEventType =
  | "pairSwim"
  | "bubbleChase"
  | "sunbeamGather"
  | "driftToShade"
  | "shrimpClimb";

export type AmbiencePhase =
  | "opening"
  | "settled"
  | "midway"
  | "closing"
  | "ended";

export type SessionStatus = "preview" | "running" | "ended";

export interface CreatureConfig {
  id: string;
  kind: CreatureKind;
  temperament: Temperament;
  swimSpeed: number;
  preferredDepth: [number, number];
  stateDurations: Partial<Record<BehaviorState, [number, number]>>;
  stateWeights: Partial<Record<BehaviorState, number>>;
}

export interface CreatureRuntime {
  id: string;
  configId: string;
  kind: CreatureKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetX: number;
  targetY: number;
  facing: 1 | -1;
  energy: number;
  sociability: number;
  currentState: BehaviorState;
  previousState: BehaviorState;
  stateTimeLeft: number;
  stateRepeatCount: number;
  size: number;
  variation: number;
  bobPhase: number;
  interestTargetId?: string;
  currentEventId?: string;
}

export interface SceneEvent {
  id: string;
  type: SceneEventType;
  startAt: number;
  duration: number;
  participants: string[];
  cooldownKey: string;
  focusX?: number;
  focusY?: number;
}

export interface WorldState {
  seed: number;
  elapsedSec: number;
  breakDuration: BreakDuration;
  remainingSec: number;
  sessionStatus: SessionStatus;
  creatures: CreatureRuntime[];
  activeEvents: SceneEvent[];
  ambiencePhase: AmbiencePhase;
  eventBudget: number;
  totalInterestingMoments: number;
}

export interface SimulationWorld extends WorldState {
  rngState: number;
  width: number;
  height: number;
  quietTimeSec: number;
  lastEventAt: number;
  nextEventAt: number;
  eventCooldowns: Record<SceneEventType, number>;
}
