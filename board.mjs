import {
  db,
  n,
  valid,
  margin,
  scopes,
  sourceName,
  segmentLabels as S,
  roles,
  kinds,
  companies,
  unique,
  canonical,
  getCompany,
  siteStats,
  csvString,
  norm,
} from "./model.mjs";
import { el, icon, btn, anchor, hideTip } from "./viz.mjs";
const modal = document.getElementById("detail"),
  body = document.getElementById("modal-body");
const confidence = { high: "Высокая", medium: "Средняя", low: "Низкая" };
const periods = { FY: "Год", "9M": "9 месяцев" };
const labels = {
  public: "Публичное облако",
  iaas: "IaaS",
  paas: "PaaS",
  saas: "SaaS",
  cdn: "CDN",
  security: "Защита",
  world: "Мир",
  core: "IaaS + PaaS",
};
export function download(name, columns, records) {
  const raw = csvString(columns, records),
    url = URL.createObjectURL(new Blob([raw], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "cloud-atlas-" + name + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
export function line(label, value) {
  const d = el("div", "field");
  d.append(el("small", "", label), el("span", "", value == null || value === "" ? "—" : String(value)));
  return d;
}
export function note(text) {
  return el("p", "note", text);
}
function item(v) {
  return v instanceof Node ? v : document.createTextNode(v == null || v === "" ? "—" : String(v));
}
export function table(heads, rows, { numeric = [], caption = "" } = {}) {
  const box = el("div", "table-scroll");
  if (caption) box.setAttribute("aria-label", caption);
  const t = el("table"),
    thead = el("thead"),
    tr = el("tr");
  for (const [i, h] of heads.entries()) {
    const th = el("th", numeric.includes(i) ? "num" : "", h);
    th.scope = "col";
    tr.append(th);
  }
  thead.append(tr);
  t.append(thead);
  const b = el("tbody");
  for (const row of rows) {
    const tr = el("tr");
    for (const [i, v] of row.entries()) {
      const td = el("td", numeric.includes(i) ? "num" : "");
      td.append(item(v));
      tr.append(td);
    }
    b.append(tr);
  }
  t.append(b);
  box.append(t);
  return box;
}
export function selectBox(label, options, value, change) {
  const lab = el("label", "control");
  lab.append(el("span", "control-label", label));
  const se = el("select");
  se.setAttribute("aria-label", label);
  for (const [k, v] of options) {
    const o = el("option", "", v);
    o.value = k;
    se.append(o);
  }
  se.value = String(value);
  se.onchange = () => change(se.value);
  lab.append(se);
  return lab;
}
const ext = (url) => (url ? anchor(sourceName(url) + " ↗", url) : "—");
export function regPanel({
  id,
  title,
  caption,
  heads,
  records,
  display,
  raw,
  numeric = [],
  size = 14,
  tools = [],
  filterText = false,
  empty = "По выбранным условиям записей нет.",
}) {
  const section = el("section", "card register");
  section.id = id;
  const h = el("header", "register-head"),
    intro = el("div");
  intro.append(el("h3", "", title));
  if (caption) intro.append(el("p", "chart-desc", caption));
  h.append(intro);
  section.append(h);
  const local = el("div", "reg-tools");
  let query = "";
  if (filterText) {
    const input = el("input", "input");
    input.type = "search";
    input.placeholder = "Поиск по записям";
    input.setAttribute("aria-label", "Поиск по записям");
    input.oninput = () => {
      query = norm(input.value);
      page = 0;
      update();
    };
    local.append(input);
  }
  local.append(...tools);
  h.append(local);
  const out = el("div"),
    pager = el("div", "pager");
  section.append(out, pager);
  let page = 0,
    filtered = records;
  const exportBtn = btn("CSV", () => download(id, heads, filtered.map(raw)), "btn csv", "download");
  exportBtn.title = "Скачать все строки текущей выборки";
  local.append(exportBtn);
  function update() {
    filtered = query
      ? records.filter((r) => raw(r).some((x) => norm(String(x ?? "")).includes(query)))
      : records;
    const pages = Math.max(1, Math.ceil(filtered.length / size));
    page = Math.min(page, pages - 1);
    const start = page * size;
    out.replaceChildren(
      filtered.length
        ? table(heads, filtered.slice(start, start + size).map(display), { numeric })
        : note(empty),
    );
    pager.replaceChildren(
      el(
        "span",
        "",
        filtered.length
          ? start + 1 + "–" + Math.min(filtered.length, start + size) + " из " + n(filtered.length, 0)
          : "0 записей",
      ),
    );
    if (pages > 1) {
      const ctr = el("div", "pair"),
        prev = btn(
          "",
          () => {
            page--;
            update();
          },
          "icon-btn",
          "left",
        ),
        next = btn(
          "",
          () => {
            page++;
            update();
          },
          "icon-btn",
          "arrow",
        );
      prev.setAttribute("aria-label", "Предыдущая страница");
      next.setAttribute("aria-label", "Следующая страница");
      prev.disabled = page === 0;
      next.disabled = page === pages - 1;
      ctr.append(prev, next);
      pager.append(ctr);
    }
  }
  update();
  return section;
}
let backStack = [],
  currentDetail = null,
  restoring = false;
function dialog(title, eyebrow, reopen) {
  if (modal.open && currentDetail && !restoring) backStack.push(currentDetail);
  currentDetail = reopen;
  if (!modal.open) modal.showModal();
  document.body.classList.add("dialog-open");
  hideTip();
  body.replaceChildren();
  const h = el("header", "modal-head");
  const t = el("div");
  if (eyebrow) t.append(el("div", "overline", eyebrow));
  const heading = el("h2", "", title);
  heading.id = "modal-title";
  t.append(heading);
  h.append(t);
  const close = btn("", () => modal.close(), "icon-btn close", "close");
  close.setAttribute("aria-label", "Закрыть окно");
  const buttons = el("div", "pair");
  if (backStack.length) {
    const back = btn(
      "Назад",
      () => {
        const render = backStack.pop();
        restoring = true;
        try {
          render();
        } finally {
          restoring = false;
        }
      },
      "btn",
      "left",
    );
    buttons.append(back);
  }
  buttons.append(close);
  h.append(buttons);
  body.append(h);
  modal.scrollTop = 0;
  return body;
}
modal.addEventListener("close", () => {
  currentDetail = null;
  backStack = [];
  document.body.classList.remove("dialog-open");
  hideTip();
});
modal.addEventListener("click", (e) => {
  if (e.target === modal) {
    const a = modal.getBoundingClientRect();
    if (e.clientX < a.left || e.clientX > a.right || e.clientY < a.top || e.clientY > a.bottom) modal.close();
  }
});
export function inspectChart(s, selected) {
  const d = dialog(s.title, "Данные графика", () => inspectChart(s, selected));
  d.append(note([s.foot, s.desc].filter(Boolean).join(" · ")));
  const heads = [
    "Наблюдение",
    "Ряд",
    "Значение" + (s.unit ? ", " + s.unit : ""),
    ...(s.type === "scatter" ? ["Выручка, млн ₽"] : []),
    "Основание",
    "Источник",
  ];
  const raw = (r) => [
    r.label,
    r.series || "",
    r.value,
    ...(s.type === "scatter" ? [r.x] : []),
    [r.note, r.tip].filter(Boolean).join(" · "),
    r.source,
  ];
  const records = [...s.rows];
  if (selected) {
    const chosen = records.indexOf(selected);
    if (chosen > 0) records.unshift(records.splice(chosen, 1)[0]);
  }
  d.append(
    regPanel({
      id: s.id + "-data",
      title: "Наблюдения",
      heads,
      records,
      raw,
      display: (r) => {
        const rr = raw(r);
        rr[2] = n(r.value, 3);
        rr[rr.length - 1] = ext(r.source);
        return rr;
      },
      numeric: [2],
      size: 12,
    }),
  );
}
export const brandButton = (name) => btn(canonical(name), () => openCompany(name), "text-btn");
const productButton = (o) => btn(o.product, () => openOffer(o), "text-btn");
const priceLabel = (o) => (valid(o.price) ? n(o.price, 4) + " " + o.unit : "Не указана");
export function openOffer(o) {
  const d = dialog(o.product, S[o.segment] || o.segment, () => openOffer(o));
  d.append(brandButton(o.brand));
  const g = el("div", "fields");
  g.append(
    line("Публичная цена", priceLabel(o)),
    line("Роль", roles[o.role] || o.role),
    line("Срез", o.as_of),
    line("Уверенность", confidence[o.confidence] || o.confidence),
  );
  d.append(g);
  if (o.price_basis) d.append(el("h3", "", "Условия тарифа"), note(o.price_basis));
  if (o.notes) d.append(el("h3", "", "Примечание исследования"), note(o.notes));
  if (o.source_url) d.append(anchor("Открыть источник ↗", o.source_url));
}
export function offerTable(rr, filterText = false) {
  const heads = ["Провайдер", "Продукт", "Направление", "Публичная цена", "Источник"];
  return regPanel({
    id: "offers",
    title: "Каталог предложений",
    caption: "Условия, объём, налоги и ограничения доступны по названию продукта.",
    heads,
    records: rr,
    display: (o) => [brandButton(o.brand), productButton(o), S[o.segment], priceLabel(o), ext(o.source_url)],
    raw: (o) => [canonical(o.brand), o.product, S[o.segment], priceLabel(o), o.source_url],
    filterText,
  });
}
export function siteTable(rr) {
  const heads = ["Участник", "Местность", "Тип", "Основание", "Источник"];
  return regPanel({
    id: "locations",
    title: "Географические записи",
    heads,
    records: rr,
    raw: (o) => [canonical(o.brand), o.city || "Не раскрыта", kinds[o.kind], o.notes, o.source_url],
    display: (o) => [
      brandButton(o.brand),
      o.city || "Не раскрыта",
      kinds[o.kind],
      o.notes,
      ext(o.source_url),
    ],
  });
}
export function openCity(city, brands = companies) {
  const g = siteStats(brands),
    c = g.cities.find((x) => x.city === city);
  if (!c) return;
  const d = dialog(city, "География", () => openCity(city, brands));
  d.append(
    note(
      "Участников — " +
        c.brands.length +
        ". Записей с источником — " +
        c.rows.length +
        ". " +
        (c.coords ? "Метка стоит в центре города." : "В источнике указана область."),
    ),
    siteTable(c.rows),
  );
}
export function openCompany(name) {
  const b = getCompany(name);
  if (!b) return;
  const d = dialog(b.brand, "Досье участника", () => openCompany(b.brand));
  if (b.legal || b.groups.length) d.append(note([b.legal, b.groups.join(", ")].filter(Boolean).join(" · ")));
  const metrics = el("div", "fields");
  metrics.append(
    line("Предложения", b.offers.length),
    line("Направления", b.segments.length),
    line("Указанные местности", unique(b.sites, "city").length),
    line("Финансовые наблюдения", b.finance.length),
  );
  d.append(metrics);
  if (b.segments.length) {
    const tags = el("div", "tags");
    b.segments.forEach((s) => tags.append(el("span", "tag", S[s] || s)));
    d.append(tags);
  }
  for (const key of ["iaas", "legal", "group"]) {
    const rr = b.finance
      .filter((r) => r.scope === key)
      .sort((a, b) => a.period.localeCompare(b.period) || a.year - b.year);
    if (!rr.length) continue;
    const heads = ["Период", "Выручка, млн ₽", "Прибыль, млн ₽", "Маржа", "Источник"];
    d.append(
      regPanel({
        id: "firm-" + key,
        title: scopes[key],
        caption: rr.at(-1).note,
        heads,
        records: rr,
        raw: (r) => [r.year + " · " + periods[r.period], r.revenue, r.profit, margin(r), r.source],
        display: (r) => [
          r.year + " · " + periods[r.period],
          n(r.revenue, 3),
          n(r.profit, 3),
          margin(r) == null ? "—" : n(margin(r)) + "%",
          ext(r.source),
        ],
        numeric: [1, 2, 3],
        size: 12,
      }),
    );
  }
  if (!b.finance.length)
    d.append(note("В финансовом реестре пока нет сопоставимой отчётности этого участника."));
  if (b.offers.length) d.append(offerTable(b.offers));
  if (b.sites.length) d.append(siteTable(b.sites));
  const ev = db.events.filter((r) => r.brand && canonical(r.brand) === b.brand);
  if (ev.length) d.append(eventList(ev));
}
export function searchDialog() {
  const d = dialog("Найти участника", "Общий поиск", searchDialog);
  const input = el("input", "input search-input");
  input.type = "search";
  input.placeholder = "Название, продукт, город или группа";
  input.setAttribute("aria-label", input.placeholder);
  const list = el("div", "search-list");
  d.append(input, list);
  function update() {
    const q = norm(input.value);
    const found = companies.filter(
      (b) =>
        !q ||
        norm(
          [
            b.brand,
            ...b.names,
            b.legal,
            ...b.groups,
            ...b.sites.map((s) => s.city),
            ...b.offers.map((o) => o.product),
          ].join(" "),
        ).includes(q),
    );
    list.replaceChildren(el("small", "", "Найдено " + found.length));
    for (const b of found) {
      const button = btn("", () => openCompany(b.brand), "search-result");
      button.append(el("strong", "", b.brand), el("span", "", b.offers.length + " поз."), icon("chevron"));
      list.append(button);
    }
    if (!found.length) list.append(note("Попробуйте другое название."));
  }
  input.addEventListener("input", update);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") list.querySelector("button")?.click();
  });
  update();
  input.focus();
}
export function eventList(rr) {
  const s = el("section", "card event-card"),
    h = el("header", "card-head");
  h.append(el("h3", "", "Хронология рынка"));
  s.append(h);
  const dates = [...rr].sort((a, b) => b.date.localeCompare(a.date));
  for (const r of dates) {
    const item = el("div", "event"),
      when = el("div", "event-date");
    when.append(el("time", "", r.date), el("small", "", r.date_kind));
    const t = el("div");
    t.append(el("span", "overline", r.kind), el("h4", "", r.title), el("p", "", r.note), ext(r.source));
    item.append(when, t);
    s.append(item);
  }
  return s;
}
export const registry = {
  kubernetes: {
    title: "Спрос на Kubernetes",
    heads: [
      "Измерение",
      "Показатель",
      "Ряд",
      "Период",
      "География",
      "Значение",
      "Единица",
      "Основание",
      "Источник",
    ],
    rows: db.kubernetes,
    as: (r) => [
      {
        "k8s-vintage": "Сверка оценок",
        platforms: "Выручка платформ",
        deployment: "Опыт инженеров",
        zones: "Зоны доступности",
        "search-ru": "Wordstat РФ",
        "search-cis": "Wordstat СНГ",
        "selectel-example": "Конфигурации Selectel",
        "servercore-kz": "Узлы Servercore",
      }[r.group],
      r.label,
      r.series,
      r.period,
      r.geo,
      r.value,
      r.unit,
      r.note,
      r.source,
    ],
  },
  finance: {
    title: "Финансы",
    heads: ["Участник", "Контур", "Период", "Выручка, млн ₽", "Прибыль, млн ₽", "Основание", "Источник"],
    rows: db.finance,
    as: (r) => [
      canonical(r.brand),
      scopes[r.scope],
      r.year + " · " + periods[r.period],
      r.revenue,
      r.profit,
      r.note,
      r.source,
    ],
  },
  market: {
    title: "Оценки рынка",
    heads: ["Контур", "Год", "Значение", "Единица", "Рост, %", "Статус", "Основание", "Источник"],
    rows: db.market,
    as: (r) => [
      labels[r.contour] ||
        db.atlas.find((x) => x.id === r.contour)?.label ||
        { total_consumption: "Всё потребление облаков", intragroup: "Внутриэкосистемное потребление" }[
          r.contour
        ] ||
        r.contour,
      r.year,
      r.contour === "world" ? Number(db.atlas.find((x) => x.id === "world").value) : r.value,
      r.contour === "world" ? "млрд USD за квартал" : "млрд ₽",
      r.growth,
      r.status,
      r.status === "исключено"
        ? "Публикация N4A подтверждает предварительные 11 млрд ₽, +19%. Эту строку исключили из расчётов."
        : r.method,
      r.source_url,
    ],
  },
  history: {
    title: "Ряды AHD",
    heads: ["Год", "Тип", "Рынок, млрд ₽", "IaaS", "PaaS", "SaaS", "Страница", "Источник"],
    rows: db.history,
    as: (r) => [
      r.year,
      { history: "Годовая оценка", low: "Нижний сценарий", high: "Верхний сценарий" }[r.status],
      r.public,
      r.iaas,
      r.paas,
      r.saas,
      r.page,
      r.source,
    ],
  },
  atlas: {
    title: "Структура рынка",
    heads: ["Показатель", "География", "Период", "Значение", "Единица", "Статус", "Методика", "Источник"],
    rows: db.atlas,
    as: (r) => [r.label, r.geo, r.period, r.value, r.unit, r.status, r.scope, r.source],
  },
  offers: {
    title: "Предложения",
    heads: [
      "Провайдер",
      "Продукт",
      "Направление",
      "Роль",
      "Цена",
      "Единица",
      "Условия",
      "Проверка",
      "Источник",
    ],
    rows: db.offers,
    as: (o) => [
      o.brand,
      o.product,
      S[o.segment],
      roles[o.role],
      o.price,
      o.unit,
      o.price_basis,
      o.as_of,
      o.source_url,
    ],
  },
  locations: {
    title: "География",
    heads: ["Провайдер", "Местность", "Тип", "Основание", "Уверенность", "Источник"],
    rows: db.locations,
    as: (r) => [r.brand, r.city, kinds[r.kind], r.notes, confidence[r.confidence], r.source_url],
  },
  observations: {
    title: "Наблюдения",
    heads: ["Участник", "Контур", "Период", "Метрика", "Значение", "Единица", "Основание", "Источник"],
    rows: db.observations,
    as: (r) => [r.entity, r.scope, r.period, r.metric, r.value, r.unit, r.evidence, r.source_url],
  },
  events: {
    title: "События",
    heads: ["Дата", "Тип даты", "Категория", "Участник", "Событие", "Описание", "Источник"],
    rows: db.events,
    as: (r) => [r.date, r.date_kind, r.kind, r.brand, r.title, r.note, r.source],
  },
  ranks: {
    title: "Рейтинг IaaS",
    heads: ["Место 2024", "Участник", "Источник"],
    rows: db.ranks,
    as: (r) => [r.rank_2024, r.brand, r.source],
  },
  providers: {
    title: "Имена в каталоге",
    heads: ["Исходное имя", "Участник атласа", "Группа", "Юрлицо", "Направления", "Источник"],
    rows: db.providers,
    as: (r) => [
      r.brand,
      canonical(r.brand),
      r.group,
      r.legal_entity,
      r.segments.map((k) => S[k] || k).join(", "),
      r.source_url,
    ],
  },
  segments: {
    title: "Направления",
    heads: ["Код", "Название", "Что учитывается"],
    rows: db.segments,
    as: (r) => [r.id, r.name, r.scope],
  },
};
export function registryTable(key) {
  const def = registry[key];
  return regPanel({
    id: "registry-" + key,
    title: def.title,
    caption: key === "market" ? "Границы рынков и статус оценок указаны в каждой строке." : undefined,
    heads: def.heads,
    records: def.rows,
    raw: def.as,
    display: (r) => {
      const a = def.as(r);
      return a.map((v, i) =>
        i === a.length - 1 && typeof v === "string" && /^https?:/.test(v)
          ? ext(v)
          : typeof v === "number"
            ? n(v, 4)
            : v,
      );
    },
    size: 12,
    filterText: true,
  });
}
