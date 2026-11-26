// Presents the 320x240 framebuffer on a big canvas through a composite-video / CRT
// shader. Falls back to plain nearest-neighbour scaling without WebGL.
import { W, H } from "./renderer.js";

const VS = `
attribute vec2 p;
varying vec2 uv;
void main() { uv = p * 0.5 + 0.5; uv.y = 1.0 - uv.y; gl_Position = vec4(p, 0.0, 1.0); }`;

const FS = `
precision mediump float;
uniform sampler2D tex;
uniform vec2 out_res;
uniform float time;
uniform float curvature;
uniform float scan;
varying vec2 uv;
vec2 curve(vec2 c) {
  c = c * 2.0 - 1.0;
  vec2 o = abs(c.yx) / vec2(5.5, 4.5);
  c = c + c * o * o * curvature;
  return c * 0.5 + 0.5;
}
void main() {
  vec2 c = curve(uv);
  if (c.x < 0.0 || c.y < 0.0 || c.x > 1.0 || c.y > 1.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  float px = 1.0 / ${W}.0;
  // composite-ish chroma bleed: luma sharp-ish, chroma smeared
  vec3 a = texture2D(tex, c).rgb;
  vec3 l = texture2D(tex, c - vec2(px, 0.0)).rgb;
  vec3 r = texture2D(tex, c + vec2(px, 0.0)).rgb;
  vec3 l2 = texture2D(tex, c - vec2(2.0 * px, 0.0)).rgb;
  vec3 col = a * 0.5 + (l + r) * 0.2 + l2 * 0.1;
  col.r = mix(col.r, texture2D(tex, c + vec2(0.7 * px, 0.0)).r, 0.5);
  col.b = mix(col.b, texture2D(tex, c - vec2(0.9 * px, 0.0)).b, 0.5);
  // scanlines: line structure at 240 lines
  float line = sin(c.y * ${H}.0 * 3.14159265);
  float sl = mix(1.0, 0.62 + 0.38 * abs(line), scan);
  // slot mask-ish column modulation
  float m = 0.93 + 0.07 * sin(gl_FragCoord.x * 2.094);
  col *= sl * m;
  // bloom-ish lift of brights
  col += max(col - 0.7, 0.0) * 0.35;
  // vignette
  vec2 v = c * (1.0 - c.yx);
  col *= pow(v.x * v.y * 15.0, 0.22);
  col *= 1.12;
  gl_FragColor = vec4(col, 1.0);
}`;

export class Presenter {
  constructor(displayCanvas, opts = {}) {
    this.canvas = displayCanvas;
    this.src = document.createElement("canvas");
    this.src.width = W;
    this.src.height = H;
    this.sctx = this.src.getContext("2d");
    this.crt = opts.crt !== false;
    this.gl = null;
    if (this.crt) this._initGL();
    if (!this.gl) {
      this.ctx = displayCanvas.getContext("2d");
      this.ctx.imageSmoothingEnabled = false;
    }
    this.curvature = 1;
    this.scan = 1;
  }

  _initGL() {
    try {
      const gl = this.canvas.getContext("webgl", { antialias: false, preserveDrawingBuffer: true });
      if (!gl) return;
      const sh = (type, s) => {
        const o = gl.createShader(type);
        gl.shaderSource(o, s);
        gl.compileShader(o);
        if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o));
        return o;
      };
      const pr = gl.createProgram();
      gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS));
      gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
      gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
      gl.useProgram(pr);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(pr, "p");
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.u = {
        res: gl.getUniformLocation(pr, "out_res"),
        time: gl.getUniformLocation(pr, "time"),
        curvature: gl.getUniformLocation(pr, "curvature"),
        scan: gl.getUniformLocation(pr, "scan"),
      };
      this.gl = gl;
    } catch (e) {
      console.warn("CRT shader unavailable, falling back", e);
      this.gl = null;
    }
  }

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(W, Math.round(rect.width * dpr));
    const h = Math.max(H, Math.round(rect.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      if (this.ctx) this.ctx.imageSmoothingEnabled = false;
    }
  }

  present(renderer, time = 0) {
    // 16-bit colour: quantize to RGB565 before scan-out
    const c = renderer.color;
    for (let i = 0; i < c.length; i += 1) c[i] &= 0xfff8fcf8;
    this.sctx.putImageData(renderer.image, 0, 0);
    this.resize();
    if (this.gl) {
      const gl = this.gl;
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.src);
      gl.uniform2f(this.u.res, this.canvas.width, this.canvas.height);
      gl.uniform1f(this.u.time, time);
      gl.uniform1f(this.u.curvature, this.curvature);
      gl.uniform1f(this.u.scan, this.scan);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    } else {
      this.ctx.drawImage(this.src, 0, 0, this.canvas.width, this.canvas.height);
    }
  }
}
