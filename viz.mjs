import { n, colors, valid } from "./model.mjs";
const NS = "http://www.w3.org/2000/svg";
export function el(tag, cls = "", text = "") {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== "") e.textContent = text;
  return e;
}
const paths = {
  overview: "M3 3h7v7H3z M14 3h7v4h-7z M14 11h7v10h-7z M3 14h7v7H3z",
  trends: "M3 17l6-6 4 3 8-10 M16 4h5v5",
  providers: "M3 21h18 M5 21V7l7-4v18 M12 9h6v12 M8 9v1 M8 13v1 M15 12v1 M15 16v1",
  products: "m12 3 9 5-9 5-9-5z M3 12l9 5 9-5 M3 16l9 5 9-5",
  geo: "M21 10c0 6-9 12-9 12S3 16 3 10a9 9 0 1 1 18 0z M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
  world: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M2 12h20 M12 2c5 5 5 15 0 20-5-5-5-15 0-20",
  sources: "M3 4h7c1 0 2 1 2 2 0-1 1-2 2-2h7v15h-7c-1 0-2 1-2 2 0-1-1-2-2-2H3z M12 6v14",
  search: "M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0 M15 15l6 6",
  filter: "M3 7h6m4 0h8M3 17h10m4 0h4 M9 4v6 M17 14v6",
  arrow: "M5 12h14 m-5-5 5 5-5 5",
  external: "M6 17 18 5 M7 5h11v11",
  chevron: "m9 6 6 6-6 6",
  down: "m6 9 6 6 6-6",
  close: "m6 6 12 12 M18 6 6 18",
  menu: "M3 6h18 M3 12h18 M3 18h18",
  data: "M5 3h14v18H5z M8 7h8 M8 11h8 M8 15h5",
  download: "M12 3v12 m-5-5 5 5 5-5 M4 17v4h16v-4",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 6v6l4 2",
  compare: "M3 20h18 M6 16V9 M12 16V4 M18 16v-6",
  layers: "m12 3 9 5-9 5-9-5z M3 13l9 5 9-5",
  cross: "M12 2v4 M12 18v4 M2 12h4 M18 12h4 M18 12a6 6 0 1 1-12 0 6 6 0 0 1 12 0",
  dot: "M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0",
  storage: "M3 5q9-5 18 0v13q-9 6-18 0z M3 6q9 5 18 0 M3 12q9 5 18 0",
  calendar: "M4 5h16v16H4z M4 10h16 M8 3v5 M16 3v5",
  info: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 11v5 M12 7v1",
  left: "M19 12H5 m5-5-5 5 5 5",
};
function sv(t, attrs = {}, text = "") {
  const e = document.createElementNS(NS, t);
  for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v);
  if (text) e.textContent = text;
  return e;
}
export function icon(name) {
  const s = sv("svg", {
    viewBox: "0 0 24 24",
    class: "icon",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": 1.55,
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "aria-hidden": "true",
  });
  s.append(sv("path", { d: paths[name] || paths.dot }));
  return s;
}
export function btn(label, fn, cls = "btn", ic = "") {
  const b = el("button", cls);
  b.type = "button";
  if (ic) b.append(icon(ic));
  if (label) b.append(document.createTextNode(label));
  if (fn) b.onclick = fn;
  return b;
}
export function anchor(label, url) {
  const a = el("a", "source-link", label);
  a.href = url;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  return a;
}
export function dots(rows) {
  const l = el("div", "legend");
  for (const r of rows) {
    const i = el("span");
    const dot = el("i");
    dot.style.setProperty("--color", r.color);
    i.append(dot, document.createTextNode(r.label));
    l.append(i);
  }
  return l;
}
export function keyFig(value, tail) {
  const k = el("div", "figure");
  k.append(el("strong", "", value));
  if (tail) k.append(el("span", "", tail));
  return k;
}
export const short = (v) =>
  Math.abs(v) >= 1000000 ? n(v / 1000000, 1) + "м" : Math.abs(v) >= 1000 ? n(v / 1000, 1) + "к" : n(v, 1);
const seriesOf = (rows) => [...new Set(rows.map((r) => r.series || ""))];
let seq = 0,
  sourceAction = () => {},
  rowAction = () => {};
export function bindCharts(onSources, onRow) {
  sourceAction = onSources;
  rowAction = onRow;
}
const format = (v, s) => (s.format ? s.format(v) : n(v, s.precision ?? 2) + (s.unit ? " " + s.unit : ""));
function tip(row, s, node, event) {
  const box = document.getElementById("tooltip");
  if (!box) return;
  box.replaceChildren(
    el("b", "", row.label + (row.series ? " · " + row.series : "")),
    el("span", "", format(row.value, s)),
  );
  if (row.tip) box.append(el("small", "", row.tip));
  box.hidden = false;
  const rect = node.getBoundingClientRect(),
    x = event?.clientX ?? rect.x + rect.width / 2,
    y = event?.clientY ?? rect.y;
  const bx = box.getBoundingClientRect();
  box.style.left = Math.max(7, Math.min(innerWidth - bx.width - 8, x + 13)) + "px";
  box.style.top = Math.max(7, Math.min(innerHeight - bx.height - 7, y + 16)) + "px";
}
export function hideTip() {
  const p = document.getElementById("tooltip");
  if (p) p.hidden = true;
}
function attach(node, row, s) {
  node.classList.add("mark");
  node.setAttribute("tabindex", "0");
  node.setAttribute("role", "button");
  node.setAttribute("aria-label", row.label + " · " + (row.series || "") + " " + format(row.value, s));
  node.onpointerenter = (e) => tip(row, s, node, e);
  node.onpointermove = (e) => tip(row, s, node, e);
  node.onpointerleave = hideTip;
  node.onfocus = () => tip(row, s, node);
  node.onblur = hideTip;
  const act = () => {
    hideTip();
    if (row.action) rowAction(row.action);
    else sourceAction(s, row);
  };
  node.onclick = act;
  node.onkeydown = (e) => {
    if (["Enter", " "].includes(e.key)) {
      e.preventDefault();
      act();
    }
  };
}
function simpleBars(s) {
  const wrap = el("div", "bars"),
    rows = s.rows.filter((r) => valid(r.value));
  const mx = Math.max(1, ...rows.map((r) => Math.abs(r.value))),
    negative = rows.some((r) => r.value < 0);
  for (const [i, r] of rows.entries()) {
    const b = el("button", "bar-row");
    const head = el("span", "bar-name", r.label);
    head.title = r.label;
    const track = el("span", "bar-track" + (negative ? " signed" : ""));
    const fill = el("i");
    fill.style.setProperty(
      "--bar",
      r.color || (r.value < 0 ? "#db8a8b" : s.color || colors[i % colors.length]),
    );
    fill.style.width = (Math.abs(r.value) / mx) * (negative ? 50 : 100) + "%";
    if (negative) fill.style.left = (r.value < 0 ? 50 - (Math.abs(r.value) / mx) * 50 : 50) + "%";
    track.append(fill);
    b.append(head, track, el("span", "bar-value", s.short ? s.short(r.value) : n(r.value, s.precision ?? 1)));
    attach(b, r, s);
    wrap.append(b);
  }
  return wrap;
}
function matrix(s) {
  const columns = seriesOf(s.rows),
    brands = [...new Set(s.rows.map((r) => r.label))],
    wrap = el("div", "matrix-scroll"),
    t = el("table", "matrix");
  const head = document.createElement("thead"),
    tr = el("tr");
  tr.append(el("th", "", "Участник"));
  columns.forEach((k) => tr.append(el("th", "", k)));
  head.append(tr);
  t.append(head);
  const bb = el("tbody"),
    mx = Math.max(1, ...s.rows.map((r) => r.value));
  for (const label of brands) {
    const tr = el("tr");
    tr.append(el("th", "", label));
    for (const col of columns) {
      const r = s.rows.find((r) => r.label === label && r.series === col),
        td = el("td"),
        b = btn(n(r.value, 0), null, "matrix-cell");
      b.style.setProperty("--density", r.value ? 0.15 + 0.72 * Math.sqrt(r.value / mx) : 0);
      attach(b, r, s);
      td.append(b);
      tr.append(td);
    }
    bb.append(tr);
  }
  t.append(bb);
  wrap.append(t);
  return wrap;
}
function donut(s, w) {
  const wrap = el("div", "donut-wrap");
  const svg = sv("svg", { viewBox: "0 0 236 210", class: "ring", "aria-label": s.title });
  const total = s.rows.reduce((a, r) => a + Math.max(0, r.value || 0), 0),
    R = 76,
    c = 2 * Math.PI * R;
  let offset = 0;
  svg.append(sv("circle", { cx: 118, cy: 102, r: R, fill: "none", stroke: "#323531", "stroke-width": 18 }));
  for (const [i, r] of s.rows.entries()) {
    if (!r.value || !total) continue;
    const part = (c * r.value) / total;
    const mark = sv("circle", {
      cx: 118,
      cy: 102,
      r: R,
      fill: "none",
      stroke: r.color || colors[i % colors.length],
      "stroke-width": 18,
      "stroke-dasharray": Math.max(0.5, part - 2.8) + " " + (c - Math.max(0.5, part - 2.8)),
      "stroke-dashoffset": -offset,
      transform: "rotate(-90 118 102)",
    });
    attach(mark, r, s);
    svg.append(mark);
    offset += part;
  }
  svg.append(
    sv("text", { x: 118, y: 103, "text-anchor": "middle", class: "ring-value" }, s.center || n(total, 1)),
    sv("text", { x: 118, y: 125, "text-anchor": "middle", class: "ring-unit" }, s.centerUnit || s.unit || ""),
  );
  wrap.append(svg);
  const legend = el("div", "ring-legend");
  for (const [i, r] of s.rows.entries()) {
    const row = btn("", () => (r.action ? rowAction(r.action) : sourceAction(s, r)), "ring-row");
    const d = el("i");
    d.style.background = r.color || colors[i % colors.length];
    row.append(
      d,
      el("span", "", r.label),
      el("b", "", n(r.value, s.precision ?? 1)),
      el("small", "", total ? n((r.value / total) * 100, 1) + "%" : "—"),
    );
    legend.append(row);
  }
  wrap.append(legend);
  return wrap;
}
function tree(s, w) {
  const svg = sv("svg", { viewBox: "0 0 " + w + " 224", class: "plot" }),
    rows = s.rows.filter((r) => r.value > 0).sort((a, b) => b.value - a.value);
  function split(rr, x, y, width, height) {
    if (!rr.length) return;
    if (rr.length === 1) {
      const r = rr[0],
        g = sv("g"),
        cl = "clip-" + ++seq;
      const def = sv("clipPath", { id: cl });
      def.append(
        sv("rect", { x: x + 2, y: y + 2, width: Math.max(0, width - 5), height: Math.max(0, height - 5) }),
      );
      svg.append(def);
      g.append(
        sv("rect", {
          x: x + 1,
          y: y + 1,
          width: Math.max(0, width - 2),
          height: Math.max(0, height - 2),
          rx: 3,
          fill: r.color || "#966841",
        }),
      );
      if (width > 33 && height > 20)
        g.append(
          sv("text", { x: x + 7, y: y + 16, "clip-path": "url(#" + cl + ")", class: "tree-text" }, r.label),
        );
      if (width > 56 && height > 42)
        g.append(
          sv(
            "text",
            { x: x + 7, y: y + 33, "clip-path": "url(#" + cl + ")", class: "tree-value" },
            n(r.value, 0),
          ),
        );
      attach(g, r, s);
      svg.append(g);
      return;
    }
    const tot = rr.reduce((a, r) => a + r.value, 0);
    let ix = 1,
      part = rr[0].value;
    while (ix < rr.length - 1 && Math.abs(part + rr[ix].value - tot / 2) < Math.abs(part - tot / 2))
      part += rr[ix++].value;
    const ratio = part / tot;
    if (width > height) {
      const cut = width * ratio;
      split(rr.slice(0, ix), x, y, cut, height);
      split(rr.slice(ix), x + cut, y, width - cut, height);
    } else {
      const cut = height * ratio;
      split(rr.slice(0, ix), x, y, width, cut);
      split(rr.slice(ix), x, y + cut, width, height - cut);
    }
  }
  split(rows, 0, 0, w, 224);
  return svg;
}
function graph(s, w) {
  const data = s.rows.filter((r) => valid(r.value)),
    type = s.type,
    H = s.height || 204;
  const svg = sv("svg", { viewBox: `0 0 ${w} ${H}`, class: "plot", role: "group", "aria-label": s.title });
  const L = w < 370 ? 39 : 45,
    R = w < 400 ? 18 : 27,
    T = 21,
    B = 31,
    pw = w - L - R,
    ph = H - T - B;
  const ss = seriesOf(data),
    xs = [...new Set(data.map((r) => r.x ?? r.label))];
  if (xs.every((x) => typeof x === "number")) xs.sort((a, b) => a - b);
  const vals = data.map((r) => r.value);
  let lo = Math.min(0, ...vals),
    hi = Math.max(0, ...vals);
  if (hi === lo) hi = lo + 1;
  const step = (() => {
    const rough = (hi - lo) / 4,
      m = 10 ** Math.floor(Math.log10(rough));
    return ([1, 2, 2.5, 5, 10].find((v) => v >= rough / m) || 10) * m;
  })();
  lo = Math.floor(lo / step) * step;
  hi = Math.ceil(hi / step) * step;
  if (lo === hi) hi += step;
  const y = (v) => T + ((hi - v) / (hi - lo)) * ph;
  const ticks = Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => lo + i * step);
  for (const t of ticks) {
    const yy = y(t);
    svg.append(
      sv("line", { x1: L, x2: w - R, y1: yy, y2: yy, class: t === 0 ? "axis-base" : "grid-line" }),
      sv("text", { x: L - 6, y: yy + 4, "text-anchor": "end", class: "tick" }, short(t)),
    );
  }
  const equal = type === "columns";
  let minX, maxX;
  if (type === "scatter") {
    minX = Math.min(...data.map((r) => Math.log10(Math.max(0.0001, r.x))));
    maxX = Math.max(...data.map((r) => Math.log10(Math.max(0.0001, r.x))));
    minX = Math.floor(minX);
    maxX = Math.max(minX + 1, Math.ceil(maxX));
  }
  const x = (xv) =>
    type === "scatter"
      ? L + ((Math.log10(Math.max(0.0001, xv)) - minX) / (maxX - minX)) * pw
      : equal
        ? L + ((xs.indexOf(xv) + 0.5) / xs.length) * pw
        : typeof xv === "number"
          ? L + (xs.length === 1 ? 0.5 : (xv - xs[0]) / (xs.at(-1) - xs[0])) * pw
          : L + (xs.length === 1 ? 0.5 : xs.indexOf(xv) / (xs.length - 1)) * pw;
  const axisX = type === "scatter" ? Array.from({ length: maxX - minX + 1 }, (_, i) => 10 ** (minX + i)) : xs;
  for (const [i, v] of axisX.entries()) {
    if (axisX.length > 8 && i % Math.ceil(axisX.length / 7) && i !== axisX.length - 1) continue;
    svg.append(
      sv(
        "text",
        { x: x(v), y: H - 8, "text-anchor": "middle", class: "tick" },
        type === "scatter" ? short(v) : String(v),
      ),
    );
  }
  for (const [i, name] of ss.entries()) {
    const arr = data
      .filter((r) => (r.series || "") === name)
      .sort((a, b) => x(a.x ?? a.label) - x(b.x ?? b.label));
    const color = arr[0]?.color || colors[i % colors.length];
    const points = arr.map((r) => [x(r.x ?? r.label), y(r.value)]);
    if (type === "line" || type === "area") {
      const path = points.map(([xx, yy], j) => (j ? "L" : "M") + xx + "," + yy).join(" ");
      if (type === "area" && points.length > 1) {
        const id = "area-" + ++seq,
          grad = sv("linearGradient", { id, x1: "0", y1: "0", x2: "0", y2: "1" });
        grad.append(
          sv("stop", { offset: "0%", "stop-color": color, "stop-opacity": 0.28 }),
          sv("stop", { offset: "100%", "stop-color": color, "stop-opacity": 0.012 }),
        );
        const defs = sv("defs");
        defs.append(grad);
        svg.append(
          defs,
          sv("path", {
            d: path + " L" + points.at(-1)[0] + "," + y(0) + " L" + points[0][0] + "," + y(0) + " Z",
            fill: "url(#" + id + ")",
          }),
        );
      }
      svg.append(
        sv("path", {
          d: path,
          stroke: color,
          fill: "none",
          "stroke-width": 2.5,
          "stroke-linejoin": "round",
          "stroke-dasharray": arr.some((r) => r.dashed) ? "5 5" : null,
        }),
      );
    }
    arr.forEach((r, j) => {
      const [xx, yy] = points[j],
        fill = r.color || color,
        group = sv("g");
      if (type === "columns") {
        const slot = pw / xs.length,
          bw = Math.min(49, (slot * 0.72) / ss.length),
          pos = xx + (i - (ss.length - 1) / 2) * bw;
        group.append(
          sv("rect", {
            x: pos - bw * 0.43,
            y: Math.min(yy, y(0)),
            width: bw * 0.86,
            height: Math.max(1, Math.abs(yy - y(0))),
            fill,
            rx: 2,
          }),
        );
      } else {
        group.append(
          sv("circle", {
            cx: xx,
            cy: yy,
            r: type === "scatter" ? 4.7 : 4,
            fill,
            stroke: "#202321",
            "stroke-width": 1.5,
            opacity: type === "scatter" ? 0.78 : 1,
          }),
        );
        group.append(sv("circle", { cx: xx, cy: yy, r: type === "scatter" ? 7 : 10, fill: "transparent" }));
        if (s.labels && ss.length === 1)
          group.append(
            sv(
              "text",
              {
                x: j === 0 ? xx + 2 : j === arr.length - 1 ? xx - 2 : xx,
                y: yy - 10,
                class: "point-label",
                "text-anchor": j === 0 ? "start" : j === arr.length - 1 ? "end" : "middle",
              },
              n(r.value, 1),
            ),
          );
      }
      attach(group, r, s);
      svg.append(group);
    });
  }
  return svg;
}
let observer;
const charts = new WeakMap();
function paint(box) {
  const s = charts.get(box);
  if (!s || !box.isConnected) return;
  const w = Math.round(box.clientWidth);
  if (!w || box.dataset.w === String(w)) return;
  box.dataset.w = w;
  if (!s.rows.some((r) => valid(r.value))) {
    box.replaceChildren(el("p", "empty", s.empty || "В этой выборке нет сопоставимых наблюдений."));
    return;
  }
  box.replaceChildren(
    s.type === "matrix"
      ? matrix(s)
      : s.type === "bars"
        ? simpleBars(s)
        : s.type === "donut"
          ? donut(s, w)
          : s.type === "tree"
            ? tree(s, w)
            : graph(s, w),
  );
}
export function resetCharts() {
  observer?.disconnect();
  hideTip();
}
export function card(s) {
  const root = el("section", "card " + (s.class || ""));
  root.dataset.chart = s.id;
  const head = el("header", "card-head"),
    txt = el("div");
  if (s.kicker) txt.append(el("div", "overline", s.kicker));
  txt.append(el("h3", "", s.title));
  head.append(txt);
  const open = btn("", () => sourceAction(s), "icon-btn", "data");
  open.title = "Данные графика";
  open.setAttribute("aria-label", "Данные графика «" + s.title + "»");
  const controls = el("div", "chart-actions");
  if (s.unit && !s.stat) controls.append(el("span", "unit-label", s.unit));
  controls.append(open);
  head.append(controls);
  root.append(head);
  if (s.stat) root.append(keyFig(s.stat[0], s.stat[1]));
  if (s.desc) root.append(el("p", "chart-desc", s.desc));
  const box = el("div", "visual");
  root.append(box);
  charts.set(box, s);
  if (!observer) observer = new ResizeObserver((es) => es.forEach((e) => paint(e.target)));
  observer.observe(box);
  queueMicrotask(() => paint(box));
  if (s.type !== "donut" && s.legend?.length) root.append(dots(s.legend));
  const meta = el("footer", "card-foot");
  meta.append(
    el("span", "", s.foot || s.unit || ""),
    btn("Данные", () => sourceAction(s), "quiet", "external"),
  );
  root.append(meta);
  return root;
}
