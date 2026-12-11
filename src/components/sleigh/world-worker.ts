import { createWorld } from "./world.ts";

/** Build upcoming scenery off the animation thread; transfer geometry without copying it. */
self.onmessage = (event: MessageEvent<number | {tile: number; seed: number}>) => {
  const { tile, seed } = typeof event.data === "number" ? { tile: event.data, seed: 0 } : event.data;
  try {
    const { mesh, farMesh, trees, lights } = createWorld(tile, "full", seed);
    self.postMessage({ tile, seed, mesh, farMesh, trees, lights }, {
      transfer: [mesh.buffer, farMesh.buffer, trees.buffer, lights.buffer] as ArrayBuffer[],
    });
  } catch {
    self.postMessage({ tile, seed, failed: true });
  }
};
