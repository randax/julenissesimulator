import { createFilm, releaseFilm, type FilmTarget } from "./film";
import type { FlightState } from "./flight";
import {
  identity,
  lookAt,
  multiply,
  MeshBuilder,
  colour,
  perspective,
  point,
  STRIDE,
  transform,
  type Mat4,
  type ModelPart,
  type Vec3,
} from "./geometry";
import { createVillageLife } from "./village-life";
import { createSleighRig } from "./models";
import type { WorldData } from "./world";
import { WorldStream } from "./world-stream";
import { cameraPose, type CameraOptions, type CameraView } from "./camera";
import { getEnvironment, type EnvironmentOptions } from "./environment";
import { LAUNCH_APPROACH, WORLD_TILE_LENGTH } from "./route";
import { targetsNear, type DeliveryTarget } from "./houses";
import { cottageRoofHeight, DELIVERED_DISTANCE, DELIVERY_RADIUS, type Aim, type DeliveryState, type ThrowPrediction } from "./delivery";
import { packageMeshIndex, createPackageMeshes, createHouseMarker, createLandingMarker } from "./package-models";
import { terrainHeight } from "./terrain";
import { journeySpace, visibleTiles } from "./journey-space";

export type GraphicsQuality = "mobile" | "medium" | "high" | "ultra";
const LEVELS = {
  mobile: { ratio: 1, forest: 950, flakes: 500, shadow: 512, tier: 0 },
  medium: { ratio: 1.25, forest: 1450, flakes: 1500, shadow: 1024, tier: 1 },
  high: { ratio: 1.6, forest: 1850, flakes: 4000, shadow: 1536, tier: 2 },
  ultra: { ratio: 2, forest: 2150, flakes: 10000, shadow: 2048, tier: 3 },
};
export interface SceneOptions extends Partial<EnvironmentOptions>, CameraOptions {
  quality?: GraphicsQuality | "auto";
  livery?: "classic" | "midnight" | "aurora";
  speaking?: number;
  seed?: number;
  targets?: readonly DeliveryTarget[];
  cargo?: number;
  stamina?: number;
  grounded?: boolean;
  snow: boolean;
  gentle: boolean;
}
export interface DeliveryVisual {
  delivery: DeliveryState;
  prediction: ThrowPrediction | null;
  aim: Aim;
  charge: number;
}
type GpuMesh = { buffer: WebGLBuffer; count: number };
import {
  VERTEX,
  FRAGMENT,
  DEPTH_VERTEX,
  DEPTH_FRAGMENT,
  SKY_VERTEX,
  SKY_FRAGMENT,
  SNOW_VERTEX,
  SNOW_FRAGMENT,
  GLOW_VERTEX,
  GLOW_FRAGMENT,
  FINISH_FRAGMENT, MOTES_FRAGMENT, MOTES_VERTEX,
} from "./shaders";
type ForestGpu = {
  mesh: Float32Array;
  data: Float32Array;
  buffer: WebGLBuffer;
  count: number;
};

/** A real, depth-tested WebGL world with a third-person camera and articulated models. */
export class SleighScene {
  private gl: WebGLRenderingContext;
  private program!: WebGLProgram;
  private depthProgram!: WebGLProgram;
  private depthAttribute = 0;
  private depthModel: WebGLUniformLocation | null = null;
  private depthLight: WebGLUniformLocation | null = null;
  private shadowFrame: WebGLFramebuffer | null = null;
  private shadowTexture: WebGLTexture | null = null;
  private shadowDepth: WebGLRenderbuffer | null = null;
  private attributesInfo: { index: number; size: number; offset: number }[] =
    [];
  private uniforms!: Record<
    | "model"
    | "view"
    | "viewProjection"
    | "lantern"
    | "light"
    | "shadowMap"
    | "camera"
    | "localMaterial"
    | "renderOrigin",
    WebGLUniformLocation | null
  >;
  private skyAttribute = 0;
  private snowAttribute = 0;
  private snowUniforms!: Record<
    "viewProjection" | "origin" | "time" | "travel" | "pixelRatio",
    WebGLUniformLocation | null
  >;
  private skyProgram!: WebGLProgram;
  private snowProgram!: WebGLProgram;
  private skyBuffer!: WebGLBuffer;
  private snowBuffer!: WebGLBuffer;
  private meshes = new Map<Float32Array, GpuMesh>();
  private worldStream = new WorldStream((mesh) => this.releaseMesh(mesh));
  private treeMeshes = this.worldStream.get(0, true).treeMeshes;
  private worldWorker: Worker | null = null;
  private preparing = new Set<number>();
  private prepared = new Map<number, WorldData>();
  private forest: ForestGpu[] = [];
  private instancing: ANGLE_instanced_arrays | null = null;
  private forestAttributes!: {
    position: number;
    angle: number;
    enabled: WebGLUniformLocation | null;
  };
  private depthForestAttributes!: {
    position: number;
    angle: number;
    enabled: WebGLUniformLocation | null;
  };
  private glowProgram!: WebGLProgram;
  private glowBuffer!: WebGLBuffer;
  private glowAttribute = 0;
  private glowView: WebGLUniformLocation | null = null;
  private glowRatio: WebGLUniformLocation | null = null;
  private skyHorizon: WebGLUniformLocation | null = null;
  private warmLightLocation: WebGLUniformLocation | null = null;
  private warmLightData = new Float32Array(24);
  private villageLife=createVillageLife();
  private rig: ReturnType<typeof createSleighRig>;
  private packageMeshes = createPackageMeshes();
  private houseMarkers = [createHouseMarker(false), createHouseMarker(true)];
  private landingMarkers = {
    perfect: createLandingMarker("perfect", undefined, 3),
    close: createLandingMarker("close", undefined, 3),
    miss: createLandingMarker("miss", undefined, 3),
  };
  private guideBuffer: WebGLBuffer | null = null;
  private quality: GraphicsQuality = "high";
  private shadowSize = 0;
  private frameWindow = 0;
  private frameCount = 0;
  private adaptiveLimit = 2;
  private viewMode: CameraView = "chase";
  private worldSeed = 0;
  private targets?: readonly DeliveryTarget[];
  private finishProgram!: WebGLProgram;
  private finishTexture: WebGLTexture | null = null;
  private film: FilmTarget | null = null;
  private filmSize = "";
  private snowLoad = 0;
  private finishWidth = 0;
  private finishHeight = 0;
  private moteProgram!: WebGLProgram;
  private moteBuffer: WebGLBuffer | null = null;
  private motes = new Float32Array(4096 * 4);
  private locations = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>();
  private lastHit = -1;
  private hitTime = -100;
  private focus: Vec3 = [0, 0, 0];
  private lastThrown = 0;
  private throwTime = -1;
  private camera: Vec3 = [12, 48, 32];
  private width = 1;
  private height = 1;
  private ratio = 1;
  private lastTime = 0;
  private lastProjection: Mat4 | null = null;
  private renderOrigin = 0;
  private climate!: {
    surface: Record<
      "environment" | "weather" | "direction",
      WebGLUniformLocation | null
    >;
    sky: Record<
      "environment" | "weather" | "time" | "solar" | "aspect",
      WebGLUniformLocation | null
    >;
    snow: Record<"weather" | "night", WebGLUniformLocation | null>;
    glow: Record<"offset" | "night", WebGLUniformLocation | null>;
  };
  private previousFlight: FlightState | null = null;
  private lost = false;
  error = "";
  private disposed = false;
  private onLost = (event: Event) => {
    event.preventDefault();
    this.lost = true;
  };
  private onRestored = () => {
    if (!this.disposed) {
      this.meshes.clear();
      this.locations.clear();
      this.finishWidth=this.finishHeight=0;
      this.film = null;
      this.filmSize = "";
      try {
        this.initialise();
        this.lost = false;
        this.error = "";
      } catch (error) {
        this.lost = true;
        this.error =
          error instanceof Error
            ? error.message
            : "3D-visningen kunne ikke gjenopprettes.";
        this.releaseResources();
      }
    }
  };

  constructor(private canvas: HTMLCanvasElement, cast: import("./assets").Cast) {
    this.rig=createSleighRig(cast);
    const gl = canvas.getContext("webgl", {
      alpha: false,
      antialias: true,
      powerPreference: "high-performance",
    });
    if (!gl)
      throw new Error(
        "Nettleseren kunne ikke starte WebGL. Prøv en nettleser med maskinvareakselerasjon.",
      );
    this.gl = gl;
    try {
      this.initialise();
    } catch (error) {
      this.releaseResources();
      throw error;
    }
    canvas.addEventListener("webglcontextlost", this.onLost);
    canvas.addEventListener("webglcontextrestored", this.onRestored);
  }
  private createProgram(vertex: string, fragment: string) {
    const gl = this.gl,
      program = gl.createProgram()!;
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const error = gl.getShaderInfoLog(shader);
        gl.deleteShader(shader);
        gl.deleteProgram(program);
        throw new Error(`3D-shaderen kunne ikke startes: ${error}`);
      }
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const error = gl.getProgramInfoLog(program);
      gl.deleteProgram(program);
      throw new Error(`3D-visningen kunne ikke startes: ${error}`);
    }
    return program;
  }
  private upload(data: Float32Array): GpuMesh {
    let mesh = this.meshes.get(data);
    if (mesh) return mesh;
    const buffer = this.gl.createBuffer()!;
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, buffer);
    this.gl.bufferData(this.gl.ARRAY_BUFFER, data, this.gl.STATIC_DRAW);
    mesh = { buffer, count: data.length / STRIDE };
    this.meshes.set(data, mesh);
    return mesh;
  }
  private releaseMesh(data: Float32Array) {
    const mesh = this.meshes.get(data);
    if (mesh) {
      this.gl.deleteBuffer(mesh.buffer);
      this.meshes.delete(data);
    }
  }
  private getWorld(tile: number, detailed = false) {

    const prepared = this.prepared.get(tile);
    if (detailed && prepared) {
      this.worldStream.provide(tile, prepared);
      this.prepared.delete(tile);
    }
    return this.worldStream.get(tile, detailed);
  }
  private prepareWorld(tile: number) {
    if (!this.worldWorker || this.preparing.size || this.prepared.has(tile) ||
      this.worldStream.hasDetailed(tile)) return;
    this.preparing.add(tile);
    this.worldWorker.postMessage({tile, seed: this.worldSeed});
  }
  private startWorldWorker() {
    if (this.worldWorker || typeof Worker === "undefined") return;
    try {
      this.worldWorker = new Worker(new URL("./world-worker.ts", import.meta.url), { type: "module" });
      this.worldWorker.onmessage = (event: MessageEvent<{
        tile: number; seed: number; failed?: boolean; mesh: Float32Array; farMesh: Float32Array;
        trees: Float32Array; lights: Float32Array;
      }>) => {
        if (event.data.seed !== this.worldSeed) return;
        this.preparing.delete(event.data.tile);
        if (event.data.failed) {
          this.worldWorker?.terminate();
          this.worldWorker = null;
          return;
        }
        if (this.disposed || this.worldStream.hasDetailed(event.data.tile)) return;
        // Keep at most one ready section in addition to the visible-chunk cache.
        this.prepared.clear();
        this.prepared.set(event.data.tile, { ...event.data, treeMeshes: this.treeMeshes });
      };
      this.worldWorker.onerror = (event) => {
        event.preventDefault();
        this.worldWorker?.terminate();
        this.worldWorker = null;
        this.preparing.clear();
      };
    } catch {
      this.worldWorker = null;
    }
  }
  private initialise() {
    const gl = this.gl;
    this.locations.clear();
    this.finishWidth = this.finishHeight = 0;
    this.finishProgram = this.createProgram(SKY_VERTEX, FINISH_FRAGMENT);
    this.moteProgram = this.createProgram(MOTES_VERTEX, MOTES_FRAGMENT);
    this.moteBuffer = gl.createBuffer();
    this.finishTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.finishTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.guideBuffer = gl.createBuffer();
    this.program = this.createProgram(VERTEX, FRAGMENT);
    this.depthProgram = this.createProgram(DEPTH_VERTEX, DEPTH_FRAGMENT);
    this.depthAttribute = gl.getAttribLocation(this.depthProgram, "aPosition");
    this.depthModel = gl.getUniformLocation(this.depthProgram, "uModel");
    this.depthLight = gl.getUniformLocation(this.depthProgram, "uLight");
    this.instancing = gl.getExtension("ANGLE_instanced_arrays");
    this.forestAttributes = {
      position: gl.getAttribLocation(this.program, "aInstance"),
      angle: gl.getAttribLocation(this.program, "aAngle"),
      enabled: gl.getUniformLocation(this.program, "uInstanced"),
    };
    this.depthForestAttributes = {
      position: gl.getAttribLocation(this.depthProgram, "aInstance"),
      angle: gl.getAttribLocation(this.depthProgram, "aAngle"),
      enabled: gl.getUniformLocation(this.depthProgram, "uInstanced"),
    };
    this.forest = this.treeMeshes.map((mesh) => {
      const buffer = gl.createBuffer()!,
        data = new Float32Array(24_000 * 5);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
      this.upload(mesh);
      return { mesh, buffer, data, count: 0 };
    });
    this.shadowSize = LEVELS[this.quality].shadow;
    this.shadowTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTexture);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      this.shadowSize,
      this.shadowSize,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.shadowFrame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFrame);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      this.shadowTexture,
      0,
    );
    this.shadowDepth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.shadowDepth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, this.shadowSize, this.shadowSize);
    gl.framebufferRenderbuffer(
      gl.FRAMEBUFFER,
      gl.DEPTH_ATTACHMENT,
      gl.RENDERBUFFER,
      this.shadowDepth,
    );
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
      throw new Error("Grafikkortet kunne ikke opprette 3D-skyggene.");
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    this.skyProgram = this.createProgram(SKY_VERTEX, SKY_FRAGMENT);
    this.snowProgram = this.createProgram(SNOW_VERTEX, SNOW_FRAGMENT);
    this.glowProgram = this.createProgram(GLOW_VERTEX, GLOW_FRAGMENT);
    this.glowAttribute = gl.getAttribLocation(this.glowProgram, "aGlow");
    this.glowView = gl.getUniformLocation(this.glowProgram, "uViewProjection");
    this.glowRatio = gl.getUniformLocation(this.glowProgram, "uPixelRatio");
    this.skyHorizon = gl.getUniformLocation(this.skyProgram, "uHorizon");
    this.glowBuffer = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.glowBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, 0, gl.DYNAMIC_DRAW);
    this.skyBuffer = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    );
    const seeds = new Float32Array(10000 * 3);
    for (let i = 0; i < seeds.length; i++)
      seeds[i] = (((Math.sin(i * 127.1 + 3) * 43758.5453) % 1) + 1) % 1;
    this.snowBuffer = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.snowBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);
    this.attributesInfo = [
      ["aPosition", 3, 0],
      ["aNormal", 3, 3],
      ["aColour", 3, 6],
      ["aEmission", 1, 9],
    ].map(([name, size, offset]) => ({
      index: gl.getAttribLocation(this.program, String(name)),
      size: Number(size),
      offset: Number(offset),
    }));
    this.uniforms = {
      model: gl.getUniformLocation(this.program, "uModel"),
      view: gl.getUniformLocation(this.program, "uView"),
      viewProjection: gl.getUniformLocation(this.program, "uViewProjection"),
      lantern: gl.getUniformLocation(this.program, "uLantern"),
      camera: gl.getUniformLocation(this.program, "uCamera"),
      localMaterial: gl.getUniformLocation(this.program, "uLocalMaterial"),
      renderOrigin: gl.getUniformLocation(this.program, "uRenderOrigin"),
      light: gl.getUniformLocation(this.program, "uLight"),
      shadowMap: gl.getUniformLocation(this.program, "uShadowMap"),
    };
    this.warmLightLocation = gl.getUniformLocation(
      this.program,
      "uWarmLights[0]",
    );
    this.skyAttribute = gl.getAttribLocation(this.skyProgram, "aPosition");
    this.snowAttribute = gl.getAttribLocation(this.snowProgram, "aSeed");
    this.snowUniforms = {
      viewProjection: gl.getUniformLocation(
        this.snowProgram,
        "uViewProjection",
      ),
      origin: gl.getUniformLocation(this.snowProgram, "uOrigin"),
      time: gl.getUniformLocation(this.snowProgram, "uTime"),
      travel: gl.getUniformLocation(this.snowProgram, "uTravel"),
      pixelRatio: gl.getUniformLocation(this.snowProgram, "uPixelRatio"),
    };
    this.climate = {
      surface: {
        environment: gl.getUniformLocation(this.program, "uEnvironment"),
        weather: gl.getUniformLocation(this.program, "uWeather"),
        direction: gl.getUniformLocation(this.program, "uLightDirection"),
      },
      sky: {
        environment: gl.getUniformLocation(this.skyProgram, "uEnvironment"),
        weather: gl.getUniformLocation(this.skyProgram, "uWeather"),
        time: gl.getUniformLocation(this.skyProgram, "uTime"),
        solar: gl.getUniformLocation(this.skyProgram, "uSolar"),
        aspect: gl.getUniformLocation(this.skyProgram, "uAspect"),
      },
      snow: {
        weather: gl.getUniformLocation(this.snowProgram, "uWeather"),
        night: gl.getUniformLocation(this.snowProgram, "uNight"),
      },
      glow: {
        offset: gl.getUniformLocation(this.glowProgram, "uOffsetZ"),
        night: gl.getUniformLocation(this.glowProgram, "uNight"),
      },
    };
    const initialWorld = this.worldStream.get(Math.floor(this.renderOrigin / WORLD_TILE_LENGTH), true);
    this.upload(initialWorld.farMesh);
    this.upload(initialWorld.mesh);
    for (const mesh of [...this.packageMeshes, ...this.houseMarkers, ...Object.values(this.landingMarkers)]) this.upload(mesh);
    const visit = (node: ModelPart) => {
      if (node.mesh) this.upload(node.mesh);
      node.children.forEach(visit);
    };
    visit(this.rig.root);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    this.startWorldWorker();
  }
  resize(width: number, height: number) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.ratio = Math.min(
      window.devicePixelRatio || 1,
      LEVELS[this.quality].ratio,
    );
    this.canvas.width = Math.round(this.width * this.ratio);
    this.canvas.height = Math.round(this.height * this.ratio);
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }
  private attributes(mesh: GpuMesh) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
    for (const { index, size, offset } of this.attributesInfo) {
      gl.enableVertexAttribArray(index);
      gl.vertexAttribPointer(
        index,
        size,
        gl.FLOAT,
        false,
        STRIDE * 4,
        offset * 4,
      );
    }
  }
  private drawMesh(
    mesh: Float32Array,
    model: Mat4,
    shadow = false,
    localMaterial = false,
  ) {
    const gl = this.gl,
      gpu = this.upload(mesh);
    gl.uniform1i(
      shadow
        ? this.depthForestAttributes.enabled
        : this.forestAttributes.enabled,
      0,
    );
    if (shadow) {
      gl.bindBuffer(gl.ARRAY_BUFFER, gpu.buffer);
      gl.enableVertexAttribArray(this.depthAttribute);
      gl.vertexAttribPointer(
        this.depthAttribute,
        3,
        gl.FLOAT,
        false,
        STRIDE * 4,
        0,
      );
      gl.uniformMatrix4fv(this.depthModel, false, model);
    } else {
      gl.uniform1i(this.uniforms.localMaterial, localMaterial ? 1 : 0);
      this.attributes(gpu);
      gl.uniformMatrix4fv(this.uniforms.model, false, model);
    }
    gl.drawArrays(gl.TRIANGLES, 0, gpu.count);
  }
  private drawPart(
    node: ModelPart,
    parent: Mat4,
    shadow = false,
    localMaterial = false,
  ) {
    const model = multiply(parent, transform(node.position, node.rotation, (node as ModelPart & {scale?: Vec3}).scale));
    if (node.mesh) this.drawMesh(node.mesh, model, shadow, localMaterial);
    for (const child of node.children)
      this.drawPart(child, model, shadow, localMaterial);
  }
  private prepareForest(state: FlightState, behind: number, ahead: number) {
    for (const batch of this.forest) batch.count = 0;
    const maxDistance = LEVELS[this.quality].forest;
    const baseTile = this.renderOrigin / WORLD_TILE_LENGTH;
    for (const tile of visibleTiles(state.distance, ahead, behind)) {
      const offsetZ = -tile * WORLD_TILE_LENGTH;
      const source = this.getWorld(baseTile + tile, true).trees;
      for (let i = 0; i < source.length; i += 6) {
        const z = source[i + 2] + offsetZ,
          forward = -z - state.distance;
        if (forward < -behind || forward > ahead) continue;
        const distance = Math.hypot(source[i] - state.x, forward);
        if (this.quality === "mobile" && distance > 180 && i % 12 === 0) continue;
        if (distance > maxDistance) continue;
        const lod =
          distance < (this.width < 650 ? 58 : 75)
            ? 0
            : distance < (this.width < 650 ? 180 : 235)
              ? 1
              : distance < (this.width < 650 ? 370 : 560)
                ? 2
                : 3;
        const batch = this.forest[lod * 2 + source[i + 5]];
        if ((batch.count + 1) * 5 > batch.data.length) continue;
        const offset = batch.count++ * 5;
        for (let j = 0; j < 5; j++) batch.data[offset + j] = source[i + j];
        batch.data[offset + 2] = z;
      }
    }
    const gl = this.gl;
    for (const batch of this.forest) {
      gl.bindBuffer(gl.ARRAY_BUFFER, batch.buffer);
      if (batch.count)
        gl.bufferSubData(
          gl.ARRAY_BUFFER,
          0,
          batch.data.subarray(0, batch.count * 5),
        );
    }
  }
  private drawForest(shadow = false) {
    const gl = this.gl,
      locations = shadow ? this.depthForestAttributes : this.forestAttributes;
    for (let index = 0; index < this.forest.length; index++) {
      const batch = this.forest[index];
      if (!batch.count || (shadow && index >= 4)) continue;
      if (!this.instancing) {
        const limit = Math.min(batch.count, index >= 4 ? 160 : batch.count);
        for (let i = 0; i < limit; i++) {
          const d = batch.data,
            o = i * 5;
          this.drawMesh(
            batch.mesh,
            transform(
              [d[o], d[o + 1], d[o + 2]],
              [0, d[o + 4], 0],
              [d[o + 3], d[o + 3], d[o + 3]],
            ),
            shadow,
          );
        }
        continue;
      }
      const gpu = this.upload(batch.mesh);
      gl.uniform1i(locations.enabled, 1);
      if (shadow) {
        gl.bindBuffer(gl.ARRAY_BUFFER, gpu.buffer);
        gl.enableVertexAttribArray(this.depthAttribute);
        gl.vertexAttribPointer(
          this.depthAttribute,
          3,
          gl.FLOAT,
          false,
          STRIDE * 4,
          0,
        );
        gl.uniformMatrix4fv(this.depthModel, false, identity());
      } else {
        this.attributes(gpu);
        gl.uniform1i(this.uniforms.localMaterial, 1);
        gl.uniformMatrix4fv(this.uniforms.model, false, identity());
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, batch.buffer);
      gl.enableVertexAttribArray(locations.position);
      gl.vertexAttribPointer(locations.position, 4, gl.FLOAT, false, 20, 0);
      gl.enableVertexAttribArray(locations.angle);
      gl.vertexAttribPointer(locations.angle, 1, gl.FLOAT, false, 20, 16);
      this.instancing.vertexAttribDivisorANGLE(locations.position, 1);
      this.instancing.vertexAttribDivisorANGLE(locations.angle, 1);
      this.instancing.drawArraysInstancedANGLE(
        gl.TRIANGLES,
        0,
        gpu.count,
        batch.count,
      );
      this.instancing.vertexAttribDivisorANGLE(locations.position, 0);
      this.instancing.vertexAttribDivisorANGLE(locations.angle, 0);
      gl.disableVertexAttribArray(locations.position);
      gl.disableVertexAttribArray(locations.angle);
    }
    gl.uniform1i(locations.enabled, 0);
  }
  private drawPackages(visual: DeliveryVisual, origin: number, shadow = false) {
    for (const parcel of visual.delivery.packages) {
      const p = parcel.position;
      if (Math.abs(p[2] + origin - this.camera[2]) > 1200) continue;
      this.drawMesh(
        this.packageMeshes[packageMeshIndex(parcel)],
        transform(
          [p[0], p[1], p[2] + origin],
          parcel.landed ? [0, parcel.id * 1.7, 0] : [parcel.age * 2.2, parcel.age * 1.4, parcel.age * 0.7],
        ),
        shadow,
        true,
      );
    }
  }
  private drawDelivery(visual: DeliveryVisual, state: FlightState, origin: number, time: number) {
    const gl = this.gl;
    this.drawPackages(visual, origin);
    for (const house of targetsNear(state.distance, 950, 950, this.targets)) {
      const served = (visual.delivery.houseScores[house.id]?.distance ?? Infinity) <= DELIVERED_DISTANCE;
      const selected = visual.prediction?.houseId === house.id;
      if(house.secret && !served && !selected && Math.abs(house.distance-state.distance)>170)continue;
      const size = selected ? 2.6 : house.secret ? 2.3 : 1.55;
      this.drawMesh(
        this.houseMarkers[served ? 1 : 0],
        transform(
          [house.x, house.y + house.height + 3 + Math.sin(time * 2 + house.localId) * 0.4, house.z + origin],
          [0, time * 0.3, 0], [size, size, size],
        ),
      );
    }
    const prediction = visual.prediction;
    if (!prediction || state.phase !== "flying") return;
    const kind = (prediction.distance ?? Infinity) <= DELIVERED_DISTANCE ? "perfect" : (prediction.distance ?? Infinity) < DELIVERY_RADIUS ? "close" : "miss";
    // One reusable streaming buffer: neither moving circle nor arc enters the static mesh cache.
    const guide = new MeshBuilder();
    if (prediction.landing) {
      const p = prediction.landing;
      if (p[1] > terrainHeight(p[0], p[2]) + 2) {
        // A roof impact keeps its indicator on the roof, at the actual hit location.
        this.drawMesh(this.landingMarkers[kind], transform([p[0], p[1] + 0.12, p[2] + origin]));
      } else {
        const circle = createLandingMarker(kind,
          (x, z) => terrainHeight(p[0] + x, p[2] + z));
        guide.append(circle, transform([p[0], 0, p[2] + origin]));
      }
    }
    const tint = colour(kind === "perfect" ? 0x90ffc9 : kind === "close" ? 0xffd38c : 0xe7bbb3);
    const points = prediction.points;
    for (let i = 1; i < points.length; i++) {
      if (i % 3 === 0) continue;
      const a = points[i - 1], b = points[i];
      if (Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) < 0.001) continue;
      guide.rod([a[0], a[1], a[2] + origin], [b[0], b[1], b[2] + origin], 0.11, tint, 4);
    }
    const vertices = guide.build();
    if (!vertices.length || !this.guideBuffer) return;
    for (let i = STRIDE - 1; i < vertices.length; i += STRIDE) vertices[i] = 1;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.guideBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.DYNAMIC_DRAW);
    this.attributes({buffer: this.guideBuffer, count: vertices.length / STRIDE});
    gl.uniform1i(this.forestAttributes.enabled, 0);
    gl.uniform1i(this.uniforms.localMaterial, 0);
    gl.uniformMatrix4fv(this.uniforms.model, false, identity());
    gl.drawArrays(gl.TRIANGLES, 0, vertices.length / STRIDE);
  }
  draw(state: FlightState, time: number, options: SceneOptions, delivery?: DeliveryVisual) {
    if (this.lost || this.disposed) return;
    const gl = this.gl,
      dt = Math.max(0, Math.min(0.1, time - this.lastTime));
    this.lastTime = time;
    const narrow = this.width < 650;
    const automatic = !options.quality || options.quality === "auto";
    if (automatic && dt > 0 && state.phase === "flying" && !delivery?.charge) {
      this.frameWindow += dt;
      this.frameCount++;
      if (this.frameWindow > 4) {
        const fps = this.frameCount / this.frameWindow;
        if (fps < 27) this.adaptiveLimit = Math.max(0, this.adaptiveLimit - 1);
        else if (fps > 55) this.adaptiveLimit = Math.min(2, this.adaptiveLimit + 1);
        this.frameWindow = this.frameCount = 0;
      }
    }
    const levels = ["mobile", "medium", "high"] as const;
    const desiredQuality = !options.quality || options.quality === "auto"
      ? levels[Math.min(narrow ? 1 : 2, this.adaptiveLimit)] : options.quality;
    if (this.quality !== desiredQuality) this.setQuality(desiredQuality);
    const profile = LEVELS[this.quality];
    const environment = getEnvironment(state.elapsed, options);
    this.targets = options.targets;
    if (this.worldSeed !== (options.seed ?? 0)) {
      this.worldSeed = options.seed ?? 0;
      this.worldStream.setSeed(this.worldSeed);
      this.preparing.clear();
      this.prepared.clear();
    }
    const environmentVector = [
      environment.daylight,
      environment.night,
      environment.aurora,
      environment.cloudCover,
    ];
    const weatherVector = [
      environment.snowfall,
      environment.windX,
      environment.windZ,
      environment.fogDensity * 1000,
    ];
    this.worldStream.beginFrame();
    const space = journeySpace(Math.abs(state.distance), Math.sign(state.distance) * this.renderOrigin);
    if (state.distance < 0) {
      space.origin *= -1;
      space.distance *= -1;
    }
    space.originDelta = space.origin - this.renderOrigin;
    const baseTile = space.origin / WORLD_TILE_LENGTH;
    const rendering = { ...state, distance: space.distance - LAUNCH_APPROACH };
    const restarted =
      !this.previousFlight || state.elapsed < this.previousFlight.elapsed ||
      (state.phase === "ready" && this.previousFlight.phase !== "ready");
    if (!restarted) this.camera[2] += space.originDelta;
    this.snowLoad = restarted ? 0 : Math.max(0, Math.min(1,
      this.snowLoad + dt * (environment.snowfall * .017 - environment.daylight * .0015)));
    this.renderOrigin = space.origin;
    const airborne = options.view === "parcel"
      ? delivery?.delivery.packages.slice().reverse().find((parcel) => !parcel.landed)
      : undefined;
    const mode = options.view === "parcel" && !airborne ? "chase" : options.view ?? "chase";
    const pose = cameraPose(
      rendering,
      narrow,
      restarted || this.viewMode !== mode ? null : this.camera,
      dt,
      { ...options, view: mode, parcel: airborne && {
        position: [airborne.position[0], airborne.position[1], airborne.position[2] + space.origin],
        velocity: airborne.velocity,
      } },
    );
    this.viewMode = mode;
    this.camera = pose.eye;
    if (mode === "photo" || mode === "side" || mode === "parcel") {
      this.camera[1] = Math.max(this.camera[1], terrainHeight(this.camera[0], this.camera[2] - space.origin) + 2);
    }
    const target = pose.target;
    const view = multiply(transform([0,0,0], [0,0,-pose.roll]), lookAt(this.camera, target)),
      projection = perspective(
        (pose.fov * Math.PI) / 180,
        this.width / this.height,
        0.4,
        6000,
      );
    projection[8] = pose.shift;
    const viewProjection = multiply(projection, view);
    this.lastProjection = viewProjection;
    const ortho = new Float32Array([
      1 / 150,
      0,
      0,
      0,
      0,
      1 / 150,
      0,
      0,
      0,
      0,
      -2 / 499,
      0,
      0,
      0,
      -501 / 499,
      1,
    ]);
    const light = multiply(
      ortho,
      lookAt(
        [
          state.x + environment.lightDirection[0] * 280,
          environment.lightDirection[1] * 280,
          -rendering.distance - 35 + environment.lightDirection[2] * 280,
        ],
        [state.x, 0, -rendering.distance - 35],
      ),
    );
    const previous = this.previousFlight;
    const moving =
      state.phase === "flying" &&
      !restarted &&
      previous &&
      previous.phase !== "ready" &&
      previous.lives === state.lives &&
      dt > 0;
    const movement = {
      // Attitude, not global sideways travel, drives bracing while flying a new heading.
      lateralVelocity: state.phase !== "ready" ? -state.heading / 0.36 * 60 : 0,
      verticalVelocity: moving ? (state.altitude - previous.altitude) / dt : 0,
      forwardAcceleration: moving
        ? (state.speed - previous.speed) / (3.6 * dt)
        : 0,
    };
    if (restarted || (state.phase === "ready" && previous?.phase !== "ready"))
      this.rig.reset(time);
    this.previousFlight = state;
    if (state.phase === "flying") {
      movement.lateralVelocity +=
        Math.sin(time * 1.7) * environment.snowfall * 2.5;
      movement.forwardAcceleration +=
        Math.sin(time * 1.1) * environment.snowfall * 1.5;
    }
    const forestRange = profile.forest;
    const azimuth = Math.atan2(target[0] - this.camera[0], this.camera[2] - target[2]);
    const forward = Math.cos(azimuth);
    const behind = forward > 0.6 ? 160 : forestRange;
    const ahead = forward < -0.6 ? 160 : forestRange;
    const nextDetailed = baseTile + Math.floor((rendering.distance + ahead) / WORLD_TILE_LENGTH) + 1;
    if (state.phase === "flying") {
      const prior = baseTile + Math.floor((rendering.distance - forestRange) / WORLD_TILE_LENGTH) - 1;
      this.prepareWorld(state.velocity[2] > 0 ? prior : nextDetailed);
    }
    this.prepareForest(rendering, behind, ahead);
    if (restarted) {
      this.hitTime = -100;
      this.lastHit = -1;
      this.lastThrown = 0;
      this.throwTime = -1;
    }
    const landed = delivery?.delivery.lastLanding;
    if (landed && landed.awarded > 0 && landed.packageId !== this.lastHit) {
      this.lastHit = landed.packageId;
      this.hitTime = time;
      const parcel = delivery?.delivery.packages.find((parcel) => parcel.id === landed.packageId);
      if (parcel) this.focus = [...parcel.position];
    }
    if (delivery && delivery.delivery.thrown > this.lastThrown) this.throwTime = time;
    this.lastThrown = delivery?.delivery.thrown ?? 0;
    this.rig.root.position = [state.x, state.altitude, -rendering.distance];
    this.rig.update(
      time,
      state.speed,
      state.heading,
      state.phase !== "ready",
      options.gentle,
      movement,
      {
        livery: options.livery ?? "classic",
        speaking: options.speaking ?? 0,
        charge: delivery?.charge ?? 0,
        giftIndex: packageMeshIndex({kind:delivery?.aim.kind,id:delivery?.delivery.nextId ?? 1}),
        release: Math.max(0, 1 - (time - this.throwTime) / 0.45),
        cargo: options.cargo ?? (delivery ? delivery.delivery.inventory / Math.max(1,delivery.delivery.capacity) : 1),
        stamina: options.stamina ?? state.stamina,
        grounded: options.grounded ?? (state.stage === "takeoff" || state.stage === "landed"),
        wind: environment.windX, success: Math.max(0, 1 - (time - this.hitTime) / 1.25),
      },
    );
    this.rig.root.rotation[1] = -state.yaw;
    this.rig.root.rotation[2] = state.heading * (options.gentle ? 0.25 : 1);
    this.rig.root.rotation[0] = state.pitch * (options.gentle ? 0.25 : 1);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFrame);
    gl.disable(gl.DITHER);
    gl.viewport(0, 0, this.shadowSize, this.shadowSize);
    gl.clearColor(1, 1, 1, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    for (let i = 0; i < 8; i++) gl.disableVertexAttribArray(i);
    const sway = options.gentle ? 0 : environment.windX * 0.038;
    gl.useProgram(this.depthProgram);
    gl.uniform2f(this.location(this.depthProgram,"uBreeze"), time, sway);
    gl.uniformMatrix4fv(this.depthLight, false, light);
    for (const tile of visibleTiles(rendering.distance, 400, 200))
      this.drawMesh(
        this.getWorld(baseTile + tile, true).mesh,
        transform([0, 0, -tile * WORLD_TILE_LENGTH]),
        true,
      );
    this.drawForest(true);
    this.drawPart(this.rig.root, identity(), true);
    if (delivery) this.drawPackages(delivery, space.origin, true);
    this.bindFilm(profile.tier >= 2);
    gl.enable(gl.DITHER);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0.5, 0.65, 0.75, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    for (let i = 0; i < 8; i++) gl.disableVertexAttribArray(i);
    gl.useProgram(this.skyProgram);
    gl.uniform1f(this.location(this.skyProgram,"uAzimuth"), azimuth);
    gl.uniform1f(this.location(this.skyProgram,"uQuality"), profile.tier);
    gl.uniform3f(this.location(this.skyProgram,"uEye"), this.camera[0], this.camera[1], this.camera[2]-space.origin);
    gl.uniform1f(this.location(this.skyProgram,"uFovScale"), Math.tan(pose.fov * Math.PI / 360) * 2);
    gl.uniform4fv(this.climate.sky.environment, environmentVector);
    gl.uniform4fv(this.climate.sky.weather, weatherVector);
    gl.uniform1f(this.climate.sky.time, options.gentle ? time * 0.25 : time);
    gl.uniform2f(
      this.climate.sky.solar,
      environment.sunHeight,
      environment.phase,
    );
    gl.uniform1f(this.climate.sky.aspect, this.width / this.height);
    const horizontal = Math.hypot(
      this.camera[0] - target[0],
      this.camera[2] - target[2],
    );
    gl.uniform1f(
      this.skyHorizon,
      0.5 +
        (this.camera[1] - target[1]) /
          Math.max(1, horizontal) /
          (2 * Math.tan((pose.fov * Math.PI) / 360)),
    );
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyBuffer);
    const skyPosition = this.skyAttribute;
    gl.enableVertexAttribArray(skyPosition);
    gl.vertexAttribPointer(skyPosition, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST);
    for (let i = 0; i < 8; i++) gl.disableVertexAttribArray(i);
    gl.useProgram(this.program);
    gl.uniform2f(this.location(this.program,"uBreeze"), time, sway);
    gl.uniform1f(this.location(this.program,"uShadowTexel"), 1 / this.shadowSize);
    gl.uniform1f(this.location(this.program,"uQuality"), profile.tier);
    gl.uniform2f(this.location(this.program,"uClimate"), time, this.snowLoad);
    gl.uniform1f(this.location(this.program,"uHdr"), this.film ? 1 : 0);
    gl.uniform3f(this.location(this.program, "uSleigh"),state.x,state.altitude,-rendering.distance);
    gl.uniform1f(this.uniforms.renderOrigin, space.origin);
    gl.uniformMatrix4fv(this.uniforms.viewProjection, false, viewProjection);
    gl.uniformMatrix4fv(this.uniforms.view, false, view);
    gl.uniform3fv(this.uniforms.camera, this.camera);
    gl.uniform4fv(this.climate.surface.environment, environmentVector);
    gl.uniform4fv(this.climate.surface.weather, weatherVector);
    gl.uniform3fv(this.climate.surface.direction, environment.lightDirection);
    gl.uniformMatrix4fv(this.uniforms.light, false, light);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTexture);
    gl.uniform1i(this.uniforms.shadowMap, 0);
    gl.uniform3fv(this.uniforms.lantern, [
      state.x + Math.cos(state.yaw) * 4 - Math.sin(state.yaw) * 5,
      state.altitude + 7,
      -rendering.distance + Math.sin(state.yaw) * 4 + Math.cos(state.yaw) * 5,
    ]);
    const closest: Array<{
      x: number;
      y: number;
      z: number;
      strength: number;
      distance: number;
    }> = [];
    for (const tile of visibleTiles(rendering.distance, 600, 300)) {
      const lights = this.getWorld(baseTile + tile, true).lights;
      for (let i = 0; i < lights.length; i += 4) {
        const z = lights[i + 2] - tile * WORLD_TILE_LENGTH;
        const distance =
          (lights[i] - state.x) ** 2 +
          (lights[i + 1] - state.altitude * 0.3) ** 2 +
          (z + rendering.distance) ** 2;
        closest.push({
          x: lights[i],
          y: lights[i + 1],
          z,
          strength: lights[i + 3],
          distance,
        });
      }
    }
    closest.sort((a, b) => a.distance - b.distance);
    for (let i = 0; i < 6; i++) {
      const light = closest[i];
      if (!light) {
        this.warmLightData.fill(0, i * 4, i * 4 + 4);
        continue;
      }
      this.warmLightData.set(
        [light.x, light.y, light.z, light.strength],
        i * 4,
      );
    }
    gl.uniform4fv(this.warmLightLocation, this.warmLightData);
    const tiles = visibleTiles(rendering.distance, forward < -.6 ? 250 : 5200, forward > .6 ? 250 : 5200);
    const isDetailed = (tile: number) => tile * WORLD_TILE_LENGTH - rendering.distance < Math.min(ahead, 1250)
      && (tile + 1) * WORLD_TILE_LENGTH - rendering.distance > -Math.min(behind, 1250);
    for (const tile of tiles) {
      const detailed = isDetailed(tile);
      const world = this.getWorld(baseTile + tile, detailed);
      this.drawMesh(
        detailed ? world.mesh : world.farMesh,
        transform([0, 0, -tile * WORLD_TILE_LENGTH]),
        false,
        true,
      );
    }
    this.drawForest();
    if(delivery && this.targets) {
      const residents=this.villageLife.update(time,state.distance,space.origin,this.targets,delivery.delivery.houseScores,this.worldSeed);
      for(const resident of residents)this.drawPart(resident,identity(),false,true);
    }
    this.drawPart(this.rig.root, identity(), false, true);
    if (delivery && mode !== "photo" && mode !== "parcel") this.drawDelivery(delivery, state, space.origin, time);
    else if (delivery) this.drawPackages(delivery, space.origin);
    for (let i = 0; i < 8; i++) gl.disableVertexAttribArray(i);
    gl.useProgram(this.glowProgram);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.glowBuffer);
    gl.enableVertexAttribArray(this.glowAttribute);
    gl.vertexAttribPointer(this.glowAttribute, 4, gl.FLOAT, false, 0, 0);
    gl.uniformMatrix4fv(this.glowView, false, viewProjection);
    gl.uniform1f(this.glowRatio, this.ratio);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.depthMask(false);
    gl.uniform1f(this.climate.glow.night, environment.night);
    for (const tile of tiles) {
      if (!isDetailed(tile)) continue;
      const lights = this.getWorld(baseTile + tile, true).lights;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.glowBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, lights, gl.DYNAMIC_DRAW);
      gl.uniform1f(this.climate.glow.offset, -tile * WORLD_TILE_LENGTH);
      gl.drawArrays(gl.POINTS, 0, lights.length / 4);
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    this.drawMotes(state, time, viewProjection, environment.windX, environment.night, delivery);
    if (options.snow && environment.snowfall > 0.001) {
      for (let i = 0; i < 8; i++) gl.disableVertexAttribArray(i);
      gl.useProgram(this.snowProgram);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.snowBuffer);
      const seed = this.snowAttribute;
      gl.enableVertexAttribArray(seed);
      gl.vertexAttribPointer(seed, 3, gl.FLOAT, false, 0, 0);
      gl.uniformMatrix4fv(
        this.snowUniforms.viewProjection,
        false,
        viewProjection,
      );
      gl.uniform3fv(this.snowUniforms.origin, [
        state.x,
        state.altitude,
        -rendering.distance,
      ]);
      gl.uniform1f(this.snowUniforms.time, time);
      gl.uniform1f(this.snowUniforms.travel, state.distance);
      gl.uniform1f(this.snowUniforms.pixelRatio, this.ratio);
      gl.uniform4fv(this.climate.snow.weather, weatherVector);
      gl.uniform1f(this.climate.snow.night, environment.night);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.drawArrays(
        gl.POINTS,
        0,
        Math.round(environment.snowfall * profile.flakes),
      );
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    if (profile.tier >= 2) this.finish(environment.night, mode === "photo");
    this.worldStream.endFrame();
  }

  /** CSS pixel position above a roof, using the exact view and tile origin of the last frame. */
  projectTarget(house: DeliveryTarget): { x: number; y: number } | null {
    const m = this.lastProjection;
    if (!m || this.disposed || this.lost) return null;
    const x = house.x, y = house.y + house.height + 6, z = house.z + this.renderOrigin;
    const w = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (w <= 0.4) return null;
    const nx = (m[0] * x + m[4] * y + m[8] * z + m[12]) / w;
    const ny = (m[1] * x + m[5] * y + m[9] * z + m[13]) / w;
    if (Math.abs(nx) > 1 || Math.abs(ny) > 1) return null;
    return {x: (nx + 1) * this.width / 2, y: (1 - ny) * this.height / 2};
  }

  private location(program: WebGLProgram, name: string) {
    let locations = this.locations.get(program);
    if (!locations) {
      locations = new Map();
      this.locations.set(program, locations);
    }
    if (!locations.has(name)) locations.set(name, this.gl.getUniformLocation(program, name));
    return locations.get(name)!;
  }
  private setQuality(quality: GraphicsQuality) {
    this.quality = quality;
    this.resize(this.width, this.height);
    const gl = this.gl;
    this.shadowSize = Math.min(LEVELS[quality].shadow, gl.getParameter(gl.MAX_TEXTURE_SIZE),
      gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, this.shadowSize, this.shadowSize, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.shadowDepth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, this.shadowSize, this.shadowSize);
  }
  private bindFilm(enabled: boolean) {
    const gl = this.gl, width = this.canvas.width, height = this.canvas.height;
    const key = enabled ? width+"x"+height : "";
    if (key !== this.filmSize) {
      releaseFilm(gl, this.film);
      this.filmSize = key;
      this.film = enabled ? createFilm(gl, width, height) : null;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.film?.frame ?? null);
  }
  private finish(night: number, photo: boolean) {
    const gl = this.gl, w = this.canvas.width, h = this.canvas.height;
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    if (!w || !h || !this.finishTexture) return;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.film?.colour ?? this.finishTexture);
    if (!this.film && (w !== this.finishWidth || h !== this.finishHeight)) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, w, h, 0, gl.RGB, gl.UNSIGNED_BYTE, null);
      this.finishWidth = w;
      this.finishHeight = h;
    }
    if (!this.film) gl.copyTexSubImage2D(gl.TEXTURE_2D,0,0,0,0,0,w,h);
    gl.disable(gl.DEPTH_TEST);
    for (let i=0; i<8; i++) gl.disableVertexAttribArray(i);
    gl.useProgram(this.finishProgram);
    gl.uniform1i(this.location(this.finishProgram, "uImage"),0);
    gl.uniform1f(this.location(this.finishProgram, "uHdr"),this.film ? 1 : 0);
    gl.uniform1f(this.location(this.finishProgram, "uHasDepth"),this.film?.depth ? 1 : 0);
    // A disabled sampler still needs a complete, non-attached texture on WebGL 1.
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D,this.film?.depth ?? this.shadowTexture);
    gl.uniform1i(this.location(this.finishProgram, "uDepth"),1);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform2f(this.location(this.finishProgram, "uPixel"),1/w,1/h);
    gl.uniform1f(this.location(this.finishProgram, "uNight"),night);
    gl.uniform1f(this.location(this.finishProgram, "uFocus"),photo ? .55 : 0);
    const pos = gl.getAttribLocation(this.finishProgram,"aPosition");
    gl.bindBuffer(gl.ARRAY_BUFFER,this.skyBuffer);
    gl.enableVertexAttribArray(pos);
    gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
  }
  private drawMotes(state: FlightState, time: number, matrix: Mat4, wind: number, night: number, visual?: DeliveryVisual) {
    const gl = this.gl, origin = this.renderOrigin;
    let used = 0;
    const mote = (x: number, y: number, z: number, radius: number) => {
      if (used >= this.motes.length) return;
      this.motes[used++] = x;
      this.motes[used++] = y;
      this.motes[used++] = z;
      this.motes[used++] = radius;
    };
    const full = LEVELS[this.quality].tier > 0;
    for (const house of targetsNear(state.distance, full ? 500 : 220, 220, this.targets)) {
      const dx = -house.width*.25, dz = -house.depth*.18;
      const c = Math.cos(house.yaw), s = Math.sin(house.yaw);
      const top = house.y + cottageRoofHeight(dx,dz,house) + 3.7;
      const x = house.x+c*dx+s*dz, z = house.z+origin-s*dx+c*dz;
      for (let i=0; i<(full ? 13 : 6); i++) {
        const age = (time*.18 + house.localId*.17 + i/(full ? 13 : 6)) % 1;
        mote(x+age*age*wind*.9+Math.sin(time+age*6)*age, top+age*11,
          z+age*Math.sin(time*.4+house.localId), -(1.1+age*5)*Math.sin(age*Math.PI));
      }
    }
    const root = transform(this.rig.root.position, this.rig.root.rotation);
    for (const deer of this.rig.root.children.filter((part) => part.position[2] < -10)) {
      const nose = point(root,[deer.position[0],deer.position[1]+4.5,deer.position[2]-2.3]);
      for (let i=0; i<7; i++) {
        const age = (time*.65+i*.035+deer.position[0]*.08+1)%1;
        if (age > .55) continue;
        mote(nose[0]+age*wind*.17,nose[1]+age*.85,nose[2]-age*.8,-Math.sin(age*5.7)*1.4);
      }
    }
    for (const parcel of visual?.delivery.packages ?? []) {
      if (parcel.landed) continue;
      for (let i=1;i<=12;i++) {
        const age = i*.014;
        if (age>parcel.age) break;
        mote(parcel.position[0]-parcel.velocity[0]*age+Math.sin(i+time*5)*.08,
          parcel.position[1]-parcel.velocity[1]*age-4.905*age*age,
          parcel.position[2]+origin-parcel.velocity[2]*age, .25*(1-age*5));
      }
    }
    const elapsed = time-this.hitTime;
    if (elapsed >= 0 && elapsed < 1.75) {
      const [x,y,z] = this.focus;
      for (let i=0; i<64;i++) {
        const angle = i*2.39996, spread = (3+i%9)*elapsed;
        mote(x+Math.cos(angle)*spread,y+elapsed*(8+i%11-5*elapsed),z+origin+Math.sin(angle)*spread,
          (1.75-elapsed)*.7);
      }
    }
    if (!used) return;
    for (let i=0;i<8;i++) gl.disableVertexAttribArray(i);
    gl.useProgram(this.moteProgram);
    gl.uniform1f(this.location(this.moteProgram,"uPixelRatio"),this.ratio);
    gl.uniform1f(this.location(this.moteProgram,"uNight"),night);
    gl.uniformMatrix4fv(this.location(this.moteProgram,"uViewProjection"),false,matrix);
    gl.bindBuffer(gl.ARRAY_BUFFER,this.moteBuffer);
    gl.bufferData(gl.ARRAY_BUFFER,this.motes.subarray(0,used),gl.DYNAMIC_DRAW);
    const attr = gl.getAttribLocation(this.moteProgram,"aMote");
    gl.enableVertexAttribArray(attr);
    gl.vertexAttribPointer(attr,4,gl.FLOAT,false,0,0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.drawArrays(gl.POINTS,0,used/4);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }
  private releaseResources() {
    const gl = this.gl;
    for (const mesh of this.meshes.values()) gl.deleteBuffer(mesh.buffer);
    this.meshes.clear();
    this.worldStream.clear();
    for (const batch of this.forest) gl.deleteBuffer(batch.buffer);
    this.forest = [];
    if (this.guideBuffer) gl.deleteBuffer(this.guideBuffer);
    this.guideBuffer = null;
    if (this.moteBuffer) gl.deleteBuffer(this.moteBuffer);
    if (this.moteProgram) gl.deleteProgram(this.moteProgram);
    if (this.finishProgram) gl.deleteProgram(this.finishProgram);
    if (this.finishTexture) gl.deleteTexture(this.finishTexture);
    releaseFilm(gl, this.film);
    this.film = null;
    this.filmSize = "";
    this.locations.clear();
    if (this.glowBuffer) gl.deleteBuffer(this.glowBuffer);
    if (this.glowProgram) gl.deleteProgram(this.glowProgram);
    if (this.skyBuffer) gl.deleteBuffer(this.skyBuffer);
    if (this.snowBuffer) gl.deleteBuffer(this.snowBuffer);
    if (this.program) gl.deleteProgram(this.program);
    if (this.depthProgram) gl.deleteProgram(this.depthProgram);
    gl.deleteTexture(this.shadowTexture);
    gl.deleteFramebuffer(this.shadowFrame);
    gl.deleteRenderbuffer(this.shadowDepth);
    if (this.skyProgram) gl.deleteProgram(this.skyProgram);
    if (this.snowProgram) gl.deleteProgram(this.snowProgram);
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.worldWorker?.terminate();
    this.worldWorker = null;
    this.prepared.clear();
    this.preparing.clear();
    this.releaseResources();
    this.canvas.removeEventListener("webglcontextlost", this.onLost);
    this.canvas.removeEventListener("webglcontextrestored", this.onRestored);
  }
}
