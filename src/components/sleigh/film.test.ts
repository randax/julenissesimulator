import assert from "node:assert/strict";
import test from "node:test";
import { createFilm, releaseFilm } from "./film.ts";

function device(extensions: string[], statuses: number[]) {
  const live = new Set<object>();
  const create = () => {
    const handle = {};
    live.add(handle);
    return handle;
  };
  let bound: object | null = null;
  const remove = (handle: object | null) => { if (handle) assert.ok(live.delete(handle)); };
  const noop = () => {};
  const gl = {
    FRAMEBUFFER_COMPLETE: 1,
    getExtension(name: string) { return extensions.includes(name) ? { HALF_FLOAT_OES: 10 } : null; },
    createFramebuffer: create, createTexture: create, createRenderbuffer: create,
    deleteFramebuffer: remove, deleteTexture: remove, deleteRenderbuffer: remove,
    bindFramebuffer(_type: number, value: object | null) { bound = value; },
    bindTexture: noop, texParameteri: noop, texImage2D: noop, framebufferTexture2D: noop,
    bindRenderbuffer: noop, renderbufferStorage: noop, framebufferRenderbuffer: noop,
    checkFramebufferStatus() { return statuses.shift() ?? 1; },
  } as unknown as WebGLRenderingContext;
  return { gl, live, bound: () => bound };
}

const hdr = ["OES_texture_half_float", "EXT_color_buffer_half_float"];
test("unsupported or oversized HDR targets keep the original framebuffer", () => {
  for (const [extensions, width] of [[[], 1080], [hdr, 10000]] as const) {
    const { gl, live, bound } = device([...extensions], []);
    assert.equal(createFilm(gl, width, 1080), null);
    assert.equal(live.size, 0);
    assert.equal(bound(), null);
  }
});

test("HDR targets release all attachments with and without sampleable depth", () => {
  for (const depth of [true, false]) {
    const { gl, live, bound } = device([...hdr, "WEBGL_depth_texture"], [depth ? 1 : 0, 1]);
    const target = createFilm(gl, 1280, 720);
    assert.ok(target);
    assert.equal(Boolean(target.depth), depth);
    assert.equal(Boolean(target.depthBuffer), !depth);
    assert.equal(bound(), null);
    assert.equal(live.size, 3);
    releaseFilm(gl, target);
    assert.equal(live.size, 0);
  }
});

test("an incomplete HDR framebuffer falls back without leaking GPU resources", () => {
  const { gl, live, bound } = device([...hdr, "WEBGL_depth_texture"], [0, 0]);
  assert.equal(createFilm(gl, 1280, 720), null);
  assert.equal(bound(), null);
  assert.equal(live.size, 0);
});
