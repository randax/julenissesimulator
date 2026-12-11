/** Optional HDR scene target. An unsupported attachment falls back to the browser's
 * antialiased drawing buffer, without requesting different WebGL contexts. */
export type FilmTarget = {
  frame: WebGLFramebuffer;
  colour: WebGLTexture;
  depth: WebGLTexture | null;
  depthBuffer: WebGLRenderbuffer | null;
  width: number;
  height: number;
};

export function releaseFilm(gl: WebGLRenderingContext, target: FilmTarget | null) {
  if (!target) return;
  gl.deleteFramebuffer(target.frame);
  gl.deleteTexture(target.colour);
  gl.deleteTexture(target.depth);
  gl.deleteRenderbuffer(target.depthBuffer);
}

function attachTexture(gl: WebGLRenderingContext, texture: WebGLTexture, width: number,
  height: number, attachment: number, format: number, type: number, filter: number) {
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, format, width, height, 0, format, type, null);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, attachment, gl.TEXTURE_2D, texture, 0);
}

export function createFilm(gl: WebGLRenderingContext, width: number, height: number): FilmTarget | null {
  const half = gl.getExtension("OES_texture_half_float");
  if (!half || !gl.getExtension("EXT_color_buffer_half_float") ||
      width * height > 9_000_000 || width <= 0 || height <= 0) return null;
  const frame = gl.createFramebuffer();
  const colour = gl.createTexture();
  if (!frame || !colour) {
    gl.deleteFramebuffer(frame);
    gl.deleteTexture(colour);
    return null;
  }
  const target: FilmTarget = { frame, colour, depth: null, depthBuffer: null, width, height };
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  attachTexture(gl, colour, width, height, gl.COLOR_ATTACHMENT0, gl.RGBA, half.HALF_FLOAT_OES,
    gl.getExtension("OES_texture_half_float_linear") ? gl.LINEAR : gl.NEAREST);
  if (gl.getExtension("WEBGL_depth_texture")) {
    target.depth = gl.createTexture();
    if (target.depth) {
      attachTexture(gl, target.depth, width, height, gl.DEPTH_ATTACHMENT, gl.DEPTH_COMPONENT,
        gl.UNSIGNED_INT, gl.NEAREST);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, null, 0);
        gl.deleteTexture(target.depth);
        target.depth = null;
      }
    }
  }
  if (!target.depth) {
    target.depthBuffer = gl.createRenderbuffer();
    if (target.depthBuffer) {
      gl.bindRenderbuffer(gl.RENDERBUFFER, target.depthBuffer);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, width, height);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, target.depthBuffer);
    }
  }
  const complete = (target.depth || target.depthBuffer) &&
    gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.bindTexture(gl.TEXTURE_2D, null);
  gl.bindRenderbuffer(gl.RENDERBUFFER, null);
  if (complete) return target;
  releaseFilm(gl, target);
  return null;
}
