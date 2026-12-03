import {
  db,
  refs,
  companies,
  groups,
  universe,
  segmentLabels as S,
  scopes,
  unique,
  history,
  marketTrend,
  difference,
  n,
  sign,
  valid,
  siteStats,
  sourceName,
  getCompany,
} from "./model.mjs";
import { el, icon, btn, anchor, keyFig, card, bindCharts, resetCharts } from "./viz.mjs";
import {
  marketView,
  companyView,
  productsView,
  geoView,
  worldView,
  comparison,
  kubernetesView,
  eventsView,
} from "./views.mjs";
import {
  selectBox,
  regPanel,
  offerTable,
  siteTable,
  openCompany,
  openCity,
  openOffer,
  inspectChart,
  brandButton,
  searchDialog,
  registry,
  registryTable,
  eventList,
  note,
} from "./board.mjs";

const sections = {
  overview: [
    "Обзор",
    "Облачный рынок России",
    "Объём рынка, структура услуг и карта российского облачного бизнеса.",
  ],
  trends: ["Динамика", "Динамика рынка", "Годовые объёмы, изменение темпа роста и опубликованные сценарии."],
  providers: [
    "Провайдеры",
    "Экономика провайдеров",
    "Выручка, прибыль и рост компаний в сопоставимых периметрах.",
  ],
  products: ["Продукты и цены", "Продукты и цены", "От виртуальных машин и S3 до CDN, Kubernetes и защиты."],
  demand: [
    "Kubernetes",
    "Спрос на Kubernetes",
    "Расходы заказчиков, поставки платформ, опрос инженеров и поисковые запросы в России и СНГ.",
  ],
  geo: [
    "География",
    "География присутствия",
    "Офисы, дата-центры и точки присутствия по открытым сведениям.",
  ],
  world: [
    "Мировые рынки",
    "Мировые рынки",
    "Облачная инфраструктура, независимые провайдеры, CDN и энергия.",
  ],
  sources: [
    "Источники",
    "Источники и методика",
    "Исходные записи, методики расчёта и ограничения каждого набора.",
  ],
};
const financeYears = {
  iaas: [2024, 2023],
  legal: [2025, 2024, 2023, 2022, 2021],
  group: [2025, 2024, 2023, 2022, 2021],
};
const app = document.getElementById("content"),
  nav = document.getElementById("navigation");
let cleanup = () => {},
  generation = 0,
  st,
  previous = "";
const yearOptions = (ys) => ys.map((y) => [y, String(y)]);
const yearList = history.map((r) => r.year).reverse();
const geoAll = siteStats(companies);
const cityWord = (count) =>
  ({ one: "город", few: "города", many: "городов", other: "города" })[
    new Intl.PluralRules("ru").select(count)
  ];
function parse() {
  const [raw, query = ""] = location.hash.slice(1).split("?"),
    sec = Object.hasOwn(sections, raw) ? raw : "overview",
    p = new URLSearchParams(query),
    scope = Object.hasOwn(financeYears, p.get("scope")) ? p.get("scope") : "iaas";
  const year = Number(p.get("year")),
    fy = Number(p.get("fy")),
    registryKey = p.get("set");
  return {
    sec,
    year: yearList.includes(year) ? year : 2025,
    scope,
    a: p.get("a") || "",
    b: p.get("b") || "",
    fy: financeYears[scope].includes(fy) ? fy : financeYears[scope][0],
    q: p.get("q") || "",
    group: groups.includes(p.get("group")) ? p.get("group") : "",
    seg: S[p.get("seg")] ? p.get("seg") : "",
    priced: p.get("priced") === "1",
    city: p.get("city") || "",
    set: Object.hasOwn(registry, registryKey) ? registryKey : "finance",
  };
}
function go(sec, args = {}) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(args))
    if (k !== "sec" && v !== false && v !== "" && v != null) p.set(k, v === true ? "1" : v);
  const h = "#" + sec + (p.size ? "?" + p : "");
  if (h === location.hash) return;
  location.hash = h;
}
function patch(args) {
  const state = { ...st, ...args },
    carry = {};
  for (const k of state.sec === "sources"
    ? ["set"]
    : state.sec === "trends" || state.sec === "overview"
      ? ["year"]
      : state.sec === "products"
        ? ["q", "seg", "group", "priced"]
        : state.sec === "providers"
          ? ["q", "seg", "group", "scope", "fy", "a", "b"]
          : ["q", "seg", "group", "city"])
    carry[k] = state[k];
  go(state.sec, carry);
}
const navNames = ["overview", "trends", "providers", "products", "demand", "geo", "world", "sources"];
for (const k of navNames) {
  const a = el("a", "nav-item");
  a.href = "#" + k;
  a.dataset.to = k;
  a.append(icon(k === "demand" ? "compare" : k), el("span", "", sections[k][0]));
  nav.append(a);
}
document.getElementById("nav-open").append(icon("menu"));
document.querySelector(".search-icon").append(icon("search"));
const narrow = matchMedia("(max-width:850px)"),
  rail = document.getElementById("rail"),
  workspace = document.querySelector(".workspace");
const closeNav = () => {
  workspace.inert = false;
  rail.inert = narrow.matches;
  document.body.classList.remove("nav-visible");
  document.getElementById("nav-open").setAttribute("aria-expanded", "false");
  document.getElementById("veil").hidden = true;
};
document.getElementById("nav-open").onclick = () => {
  rail.inert = false;
  workspace.inert = true;
  document.body.classList.add("nav-visible");
  nav.querySelector("[aria-current]")?.focus();
  document.getElementById("nav-open").setAttribute("aria-expanded", "true");
  document.getElementById("veil").hidden = false;
};
document.getElementById("veil").onclick = () => {
  closeNav();
  document.getElementById("nav-open").focus();
};
nav.onclick = closeNav;
narrow.addEventListener("change", closeNav);
document.getElementById("search-open").onclick = searchDialog;
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && document.body.classList.contains("nav-visible")) {
    closeNav();
    document.getElementById("nav-open").focus();
  }
  if (
    document.getElementById("detail").open ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    e.target.matches("input,select,textarea")
  )
    return;
  if (e.key === "/") {
    e.preventDefault();
    searchDialog();
  }
});
bindCharts(inspectChart, (action) => {
  if (action.brand) openCompany(action.brand);
  else if (action.offer) openOffer(action.offer);
  else if (action.city) openCity(action.city, universe(st));
  else if (action.seg) go("products", { seg: action.seg, group: st.group, q: st.q, priced: st.priced });
});
const linkBtn = (label, sec, args = {}, cls = "quiet") => btn(label, () => go(sec, args), cls, "arrow");
function heading(action) {
  const h = el("header", "page-heading"),
    text = el("div");
  text.append(el("h1", "", sections[st.sec][1]), el("p", "", sections[st.sec][2]));
  h.append(text);
  if (action) h.append(action);
  app.append(h);
}
function secTitle(title, action) {
  const h = el("div", "section-heading");
  h.append(el("h2", "", title));
  if (action) h.append(action);
  app.append(h);
}
function grid(specs, cls = "") {
  const g = el("div", "chart-grid " + cls);
  g.append(...specs.map((s) => card(s)));
  app.append(g);
  return g;
}
function metrics(items) {
  const g = el("div", "metrics");
  for (const m of items) {
    const root = m.click ? btn("", m.click, "metric") : el("div", "metric");
    const top = el("div", "metric-label");
    top.append(icon(m.icon), el("span", "", m.label));
    root.append(top, keyFig(m.v, m.unit), el("small", m.tone || "", m.caption));
    g.append(root);
  }
  app.append(g);
}
function coverage() {
  const root = el("section", "card coverage-card");
  const canvas = el("canvas", "contour");
  canvas.setAttribute("aria-hidden", "true");
  const img = el("img", "globe-cover");
  img.src = "assets/coverage.webp";
  img.alt = "Долготы, широты и отмеченные города присутствия на глобусе";
  img.width = 880;
  img.height = 460;
  root.append(canvas, img);
  const body = el("div", "cover-text");
  body.append(
    el("div", "overline", "География · 02.12.2026"),
    el("h3", "", "Инфраструктура на карте"),
    keyFig(
      n(geoAll.cities.filter((c) => c.coords).length, 0),
      cityWord(geoAll.cities.filter((c) => c.coords).length),
    ),
    linkBtn("Открыть глобус", "geo", {}, "cover-link"),
  );
  root.append(body);
  const gen = generation;
  import("./assets/topographic-flow.mjs")
    .then(({ mountTopographicFlow }) => {
      if (gen !== generation || !canvas.isConnected) return;
      const fx = mountTopographicFlow(
        canvas,
        { background: "#0b0c0b", foreground: "#92734a", density: 30, animate: false },
        () => {
          canvas.hidden = true;
        },
      );
      cleanup = () => fx.destroy();
    })
    .catch(() => {
      canvas.hidden = true;
    });
  return root;
}
function yearSelect() {
  return selectBox("Отчётный год", yearOptions(yearList), st.year, (v) => patch({ year: +v }));
}
function overview() {
  heading(yearSelect());
  const year = st.year,
    views = marketView(year),
    r = history.find((r) => r.year === year),
    growth = marketTrend(year),
    acc = difference(marketTrend(year - 1), growth);
  const hero = el("div", "overview-hero");
  hero.append(card(views.total), coverage());
  app.append(hero);
  metrics([
    {
      label: "Рост за год",
      icon: "trends",
      v: sign(growth),
      unit: "%",
      caption: growth == null ? "Нет базы за предыдущий год" : "К объёму предыдущего года",
      tone: "sage",
      click: () => go("trends", { year }),
    },
    {
      label: "Ускорение роста",
      icon: "compare",
      v: sign(acc),
      unit: "п.п.",
      caption: acc == null ? "Нужно два годовых темпа" : acc < 0 ? "Рост замедлился" : "Рост ускорился",
      click: () => go("trends", { year }),
    },
    {
      label: "IaaS и PaaS",
      icon: "layers",
      v: n(r.iaas + r.paas),
      unit: "млрд ₽",
      caption: n(((r.iaas + r.paas) / r.public) * 100) + "% публичного облака",
      click: () => go("trends", { year }),
    },
    {
      label: "Каталог услуг",
      icon: "products",
      v: n(db.offers.length, 0),
      unit: "позиций",
      caption: db.segments.length + " направления · декабрь 2026",
      click: () => go("products"),
    },
  ]);
  secTitle("Структура и участники", linkBtn("К провайдерам", "providers"));
  const co = companyView(companies, "iaas", 2024);
  grid([
    views.mix,
    {
      ...co.rank,
      rows: co.rank.rows.slice(0, 6),
      title: "Лидеры российского IaaS",
      kicker: "Рейтинг CNews",
      foot: "Выручка IaaS в 2024 году · топ-6, млн ₽",
      short: (v) => n(v, 0),
    },
  ]);
  secTitle("Движение рынка", linkBtn("Вся динамика", "trends", { year }));
  grid([views.charts[1], views.scenarios]);
  app.append(eventList([...db.events].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3)));
}
function trends() {
  heading(yearSelect());
  const v = marketView(st.year);
  secTitle("История до " + st.year + " года");
  grid([v.total, v.mix, ...v.charts.slice(0, 5)]);
  secTitle("Структура и смежные рынки");
  grid([v.charts[5], v.charts[6], v.charts[9], v.charts[10], v.charts[11]]);
  secTitle("Сценарии AHD");
  grid([v.scenarios, v.charts[8]]);
  secTitle("События и публикации");
  const eventArea = el("div");
  const picker = selectBox(
    "Тип события",
    [["", "Все типы"], ...unique(db.events, "kind").map((k) => [k, k])],
    "",
    (v) => show(v),
  );
  function show(kind) {
    const rows = db.events.filter((r) => !kind || r.kind === kind);
    eventArea.replaceChildren(card(eventsView(rows)), eventList(rows));
  }
  show("");
  app.append(picker, eventArea);
}
function filters(extra = []) {
  const bar = el("div", "filterbar"),
    q = el("input", "input filter-search");
  q.type = "search";
  q.placeholder = "Участник, продукт или город";
  q.setAttribute("aria-label", "Фильтр участников");
  q.value = st.q;
  const form = el("form", "filter-query");
  form.append(icon("search"), q);
  form.onsubmit = (e) => {
    e.preventDefault();
    patch({ q: q.value.trim(), city: "" });
  };
  q.onsearch = () => {
    if (!q.value && st.q) patch({ q: "", city: "" });
  };
  const apply = btn("", () => form.requestSubmit(), "icon-btn filter-apply", "arrow");
  apply.setAttribute("aria-label", "Применить поиск");
  form.append(apply);
  bar.append(
    form,
    selectBox(
      "Направление",
      [["", "Все направления"], ...db.segments.map((s) => [s.id, S[s.id] || s.name])],
      st.seg,
      (v) => patch({ seg: v, city: "" }),
    ),
    selectBox("Группа", [["", "Все группы"], ...groups.map((g) => [g, g])], st.group, (v) =>
      patch({ group: v, city: "" }),
    ),
    ...extra,
  );
  if (st.q || st.group || st.seg || st.priced || st.city)
    bar.append(
      btn("Сбросить", () => patch({ q: "", seg: "", group: "", priced: false, city: "" }), "quiet", "close"),
    );
  app.append(bar);
}
function providers() {
  heading();
  const mode = el("div", "filterbar finance-controls");
  mode.append(
    selectBox(
      "Периметр отчётности",
      Object.keys(financeYears).map((k) => [k, scopes[k]]),
      st.scope,
      (v) => patch({ scope: v, fy: financeYears[v][0] }),
    ),
    selectBox("Финансовый год", yearOptions(financeYears[st.scope]), st.fy, (v) => patch({ fy: +v })),
  );
  app.append(mode);
  filters();
  const brands = universe(st),
    v = companyView(brands, st.scope, st.fy),
    rows = v.rows;
  const paired = rows.filter((r) => valid(r.growth));
  metrics([
    {
      label: "Участники по фильтру",
      v: n(brands.length, 0),
      icon: "providers",
      caption: "В каталоге и исследованиях",
    },
    {
      label: "Раскрыли выручку",
      v: n(rows.length, 0),
      icon: "data",
      caption: scopes[st.scope] + " · " + st.fy,
    },
    {
      label: "Можно оценить рост",
      v: n(paired.length, 0),
      icon: "trends",
      caption: "Два соседних полных года",
    },
    {
      label: "Можно оценить ускорение",
      v: n(rows.filter((r) => valid(r.acc)).length, 0),
      icon: "compare",
      caption: "Три соседних полных года",
    },
  ]);
  secTitle("Размер и динамика");
  grid([v.tree, v.scatter]);
  const names = rows.map((r) => r.brand),
    a = names.includes(st.a) ? st.a : names[0],
    b = names.includes(st.b) && st.b !== a ? st.b : names.find((x) => x !== a);
  if (a) {
    secTitle("Сравнение участников");
    const cg = el("div", "chart-grid"),
      cv = card(comparison(st.scope, st.fy, [a, b].filter(Boolean))),
      controls = el("div", "filterbar compare-tools");
    const options = (ns) => ns.map((k) => [k, k]);
    controls.append(
      selectBox("Первый участник", options(names), a, (v) => patch({ a: v, b: b === v ? a : b })),
    );
    if (b)
      controls.append(
        selectBox("Второй участник", options(names.filter((k) => k !== a)), b, (v) => patch({ a, b: v })),
      );
    cv.querySelector(".visual").before(controls);
    cg.append(cv, card(v.rank));
    app.append(cg);
  }
  secTitle("Темпы и прибыльность");
  grid(v.charts.slice(3));
  const map = new Map(rows.map((r) => [r.brand, r]));
  const rr = [...brands].sort(
    (a, b) =>
      (map.get(b.brand)?.revenue ?? -1) - (map.get(a.brand)?.revenue ?? -1) ||
      a.brand.localeCompare(b.brand, "ru"),
  );
  const heads = ["Участник", "Выручка, млн ₽", "Рост г/г, %", "Ускорение, п.п.", "Позиций", "Группа"];
  app.append(
    regPanel({
      id: "participants",
      title: "Все участники",
      caption: "Досье открывается по имени. Прочерк означает отсутствие сравнимого наблюдения.",
      heads,
      records: rr,
      raw: (b) => {
        const r = map.get(b.brand);
        return [b.brand, r?.revenue, r?.growth, r?.acc, b.offers.length, b.groups.join(", ")];
      },
      display: (b) => {
        const r = map.get(b.brand);
        return [
          brandButton(b.brand),
          n(r?.revenue),
          sign(r?.growth),
          sign(r?.acc),
          n(b.offers.length, 0),
          b.groups.join(", "),
        ];
      },
      numeric: [1, 2, 3, 4],
    }),
  );
}
function products() {
  heading();
  const lab = el("label", "toggle"),
    check = el("input");
  check.type = "checkbox";
  check.checked = st.priced;
  check.onchange = () => patch({ priced: check.checked });
  lab.append(check, el("span", "", "Только с ценой"));
  filters([lab]);
  const brands = universe(st),
    v = productsView(brands, st.seg, st.priced),
    rr = v.rows,
    withPrice = rr.filter((o) => valid(o.price)).length;
  metrics([
    { label: "Предложения", v: n(rr.length, 0), icon: "products", caption: "В выбранной части каталога" },
    {
      label: "С числовой ценой",
      v: n(withPrice, 0),
      icon: "data",
      caption: rr.length ? n((withPrice / rr.length) * 100) + "% выбранных позиций" : "Нет позиций",
    },
    {
      label: "Участники с услугами",
      v: n(new Set(rr.map((o) => getCompany(o.brand).brand)).size, 0),
      icon: "providers",
      caption: "С учётом вариантов имени",
    },
    {
      label: "Направления",
      v: n(unique(rr, "segment").length, 0),
      icon: "layers",
      caption: "С предложениями в выборке",
    },
  ]);
  secTitle(
    "Цены и условия",
    btn("К каталогу", () => document.getElementById("offers")?.scrollIntoView(), "quiet", "down"),
  );
  const prices = [4, 5, 8, 9].map((i) => v.charts[i]).filter((s) => s.rows.length);
  if (prices.length) grid(prices);
  else
    app.append(
      note("В выбранном срезе нет сопоставимой серии цен. Индивидуальные условия доступны в каталоге."),
    );
  secTitle("Покрытие каталога");
  grid([v.charts[10], v.charts[3], v.charts[0], v.charts[1], v.charts[2], v.charts[6], v.charts[7]]);
  app.append(offerTable(rr, true));
}
function geo() {
  heading();
  filters();
  const brands = universe(st),
    v = geoView(brands),
    g = v.g,
    points = g.cities.filter((c) => c.coords);
  const panel = el("section", "card globe-panel");
  const hd = el("header", "card-head");
  hd.append(
    el("h3", "", "Карта присутствия"),
    el("span", "map-count", points.length + " " + cityWord(points.length) + " на карте"),
  );
  panel.append(hd);
  const box = el("div", "globe-box"),
    canvas = el("canvas", "earth");
  canvas.tabIndex = 0;
  canvas.setAttribute(
    "aria-label",
    "Глобус. Стрелки вращают, плюс и минус меняют масштаб. Выберите город также в списке ниже.",
  );
  const tip = el("span", "map-tip");
  tip.hidden = true;
  const fallback = el("p", "map-fallback", "Не удалось загрузить карту. Все места доступны в таблице ниже.");
  fallback.hidden = true;
  const ctr = el("div", "map-controls");
  const cmd = (label, act) => {
    const b = btn(label, () => mapApi?.[act](), "btn");
    ctr.append(b);
  };
  let mapApi;
  cmd("−", "out");
  cmd("+", "in");
  cmd("К России", "reset");
  box.append(canvas, tip, ctr, fallback);
  panel.append(box);
  const ft = el("footer", "card-foot");
  ft.append(
    el("span", "", "Метка — центр города. Размер зависит от числа участников."),
    el("span", "", "Потяните, чтобы повернуть"),
  );
  panel.append(ft);
  app.append(panel);
  const gen = generation;
  import("./globe.mjs")
    .then(({ createCityGlobe }) => {
      if (gen !== generation || !canvas.isConnected) return;
      mapApi = createCityGlobe(canvas, points, {
        select: (name) => openCity(name, brands),
        hover: (c, x, y) => {
          tip.hidden = !c;
          if (c) {
            tip.textContent = c.city + " · участников " + c.brands.length;
            tip.style.left = Math.max(8, Math.min(x + 8, box.clientWidth - 180)) + "px";
            tip.style.top = Math.max(4, y - 27) + "px";
          }
        },
        error: () => (fallback.hidden = false),
      });
      cleanup = () => mapApi.destroy();
    })
    .catch(() => (fallback.hidden = false));
  secTitle("Покрытие инфраструктуры");
  grid(v.charts);
  const picker = selectBox(
    "Местность",
    [["", "Все местности"], ...g.cities.map((c) => [c.city, c.city]), ["unknown", "Местность не раскрыта"]],
    st.city,
    (x) => patch({ city: x }),
  );
  app.append(
    picker,
    siteTable(st.city ? g.all.filter((s) => (st.city === "unknown" ? !s.city : s.city === st.city)) : g.all),
  );
}
function demand() {
  heading();
  const v = kubernetesView();
  secTitle("Размер рынка и участники");
  grid(v.slice(0, 2));
  secTitle("Практика инженерных команд");
  grid(v.slice(2, 4));
  secTitle("Стоимость эксплуатации");
  grid(v.slice(6));
  secTitle("Поисковый интерес");
  grid(v.slice(4, 6));
  app.append(
    note(
      "Источник поисковых чисел — сохранённый срез от 30 ноября 2026 года. По ссылкам Wordstat показывает текущий период.",
    ),
  );
}
function world() {
  heading();
  const view = worldView();
  secTitle("Масштаб и спрос");
  grid([view[8], view[3], view[6], view[7]]);
  secTitle("Экономика публичных и нишевых компаний");
  grid([view[0], view[1], view[10], view[11], view[2], view[12], view[4], view[13], view[5], view[14]]);
  secTitle("Российский ориентир");
  grid([view[9]]);
  app.append(
    regPanel({
      id: "world-observations",
      title: "Все наблюдения исследования",
      heads: registry.observations.heads,
      records: db.observations,
      raw: registry.observations.as,
      display: (r) => {
        const a = registry.observations.as(r);
        a[a.length - 1] = anchor(sourceName(r.source_url) + " ↗", r.source_url);
        return a;
      },
      filterText: true,
    }),
  );
}
function sources() {
  heading();
  const a = el("div", "method-grid");
  const blocks = [
    [
      "Рынок",
      "AHD учитывает внешние закупки публичных IaaS, PaaS и SaaS в РФ без НДС. CDN и защита имеют отдельные границы оценки.",
      refs.ahd,
    ],
    [
      "Финансы",
      "IaaS бренда, всё юрлицо и консолидированная группа показаны раздельно. Рост требует двух соседних лет, ускорение — трёх.",
      "evidence/finance-notes.md",
    ],
    [
      "Цены и география",
      "87 исходных имён в каталоге соответствуют 85 участникам. Ещё 5 участников есть в рейтинге IaaS. Цена относится к конкретной конфигурации и единице тарифа.",
      refs.offers,
    ],
    [
      "Предварительные данные",
      "N4A публикует 11 млрд ₽ и рост 19% за 2025 год. Первоисточник не подтверждает распределение этой суммы между поставщиками.",
      db.atlas.find((r) => r.id === "security").source,
    ],
  ];
  for (const [t, b, url] of blocks) {
    const box = el("section", "card method");
    box.append(el("h3", "", t), note(b), anchor("Основание ↗", url));
    a.append(box);
  }
  app.append(a);
  secTitle("Реестр исходных данных");
  const tabs = el("div", "source-tabs");
  for (const [key, d] of Object.entries(registry)) {
    const b = btn(d.title + " · " + d.rows.length, () => patch({ set: key }), "chip");
    b.setAttribute("aria-pressed", String(key === st.set));
    tabs.append(b);
  }
  app.append(tabs, registryTable(st.set));
}
function render() {
  st = parse();
  const changed = st.sec !== previous;
  previous = st.sec;
  generation++;
  cleanup();
  cleanup = () => {};
  resetCharts();
  app.replaceChildren();
  if (document.getElementById("detail").open) document.getElementById("detail").close();
  const name = sections[st.sec][0];
  document.getElementById("crumb").textContent = name;
  document.title = "Cloud Atlas · " + sections[st.sec][1];
  nav.querySelectorAll("a").forEach((a) => {
    if (a.dataset.to === st.sec) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  closeNav();
  ({ overview, trends, providers, products, demand, geo, world, sources })[st.sec]();
  if (changed) window.scrollTo(0, 0);
}
document.querySelector(".skip").addEventListener("click", (e) => {
  e.preventDefault();
  app.focus();
  app.scrollIntoView();
});
window.addEventListener("hashchange", render);
render();
