// Topographic Flow • HorizonX component, HTML export 03.12.2026.
// Scoped mount for the atlas cover. https://horizonx.so/shaders/topographic-flow
// Original procedural terrain contours inspired by the supplied monochrome still.
// The reference is not used as a texture; all motion and geometry are generated.
const defaults = {
  background: '#080808', foreground: '#eeeeee',
  speed: 0.449999, scale: 1, density: 28, thickness: 0.85, relief: 1,
  distortion: 1, focus: 0.539999, depthOfField: 1.30001, exposure: 1, phase: 0, animate: true
};
const controls = [
  { key: 'speed', label: 'Speed / direction', min: -2, max: 2, step: 0.0500001 },
  { key: 'scale', label: 'Scale', min: 0.4, max: 2.50001, step: 0.0100001 },
  { key: 'density', label: 'Contour density', min: 8, max: 60, step: 1 },
  { key: 'thickness', label: 'Line thickness', min: 0.300001, max: 2.5, step: 0.0500001 },
  { key: 'relief', label: 'Terrain relief', min: 0, max: 2, step: 0.0100001 },
  { key: 'distortion', label: 'Flow distortion', min: 0, max: 2, step: 0.0100001 },
  { key: 'focus', label: 'Focus position', min: 0, max: 1, step: 0.0099999 },
  { key: 'depthOfField', label: 'Depth of field', min: 0, max: 3, step: 0.0499999 },
  { key: 'exposure', label: 'Exposure', min: 0.299999, max: 1.8, step: 0.0100001 },
  { key: 'phase', label: 'Timeline offset', min: 0, max: 60, step: 0.099999 }
];
const colourControls = [
  { key: 'background', label: 'Terrain colour' }, { key: 'foreground', label: 'Contour colour' }
];
function resolveState(input = {}) {
  const state = { ...defaults };
  for (const control of controls) {
    const value = Number(input[control.key] ?? defaults[control.key]);
    state[control.key] = Number.isFinite(value)
      ? Math.min(control.max, Math.max(control.min, value)) : defaults[control.key];
  }
  for (const { key } of colourControls) {
    state[key] = /^#[0-9a-f]{6}$/i.test(input[key] ?? '') ? input[key] : defaults[key];
  }
  state.animate = typeof input.animate === 'boolean' ? input.animate : defaults.animate;
  return state;
}
const rgb = (hex) => [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255);
const vertexSource = `
attribute vec2 a_position;
void main() { gl_Position = vec4(a_position, 0.0, 1.0); }
`;
const fragmentSource = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec3 u_colors[2];
uniform vec4 u_scene; // resolution.xy, time, scale
uniform vec4 u_shape; // density, thickness, relief, exposure
uniform vec4 u_lens; // focus, depth of field, distortion

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
             mix(hash21(i + vec2(0.0, 1.0)), hash21(i + 1.0), f.x), f.y);
}
float terrain(vec2 p, float t) {
  vec2 warp = vec2(noise(p * 0.65 + vec2(t, 4.3)),
                   noise(p * 0.65 + vec2(7.1, -t * 0.7)));
  p += (warp - 0.5) * 1.8 * u_lens.z;
  float h = 0.0, amplitude = 0.56;
  mat2 turn = mat2(0.8, -0.6, 0.6, 0.8);
  for (int i = 0; i < 3; i++) {
    h += amplitude * noise(p);
    p = turn * p * 2.03 + vec2(5.2, 9.7);
    amplitude *= 0.43;
  }
  return h;
}
void main() {
  vec2 uv = gl_FragCoord.xy / u_scene.xy;
  vec2 p = (gl_FragCoord.xy - 0.5 * u_scene.xy) / min(u_scene.x, u_scene.y);
  p *= 3.5 * u_scene.w;
  p.y *= 1.35;
  float t = u_scene.z * 0.055;
  p += vec2(t * 0.18, -t * 0.12) + vec2(2.15, 0.4);
  // Height-dependent projection bends the contour field into sloping ridges.
  float base = terrain(p, t);
  p.y += (base - 0.4) * u_shape.z * 1.4;
  float h = terrain(p, t);
  float epsilon = 0.006;
  vec2 slope = vec2(terrain(p + vec2(epsilon, 0.0), t) - h,
                    terrain(p + vec2(0.0, epsilon), t) - h) / epsilon;
  float gradient = max(length(slope), 0.018);
  float distanceToLine = abs(fract(h * u_shape.x + 0.5) - 0.5) / (u_shape.x * gradient);
  float pixel = 3.5 * u_scene.w / min(u_scene.x, u_scene.y);
  float sharpWidth = pixel * u_shape.y * 0.72;
  // Approximate optical blur in terrain space, conserving each line's energy.
  float defocus = pow(abs(uv.y - u_lens.x), 1.6) * u_lens.y * 0.22;
  float width = sqrt(sharpWidth * sharpWidth + defocus * defocus + pixel * pixel * 0.25);
  float line = exp(-0.5 * pow(distanceToLine / width, 2.0)) * sharpWidth / width;
  vec3 normal = normalize(vec3(-slope.x * u_shape.z, -slope.y * u_shape.z, 1.0));
  float light = max(dot(normal, normalize(vec3(-0.3, 0.7, 0.6))), 0.0);
  float rim = pow(max(0.0, -normal.y), 2.0);
  float focusLight = 0.55 + 0.45 * exp(-pow((uv.y - u_lens.x) * 4.0, 2.0));
  vec3 color = u_colors[0] * (0.65 + 1.1 * light);
  color += u_colors[1] * (0.035 * light * light + 0.08 * rim) * u_shape.z;
  color += u_colors[1] * line * focusLight * (0.6 + 0.4 * light);
  float vignette = 1.0 - 0.28 * smoothstep(0.25, 0.75, length(uv - 0.5));
  gl_FragColor = vec4(clamp(color * vignette * u_shape.w, 0.0, 1.0), 1.0);
}
`;

export function mountTopographicFlow(canvas, initial = {}, onError = () => {}) {
  let state = resolveState(initial);
  let gl, program, buffer, shaders = [], uniforms = {};
  let frame = 0, last = null, time = 0, visible = true, destroyed = false, lost = false;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function release() {
    if (gl) {
      shaders.forEach((shader) => gl.deleteShader(shader));
      if (buffer) gl.deleteBuffer(buffer);
      if (program) gl.deleteProgram(program);
    }
    shaders = []; program = null; buffer = null;
  }
  function initialize() {
    gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
    if (!gl) throw new Error('WebGL is unavailable in this browser.');
    const compile = (type, source) => {
      const shader = gl.createShader(type);
      shaders.push(shader);
      gl.shaderSource(shader, source); gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error('The shader could not be compiled.');
      return shader;
    };
    program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, vertexSource));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragmentSource));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('The shader could not be initialized.');
    gl.useProgram(program);
    buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, -1,1, 1,-1, 1,1]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, 'a_position');
    gl.enableVertexAttribArray(position); gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    for (const key of ['u_colors[0]', 'u_scene', 'u_shape', 'u_lens']) {
      uniforms[key] = gl.getUniformLocation(program, key);
    }
    onError('');
  }
  function draw() {
    if (destroyed || lost || !program) return;
    const box = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rawWidth = Math.max(1, Math.round(box.width * dpr));
    const rawHeight = Math.max(1, Math.round(box.height * dpr));
    const pixelScale = Math.min(1, Math.sqrt(1_200_000 / (rawWidth * rawHeight)));
    const width = Math.max(1, Math.round(rawWidth * pixelScale));
    const height = Math.max(1, Math.round(rawHeight * pixelScale));
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    gl.viewport(0, 0, width, height); gl.useProgram(program);
    const colors = colourControls.map(({ key }) => rgb(state[key]));
    gl.uniform3fv(uniforms['u_colors[0]'], new Float32Array(colors.flat()));
    gl.uniform4f(uniforms.u_scene, width, height, time + state.phase, state.scale);
    gl.uniform4f(uniforms.u_shape, state.density, state.thickness, state.relief, state.exposure);
    gl.uniform4f(uniforms.u_lens, state.focus, state.depthOfField, state.distortion, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }
  function tick(now) {
    frame = 0;
    if (last !== null) time += Math.min((now - last) / 1000, 0.1) * state.speed;
    last = now; draw(); schedule();
  }
  function schedule() {
    if (!frame && !destroyed && !lost && program && visible && !document.hidden && state.animate && Math.abs(state.speed) > 0.0001000001 && !motion.matches) {
      frame = requestAnimationFrame(tick);
    }
  }
  function refresh() {
    cancelAnimationFrame(frame); frame = 0; last = null; draw(); schedule();
  }
  function contextLost(event) {
    event.preventDefault(); lost = true; cancelAnimationFrame(frame); frame = 0;
    onError('The graphics context was interrupted. Waiting to reconnect…');
  }
  function contextRestored() {
    lost = false; shaders = []; program = null; buffer = null;
    try { initialize(); refresh(); } catch (error) { release(); onError(error.message); }
  }
  try { initialize(); } catch (error) { release(); onError(error.message); }
  const resize = new ResizeObserver(refresh); resize.observe(canvas);
  const intersection = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; refresh(); });
  intersection.observe(canvas);
  motion.addEventListener('change', refresh);
  document.addEventListener('visibilitychange', refresh);
  canvas.addEventListener('webglcontextlost', contextLost);
  canvas.addEventListener('webglcontextrestored', contextRestored);
  refresh();
  return {
    // Read back immediately after this draw; keep the live preview's clock intact.
    renderFrame(seconds) {
      const previous = time;
      time = state.animate ? seconds * state.speed : previous;
      try { draw(); } finally { time = previous; }
    },
    update(next) { state = resolveState(next); refresh(); },
    reset() { time = 0; refresh(); },
    destroy() {
      destroyed = true; cancelAnimationFrame(frame); resize.disconnect(); intersection.disconnect();
      motion.removeEventListener('change', refresh); document.removeEventListener('visibilitychange', refresh);
      canvas.removeEventListener('webglcontextlost', contextLost); canvas.removeEventListener('webglcontextrestored', contextRestored);
      release();
    }
  };
}

