import { OsintData as db } from "./data.mjs";

export { db };
export const refs = {
  ahd: "https://apple-hills.com/ru/reports/cloud-market-russia-2026",
  cnews:
    "https://www.cnews.ru/reviews/oblachnye_servisy_2025/review_table/d3db970d9d8f46e00fb6adc92249027124c2c701",
  offers: "./research/rf-market/offers-full.csv",
  places: "./research/rf-market/locations.csv",
  players: "./research/rf-market/players.csv",
  financial: "evidence/finance.csv",
  market: "./research/rf-market/market-sizes.csv",
  observations: "./research/observations.csv",
  history: "evidence/market-history.csv",
};
const aliases = new Map([
  ["ITGLOBAL.COM", "ITglobal.com"],
  ["Рег.ру / Рег.облако", "Рег.ру"],
  ["Reg.ru", "Рег.ру"],
]);
export const canonical = (brand) => aliases.get(brand) || brand;
export const norm = (s) => (s || "").toLocaleLowerCase("ru").replace(/ё/g, "е").trim();
export const n = (v, d = 1) =>
  v == null ? "—" : new Intl.NumberFormat("ru-RU", { maximumFractionDigits: d }).format(v);
export const sign = (v, d = 1) => (v == null ? "—" : (v > 0 ? "+" : "") + n(v, d));
export const segmentLabels = {
  vm: "Виртуальные машины",
  vps: "VPS",
  storage: "Хранение S3",
  k8s: "Kubernetes",
  db: "Базы данных",
  cdn: "CDN",
  ddos: "Anti-DDoS",
  gpu: "GPU",
  ai: "AI / ML",
  colo: "Колокация",
  waf: "WAF",
  shared: "Хостинг",
  net: "Сети",
  video: "Видео",
  conf: "Видеосвязь",
  dns: "DNS",
  volumes: "Диски",
  qa: "Тестирование",
  ops: "Эксплуатация",
  backup: "Резервные копии",
  private: "Частные облака",
  metal: "Bare Metal",
};
export const roles = {
  offer: "Прямой продукт",
  partner: "Партнёрское",
  substitute: "Альтернатива",
  component: "Компонент",
};
export const kinds = { hq: "Офис", dc: "Дата-центр", pop: "Точка присутствия" };
export const scopes = {
  iaas: "IaaS · CNews",
  legal: "Юрлица · ФНС",
  group: "Группа · МСФО",
  security: "Защита · N4A",
};
export const colors = [
  "#ffab69",
  "#7dc4ae",
  "#9d9bce",
  "#a7b6cb",
  "#d9bb7c",
  "#85adca",
  "#d798a9",
  "#80a993",
];
export const seriesColors = { public: colors[0], iaas: colors[0], paas: colors[1], saas: colors[2] };
export const marketNames = { public: "Публичное облако", iaas: "IaaS", paas: "PaaS", saas: "SaaS" };
export const history = db.history.filter((r) => r.status === "history").sort((a, b) => a.year - b.year);
export const valid = (v) => typeof v === "number" && Number.isFinite(v);
export const rate = (a, b) => (valid(a) && a > 0 && valid(b) ? (b / a - 1) * 100 : null);
export const difference = (a, b) => (valid(a) && valid(b) ? b - a : null);
export const margin = (r) => (r?.revenue > 0 && valid(r.profit) ? (100 * r.profit) / r.revenue : null);
export const unique = (rows, key) => [...new Set(rows.map((r) => r[key]).filter(Boolean))];
export function countBy(rows, key) {
  const counts = new Map();
  for (const r of rows) {
    const k = typeof key === "function" ? key(r) : r[key];
    if (k) counts.set(k, (counts.get(k) || 0) + 1);
  }
  return [...counts]
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, "ru"));
}
const byBrand = new Map();
function entry(name) {
  const brand = canonical(name);
  if (!byBrand.has(brand))
    byBrand.set(brand, {
      brand,
      segments: [],
      groups: [],
      names: [],
      legal: "",
      offers: [],
      sites: [],
      finance: [],
    });
  return byBrand.get(brand);
}
for (const p of db.providers) {
  const b = entry(p.brand);
  b.names.push(p.brand);
  if (p.group && !b.groups.includes(p.group)) b.groups.push(p.group);
  if (p.legal_entity && !b.legal) b.legal = p.legal_entity;
  b.segments = [...new Set([...b.segments, ...p.segments])];
}
for (const o of db.offers) entry(o.brand).offers.push(o);
for (const s of db.locations) entry(s.brand).sites.push(s);
for (const f of db.finance) entry(f.brand).finance.push(f);
for (const r of db.ranks) {
  const b = entry(r.brand);
  b.rank = Number(r.rank_2024);
  if (!b.segments.includes("vm")) b.segments.push("vm");
}
export const companies = [...byBrand.values()].sort((a, b) => a.brand.localeCompare(b.brand, "ru"));
export const getCompany = (id) => byBrand.get(canonical(id));
export const groups = [...new Set(companies.flatMap((b) => b.groups))].sort((a, b) =>
  a.localeCompare(b, "ru"),
);
export function universe({ q = "", group = "", seg = "" } = {}) {
  const query = norm(q);
  return companies.filter(
    (b) =>
      (!group || b.groups.includes(group)) &&
      (!seg || b.segments.includes(seg)) &&
      (!query ||
        norm(
          [
            b.brand,
            ...b.names,
            b.legal,
            ...b.groups,
            ...b.sites.map((s) => s.city),
            ...b.offers.map((o) => o.product),
          ].join(" "),
        ).includes(query)),
  );
}
export function annualRows(brands, scope, year, period = "FY") {
  const data = [];
  for (const p of brands) {
    const years = new Map(
      p.finance.filter((r) => r.scope === scope && r.period === period).map((r) => [r.year, r]),
    );
    const cur = years.get(year),
      prev = years.get(year - 1),
      before = years.get(year - 2);
    if (!cur || !valid(cur.revenue)) continue;
    const growth = rate(prev?.revenue, cur.revenue),
      prior = rate(before?.revenue, prev?.revenue);
    data.push({
      ...cur,
      brand: p.brand,
      growth,
      acc: difference(prior, growth),
      prior,
      delta: difference(prev?.revenue, cur.revenue),
      margin: margin(cur),
      previous: prev?.revenue ?? null,
    });
  }
  return data.sort((a, b) => b.revenue - a.revenue);
}
export function marketTrend(year, key = "public") {
  const row = history.find((r) => r.year === year),
    prev = history.find((r) => r.year === year - 1);
  if (!row) return null;
  // Published rates use unrounded source data. Keep them ahead of rates computed from rounded chart labels.
  const quoted = {
    public: { 2024: 30, 2025: 25.3 },
    iaas: { 2025: 28.7 },
    paas: { 2025: 29.3 },
    saas: { 2024: 30, 2025: 23.4 },
  };
  return quoted[key]?.[year] ?? rate(prev?.[key], row[key]);
}
export function marketRows(key) {
  return history.map((r) => ({
    label: String(r.year),
    x: r.year,
    value: r[key],
    source: refs.ahd,
    note: "Российский публичный рынок · AHD, стр. 20. Млрд ₽ без НДС.",
  }));
}
export const chartRow = (label, value, source, note = "", extra = {}) => ({
  label,
  value,
  source,
  note,
  ...extra,
});
export function sourceName(url) {
  if (!url) return "Источник";
  if (!url.includes("://")) return "Таблица исследования";
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "Источник";
  }
}
export const offerRows = (brands, seg = "", priced = false) =>
  brands.flatMap((b) => b.offers).filter((o) => (!seg || o.segment === seg) && (!priced || valid(o.price)));
export function siteStats(brands) {
  const all = brands.flatMap((b) => b.sites.map((s) => ({ ...s, brand: b.brand })));
  const known = all.filter((s) => s.city),
    geocoded = all.filter((s) => s.coords);
  const cityList = [...new Set(known.map((s) => s.city))].map((city) => {
    const rows = known.filter((s) => s.city === city);
    return { city, rows, brands: unique(rows, "brand"), coords: rows.find((s) => s.coords)?.coords };
  });
  return {
    all,
    known,
    geocoded,
    cities: cityList.sort((a, b) => b.brands.length - a.brands.length || a.city.localeCompare(b.city, "ru")),
  };
}
export function csvString(columns, records) {
  const quote = (v) => {
    let s = v == null ? "" : String(v);
    if (typeof v === "string" && /^[=+@\-\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  };
  return "\ufeff" + [columns, ...records].map((row) => row.map(quote).join(";")).join("\r\n") + "\r\n";
}
