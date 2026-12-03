import test from "node:test";
import assert from "node:assert/strict";
import {
  db,
  companies,
  annualRows,
  getCompany,
  universe,
  offerRows,
  siteStats,
  marketTrend,
  difference,
  rate,
  csvString,
} from "./model.mjs";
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

test("FY and interim periods are separate; an undisclosed comparator stays null", () => {
  const iaas = annualRows(companies, "iaas", 2024);
  assert.equal(iaas.length, 46);
  assert.equal(iaas.filter((r) => r.growth != null).length, 45);
  assert.equal(iaas.find((r) => r.brand === "VK Cloud").growth, null);
  assert.ok(iaas.every((r) => r.acc === null));
  assert.equal(annualRows(companies, "group", 2026).length, 0);
  const interim = annualRows(companies, "group", 2026, "9M")[0];
  assert.equal(interim.revenue, 15900);
  assert.equal(interim.previous, 13500);
  assert.equal(annualRows(companies, "group", 2025)[0].revenue, 18311.791);
});
test("market changes use the same series and revised losses retain their sign", () => {
  assert.equal(marketTrend(2022), null);
  assert.equal(marketTrend(2025), 25.3);
  assert.ok(Math.abs(difference(marketTrend(2024), marketTrend(2025)) + 4.7) < 1e-8);
  const r = annualRows(companies, "legal", 2025).find((r) => r.brand === "EdgeЦентр");
  assert.equal(r.profit, -124.435);
  assert.ok(r.margin < 0);
  const p = annualRows(companies, "legal", 2024).find((x) => x.brand === r.brand);
  assert.ok(Math.abs(r.acc - (r.growth - p.growth)) < 1e-8);
  assert.equal(p.profit, -50.966);
  assert.equal(rate(0, 20), null);
  assert.equal(rate(null, 20), null);
  assert.equal(rate(20, 20), 0);
});
test("catalogue and city reconciliation retain all observations", () => {
  assert.equal(companies.length, 90);
  assert.equal(offerRows(companies).length, 375);
  assert.equal(offerRows(companies, "", true).length, 102);
  assert.ok(getCompany("EdgeЦентр").offers.length > 12);
  assert.equal(getCompany("Reg.ru"), getCompany("Рег.ру / Рег.облако"));
  const g = siteStats(companies);
  assert.equal(g.all.length, 141);
  assert.equal(g.known.length, 109);
  assert.equal(g.geocoded.length, 108);
  assert.equal(g.cities.filter((c) => c.coords).length, 31);
  assert.ok(g.cities.find((c) => c.city === "Московская область" && !c.coords));
  assert.equal(universe({ q: "несуществующий запрос ХГЛ" }).length, 0);
});
test("all plotted monetary observations have units, sources and compatible perimeters", () => {
  const m = marketView(2025),
    v = productsView(companies, "", false);
  const charts = [
    m.total,
    m.mix,
    ...m.charts,
    ...companyView(companies, "iaas", 2024).charts,
    comparison("iaas", 2024, ["Cloud.ru", "Selectel"]),
    ...v.charts,
    ...geoView(companies).charts,
    ...worldView(),
    ...kubernetesView(),
    eventsView(db.events),
  ];
  assert.equal(new Set(charts.map((s) => s.id)).size, charts.length);
  for (const s of charts) {
    assert.ok(s.unit, s.id);
    for (const r of s.rows) {
      assert.ok(r.source, s.id + " has source");
      assert.ok(Number.isFinite(r.value), s.id + " observation is numeric");
    }
  }
  const security = m.charts.find((s) => s.id === "security-volume");
  assert.deepEqual(
    security.rows.map((r) => r.value),
    [11],
  );
  assert.ok(db.market.some((r) => r.status === "исключено" && r.value === 12));
  const actual = m.total.rows.at(-1),
    forecast = m.scenarios.rows;
  assert.equal(actual.x, 2025);
  assert.deepEqual([...new Set(forecast.map((r) => r.x))], [2025, 2026, 2030]);
  const priceChart = v.charts.find((s) => s.id === "s3-prices");
  assert.equal(priceChart.rows.length, 7);
  assert.ok(priceChart.rows.every((r) => r.action.offer.price_basis));
  const baseCoverage = v.charts.find((s) => s.id === "price-coverage").rows;
  assert.deepEqual(
    productsView(companies, "", true).charts.find((s) => s.id === "price-coverage").rows,
    baseCoverage,
  );
  const zeros = kubernetesView().find((s) => s.id === "search-cis").rows;
  assert.equal(zeros.length, 3);
  assert.ok(zeros.every((r) => r.value === 0));
});
test("changing cutoff and comparison participant changes the actual observations", () => {
  assert.deepEqual(
    marketView(2023).total.rows.map((r) => r.x),
    [2022, 2023],
  );
  const rr = comparison("legal", 2024, ["EdgeЦентр", "VDSina"]).rows;
  assert.ok(rr.every((r) => r.x <= 2024));
  assert.deepEqual([...new Set(rr.map((r) => r.series))], ["EdgeЦентр", "VDSina"]);
  assert.equal(rr.length, 8);
});
test("CSV preserves negative numbers and quotes UTF-8 data safely", () => {
  const text = csvString(
    ["Компания", "Сумма"],
    [
      ['A;"B"', -3.5],
      ["=1+1", null],
    ],
  );
  assert.ok(text.startsWith("\ufeff"));
  assert.ok(text.includes('"A;""B"""'));
  assert.ok(text.includes('"-3.5"'));
  assert.ok(text.includes('"\'=1+1"'));
});
