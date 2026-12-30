"""Read the public publication list once per update and keep the existing feed format."""
import argparse
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import parse_qs, urlencode, urlsplit
from urllib.request import Request, urlopen

from bs4 import BeautifulSoup
import yaml


def author_id(config):
    url = yaml.safe_load(config.read_text(encoding="utf-8"))["author"]["googlescholar"]
    return parse_qs(urlsplit(url).query)["user"][0]


def parse_page(html, user):
    soup = BeautifulSoup(html, "html.parser")
    total = soup.select_one("#gsc_rsb_st .gsc_rsb_std")
    rows = soup.select("tr.gsc_a_tr")
    if not rows or not total:
        raise ValueError("Public Scholar profile unavailable or incomplete")

    publications = {}
    for row in rows:
        title = row.select_one("a.gsc_a_at")
        citations = row.select_one("a.gsc_a_ac")
        if title is None or citations is None:
            raise ValueError("Incomplete publication row")
        key = parse_qs(urlsplit(title["href"]).query)["citation_for_view"][0]
        if not key.startswith(user + ":") or key in publications:
            raise ValueError("Unexpected publication ID")
        count = int(citations.get_text(strip=True).replace(",", "") or "0")
        cites = parse_qs(urlsplit(citations.get("href", "")).query).get("cites", [""])[0]
        if count < 0 or (count and not re.fullmatch(r"\d+(,\d+)*", cites)):
            raise ValueError("Invalid citation data")
        publications[key] = {
            "bib": {"title": title.get_text(strip=True)},
            "num_citations": count,
            "cites": cites,
        }

    more = soup.select_one("#gsc_bpf_more")
    return int(total.get_text(strip=True).replace(",", "")), publications, bool(more and not more.has_attr("disabled"))


def fetch_profile(user):
    publications = {}
    while True:
        params = {"user": user, "hl": "en", "pagesize": 100, "cstart": len(publications)}
        request = Request("https://scholar.google.com/citations?" + urlencode(params),
                          headers={"Accept-Charset": "utf-8"})
        with urlopen(request, timeout=20) as response:
            total, page, more = parse_page(response.read(), user)
        if publications.keys() & page.keys():
            raise ValueError("Scholar returned a duplicate page")
        publications.update(page)
        if not more:
            break
    if total and not any(p["num_citations"] for p in publications.values()):
        raise ValueError("Missing citation counts")
    return {
        "scholar_id": user,
        "updated": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "citedby": total,
        "publications": publications,
    }


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_suffix(".tmp")
    temp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temp.replace(path)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", type=Path, default=Path(__file__).resolve().parents[1] / "_config.yml")
    parser.add_argument("--output", type=Path, default=Path("results"))
    args = parser.parse_args()
    profile = fetch_profile(author_id(args.config))
    write_json(args.output / "gs_data.json", profile)
    write_json(args.output / "gs_data_shieldsio.json", {
        "schemaVersion": 1, "label": "citations", "message": str(profile["citedby"]),
    })
    print(f"Updated {len(profile['publications'])} Google Scholar records.")
