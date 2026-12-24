// Draws the lines and their glow. The glow is light from thin lines, blurred twice at low
// resolution in floating point, then added to the picture in one pass. Noise that hides 8-bit
// banding goes in once, at the very end, so nothing builds up or crawls as the lines move.

const LINE_VERTEX = `#version 300 es
layout(location=0) in vec2 place;
layout(location=1) in vec3 edge; // across, half width, soft width
layout(location=2) in vec4 colour;
uniform vec2 size;
out vec3 e; out vec4 c;
void main(){ gl_Position=vec4(place.x/size.x*2.-1.,1.-place.y/size.y*2.,0.,1.); e=edge; c=colour; }`;

const LINE_FRAGMENT = `#version 300 es
precision highp float;
in vec3 e; in vec4 c; out vec4 result;
void main(){ result=c*smoothstep(0.,1.,(e.y+e.z*.5-abs(e.x))/e.z); }`;

const SCREEN_VERTEX = `#version 300 es
out vec2 uv;
void main(){ uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(uv*2.-1.,0.,1.); }`;

const BLUR_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D source; uniform vec2 along; uniform float sigma;
in vec2 uv; out vec4 result;
void main(){
  vec3 sum=texture(source,uv).rgb; float total=1.;
  for(int i=1;i<=12;i++){
    float w=exp(-float(i*i)/(2.*sigma*sigma));
    sum+=w*(texture(source,uv+along*float(i)).rgb+texture(source,uv-along*float(i)).rgb); total+=2.*w;
  }
  result=vec4(sum/total,1.);
}`;

/** How many points of the wave light the space around it. */
export const LAMPS = 16;

const AIR_FRAGMENT = `#version 300 es
#define LAMPS ${LAMPS}
precision highp float;
uniform float aspect; uniform vec3 lamps[LAMPS];
// Empty space with nothing in it to catch the light but the air. Every point of the wave lights the
// air around it as brightly as it shines there. x and y are places, z is how bright. Lengths are in
// screen heights, from the top left.
in vec2 uv; out vec4 result;
void main(){
  vec2 at=vec2(uv.x*aspect,1.-uv.y);
  float sum=0.;
  for(int i=0;i<LAMPS;i++){
    vec2 to=lamps[i].xy-at;
    sum+=lamps[i].z/(1.+30.*dot(to,to));
  }
  result=vec4(sum/float(LAMPS));
}
`;

const FINAL_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D near; uniform sampler2D far;
uniform vec2 strength; uniform vec3 lamp; uniform vec3 ground; uniform sampler2D air;
in vec2 uv; out vec4 result;
float noise(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
// The wave's own light again, further off: smaller, softer and drawn towards a point deep in the space.
vec3 beyond(float scale){
  vec2 deep=vec2(1.,.62);
  return texture(far,deep+(uv-deep)/scale).rgb*smoothstep(0.,.25,deep.x+(uv.x-deep.x)/scale);
}
void main(){
  vec3 light=texture(near,uv).rgb*strength.x+texture(far,uv).rgb*strength.y;
  light+=lamp*texture(air,uv).r+(beyond(.74)*.35+beyond(.5)*.25)*max(lamp.r,max(lamp.g,lamp.b));
  // Bright spots run towards white, like a neon tube, instead of clipping.
  vec3 colour=vec3(.0157,.0157,.0196)+1.-exp(-light);
  colour=ground+colour-ground*colour;
  float grain=noise(gl_FragCoord.xy)+noise(gl_FragCoord.xy+vec2(47.,17.))-1.;
  result=vec4(colour+grain/255.,1.);
}`;

const STRIDE = 9;
export type Rgb = readonly [number, number, number];
type Target = { texture: WebGLTexture; buffer: WebGLFramebuffer; width: number; height: number };

class Program {
  readonly handle: WebGLProgram;
  private places = new Map<string, WebGLUniformLocation | null>();

  constructor(private gl: WebGL2RenderingContext, vertex: string, fragment: string) {
    this.handle = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(this.handle, shader);
    }
    gl.linkProgram(this.handle);
    if (!gl.getProgramParameter(this.handle, gl.LINK_STATUS)) throw new Error("A wave shader did not compile");
  }

  at(name: string) {
    if (!this.places.has(name)) this.places.set(name, this.gl.getUniformLocation(this.handle, name));
    return this.places.get(name)!;
  }
}

class Strip {
  data = new Float32Array(STRIDE * 1024);
  used = 0;

  /** Adds a line through `points`, or through one in so many of them. */
  add(points: Float32Array, strength: Float32Array, half: number, soft: number, [r, g, b]: Rgb, alpha: number, every = 1) {
    const last = points.length / 2 - 1;
    const count = Math.floor(last / every) + 1;
    const needed = this.used + (count + 1) * 2 * STRIDE;
    if (needed > this.data.length) {
      const larger = new Float32Array(needed * 2);
      larger.set(this.data.subarray(0, this.used));
      this.data = larger;
    }
    const reach = half + soft * 0.5;
    for (let k = 0; k <= last; k += every) {
      const before = Math.max(0, k - every) * 2;
      const after = Math.min(last, k + every) * 2;
      const dx = points[after]! - points[before]!;
      const dy = points[after + 1]! - points[before + 1]!;
      const length = Math.hypot(dx, dy) || 1;
      const nx = (-dy / length) * reach;
      const ny = (dx / length) * reach;
      const a = alpha * strength[k]!;
      const x = points[k * 2]!;
      const y = points[k * 2 + 1]!;
      // Repeating the first and last corners joins every line into one strip.
      if (k === 0) this.push(x - nx, y - ny, -reach, half, soft, r * a, g * a, b * a, a);
      this.push(x - nx, y - ny, -reach, half, soft, r * a, g * a, b * a, a);
      this.push(x + nx, y + ny, reach, half, soft, r * a, g * a, b * a, a);
      if (k + every > last) this.push(x + nx, y + ny, reach, half, soft, r * a, g * a, b * a, a);
    }
  }

  // Runs tens of thousands of times a frame, so it writes in place and creates nothing.
  private push(x: number, y: number, across: number, half: number, soft: number, r: number, g: number, b: number, a: number) {
    const { data, used } = this;
    data[used] = x;
    data[used + 1] = y;
    data[used + 2] = across;
    data[used + 3] = half;
    data[used + 4] = soft;
    data[used + 5] = r;
    data[used + 6] = g;
    data[used + 7] = b;
    data[used + 8] = a;
    this.used = used + STRIDE;
  }
}

export class Renderer {
  /** Thin, coloured lines that only feed the glow. */
  readonly glow = new Strip();
  /** The lines you see. */
  readonly lines = new Strip();
  private gl: WebGL2RenderingContext;
  private drawLine: Program;
  private blur: Program;
  private air: Program;
  private final: Program;
  private deep: boolean;
  private targets: Target[] = [];
  private width = 1;
  private height = 1;

  constructor(private canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "low-power" });
    if (!gl) throw new Error("WebGL2 is not available");
    this.gl = gl;
    this.deep = Boolean(gl.getExtension("EXT_color_buffer_float") ?? gl.getExtension("EXT_color_buffer_half_float"));
    this.drawLine = new Program(gl, LINE_VERTEX, LINE_FRAGMENT);
    this.blur = new Program(gl, SCREEN_VERTEX, BLUR_FRAGMENT);
    this.air = new Program(gl, SCREEN_VERTEX, AIR_FRAGMENT);
    this.final = new Program(gl, SCREEN_VERTEX, FINAL_FRAGMENT);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    let offset = 0;
    [2, 3, 4].forEach((count, index) => {
      gl.enableVertexAttribArray(index);
      gl.vertexAttribPointer(index, count, gl.FLOAT, false, STRIDE * 4, offset);
      offset += count * 4;
    });
  }

  private target(width: number, height: number, deep: boolean): Target {
    const { gl } = this;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    if (deep) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [key, value] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ] as const)
      gl.texParameteri(gl.TEXTURE_2D, key, value);
    const buffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    return { texture, buffer, width, height };
  }

  resize(width: number, height: number, density: number) {
    const { gl } = this;
    this.canvas.width = this.width = Math.max(1, Math.round(width * density));
    this.canvas.height = this.height = Math.max(1, Math.round(height * density));
    for (const { texture, buffer } of this.targets) {
      gl.deleteTexture(texture);
      gl.deleteFramebuffer(buffer);
    }
    // Blur sizes are set in CSS pixels, so the glow looks the same on every screen.
    const half = [Math.ceil(width / 2), Math.ceil(height / 2)] as const;
    const eighth = [Math.ceil(width / 8), Math.ceil(height / 8)] as const;
    this.targets = [
      this.target(...half, this.deep),
      this.target(...half, this.deep),
      this.target(...eighth, this.deep),
      this.target(...eighth, this.deep),
      this.target(...eighth, this.deep),
    ];
  }

  /** Draws into a target of its own, or over what is on the screen. */
  private strip({ data, used }: Strip, into?: Target) {
    const { gl } = this;
    if (into) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, into.buffer);
      gl.viewport(0, 0, into.width, into.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, into ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.drawLine.handle);
    gl.uniform2f(this.drawLine.at("size"), this.width, this.height);
    gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, used), gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, used / STRIDE);
    gl.disable(gl.BLEND);
  }

  private soften(from: Target, into: Target, sideways: boolean, sigma: number) {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, into.buffer);
    gl.viewport(0, 0, into.width, into.height);
    gl.bindTexture(gl.TEXTURE_2D, from.texture);
    gl.uniform2f(this.blur.at("along"), sideways ? 1 / into.width : 0, sideways ? 0 : 1 / into.height);
    gl.uniform1f(this.blur.at("sigma"), sigma);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** `near` and `far` are how strong the tight and the wide glow are, `lamp` the light in the
   * space around, `ground` the colour of the dark. */
  flush(near: number, far: number, lamp: Rgb, ground: Rgb, lamps: Float32Array) {
    const { gl } = this;
    const [a, b, c, d, air] = this.targets as [Target, Target, Target, Target, Target];
    this.strip(this.glow, a);

    gl.useProgram(this.blur.handle);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(this.blur.at("source"), 0);
    this.soften(a, b, true, 3);
    this.soften(b, a, false, 3);
    this.soften(a, c, true, 5);
    this.soften(c, d, false, 5);

    // So soft that a small picture of it is enough, and far quicker.
    gl.bindFramebuffer(gl.FRAMEBUFFER, air.buffer);
    gl.useProgram(this.air.handle);
    gl.uniform1f(this.air.at("aspect"), this.width / this.height);
    gl.uniform3fv(this.air.at("lamps"), lamps);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.width, this.height);
    gl.useProgram(this.final.handle);
    ([["near", a], ["far", d], ["air", air]] as const).forEach(([name, target], unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, target.texture);
      gl.uniform1i(this.final.at(name), unit);
    });
    gl.uniform2f(this.final.at("strength"), near, far);
    gl.uniform3f(this.final.at("lamp"), ...lamp);
    gl.uniform3f(this.final.at("ground"), ...ground);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // The lines go straight onto the light.
    this.strip(this.lines);
    // A texture can't stay bound here while the next frame draws into it.
    for (let unit = 2; unit >= 0; unit -= 1) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, null);
    }
    this.glow.used = 0;
    this.lines.used = 0;
  }
}
