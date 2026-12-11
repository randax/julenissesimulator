import { part, STRIDE, type Vec3, type ModelPart } from "./geometry.ts";

interface Catalog {
  nodes: { name: string; mesh: number; translation: Vec3 }[];
  meshes: {
    primitives: { indices: number; attributes: Record<string, number> }[];
  }[];
  accessors: {
    bufferView: number;
    componentType: number;
    count: number;
    type: string;
  }[];
  bufferViews: { byteOffset: number; byteLength: number }[];
}

export type Cast = ReturnType<typeof decodeCast>;

/** Read the indexed, vertex-painted GLB exported by art/export.py. The mutable
 * transforms belong to instances, while geometry is shared across the team. */
export function decodeCast(buffer: ArrayBuffer) {
  const view = new DataView(buffer);
  const u32 = (i: number) => view.getUint32(i, true);
  if (
    u32(0) !== 0x46546c67 ||
    u32(4) !== 2 ||
    u32(8) !== buffer.byteLength ||
    u32(16) !== 0x4e4f534a
  )
    throw Error("Ugyldig 3D-fil");
  const gltf: Catalog = JSON.parse(
    new TextDecoder().decode(new Uint8Array(buffer, 20, u32(12))),
  );
  const base = 28 + u32(12);
  if (
    u32(base - 4) !== 0x004e4942 ||
    u32(base - 8) !== buffer.byteLength - base
  )
    throw Error("Ufullstendig 3D-fil");
  function read(id: number, type: string, component: number, width: number) {
    const a = gltf.accessors[id],
      b = gltf.bufferViews[a.bufferView];
    const T =
      component === 5123
        ? Uint16Array
        : component === 5125
          ? Uint32Array
          : Float32Array;
    if (
      a.type !== type ||
      a.componentType !== component ||
      b.byteLength !== a.count * width * T.BYTES_PER_ELEMENT
    )
      throw Error("Ugyldig modellformat");
    return new T(buffer, base + b.byteOffset, a.count * width);
  }
  const library = new Map<string, { mesh: Float32Array; position: Vec3 }>();
  for (const node of gltf.nodes) {
    const primitive = gltf.meshes[node.mesh].primitives[0],
      a = primitive.attributes;
    const pos = read(a.POSITION, "VEC3", 5126, 3),
      normal = read(a.NORMAL, "VEC3", 5126, 3);
    const paint = read(a.COLOR_0, "VEC4", 5123, 4),
      material = read(a._FINISH, "SCALAR", 5126, 1);
    const index = read(
      primitive.indices,
      "SCALAR",
      gltf.accessors[primitive.indices].componentType,
      1,
    );
    if (
      index.length % 3 ||
      index.length > 1_000_000 ||
      pos.length !== normal.length ||
      paint.length !== material.length * 4 ||
      pos.length !== material.length * 3
    )
      throw Error("Ugyldig modellstørrelse");
    const vertices = new Float32Array(index.length * STRIDE);
    const rgb = new Float32Array(paint.length);
    for (let j = 0; j < paint.length; j++)
      rgb[j] = Math.pow(paint[j] / 65535, 1 / 2.2);
    for (let i = 0; i < index.length; i++) {
      const j = index[i],
        at = i * STRIDE;
      if (j >= material.length) throw Error("Ugyldig trekant");
      for (let k = 0; k < 3; k++) {
        vertices[at + k] = pos[j * 3 + k];
        vertices[at + 3 + k] = normal[j * 3 + k];
        vertices[at + 6 + k] = rgb[j * 4 + k];
      }
      vertices[at + 9] = material[j];
    }
    library.set(node.name, { mesh: vertices, position: node.translation });
  }
  return (name: string): ModelPart => {
    const asset = library.get(name);
    if (!asset) throw Error("Mangler modell: " + name);
    return part(asset.mesh, [...asset.position]);
  };
}
let pending: Promise<Cast> | undefined;
export function loadCast() {
  return (pending ??= fetch("/models/juleferd.glb")
    .then((response) => {
      if (!response.ok) throw Error("Kunne ikke hente 3D-modellene.");
      return response.arrayBuffer();
    })
    .then(decodeCast)
    .catch((error) => {
      pending = undefined;
      throw error;
    }));
}
