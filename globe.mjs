import * as T from "./assets/three/three.module.min.js";

import { createCanvasGlobe } from "./globe-canvas.mjs";

const rad = Math.PI / 180;
const point = (lat, lon, r = 1) =>
  new T.Vector3(
    Math.cos(lat * rad) * Math.sin(lon * rad) * r,
    Math.sin(lat * rad) * r,
    Math.cos(lat * rad) * Math.cos(lon * rad) * r,
  );
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export function createCityGlobe(canvas, cities, hooks) {
  const options = { antialias: true, alpha: true, powerPreference: "low-power" };
  const context = canvas.getContext("webgl2", options);
  if (!context) return createCanvasGlobe(canvas, cities, hooks);
  const renderer = new T.WebGLRenderer({ canvas, context, ...options });
  canvas.dataset.renderer = "webgl";
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0, 0);
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(36, 1, 0.05, 30),
    world = new T.Group();
  world.rotation.order = "XYZ";
  scene.add(world);
  const geometries = [],
    materials = [];
  const geom = (g) => (geometries.push(g), g),
    mat = (m) => (materials.push(m), m);
  const sphere = geom(new T.SphereGeometry(1, 96, 60));
  sphere.rotateY(-Math.PI / 2);
  const earthMat = mat(new T.MeshBasicMaterial({ color: 0xffffff }));
  const earth = new T.Mesh(sphere, earthMat);
  world.add(earth);
  let disposed = false,
    textured = false,
    frame = 0;
  const surface = new T.TextureLoader().load(
    new URL("./assets/world-surface.webp", import.meta.url).href,
    () => {
      textured = true;
      if (!disposed) draw();
    },
    undefined,
    () => {
      if (!disposed) hooks.error?.();
    },
  );
  surface.colorSpace = T.SRGBColorSpace;
  surface.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  earthMat.map = surface;
  const lines = [];
  function gridLine(a, b) {
    lines.push(...a.toArray(), ...b.toArray());
  }
  for (let lon = -180; lon < 180; lon += 20)
    for (let lat = -86; lat < 86; lat += 2) gridLine(point(lat, lon, 1.001), point(lat + 2, lon, 1.001));
  for (let lat = -75; lat <= 75; lat += 15)
    for (let lon = -180; lon < 180; lon += 2) gridLine(point(lat, lon, 1.001), point(lat, lon + 2, 1.001));
  const grid = geom(new T.BufferGeometry());
  grid.setAttribute("position", new T.Float32BufferAttribute(lines, 3));
  world.add(
    new T.LineSegments(
      grid,
      mat(new T.LineBasicMaterial({ color: 0xa6a489, transparent: true, opacity: 0.18 })),
    ),
  );
  const markers = [],
    pinSphere = geom(new T.SphereGeometry(1, 12, 8));
  const pinMat = mat(new T.MeshBasicMaterial({ color: 0xffae64 })),
    pinCore = mat(new T.MeshBasicMaterial({ color: 0xffe6af }));
  for (const c of cities) {
    const vec = point(c.coords[0], c.coords[1], 1.008),
      size = 0.009 + 0.003 * Math.sqrt(c.brands.length);
    const marker = new T.Mesh(pinSphere, pinMat);
    marker.scale.setScalar(size);
    marker.position.copy(vec);
    world.add(marker);
    const core = new T.Mesh(pinSphere, pinCore);
    core.scale.setScalar(size * 0.51);
    core.position.copy(vec).multiplyScalar(1 + size * 0.7);
    world.add(core);
    markers.push({ vec, c });
  }
  let pitch = 52 * rad,
    yaw = -56 * rad,
    dist = 3.12;
  const scratch = new T.Vector3(),
    abort = new AbortController(),
    signal = abort.signal;
  function draw() {
    if (disposed || frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (disposed) return;
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      if (!w || !h) return;
      const px = renderer.getPixelRatio();
      if (Math.abs(canvas.width - w * px) > 1 || Math.abs(canvas.height - h * px) > 1)
        renderer.setSize(w, h, false);
      world.rotation.set(pitch, yaw, 0, "XYZ");
      camera.aspect = w / h;
      camera.position.set(0, 0, dist);
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      if (textured) canvas.dataset.ready = "true";
    });
  }
  function zoom(factor) {
    dist = clamp(dist * factor, 1.66, 5.1);
    draw();
  }
  function reset() {
    pitch = 52 * rad;
    yaw = -56 * rad;
    dist = 3.12;
    draw();
  }
  function nearest(x, y) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    let best = null,
      dd = 16 * 16;
    for (const p of markers) {
      scratch.copy(p.vec).applyMatrix4(world.matrixWorld);
      if (scratch.z * dist <= 1) continue;
      scratch.project(camera);
      const dx = ((scratch.x + 1) * w) / 2 - x,
        dy = ((1 - scratch.y) * h) / 2 - y,
        d = dx * dx + dy * dy;
      if (d < dd) {
        best = p.c;
        dd = d;
      }
    }
    return best;
  }
  let drag = null;
  function coords(e) {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (e.button !== 0) return;
      drag = { x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, moved: false };
      canvas.setPointerCapture(e.pointerId);
    },
    { signal },
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      const [x, y] = coords(e);
      if (drag) {
        const dx = e.clientX - drag.lastX,
          dy = e.clientY - drag.lastY;
        if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 4) drag.moved = true;
        if (drag.moved) {
          yaw += (dx * 0.0055 * dist) / 3.12;
          pitch = clamp(pitch + (dy * 0.0055 * dist) / 3.12, -1.45, 1.45);
          draw();
        }
        drag.lastX = e.clientX;
        drag.lastY = e.clientY;
        hooks.hover(null, x, y);
      } else {
        const c = nearest(x, y);
        canvas.style.cursor = c ? "pointer" : "grab";
        hooks.hover(c, x, y);
      }
    },
    { signal },
  );
  canvas.addEventListener(
    "pointerup",
    (e) => {
      if (!drag) return;
      const [x, y] = coords(e),
        c = !drag.moved && nearest(x, y);
      drag = null;
      if (c) hooks.select(c.city);
    },
    { signal },
  );
  canvas.addEventListener("pointercancel", () => (drag = null), { signal });
  canvas.addEventListener("pointerleave", () => hooks.hover(null, 0, 0), { signal });
  canvas.addEventListener(
    "wheel",
    (e) => {
      if (!e.ctrlKey && !e.metaKey && document.activeElement !== canvas) return;
      e.preventDefault();
      zoom(e.deltaY > 0 ? 1.09 : 1 / 1.09);
    },
    { signal, passive: false },
  );
  canvas.addEventListener(
    "keydown",
    (e) => {
      if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "+", "=", "-", "Home"].includes(e.key)) return;
      e.preventDefault();
      if (e.key === "Home") reset();
      else if (e.key === "+" || e.key === "=") zoom(0.88);
      else if (e.key === "-") zoom(1.13);
      else if (e.key === "ArrowLeft") yaw -= 0.12;
      else if (e.key === "ArrowRight") yaw += 0.12;
      else pitch = clamp(pitch + (e.key === "ArrowUp" ? 0.1 : -0.1), -1.45, 1.45);
      draw();
    },
    { signal },
  );
  const ro = new ResizeObserver(draw);
  ro.observe(canvas);
  draw();
  return {
    in: () => zoom(0.82),
    out: () => zoom(1.22),
    reset,
    destroy() {
      disposed = true;
      abort.abort();
      ro.disconnect();
      cancelAnimationFrame(frame);
      surface.dispose();
      materials.forEach((m) => m.dispose());
      geometries.forEach((g) => g.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
