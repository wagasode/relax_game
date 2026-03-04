import { useEffect, useRef } from "react";
import type { WorldState } from "../sim";
import { AquariumScene } from "./AquariumScene";

interface AquariumViewProps {
  world: WorldState;
}

export function AquariumView({ world }: AquariumViewProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<AquariumScene | null>(null);

  useEffect(() => {
    if (!hostRef.current) {
      return;
    }

    const scene = new AquariumScene(hostRef.current);
    sceneRef.current = scene;

    return () => {
      scene.destroy();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    sceneRef.current?.setWorld(world);
  }, [world]);

  return <div ref={hostRef} className="canvas-host" aria-hidden="true" />;
}
