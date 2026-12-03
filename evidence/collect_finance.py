"""Rebuild comparable Russian provider series. Python 3 and Poppler pdftotext.

python3 evidence/collect_finance.py --cache /tmp/cloud-osint-finance
python3 evidence/collect_finance.py --cache /tmp/cloud-osint-finance --offline
"""
import argparse
import csv
import json
import re
import subprocess
import tempfile
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal
from html.parser import HTMLParser
from pathlib import Path
from urllib.request import Request, urlopen

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
FIELDS = ("brand", "scope", "year", "period", "revenue", "profit", "source", "note")
FIRST, LAST = 2021, 2025
PERIODS = range(FIRST, LAST + 1)
CNEWS = "https://www.cnews.ru/reviews/oblachnye_servisy_2025/review_table/d3db970d9d8f46e00fb6adc92249027124c2c701"
FNS = "https://bo.nalog.gov.ru/nbo/organizations/{org}/bfo/"
IR = "https://investors.selectel.ru/wp-content/uploads/"
ANNUAL = {
    2022: "https://files.selectel.ru/docs/ru/IFRS-financial-statement-2022.pdf",
    2023: IR + "2024/04/2023_Selectel_IFRS_financial_statement.pdf",
    2024: IR + "2025/04/12m2024_Selectel_IFRS_financial_statement_compressed.pdf",
    2025: IR + "2026/03/Selectel_IFRS_Cons_FS.pdf",
}
INTERIM = IR + "2026/11/9m-2026_Selectel_Financial-results_Press-release.pdf"
UNKNOWN = {"", "н/д", "—", "–", "-"}


def rows_from_csv(path):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


def checked(condition, message):
    if not condition:
        raise ValueError(message)


def raw(cache, key, url, offline):
    path = cache / key
    if path.exists():
        return path.read_bytes()
    if offline:
        raise FileNotFoundError(f"В кеше нет первичного файла {path}")
    for attempt in range(3):
        try:
            headers = {"User-Agent": "Mozilla/5.0", "Accept": "application/json" if key.endswith(".json") else "*/*"}
            with urlopen(Request(url, headers=headers), timeout=25) as response:
                data = response.read()
            if key.endswith(".pdf"):
                checked(data.startswith(b"%PDF-"), f"Ответ не PDF: {url}")
            if key.endswith(".json"):
                json.loads(data)
            path.write_bytes(data)
            return data
        except OSError:
            if attempt == 2:
                raise
            time.sleep(attempt + 1)


def rec(brand, scope, year, period, revenue, profit, source, note):
    return dict(zip(FIELDS, (brand, scope, year, period, revenue, profit, source, note)))


def millions(thousands):
    return "" if thousands is None else format(Decimal(str(thousands)) / 1000, ".3f")


class Table(HTMLParser):
    def __init__(self):
        super().__init__()
        self.rows = []
        self.row = self.cell = None

    def handle_starttag(self, tag, attrs):
        if tag == "tr":
            self.row = []
        elif tag in ("td", "th") and self.row is not None:
            self.cell = []

    def handle_endtag(self, tag):
        if tag in ("td", "th") and self.cell is not None:
            self.row.append(" ".join("".join(self.cell).split()))
            self.cell = None
        elif tag == "tr" and self.row is not None:
            self.rows.append(self.row)
            self.row = None

    def handle_data(self, text):
        if self.cell is not None:
            self.cell.append(text)


def ranking(source):
    table = Table()
    table.feed(source.decode("utf-8"))
    canonical = {int(r["rank_2024"]): r["brand"] for r in rows_from_csv(ROOT / "atlas/iaas-2024.csv")}
    head = next(r for r in table.rows if len(r) >= 5 and r[0] == "№2024")
    checked("2024" in head[3] and "2023" in head[4] and all("без НДС" in c for c in head[3:5]), head)
    rows, seen = [], set()
    for r in table.rows:
        if len(r) != len(head) or not r[0].isdigit():
            continue
        rank = int(r[0])
        brand = r[2].rstrip("*")
        checked(canonical.get(rank) == brand and rank not in seen, f"Новый ранг или имя: {r[:3]}")
        seen.add(rank)
        for year, value in ((2023, r[4]), (2024, r[3])):
            cleaned = value.replace(" ", "").replace(",", ".")
            note = f"CNews Analytics, выборка рейтинга за 2024 г., место {rank}. Выручка IaaS-проектов без НДС."
            if brand == "Турбо Облако":
                note += " В источнике помечено прежнее название РТК-ЦОД."
            if brand == "Yandex Cloud":
                note += " Рейтинг использует публичную отчётность."
            if value in UNKNOWN:
                cleaned = ""
                note += " Источник указывает н/д за этот год."
            else:
                Decimal(cleaned)
            rows.append(rec(brand, "iaas", year, "FY", cleaned, "", CNEWS, note))
    checked(set(canonical) == seen and len(seen) == 46, "Неполная таблица рейтинга IaaS")
    return rows


def legal_ids():
    entries = rows_from_csv(HERE / "financial-entities.csv")
    result = {r["brand"]: (r["fns_org"], r["inn"]) for r in entries}
    checked(len(result) == len(entries) == 11, "Проверьте справочник юрлиц для ГИР БО")
    return result


def legal(brand, identity, cache, offline):
    org, inn = identity
    url = FNS.format(org=org)
    statements = json.loads(raw(cache, f"fns-{org}.json", url, offline), parse_float=Decimal)
    annual = {}
    for filing in statements:
        year = int(filing["period"])
        if year not in PERIODS or not filing.get("published"):
            continue
        checked(filing["organizationInfo"]["inn"] == inn, f"Неверное юрлицо {brand}")
        checked(filing["actualCorrectionNumber"] == filing["publishedCorrectionNumber"], f"Требуется проверка коррекции {brand} {year}")
        selected = [r["correction"] for r in filing["typeCorrections"] if r["type"] == 12]
        checked(len(selected) == 1 and year not in annual, f"Неоднозначная годовая форма {brand} {year}")
        annual[year] = (filing,selected[0]["financialResult"])
    checked(set(annual) == set(PERIODS), f"Неполный ряд ГИР БО: {brand}")
    rows=[]
    for year in PERIODS:
        doc, values = annual[year]
        name = doc["organizationInfo"]["fullName"].replace("ОБЩЕСТВО С ОГРАНИЧЕННОЙ ОТВЕТСТВЕННОСТЬЮ", "ООО")
        note = f"{name}, ИНН {inn}. РСБУ, все направления. Форма {doc['id']}, коррекция {doc['publishedCorrectionNumber']}, строки 2110 и 2400."
        observed=[]
        for code, label in (("2110","выручка"),("2400","чистая прибыль")):
            as_filed = values.get("current"+code)
            selected = as_filed
            if year + 1 in annual:
                newer, next_values = annual[year+1]
                comparative = next_values.get("previous"+code)
                if comparative is not None and comparative != as_filed:
                    note += (f" В сравнительной графе формы за {year+1} ({newer['id']}, коррекция {newer['publishedCorrectionNumber']}) "
                             f"{label} {millions(comparative)} млн ₽, первоначально {millions(as_filed) or 'н/д'} млн ₽.")
                    selected = comparative
            observed.append(millions(selected))
        rows.append(rec(brand,"legal",year,"FY",*observed,url,note))
    return rows


def pdf_pages(cache,key,url,offline):
    raw(cache,key,url,offline)
    text = subprocess.run(["pdftotext","-layout",str(cache/key),"-"],check=True,capture_output=True).stdout.decode()
    return text.split("\f")


def report_amounts(page, label):
    line = next(line for line in page.splitlines() if re.match("^"+label+r"\s{2,}\d",line.strip()))
    fields = re.split(r"\s{2,}",line.strip())
    values = fields[-2:]
    checked(all(re.fullmatch(r"[\d ]+",n) for n in values), f"Числа МСФО: {line}")
    return [int(n.replace(" ","")) for n in values]


def consolidated(cache, offline):
    by_year = {}
    for fiscal_year,url in ANNUAL.items():
        pages = pdf_pages(cache,f"selectel-fy{fiscal_year}.pdf",url,offline)
        page_num,page = next((p,t) for p,t in enumerate(pages,1) if "(в тысячах российских рублей)" in t.lower()
                             and re.search(r"(?m)^Выручка\s{2,}\d",t) and re.search(r"(?m)^Чистая прибыль за год\s{2,}\d",t))
        revs,profits = report_amounts(page,"Выручка"),report_amounts(page,"Чистая прибыль за год")
        for idx in (0,1):
            year = fiscal_year - idx
            note = f"Аудированная консолидированная отчётность МСФО группы Selectel за {fiscal_year} г. PDF, стр. {page_num}, тыс. ₽ переведены в млн."
            if idx == 1:
                note += " Сравнительная графа предыдущего года."
            before = by_year.get(year)
            if before and before["profit"] != millions(profits[idx]):
                note += f" Прежняя опубликованная чистая прибыль {before['profit']} млн ₽."
            by_year[year] = rec("Selectel","group",year,"FY",millions(revs[idx]),millions(profits[idx]),url+f"#page={page_num}",note)
    rows=list(by_year.values())
    first=pdf_pages(cache,"selectel-9m2026.pdf",INTERIM,offline)[0]
    checked("управленческой отчетности" in first and "млрд руб." in first,"Проверьте базу 9М Selectel")
    # Superscript footnote 2 sits directly after 2,7 in plain-text PDF output. The issuer explains the revision in its footnote.
    for year in (2025,2026):
        index=0 if year==2026 else 1
        obs=[]
        for label in ("Выручка","Чистая прибыль"):
            line=next(l for l in first.splitlines() if l.startswith(label) and re.search(r"\s{2,}\d+,\d",l))
            nums=re.split(r"\s{2,}",line)[1:3]
            token=nums[index]
            if year==2025 and label=="Чистая прибыль":
                checked(token=="2,72" and re.search(r"2,5 млрд руб\. до 2,7 млрд руб\.",first.replace("\n"," ")), "Проверьте сноску 2 к прибыли 9М25")
                token="2,7"
            checked(re.fullmatch(r"\d+,\d",token),f"Проверьте разрядность {line}")
            obs.append(str(int(Decimal(token.replace(",","."))*1000)))
        note="Публикация 11.11.2026. Консолидированные управленческие данные по принципам МСФО, январь–сентябрь; округлены эмитентом до 0,1 млрд ₽."
        if year==2025:
            note+=" Сопоставимая оценка прибыли 2,7 млрд ₽ пересмотрена с 2,5 млрд ₽."
        rows.append(rec("Selectel","group",year,"9M",*obs,INTERIM+"#page=1",note))
    return rows


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache",type=Path,help="Directory to retain the original pages, JSON and PDFs")
    parser.add_argument("--cnews-html",type=Path,help="Optional saved original CNews table")
    parser.add_argument("--offline",action="store_true",help="Require cached source documents")
    parser.add_argument("--output",type=Path,default=HERE/"finance.csv")
    args=parser.parse_args()
    with tempfile.TemporaryDirectory() as work:
        cache=args.cache or Path(work)
        cache.mkdir(parents=True,exist_ok=True)
        if args.cnews_html:
            (cache/"cnews-iaas.html").write_bytes(args.cnews_html.read_bytes())
        rows=ranking(raw(cache,"cnews-iaas.html",CNEWS,args.offline))
        with ThreadPoolExecutor(max_workers=3) as pool:
            batches=[pool.submit(legal,brand,identity,cache,args.offline) for brand,identity in legal_ids().items()]
            for batch in batches:
                rows.extend(batch.result())
        rows.extend(consolidated(cache,args.offline))
        rows.sort(key=lambda r:(r["brand"].casefold(),r["scope"],r["period"],r["year"]))
        checked(len({(r["brand"],r["scope"],r["year"],r["period"]) for r in rows})==len(rows),"Дубли наблюдений")
        # A failed retrieval never replaces the existing publication.
        with tempfile.NamedTemporaryFile(mode="w",encoding="utf-8",newline="",dir=args.output.parent,delete=False) as handle:
            writer=csv.DictWriter(handle,fieldnames=FIELDS,lineterminator="\n")
            writer.writeheader()
            writer.writerows(rows)
            completed=Path(handle.name)
        completed.chmod(0o644)
        completed.replace(args.output)
        print(f"{len(rows)} rows; scopes {dict(Counter(r['scope'] for r in rows))}; empty revenue {sum(r['revenue']=='' for r in rows)}")


if __name__=="__main__":
    main()
