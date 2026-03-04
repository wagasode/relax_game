import { Application, Container, Graphics } from "pixi.js";
import { getCreatureVisual } from "../content/creatures";
import {
  DRIFTWOOD,
  FLOOR_Y,
  PLANTS,
  ROCKS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from "../content/environment";
import { clamp, lerp, smoothstep } from "../lib/math";
import { SeededRandom } from "../lib/rng";
import type { CreatureRuntime, WorldState } from "../sim";

interface CreatureNode {
  container: Container;
  shadow: Graphics;
  body: Graphics;
}

interface AmbientSprite {
  graphic: Graphics;
  x: number;
  y: number;
  speed: number;
  amplitude: number;
  phase: number;
  size: number;
  alpha: number;
}

function toColor(hex: string): number {
  return Number.parseInt(hex.replace("#", ""), 16);
}

function mixColor(left: string, right: string, amount: number): number {
  const t = clamp(amount, 0, 1);
  const [r1, g1, b1] = [
    Number.parseInt(left.slice(1, 3), 16),
    Number.parseInt(left.slice(3, 5), 16),
    Number.parseInt(left.slice(5, 7), 16),
  ];
  const [r2, g2, b2] = [
    Number.parseInt(right.slice(1, 3), 16),
    Number.parseInt(right.slice(3, 5), 16),
    Number.parseInt(right.slice(5, 7), 16),
  ];

  const red = Math.round(r1 + (r2 - r1) * t);
  const green = Math.round(g1 + (g2 - g1) * t);
  const blue = Math.round(b1 + (b2 - b1) * t);

  return (red << 16) + (green << 8) + blue;
}

function paletteForPhase(phase?: WorldState["ambiencePhase"]) {
  switch (phase) {
    case "midway":
      return {
        top: "#c4edf0",
        bottom: "#6ea6b0",
        beam: "#fff0c8",
      };
    case "closing":
      return {
        top: "#cde8e6",
        bottom: "#7ea0a5",
        beam: "#f7d7a1",
      };
    case "ended":
      return {
        top: "#d4ece9",
        bottom: "#88a8ab",
        beam: "#f6e1b6",
      };
    case "settled":
      return {
        top: "#caf0ef",
        bottom: "#6eaab4",
        beam: "#fff2cc",
      };
    default:
      return {
        top: "#d8f7f3",
        bottom: "#78b2bc",
        beam: "#fff6d8",
      };
  }
}

export class AquariumScene {
  private host: HTMLElement;
  private app: Application;
  private root = new Container();
  private water = new Graphics();
  private light = new Graphics();
  private scenery = new Graphics();
  private backPlants = new Container();
  private ambientDots = new Container();
  private bubbleLayer = new Container();
  private creatureLayer = new Container();
  private frontPlants = new Container();
  private glass = new Graphics();
  private world?: WorldState;
  private creatureNodes = new Map<string, CreatureNode>();
  private displayedPositions = new Map<string, { x: number; y: number; facing: 1 | -1 }>();
  private bubbles: AmbientSprite[] = [];
  private particles: AmbientSprite[] = [];
  private plantGraphics = new Map<string, Graphics>();

  constructor(host: HTMLElement) {
    this.host = host;
    this.app = new Application({
      antialias: true,
      backgroundAlpha: 0,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      resizeTo: host,
    });
    this.host.appendChild(this.app.view as HTMLCanvasElement);
    this.creatureLayer.sortableChildren = true;
    this.root.addChild(
      this.water,
      this.light,
      this.backPlants,
      this.ambientDots,
      this.scenery,
      this.bubbleLayer,
      this.creatureLayer,
      this.frontPlants,
      this.glass,
    );
    this.app.stage.addChild(this.root);

    for (const plant of PLANTS) {
      const graphic = new Graphics();
      this.plantGraphics.set(plant.id, graphic);
      if (plant.layer === "back") {
        this.backPlants.addChild(graphic);
      } else {
        this.frontPlants.addChild(graphic);
      }
    }

    this.seedAmbient();
    this.app.ticker.add(this.render);
  }

  setWorld(world: WorldState): void {
    this.world = world;
    this.syncCreatures(world);
  }

  destroy(): void {
    this.app.ticker.remove(this.render);
    this.app.destroy(true, {
      children: true,
      texture: true,
      baseTexture: true,
    });
    this.creatureNodes.clear();
    this.displayedPositions.clear();
  }

  private seedAmbient(): void {
    const rng = new SeededRandom(0x20260304);

    for (let index = 0; index < 26; index += 1) {
      const graphic = new Graphics();
      graphic.beginFill(toColor("#f6fff8"), 0.6);
      graphic.drawCircle(0, 0, rng.range(1.2, 3.2));
      graphic.endFill();
      this.ambientDots.addChild(graphic);
      this.particles.push({
        graphic,
        x: rng.range(0, WORLD_WIDTH),
        y: rng.range(0, WORLD_HEIGHT),
        speed: rng.range(2, 7),
        amplitude: rng.range(6, 22),
        phase: rng.range(0, Math.PI * 2),
        size: rng.range(1.2, 3.2),
        alpha: rng.range(0.18, 0.52),
      });
    }

    for (let index = 0; index < 18; index += 1) {
      const graphic = new Graphics();
      graphic.lineStyle(1.5, toColor("#f5fbff"), 0.45);
      graphic.drawCircle(0, 0, rng.range(3, 6));
      this.bubbleLayer.addChild(graphic);
      this.bubbles.push({
        graphic,
        x: 190 + rng.range(-26, 24),
        y: FLOOR_Y + rng.range(-10, 24),
        speed: rng.range(18, 34),
        amplitude: rng.range(6, 18),
        phase: rng.range(0, Math.PI * 2),
        size: rng.range(2, 5.5),
        alpha: rng.range(0.24, 0.58),
      });
    }
  }

  private syncCreatures(world: WorldState): void {
    const ids = new Set(world.creatures.map((creature) => creature.id));

    for (const [id, node] of this.creatureNodes.entries()) {
      if (!ids.has(id)) {
        this.creatureLayer.removeChild(node.container);
        node.container.destroy({ children: true });
        this.creatureNodes.delete(id);
        this.displayedPositions.delete(id);
      }
    }

    for (const creature of world.creatures) {
      if (this.creatureNodes.has(creature.id)) {
        continue;
      }

      const container = new Container();
      const shadow = new Graphics();
      const body = new Graphics();
      container.addChild(shadow, body);
      this.creatureLayer.addChild(container);
      this.creatureNodes.set(creature.id, { container, shadow, body });
      this.displayedPositions.set(creature.id, {
        x: creature.x,
        y: creature.y,
        facing: creature.facing,
      });
    }
  }

  private layoutRoot(): void {
    const width = this.app.renderer.width;
    const height = this.app.renderer.height;
    const scale = Math.min(width / WORLD_WIDTH, height / WORLD_HEIGHT);

    this.root.scale.set(scale);
    this.root.position.set(
      (width - WORLD_WIDTH * scale) * 0.5,
      (height - WORLD_HEIGHT * scale) * 0.5,
    );
  }

  private drawWater(time: number): void {
    const palette = paletteForPhase(this.world?.ambiencePhase);
    this.water.clear();

    for (let band = 0; band < 14; band += 1) {
      const start = band / 13;
      this.water.beginFill(mixColor(palette.top, palette.bottom, start), 0.18 + start * 0.06);
      this.water.drawRect(
        0,
        start * WORLD_HEIGHT,
        WORLD_WIDTH,
        WORLD_HEIGHT / 13 + 3,
      );
      this.water.endFill();
    }

    const shimmer = smoothstep(0, 1, (Math.sin(time * 0.3) + 1) * 0.5);
    this.light.clear();
    this.light.beginFill(toColor(palette.beam), 0.14 + shimmer * 0.06);
    this.light.drawPolygon([
      80,
      0,
      360,
      0,
      540,
      WORLD_HEIGHT,
      180,
      WORLD_HEIGHT,
    ]);
    this.light.endFill();
    this.light.beginFill(toColor(palette.beam), 0.07 + shimmer * 0.04);
    this.light.drawPolygon([
      720,
      0,
      960,
      0,
      1120,
      WORLD_HEIGHT,
      860,
      WORLD_HEIGHT,
    ]);
    this.light.endFill();
  }

  private drawScenery(time: number): void {
    this.scenery.clear();
    this.scenery.beginFill(toColor("#d8cfaf"), 0.95);
    this.scenery.drawRoundedRect(-8, FLOOR_Y - 6, WORLD_WIDTH + 16, WORLD_HEIGHT - FLOOR_Y + 24, 28);
    this.scenery.endFill();

    this.scenery.beginFill(toColor("#8d6d4d"), 0.92);
    this.scenery.drawPolygon([
      DRIFTWOOD.x - 70,
      DRIFTWOOD.y + 34,
      DRIFTWOOD.x + 56,
      DRIFTWOOD.y - 56,
      DRIFTWOOD.x + 140,
      DRIFTWOOD.y - 14,
      DRIFTWOOD.x + 86,
      DRIFTWOOD.y + 86,
      DRIFTWOOD.x - 30,
      DRIFTWOOD.y + 110,
    ]);
    this.scenery.endFill();

    this.scenery.lineStyle(6, toColor("#a4815d"), 0.25);
    this.scenery.moveTo(DRIFTWOOD.x - 28, DRIFTWOOD.y + 72);
    this.scenery.bezierCurveTo(
      DRIFTWOOD.x + 30,
      DRIFTWOOD.y + 30,
      DRIFTWOOD.x + 80,
      DRIFTWOOD.y - 10,
      DRIFTWOOD.x + 112,
      DRIFTWOOD.y - 56,
    );

    for (const rock of ROCKS) {
      this.scenery.beginFill(toColor(rock.color), 0.96);
      this.scenery.drawEllipse(rock.x, rock.y, rock.width * 0.5, rock.height * 0.5);
      this.scenery.endFill();
      this.scenery.beginFill(toColor("#f4f4ef"), 0.08);
      this.scenery.drawEllipse(rock.x - rock.width * 0.14, rock.y - rock.height * 0.14, rock.width * 0.2, rock.height * 0.1);
      this.scenery.endFill();
    }

    for (const plant of PLANTS) {
      const graphic = this.plantGraphics.get(plant.id);
      if (!graphic) {
        continue;
      }

      graphic.clear();
      graphic.lineStyle(10, toColor(plant.color), plant.layer === "front" ? 0.82 : 0.62, 0.5);
      graphic.moveTo(plant.x, plant.baseY);

      let previousX = plant.x;
      let previousY = plant.baseY;

      for (let segment = 1; segment <= 5; segment += 1) {
        const progress = segment / 5;
        const sway =
          Math.sin(time * 0.85 + plant.x * 0.01 + progress * 2.2) *
          plant.sway *
          (1 - progress * 0.2);
        const nextX = plant.x + sway;
        const nextY = plant.baseY - plant.height * progress;
        graphic.quadraticCurveTo(
          (previousX + nextX) * 0.5 + sway * 0.16,
          (previousY + nextY) * 0.5,
          nextX,
          nextY,
        );
        previousX = nextX;
        previousY = nextY;
      }

      graphic.lineStyle(4, toColor(plant.accent), 0.28, 0.5);
      graphic.moveTo(plant.x - 8, plant.baseY - plant.height * 0.38);
      graphic.quadraticCurveTo(
        plant.x + Math.sin(time + plant.x * 0.02) * 26,
        plant.baseY - plant.height * 0.56,
        plant.x + 18,
        plant.baseY - plant.height * 0.76,
      );
    }
  }

  private updateAmbient(time: number): void {
    for (const particle of this.particles) {
      particle.y -= particle.speed * 0.12;
      particle.x += Math.sin(time * 0.4 + particle.phase) * 0.12;

      if (particle.y < -20) {
        particle.y = WORLD_HEIGHT + 20;
      }

      particle.graphic.position.set(
        particle.x + Math.sin(time * 0.3 + particle.phase) * particle.amplitude,
        particle.y,
      );
      particle.graphic.alpha = particle.alpha;
    }

    for (const bubble of this.bubbles) {
      bubble.y -= bubble.speed * 0.12;
      bubble.x += Math.sin(time * 1.2 + bubble.phase) * 0.24;

      if (bubble.y < 40) {
        bubble.y = FLOOR_Y + 20;
      }

      bubble.graphic.position.set(
        bubble.x + Math.sin(time * 0.7 + bubble.phase) * bubble.amplitude,
        bubble.y,
      );
      bubble.graphic.alpha = bubble.alpha;
    }
  }

  private drawCreature(node: CreatureNode, creature: CreatureRuntime, time: number): void {
    const visual = getCreatureVisual(creature.configId);
    const highlight = this.world?.activeEvents.some((event) =>
      event.participants.includes(creature.id),
    );
    const finWave = Math.sin(time * 8 + creature.bobPhase) * 6;
    const body = node.body;
    const shadow = node.shadow;

    shadow.clear();
    shadow.beginFill(toColor("#375862"), 0.12);
    shadow.drawEllipse(0, 18, 26, 8);
    shadow.endFill();

    body.clear();

    if (highlight) {
      body.lineStyle(2.5, toColor("#fff8e7"), 0.34);
      body.drawEllipse(0, 0, 30, 20);
    }

    switch (creature.kind) {
      case "schoolFish":
      case "soloFish":
        body.beginFill(toColor(visual.bodyColor), 0.98);
        body.drawEllipse(0, 0, creature.kind === "soloFish" ? 30 : 24, creature.kind === "soloFish" ? 19 : 15);
        body.endFill();

        body.beginFill(toColor(visual.accentColor), 0.98);
        body.drawPolygon([
          18,
          0,
          36,
          finWave,
          36,
          -finWave,
        ]);
        body.endFill();

        body.beginFill(toColor(visual.finColor), 0.78);
        body.drawPolygon([-8, -4, 8, -18, 12, -4]);
        body.drawPolygon([-8, 4, 8, 16, 12, 4]);
        body.endFill();

        body.beginFill(toColor("#2b3e4b"), 1);
        body.drawCircle(-9, -3, creature.kind === "soloFish" ? 3.2 : 2.6);
        body.endFill();
        break;
      case "shrimp":
        body.beginFill(toColor(visual.accentColor), 0.96);
        body.drawEllipse(0, 0, 20, 11);
        body.drawEllipse(-12, 4, 10, 8);
        body.drawEllipse(12, -2, 9, 7);
        body.endFill();
        body.lineStyle(2, toColor(visual.finColor), 0.7);
        body.moveTo(18, -2);
        body.lineTo(34, -8 + finWave * 0.2);
        body.moveTo(18, 2);
        body.lineTo(34, 8 - finWave * 0.2);
        body.moveTo(-10, 8);
        body.lineTo(-22, 18);
        body.moveTo(4, 8);
        body.lineTo(-6, 18);
        break;
      case "snail":
        body.beginFill(toColor(visual.finColor), 0.96);
        body.drawRoundedRect(-24, 2, 34, 12, 10);
        body.endFill();
        body.beginFill(toColor(visual.bodyColor), 0.98);
        body.drawCircle(0, -4, 13);
        body.endFill();
        body.lineStyle(3, toColor(visual.accentColor), 0.84);
        body.drawCircle(0, -4, 8);
        body.moveTo(-2, -10);
        body.lineTo(4, -6);
        body.lineTo(2, 0);
        break;
    }
  }

  private updateCreatures(time: number): void {
    if (!this.world) {
      return;
    }

    for (const creature of this.world.creatures) {
      const node = this.creatureNodes.get(creature.id);
      const displayed =
        this.displayedPositions.get(creature.id) ??
        ({
          x: creature.x,
          y: creature.y,
          facing: creature.facing,
        } satisfies { x: number; y: number; facing: 1 | -1 });

      if (!node) {
        continue;
      }

      displayed.x = lerp(displayed.x, creature.x, 0.16);
      displayed.y = lerp(displayed.y, creature.y, 0.16);
      displayed.facing = creature.facing;
      this.displayedPositions.set(creature.id, displayed);

      node.container.position.set(displayed.x, displayed.y);
      node.container.scale.set(displayed.facing * creature.size, creature.size);
      node.container.zIndex = Math.round(displayed.y);
      node.container.rotation = Math.sin(time * 0.8 + creature.bobPhase) * 0.02;

      this.drawCreature(node, creature, time);
    }
  }

  private drawGlass(): void {
    this.glass.clear();
    this.glass.lineStyle(10, toColor("#f8fbfd"), 0.12);
    this.glass.drawRoundedRect(8, 8, WORLD_WIDTH - 16, WORLD_HEIGHT - 16, 32);
    this.glass.lineStyle(0);
    this.glass.beginFill(toColor("#ffffff"), 0.08);
    this.glass.drawRoundedRect(18, 18, WORLD_WIDTH * 0.26, 24, 12);
    this.glass.endFill();
  }

  private render = (): void => {
    const time = performance.now() * 0.001;
    this.layoutRoot();
    this.drawWater(time);
    this.drawScenery(time);
    this.updateAmbient(time);
    this.updateCreatures(time);
    this.drawGlass();
  };
}
