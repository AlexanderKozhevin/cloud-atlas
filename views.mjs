import {
  db,
  refs,
  n,
  valid,
  rate,
  difference,
  unique,
  canonical,
  getCompany,
  annualRows,
  history,
  marketRows,
  marketTrend,
  marketNames,
  seriesColors,
  segmentLabels as S,
  roles,
  kinds,
  scopes,
  colors,
  chartRow as row,
  countBy,
  siteStats,
  offerRows,
} from "./model.mjs";
const BN = "млрд ₽",
  MN = "млн ₽";
const spec = (id, title, type, unit, rows, foot, extra = {}) => ({
  id,
  title,
  type,
  unit,
  rows,
  foot,
  ...extra,
});
const sampled = (pairs, source, note) =>
  pairs.map(([label, value], i) => row(label, value, source, note, { color: colors[i % colors.length] }));
const obs = (entity, metric) =>
  db.observations.filter((r) => r.entity === entity && (!metric || r.metric === metric));
const worldRows = (rr, label = (r) => r.period) =>
  rr.map((r, i) =>
    row(label(r), r.value, r.source_url, r.scope + " · " + r.period + " · " + r.evidence, {
      x: label(r),
      color: colors[0],
    }),
  );
export function marketView(year) {
  const hist = history.filter((r) => r.year <= year),
    cur = hist.at(-1),
    past = hist.at(-2);
  const total = spec(
    "market-volume",
    "Объём публичного облака",
    "area",
    BN,
    marketRows("public").filter((r) => r.x <= year),
    "AHD · внешние закупки, без НДС",
    {
      kicker: year === 2022 ? "AHD · 2022" : "AHD · 2022–" + year,
      stat: [n(cur.public, 1), "млрд ₽"],
      labels: true,
      height: 199,
    },
  );
  const mix = spec(
    "market-mix",
    "Из чего состоит рынок",
    "donut",
    BN,
    ["saas", "iaas", "paas"].map((k) =>
      row(marketNames[k], cur[k], refs.ahd, "Публичные облачные услуги РФ, " + year, {
        color: seriesColors[k],
      }),
    ),
    "AHD · " + year,
    { center: n(cur.public), centerUnit: "млрд ₽", kicker: "Структура услуг" },
  );
  const parts = ["iaas", "paas", "saas"];
  const series = parts.flatMap((k) =>
    hist.map((r) =>
      row(String(r.year), r[k], refs.ahd, "Млрд ₽, номинально, без НДС", {
        series: marketNames[k],
        color: seriesColors[k],
        x: r.year,
      }),
    ),
  );
  const growth = hist
    .map((r) =>
      row(
        String(r.year),
        marketTrend(r.year),
        refs.ahd,
        "Опубликованный темп при наличии, иначе расчёт по округлённым объёмам",
        { x: r.year, color: colors[0] },
      ),
    )
    .filter((r) => valid(r.value));
  const acc = hist
    .map((r) =>
      row(
        String(r.year),
        difference(marketTrend(r.year - 1), marketTrend(r.year)),
        refs.ahd,
        "Темп г/г минус темп г/г годом ранее",
        { x: r.year, color: colors[1] },
      ),
    )
    .filter((r) => valid(r.value));
  const inc = hist
    .slice(1)
    .map((r, i) =>
      row(
        String(r.year),
        r.public - hist[i].public,
        refs.ahd,
        "Разница двух годовых объёмов, исходные цифры частично округлены",
        { x: r.year, color: colors[0] },
      ),
    );
  const deep = (parent) =>
    db.atlas
      .filter((r) => r.parent === parent)
      .map((r, i) =>
        row(r.label, +r.value, r.source, r.scope + " · " + r.status, { color: colors[i % colors.length] }),
      );
  const forecast = db.history.filter((r) => r.status !== "history");
  const scenario = (key = "public") =>
    ["low", "high"].flatMap((b, i) =>
      [history.at(-1), ...forecast.filter((r) => r.status === b)].map((r) =>
        row(
          String(r.year),
          r[key],
          refs.ahd,
          r.status === "history"
            ? "База FY2025"
            : "Сценарная оценка AHD, указаны только опубликованные узловые годы",
          {
            x: r.year,
            series: b === "low" ? "Замедление" : "Продолжение тренда",
            color: [colors[1], colors[0]][i],
            dashed: true,
          },
        ),
      ),
    );
  const scenarios = spec(
    "forecast",
    "Сценарии до 2030 года",
    "line",
    BN,
    scenario(),
    "AHD · 2025 база, 2026 и 2030 прогноз",
    {
      legend: [
        { label: "Продолжение тренда", color: colors[0] },
        { label: "Замедление", color: colors[1] },
      ],
      desc: "Линии соединяют три опубликованные точки сценария.",
    },
  );
  const bySource = (key, pub) =>
    db.market.filter(
      (x) => x.contour === key && x.publisher === pub && valid(x.value) && x.status !== "исключено",
    );
  const compare = bySource("public", "iKS")
    .filter((r) => r.year === "2025")
    .map((r) => row("iKS · прогноз", r.value, r.source_url, r.method));
  compare.unshift(row("AHD · оценка", 382.6, refs.ahd, "Внешние закупки, результат 2025 года."));
  const cdn = bySource("cdn", "MWS").map((r, i) =>
    row(r.year, r.value, r.source_url, r.method, {
      x: +r.year,
      color: i ? colors[0] : colors[1],
      tip: i ? "Прогноз MWS" : "Обратный расчёт",
    }),
  );
  const m = db.market.find((r) => r.contour === "security" && r.status === "предварительная оценка");
  const changes = parts.map((k) =>
    row(
      marketNames[k],
      past ? cur[k] - past[k] : null,
      refs.ahd,
      "Абсолютный прирост сегмента между соседними годами · округлённые базы",
      { color: seriesColors[k] },
    ),
  );
  return {
    total,
    mix,
    scenarios,
    charts: [
      spec(
        "market-segments",
        "Три слоя публичного облака",
        "line",
        BN,
        series,
        "AHD · млн и млрд приведены к млрд ₽",
        { legend: parts.map((k) => ({ label: marketNames[k], color: seriesColors[k] })) },
      ),
      spec("market-yoy", "Темп роста рынка", "columns", "%", growth, "AHD · изменение к предыдущему году"),
      spec(
        "market-acc",
        "Ускорение роста",
        "columns",
        "п.п.",
        acc,
        "Изменение годового темпа в процентных пунктах",
        { desc: "Отрицательное значение означает замедление роста." },
      ),
      spec("market-increment", "Сколько прибавил рынок", "columns", BN, inc, "AHD · изменение за год"),
      spec(
        "segment-change",
        "Вклад сегментов в прирост",
        "bars",
        BN,
        changes,
        year + " к " + (year - 1) + " · округление исходных сумм",
      ),
      spec(
        "iaas-split",
        "Что покупают внутри IaaS",
        "bars",
        BN,
        deep("iaas"),
        "AHD · структура 2025 года, 96 млрд ₽",
      ),
      spec(
        "paas-split",
        "Что покупают внутри PaaS",
        "bars",
        BN,
        deep("paas"),
        "AHD · структура 2025 года, 38,7 млрд ₽",
      ),
      scenarios,
      spec(
        "forecast-layers",
        "Диапазоны по сегментам в 2030",
        "columns",
        BN,
        parts.flatMap((k) =>
          forecast
            .filter((r) => r.year === 2030)
            .map((r) =>
              row(marketNames[k], r[k], refs.ahd, "Прогноз на 2030 год", {
                x: marketNames[k],
                series: r.status === "low" ? "Нижний" : "Верхний",
                color: r.status === "low" ? colors[1] : colors[0],
              }),
            ),
        ),
        "AHD · два сценария",
        {
          legend: [
            { label: "Нижний", color: colors[1] },
            { label: "Верхний", color: colors[0] },
          ],
        },
      ),
      spec(
        "methods",
        "Две оценки рынка за 2025 год",
        "bars",
        BN,
        compare,
        "Разные периметры и даты публикации",
        { desc: "iKS опубликовал прогноз в ноябре 2025. У AHD приведены итоги года." },
      ),
      spec(
        "cdn-forecast",
        "Коммерческий CDN",
        "columns",
        BN,
        cdn,
        "2025 расчётная база · 2026–27 прогноз MWS",
      ),
      spec(
        "security-volume",
        "Потребление WAF и Anti-DDoS",
        "bars",
        BN,
        m
          ? [row("2025 · предварительно", m.value, m.source_url, m.method, { tip: "Рост к 2024 году +19%" })]
          : [],
        "N4A · продукты и услуги, включая self-hosted",
        { desc: "Показатель объединяет облачные и самостоятельно размещённые решения." },
      ),
    ],
  };
}
export function companyView(brands, scope, year) {
  const rows = annualRows(brands, scope, year),
    by = (v) => rows.filter((r) => valid(r[v])).sort((a, b) => b[v] - a[v]);
  const to = (r, k) => {
    const notes = [r.note || scopes[scope]];
    if (["growth", "delta", "acc"].includes(k) && valid(r.previous))
      notes.push(
        String(year - 1) +
          " год — " +
          n(r.previous, 3) +
          " млн ₽. " +
          year +
          " год — " +
          n(r.revenue, 3) +
          " млн ₽.",
      );
    if (k === "acc") notes.push("Темпы г/г " + n(r.prior, 2) + "% → " + n(r.growth, 2) + "%.");
    if (k === "margin")
      notes.push("Чистая прибыль " + n(r.profit, 3) + " млн ₽ при выручке " + n(r.revenue, 3) + " млн ₽.");
    return row(r.brand, r[k], r.source, notes.join(" "), {
      action: { brand: r.brand },
      color: r[k] < 0 ? "#d89592" : undefined,
      tip: scopes[scope] + " · FY" + year,
    });
  };
  const rank = spec(
    "revenue-rank",
    "Крупнейшие по выручке",
    "bars",
    MN,
    rows.slice(0, 12).map((r) => to(r, "revenue")),
    scopes[scope] + " · " + year + " · первые 12",
    { color: colors[0] },
  );
  const tree = spec(
    "provider-tree",
    "Вес участников выборки",
    "tree",
    MN,
    rows.map((r, i) => ({
      ...to(r, "revenue"),
      color: ["#8b583e", "#766144", "#53665c", "#53556a", "#71634a", "#444f53"][i % 6],
    })),
    scopes[scope] + " · площадь пропорциональна выручке",
    { desc: "Площадь рассчитана внутри выбранного набора компаний." },
  );
  const scatter = spec(
    "size-growth",
    "Размер и скорость роста",
    "scatter",
    "%",
    by("growth").map((r) => ({
      ...to(r, "growth"),
      x: r.revenue,
      tip: "Выручка " + n(r.revenue) + " млн ₽",
    })),
    "X — выручка, млн ₽ (лог.) · Y — рост г/г, %",
    {
      desc:
        "Точки только для соседних сопоставимых годовых наблюдений. " +
        by("growth").length +
        " из " +
        rows.length +
        " в выборке.",
    },
  );
  const grand = rows.reduce((s, r) => s + r.revenue, 0),
    ranked = rows.slice(0, 5).map((r) => to(r, "revenue"));
  if (rows.length > 5)
    ranked.push(
      row(
        "Остальные",
        grand - ranked.reduce((a, r) => a + r.value, 0),
        refs.financial,
        "Сумма участников за пределами первой пятёрки",
      ),
    );
  return {
    rows,
    rank,
    tree,
    scatter,
    charts: [
      rank,
      tree,
      scatter,
      spec(
        "firm-growth",
        "Лидеры роста выручки",
        "bars",
        "%",
        by("growth")
          .slice(0, 10)
          .map((r) => to(r, "growth")),
        scopes[scope] + " · " + year + " г/г",
        { color: colors[1] },
      ),
      spec(
        "firm-delta",
        "Абсолютный прирост",
        "bars",
        MN,
        by("delta")
          .slice(0, 10)
          .map((r) => to(r, "delta")),
        scopes[scope] + " · разница с предыдущим FY",
      ),
      spec(
        "firm-acc",
        "Кто ускорился и замедлился",
        "bars",
        "п.п.",
        by("acc").map((r) => to(r, "acc")),
        scopes[scope] + " · три последовательных FY",
        {
          color: colors[1],
          empty:
            "Нужно три последовательных годовых отчёта. Ряды юрлиц ФНС доступны в переключателе периметра.",
        },
      ),
      spec(
        "firm-margin",
        "Чистая рентабельность",
        "bars",
        "%",
        by("margin").map((r) => to(r, "margin")),
        scopes[scope] + " · чистая прибыль / выручка",
        {
          color: colors[2],
          empty: "В этом источнике нет сопоставимой чистой прибыли. У юрлиц ФНС она раскрыта.",
        },
      ),
      spec(
        "concentration",
        "Концентрация внутри выборки",
        "donut",
        MN,
        ranked,
        "Первые пять и остальные участники выборки",
        { center: n(rows.length, 0), centerUnit: "в выборке" },
      ),
    ],
  };
}
export function productsView(brands, seg, priced) {
  const rr = offerRows(brands, seg, priced),
    withPrice = rr.filter((r) => valid(r.price));
  const segs = countBy(rr, "segment").map((r) =>
    row(S[r.label] || r.label, r.value, refs.offers, "Строки каталога", { action: { seg: r.label } }),
  );
  const breadth = brands
    .map((b) =>
      row(
        b.brand,
        new Set(
          b.offers
            .filter((o) => (!seg || o.segment === seg) && (!priced || valid(o.price)))
            .map((o) => o.segment),
        ).size,
        refs.offers,
        "Число различных направлений с позициями в каталоге",
        { action: { brand: b.brand } },
      ),
    )
    .filter((r) => r.value)
    .sort((a, b) => b.value - a.value);
  const allOffers = offerRows(brands, seg, false);
  const cov = countBy(allOffers, "segment").map((r) => {
    const subset = allOffers.filter((o) => o.segment === r.label),
      cnt = subset.filter((o) => valid(o.price)).length;
    return row(
      S[r.label] || r.label,
      (cnt / subset.length) * 100,
      refs.offers,
      cnt + " с ценой / " + subset.length + " позиций",
      { action: { seg: r.label } },
    );
  });
  const s3 = rr.filter(
    (o) =>
      o.segment === "storage" &&
      valid(o.price) &&
      /S3|Object Storage|Объектное хранилище/i.test(o.product) &&
      /^₽.ГБ/.test(o.unit) &&
      /ГБ.*мес|ГБ.*месяц/i.test(o.unit + " " + o.price_basis) &&
      !/(холодн|ледян|операци|исходящ|запрос)/i.test(o.product),
  );
  const price = (o, label) =>
    row(label, o.price, o.source_url, o.price_basis + " · " + o.unit, {
      action: { offer: o },
      tip: o.price_basis,
    });
  const gpu = withPrice
    .filter(
      (o) =>
        o.brand === "immers.cloud" && o.segment === "gpu" && /^GPU /.test(o.product) && o.unit === "₽/час",
    )
    .sort((a, b) => b.price - a.price);
  const role = countBy(rr, "role").map((r) =>
    row(roles[r.label] || r.label, r.value, refs.offers, "Роль позиции в реестре"),
  );
  const formatRefs = (rows) =>
    rows.map((r) => row(r.label, r.value, refs.offers, "Цены с одинаковой исходной единицей"));
  return {
    rows: rr,
    charts: [
      spec("offers-seg", "Предложения по направлениям", "bars", "поз.", segs, "Все позиции текущего среза", {
        color: colors[0],
      }),
      spec(
        "price-coverage",
        "Доля позиций с числовой ценой",
        "bars",
        "%",
        cov,
        "База — все позиции участников до фильтра по цене",
        { color: colors[1] },
      ),
      spec(
        "product-depth",
        "Ширина каталога участников",
        "bars",
        "напр.",
        breadth.slice(0, 12),
        "Число направлений · первые 12",
        { color: colors[2] },
      ),
      spec(
        "catalogue-roles",
        "Роль в цепочке поставки",
        "donut",
        "поз.",
        role,
        "Роль указана для каждой строки каталога",
        { center: n(rr.length, 0), centerUnit: "позиций" },
      ),
      spec(
        "s3-prices",
        "Объектное хранение за ГБ",
        "bars",
        "₽/ГБ·мес",
        s3.map((o) => price(o, o.brand)).sort((a, b) => a.value - b.value),
        "Витринная цена · условия и НДС в данных",
        {
          precision: 3,
          color: colors[1],
          desc: "Цена хранения. Минимальный объём, репликация, трафик и запросы зависят от тарифа.",
        },
      ),
      spec(
        "gpu-prices",
        "Аренда одной GPU у immers.cloud",
        "bars",
        "₽/ч",
        gpu.map((o) => price(o, o.product.replace(/^GPU /, "").replace(/ \(1×\)/, ""))),
        "Одна карта · почасовой тариф «от»",
        { color: colors[0] },
      ),
      spec(
        "price-units",
        "Как тарифицируют услуги",
        "bars",
        "поз.",
        formatRefs(countBy(withPrice, "unit").slice(0, 12)),
        "Число ценовых наблюдений по исходной единице",
        { color: colors[2] },
      ),
      spec(
        "catalog-confidence",
        "Качество свидетельств каталога",
        "donut",
        "поз.",
        countBy(rr, "confidence").map((r) =>
          row(
            { high: "Высокое", medium: "Среднее", low: "Низкое" }[r.label] || r.label,
            r.value,
            refs.offers,
            "Уровень уверенности исходной записи",
          ),
        ),
        "Уровни из исходного исследования",
      ),
      spec(
        "cdn-plans",
        "Пакеты EdgeCDN",
        "bars",
        "₽/мес",
        withPrice
          .filter(
            (o) =>
              canonical(o.brand) === "EdgeЦентр" && o.segment === "cdn" && o.product.startsWith("EdgeCDN"),
          )
          .map((o) => price(o, o.product.replace("EdgeCDN ", ""))),
        "EdgeЦентр · без НДС, Enterprise — цена от",
      ),
      spec(
        "k8s-control",
        "Kubernetes · управление кластером",
        "bars",
        "₽/мес",
        withPrice
          .filter(
            (o) =>
              o.segment === "k8s" &&
              ["Managed Kubernetes MWS", "Managed Kubernetes", "Управляемый кластер Kubernetes"].includes(
                o.product,
              ) &&
              ["MWS", "Timeweb Cloud", "Турбо Облако"].includes(o.brand) &&
              !(o.brand === "Timeweb Cloud" && o.product !== "Managed Kubernetes"),
          )
          .map((o) => price(o, o.brand))
          .sort((a, b) => a.value - b.value),
        "Начальная ежемесячная ставка · рабочие узлы отдельно",
        {
          desc: "MWS — базовый мастер, Timeweb — Dev, Турбо Облако — один мастер. Конфигурации и режим НДС различаются.",
        },
      ),
      portfolioMatrix(rr),
    ],
  };
}
function portfolioMatrix(rr) {
  const leaders = countBy(rr, (o) => canonical(o.brand)).slice(0, 10),
    segments = countBy(rr, "segment").slice(0, 8);
  const names = {
    vm: "VM",
    storage: "S3",
    backup: "Бэкап",
    db: "БД",
    k8s: "K8s",
    colo: "ЦОД",
    net: "Сети",
    ddos: "DDoS",
    shared: "Хостинг",
    private: "Private",
    metal: "Metal",
  };
  const data = leaders.flatMap((b) =>
    segments.map((s) =>
      row(
        b.label,
        rr.filter((o) => canonical(o.brand) === b.label && o.segment === s.label).length,
        refs.offers,
        S[s.label] + " · строк в выбранном каталоге",
        { series: names[s.label] || s.label.toUpperCase(), action: { brand: b.label } },
      ),
    ),
  );
  return spec(
    "product-matrix",
    "Портфели провайдеров",
    "matrix",
    "поз.",
    data,
    "До 10 крупнейших каталогов и 8 частых направлений в выборке",
    {
      desc: "Ячейка показывает число записей. Ноль означает, что каталог не содержит позиции в этом направлении.",
    },
  );
}
export function comparison(scope, year, names) {
  const selected = names.map(getCompany).filter(Boolean);
  const lines = selected.flatMap((b, i) =>
    b.finance
      .filter((r) => r.scope === scope && r.period === "FY" && r.year <= year && valid(r.revenue))
      .map((r) =>
        row(String(r.year), r.revenue, r.source, r.note, { x: r.year, series: b.brand, color: colors[i] }),
      ),
  );
  return spec(
    "company-compare",
    "Выручка по годам",
    "line",
    MN,
    lines,
    scopes[scope] + " · полные годы до " + year,
    { legend: selected.map((b, i) => ({ label: b.brand, color: colors[i] })) },
  );
}
export function geoView(brands) {
  const g = siteStats(brands),
    rows = g.cities.map((c) =>
      row(c.city, c.brands.length, refs.places, "Различные названия участников с указанным местом", {
        action: { city: c.city },
      }),
    );
  const counts = countBy(g.known, "kind").map((r) =>
    row(kinds[r.label] || r.label, r.value, refs.places, "Только записи, где указана местность"),
  );
  const sites = brands
    .map((b) =>
      row(b.brand, unique(b.sites, "city").length, refs.places, "Местности с публичным свидетельством", {
        action: { brand: b.brand },
      }),
    )
    .filter((r) => r.value)
    .sort((a, b) => b.value - a.value);
  return {
    g,
    charts: [
      spec(
        "city-presence",
        "Где работают участники",
        "bars",
        "участн.",
        rows.slice(0, 12),
        "Города и области · первые 12 по числу участников",
        { color: colors[0] },
      ),
      spec(
        "site-kind",
        "Что именно указал источник",
        "donut",
        "зап.",
        counts,
        "Офис, дата-центр или точка присутствия",
        { center: n(g.known.length, 0), centerUnit: "с местностью" },
      ),
      spec(
        "provider-footprint",
        "География одного бренда",
        "bars",
        "мест.",
        sites.slice(0, 12),
        "Число разных местностей на участника",
        { color: colors[1] },
      ),
      spec(
        "geo-disclosure",
        "Полнота географии",
        "bars",
        "зап.",
        sampled(
          [
            ["Есть координаты города", g.geocoded.length],
            ["Только название местности", g.known.length - g.geocoded.length],
            ["Местность не раскрыта", g.all.length - g.known.length],
          ],
          refs.places,
          "Включены все исходные строки географии",
        ),
        "Координаты относятся к центрам городов",
      ),
    ],
  };
}
export function worldView() {
  const exact = (e, metric, pred = () => true) => obs(e, metric).filter(pred);
  const cloud = exact("CoreWeave", "Выручка"),
    bb = obs("Backblaze"),
    energy = obs("МЭА");
  const ds = (id, title, type, unit, rr, caption, extra = {}) =>
    spec(id, title, type, unit, rr, caption, extra);
  return [
    ds(
      "world-core",
      "CoreWeave · годовая выручка",
      "area",
      "млн USD",
      worldRows(cloud.filter((r) => /^\d{4}$/.test(r.period))),
      "Группа · полные финансовые годы",
      { labels: true },
    ),
    ds(
      "world-quarter",
      "CoreWeave · третий квартал",
      "columns",
      "млн USD",
      worldRows(cloud.filter((r) => r.period.endsWith("Q3"))),
      "Одинаковый квартал двух лет",
    ),
    ds(
      "runpod-arr",
      "Runpod · пороги ARR",
      "columns",
      "млн USD",
      worldRows(obs("Runpod")).map((r) => ({
        ...r,
        tip: r.label.endsWith("10") ? "Превышенный порог" : "Январская оценка",
      })),
      "Январь и октябрь 2026 · последнее значение свыше 325",
      { desc: "Годовой темп регулярной выручки на дату наблюдения." },
    ),
    ds(
      "world-kz",
      "Публичное облако Казахстана",
      "columns",
      "млрд ₸",
      worldRows(obs("IDC и AHD")),
      "IDC и AHD · два измеренных года",
    ),
    ds(
      "dhh-geography",
      "DHH · облачный хостинг",
      "bars",
      "млн EUR",
      worldRows(
        exact("DHH", "Выручка", (r) => r.scope.startsWith("cloud hosting")),
        (r) => r.scope.split(" / ")[1],
      ),
      "FY2025 · все страны и отдельные рынки",
    ),
    ds(
      "backblaze",
      "Backblaze · экономика B2 и группы",
      "bars",
      "млн USD",
      worldRows(bb, (r) => r.scope + " · " + r.metric),
      "FY2025 · B2 входит в выручку группы",
    ),
    ds(
      "world-energy",
      "Энергия всех дата-центров",
      "columns",
      "ТВт·ч",
      worldRows(energy).map((r) => ({
        ...r,
        color: r.label === "2030" ? colors[2] : colors[0],
        tip: r.label === "2030" ? "Прогноз МЭА" : "Оценка МЭА",
      })),
      "МЭА · 2025 оценка, 2030 прогноз",
    ),
    ds(
      "bunny-cdn",
      "bunny.net · цена доставки по регионам",
      "bars",
      "USD/ГБ",
      worldRows(obs("bunny.net"), (r) => r.scope.replace("Standard ", "")).map((r) => ({
        ...r,
        color: colors[0],
      })),
      "Розничный прайс · Volume имеет собственную сетку",
      { precision: 3 },
    ),
    ds(
      "global-infra",
      "Мировая облачная инфраструктура",
      "donut",
      "%",
      (() => {
        const r = obs("Synergy", "Доля")[0];
        return [
          row("США", r.value, r.source_url, r.scope),
          row("Другие страны", 100 - r.value, r.source_url, "100% − доля США"),
        ];
      })(),
      "Synergy · III кв. 2026, 167,7 млрд USD",
      { center: "167,7", centerUnit: "млрд USD" },
    ),
    ds(
      "selectel-flow",
      "Selectel · девять месяцев",
      "bars",
      "млрд ₽",
      worldRows(obs("Selectel"), (r) =>
        r.metric.replace("Скорректированный свободный денежный поток", "Свободный поток (скорр.)"),
      ),
      "Группа · январь–сентябрь 2026",
    ),
    ds(
      "ai-quarter",
      "Выручка AI-провайдеров",
      "bars",
      "млн USD",
      worldRows(
        [...cloud.filter((r) => r.period === "2026-Q3"), ...exact("Nebius", "Выручка")],
        (r) => r.entity + " · " + r.scope,
      ),
      "III кв. 2026 · CoreWeave группа, Nebius сегмент AI Cloud",
    ),
    ds(
      "ai-growth",
      "Рост AI-выручки за год",
      "bars",
      "%",
      [
        ...worldRows(
          exact("Nebius", "Рост выручки к тому же кварталу прошлого года"),
          (r) => r.entity + " · AI Cloud",
        ),
        ...(() => {
          const a = cloud.filter((r) => r.period.endsWith("Q3"));
          return a.length === 2
            ? [
                row(
                  "CoreWeave · группа",
                  rate(a[0].value, a[1].value),
                  a[1].source_url,
                  "III кв. 2026 к III кв. 2025, расчёт по отчётности",
                ),
              ]
            : [];
        })(),
      ],
      "III кв. 2026 к III кв. 2025, разные периметры",
    ),
    ds(
      "core-customer",
      "Зависимость от одного клиента",
      "donut",
      "%",
      (() => {
        const r = obs("CoreWeave", "Доля Microsoft в выручке")[0];
        return [
          row("Microsoft", r.value, r.source_url, "Около 67% выручки группы"),
          row("Остальные", 100 - r.value, r.source_url, "Остаток до 100%"),
        ];
      })(),
      "CoreWeave · 10-K за 2025 год",
      { center: "67%", centerUnit: "Microsoft" },
    ),
    ds(
      "dhh-group",
      "DHH · экономика группы",
      "bars",
      "млн EUR",
      worldRows(
        obs("DHH").filter((r) => r.scope === "группа"),
        (r) => r.metric,
      ),
      "FY2025 · консолидированная отчётность",
    ),
    ds(
      "independent-clouds",
      "CDN77 и Backblaze",
      "bars",
      "млн USD",
      worldRows(
        [...exact("CDN77", "Выручка"), ...exact("Backblaze", "Выручка", (r) => r.scope === "группа")],
        (r) => r.entity,
      ),
      "Выручка за 2025 год · CDN77 самооценка, Backblaze отчётность",
    ),
  ];
}
export function kubernetesView() {
  const groups = [
    [
      "k8s-vintage",
      "Расходы на Managed Kubernetes",
      "bars",
      "Два выпуска AHD оценивают один и тот же 2025 год",
    ],
    [
      "platforms",
      "Выручка поставщиков платформ",
      "columns",
      "CNews · включая поставки ПО в инфраструктуру заказчика",
    ],
    [
      "deployment",
      "Кто управляет основным кластером",
      "bars",
      "MWS × DevOpsConf · участники опроса, весна 2026",
    ],
    ["zones", "Как распределены рабочие окружения", "bars", "Отдельный вопрос о доступности · доля ответов"],
    ["search-ru", "Поисковые запросы в России", "bars", "Wordstat · два окна осенью 2026, вложенные запросы"],
    [
      "search-cis",
      "Поисковая фраза в трёх странах СНГ",
      "bars",
      "Wordstat · managed kubernetes, 29.10–29.11.2026",
    ],
    [
      "selectel-example",
      "Готовые кластеры Selectel",
      "bars",
      "Рубли за месяц с НДС · меняются ресурсы и состав",
    ],
    [
      "servercore-kz",
      "Управление кластером в Казахстане",
      "bars",
      "Servercore · тенге за месяц, рабочие ресурсы отдельно",
    ],
  ];
  return groups.map(([id, title, type, foot]) => {
    const rr = db.kubernetes.filter((r) => r.group === id);
    const series = unique(rr, "series");
    const values = rr.map((r) =>
      row(r.label, r.value, r.source, [r.period, r.geo, r.note].join(" · "), {
        x: r.label,
        tip: r.period,
        series: r.series,
        color: series.length ? colors[series.indexOf(r.series)] : undefined,
      }),
    );
    const desc =
      id === "search-cis"
        ? "Сервис вернул 0 по выбранной фразе в каждой стране. Закупки через партнёров, тендеры и личные обращения здесь не видны."
        : id === "search-ru"
          ? "231 включает 43 с уточнением Yandex. Запросы о цене измерены за другое окно."
          : "";
    return spec(id, title, type, rr[0].unit, values, foot, {
      legend: series.map((label, i) => ({ label, color: colors[i] })),
      desc,
    });
  });
}
export function eventsView(rr) {
  const years = [...new Set(rr.map((r) => r.date.slice(0, 4)))].sort(),
    types = unique(rr, "kind");
  const data = types.flatMap((kind, i) =>
    years.map((y) => {
      const events = rr.filter((e) => e.kind === kind && e.date.startsWith(y));
      return row(
        y,
        events.length,
        events.length === 1 ? events[0].source : "evidence/events.csv",
        events.length
          ? events.map((e) => e.title + " (" + e.date_kind + ")").join(" · ")
          : "В хронологии этого типа записей за год нет.",
        { series: kind, color: colors[i % colors.length], x: y },
      );
    }),
  );
  return spec(
    "event-series",
    "События в хронологии",
    "columns",
    "зап.",
    data,
    "Год публикации, сделки или отчётного периода, как указано в записи",
    {
      legend: types.map((label, i) => ({ label, color: colors[i % colors.length] })),
      desc: "Число событий, собранных исследованием. Хронология охватывает выбранные публикации.",
    },
  );
}
