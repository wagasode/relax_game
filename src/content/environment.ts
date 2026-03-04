import type { SceneEventType } from "../sim/types";

export const WORLD_WIDTH = 1200;
export const WORLD_HEIGHT = 720;
export const FLOOR_Y = 650;
export const SOFT_MARGIN = 68;

export interface PlantLayout {
  id: string;
  x: number;
  baseY: number;
  height: number;
  sway: number;
  color: string;
  accent: string;
  layer: "back" | "front";
}

export interface RockLayout {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
}

export interface InterestPoint {
  id: string;
  kind:
    | "bubble"
    | "sunbeam"
    | "shade"
    | "driftwood"
    | "rock"
    | "plant"
    | "floor";
  x: number;
  y: number;
  radius: number;
}

export const PLANTS: PlantLayout[] = [
  {
    id: "plant-left",
    x: 120,
    baseY: FLOOR_Y,
    height: 190,
    sway: 26,
    color: "#3f8d76",
    accent: "#9bd7ba",
    layer: "back",
  },
  {
    id: "plant-bubble",
    x: 236,
    baseY: FLOOR_Y,
    height: 160,
    sway: 20,
    color: "#4a9e84",
    accent: "#b5ead7",
    layer: "front",
  },
  {
    id: "plant-mid",
    x: 810,
    baseY: FLOOR_Y,
    height: 228,
    sway: 28,
    color: "#427e79",
    accent: "#8bd0c6",
    layer: "back",
  },
  {
    id: "plant-right",
    x: 1035,
    baseY: FLOOR_Y,
    height: 178,
    sway: 18,
    color: "#568f70",
    accent: "#c1e6c5",
    layer: "front",
  },
];

export const ROCKS: RockLayout[] = [
  { id: "rock-left", x: 132, y: 630, width: 160, height: 62, color: "#8da4ad" },
  { id: "rock-mid", x: 596, y: 640, width: 230, height: 70, color: "#91a7a8" },
  { id: "rock-right", x: 990, y: 632, width: 174, height: 64, color: "#80949f" },
];

export const DRIFTWOOD = {
  id: "driftwood",
  x: 708,
  y: 506,
  width: 250,
  height: 142,
};

export const INTEREST_POINTS: InterestPoint[] = [
  { id: "bubble-source", kind: "bubble", x: 205, y: 604, radius: 100 },
  { id: "sunbeam", kind: "sunbeam", x: 880, y: 248, radius: 170 },
  { id: "shade", kind: "shade", x: 320, y: 392, radius: 170 },
  {
    id: "driftwood-top",
    kind: "driftwood",
    x: DRIFTWOOD.x + 50,
    y: DRIFTWOOD.y - 64,
    radius: 100,
  },
  { id: "rock-left-top", kind: "rock", x: 145, y: 586, radius: 72 },
  { id: "rock-mid-top", kind: "rock", x: 612, y: 588, radius: 78 },
  { id: "rock-right-top", kind: "rock", x: 1002, y: 588, radius: 80 },
  { id: "plant-left-tip", kind: "plant", x: 146, y: 470, radius: 82 },
  { id: "plant-mid-tip", kind: "plant", x: 836, y: 448, radius: 88 },
  { id: "floor-left", kind: "floor", x: 210, y: 616, radius: 100 },
  { id: "floor-right", kind: "floor", x: 920, y: 618, radius: 140 },
];

export const EVENT_FOCUS: Record<SceneEventType, { x: number; y: number }> = {
  pairSwim: { x: 720, y: 312 },
  bubbleChase: { x: 205, y: 522 },
  sunbeamGather: { x: 880, y: 250 },
  driftToShade: { x: 330, y: 380 },
  shrimpClimb: { x: DRIFTWOOD.x + 42, y: DRIFTWOOD.y - 80 },
};
