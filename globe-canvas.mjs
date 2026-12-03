// Orthographic projection of the same equirectangular map for browsers using software graphics.
const rad = Math.PI / 180,
  clamp = (n, a, b) => Math.max(a, Math.min(b, n));
export function createCanvasGlobe(canvas, cities, hooks) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  const layer = document.createElement("canvas"),
    surface = layer.getContext("2d");
  const mask = document.createElement("canvas"),
    pixels = mask.getContext("2d", { willReadFrequently: true });
  const img = new Image();
  let texture = null,
    tw = 0,
    th = 0;
  let lat = 52 * rad,
    lon = 56 * rad,
    scale = 1,
    frame = 0,
    gone = false,
    drag = null,
    screen = [];
  const ctr = new AbortController(),
    signal = ctr.signal;
  let w, h, cx, cy, r, cp, sp;
  function project(a, b) {
    const d = b - lon,
      cos = Math.cos(a),
      sin = Math.sin(a),
      z = sp * sin + cp * cos * Math.cos(d);
    return { x: cx + r * cos * Math.sin(d), y: cy - r * (cp * sin - sp * cos * Math.cos(d)), z };
  }
  function meridian(coords) {
    ctx.beginPath();
    let last = false;
    for (const [a, b] of coords) {
      const p = project(a * rad, b * rad);
      if (p.z >= 0) {
        if (last) ctx.lineTo(p.x, p.y);
        else ctx.moveTo(p.x, p.y);
      }
      last = p.z >= 0;
    }
    ctx.stroke();
  }
  function paint() {
    frame = 0;
    if (gone) return;
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    if (!w || !h) return;
    const px = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * px) || canvas.height !== Math.round(h * px)) {
      canvas.width = Math.round(w * px);
      canvas.height = Math.round(h * px);
    }
    ctx.setTransform(px, 0, 0, px, 0, 0);
    ctx.clearRect(0, 0, w, h);
    cx = w * 0.5;
    cy = h * 0.5;
    r = Math.min(w * 0.46, h * 0.456) * scale;
    cp = Math.cos(lat);
    sp = Math.sin(lat);
    const size = Math.max(32, Math.min(460, Math.ceil(r * 2)));
    if (layer.width !== size || layer.height !== size) {
      layer.width = size;
      layer.height = size;
    }
    const frameData = surface.createImageData(size, size),
      buf = frameData.data,
      radial = size / 2;
    for (let yy = 0; yy < size; yy++) {
      const ny = (radial - yy - 0.5) / radial,
        ny2 = ny * ny;
      const k = Math.sqrt(Math.max(0, 1 - ny2));
      const left = Math.max(0, Math.floor(radial * (1 - k))),
        right = Math.min(size, Math.ceil(radial * (1 + k)));
      for (let xx = left; xx < right; xx++) {
        const nx = (xx + 0.5 - radial) / radial,
          q = 1 - ny2 - nx * nx;
        if (q < 0) continue;
        const z = Math.sqrt(q),
          a = Math.asin(clamp(ny * cp + z * sp, -1, 1)),
          b = lon + Math.atan2(nx, z * cp - ny * sp);
        const tx = texture ? ((Math.floor((b / (2 * Math.PI) + 0.5) * tw) % tw) + tw) % tw : 0,
          ty = texture ? clamp(Math.floor((0.5 - a / Math.PI) * th), 0, th - 1) : 0,
          ti = (ty * tw + tx) * 4,
          i = (yy * size + xx) * 4;
        const glow = 0.72 + 0.25 * z + 0.12 * ny - 0.09 * nx,
          edge = (1 - z) ** 4 * 12;
        buf[i] = (texture ? texture[ti] : 29) * glow + edge;
        buf[i + 1] = (texture ? texture[ti + 1] : 38) * glow + edge;
        buf[i + 2] = (texture ? texture[ti + 2] : 34) * glow + edge;
        buf[i + 3] = 255;
      }
    }
    surface.putImageData(frameData, 0, 0);
    ctx.drawImage(layer, cx - r, cy - r, r * 2, r * 2);
    ctx.strokeStyle = "#acaa8b3e";
    ctx.lineWidth = 0.65;
    for (let b = -180; b < 180; b += 20) {
      const line = [];
      for (let a = -88; a <= 88; a += 2) line.push([a, b]);
      meridian(line);
    }
    for (let a = -75; a <= 75; a += 15) {
      const line = [];
      for (let b = -180; b <= 180; b += 2) line.push([a, b]);
      meridian(line);
    }
    ctx.strokeStyle = "#7a7a608a";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    screen = [];
    const displayed = [];
    for (const c of cities) {
      const p = project(c.coords[0] * rad, c.coords[1] * rad);
      if (p.z <= 0.015) continue;
      const rr = 2.2 + Math.min(5, Math.sqrt(c.brands.length) * 0.62);
      screen.push({ ...p, r: rr, c });
    }
    for (const p of [...screen].reverse()) {
      ctx.beginPath();
      ctx.fillStyle = "#f1a0592f";
      ctx.arc(p.x, p.y, p.r + 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.fillStyle = "#ffb775";
      ctx.strokeStyle = "#352819";
      ctx.lineWidth = 1;
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.font = "11px Atlas, Arial, sans-serif";
    ctx.textBaseline = "middle";
    for (const p of screen) {
      if (displayed.length >= 6 || p.c.brands.length < 2) continue;
      const left = p.x + p.r + 4,
        top = p.y - 6,
        width = ctx.measureText(p.c.city).width,
        right = left + width + 4;
      if (
        left < 3 ||
        right > w - 5 ||
        top < 6 ||
        top > h - 21 ||
        displayed.some((a) => a[0] < right && a[2] > left && a[1] < top + 13 && a[3] > top)
      )
        continue;
      displayed.push([left, top, right, top + 13]);
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#101611";
      ctx.strokeText(p.c.city, left + 1, top + 7);
      ctx.fillStyle = "#ece7cf";
      ctx.fillText(p.c.city, left + 1, top + 7);
    }
    if (texture) canvas.dataset.ready = "true";
  }
  function schedule() {
    if (!frame && !gone) frame = requestAnimationFrame(paint);
  }
  img.onload = () => {
    if (gone) return;
    tw = img.naturalWidth;
    th = img.naturalHeight;
    mask.width = tw;
    mask.height = th;
    pixels.drawImage(img, 0, 0);
    texture = pixels.getImageData(0, 0, tw, th).data;
    schedule();
  };
  img.onerror = () => {
    if (!gone) hooks.error?.();
  };
  img.src = new URL("./assets/world-surface.webp", import.meta.url).href;
  const zoom = (f) => {
      scale = clamp(scale * f, 0.65, 3);
      schedule();
    },
    reset = () => {
      lat = 52 * rad;
      lon = 56 * rad;
      scale = 1;
      schedule();
    };
  function xy(e) {
    const a = canvas.getBoundingClientRect();
    return [e.clientX - a.left, e.clientY - a.top];
  }
  function hit(x, y) {
    let distance = 13 ** 2,
      best = null;
    for (const p of screen) {
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < distance) {
        best = p.c;
        distance = d;
      }
    }
    return best;
  }
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (e.button) return;
      drag = { x: e.clientX, y: e.clientY, a: lat, b: lon, moved: false };
      canvas.setPointerCapture(e.pointerId);
    },
    { signal },
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      const [x, y] = xy(e);
      if (drag) {
        const dx = e.clientX - drag.x,
          dy = e.clientY - drag.y;
        if (Math.hypot(dx, dy) > 3) drag.moved = true;
        if (drag.moved) {
          lon = drag.b - dx / Math.max(1, r);
          lat = clamp(drag.a + dy / Math.max(1, r), -1.47, 1.47);
          schedule();
        }
        hooks.hover(null, x, y);
      } else {
        const c = hit(x, y);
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
      const c = !drag.moved && hit(...xy(e));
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
      zoom(e.deltaY < 0 ? 1.12 : 1 / 1.12);
    },
    { signal, passive: false },
  );
  canvas.addEventListener(
    "keydown",
    (e) => {
      if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "+", "=", "-", "Home"].includes(e.key)) return;
      e.preventDefault();
      if (e.key === "Home") reset();
      else if (e.key === "+" || e.key === "=") zoom(1.2);
      else if (e.key === "-") zoom(1 / 1.2);
      else if (e.key === "ArrowLeft") lon -= 0.13;
      else if (e.key === "ArrowRight") lon += 0.13;
      else lat = clamp(lat + (e.key === "ArrowUp" ? 0.1 : -0.1), -1.47, 1.47);
      schedule();
    },
    { signal },
  );
  const ro = new ResizeObserver(schedule);
  ro.observe(canvas);
  canvas.dataset.renderer = "canvas";
  schedule();
  return {
    in: () => zoom(1.22),
    out: () => zoom(1 / 1.22),
    reset,
    destroy() {
      gone = true;
      cancelAnimationFrame(frame);
      ctr.abort();
      ro.disconnect();
      img.onload = null;
      img.onerror = null;
    },
  };
}
