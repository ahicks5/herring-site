#!/usr/bin/env python3
"""Fetch recent Substack posts and write data/posts.json for the site.

Substack's feed doesn't allow cross-origin browser requests, so this runs
on a schedule in GitHub Actions (.github/workflows/substack.yml) and the
site reads the same-origin JSON file instead.

Substack sometimes blocks requests from cloud servers (like GitHub's), so
this tries several sources in order and uses the first one that works:
  1. the RSS feed            https://<pub>.substack.com/feed
  2. Substack's archive API  https://<pub>.substack.com/api/v1/archive
  3. rss2json.com relay      (fetches the RSS feed on our behalf)
If every source fails, the existing posts.json is left untouched and the
script exits 0, so a temporary block never wipes the posts off the site.

Usage: python3 scripts/fetch_substack.py [publication_url] [out_path]
"""
import html
import json
import re
import sys
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime

PUB = (sys.argv[1] if len(sys.argv) > 1 else "https://crherring.substack.com").rstrip("/")
OUT = sys.argv[2] if len(sys.argv) > 2 else "data/posts.json"
MAX_POSTS = 12
NS = {"content": "http://purl.org/rss/1.0/modules/content/"}
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                  "(KHTML, like Gecko) Chrome/130.0 Safari/537.36",
    "Accept": "application/rss+xml, application/xml, application/json;q=0.9, */*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
}


def get(url):
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=30) as resp:
        return resp.read()


def first_image(content_html):
    m = re.search(r'<img[^>]+src="([^"]+)"', content_html or "")
    return html.unescape(m.group(1)) if m else ""


def clean(s):
    return html.unescape(re.sub(r"<[^>]+>", "", s or "")).strip()


def from_rss():
    root = ET.fromstring(get(PUB + "/feed"))

    def text(el, path):
        found = el.find(path, NS)
        return (found.text or "").strip() if found is not None else ""

    posts = []
    for item in root.findall("./channel/item"):
        try:
            date = parsedate_to_datetime(text(item, "pubDate")).date().isoformat()
        except (TypeError, ValueError):
            date = ""
        posts.append({
            "title": clean(text(item, "title")),
            "url": text(item, "link"),
            "date": date,
            "excerpt": clean(text(item, "description")),
            "image": first_image(text(item, "content:encoded")),
        })
    return posts


def from_archive_api():
    data = json.loads(get(PUB + "/api/v1/archive?sort=new&limit=%d" % MAX_POSTS))
    items = data.get("posts", data) if isinstance(data, dict) else data
    return [{
        "title": clean(p.get("title")),
        "url": p.get("canonical_url") or "%s/p/%s" % (PUB, p.get("slug", "")),
        "date": (p.get("post_date") or "")[:10],
        "excerpt": clean(p.get("subtitle") or p.get("description")),
        "image": p.get("cover_image") or "",
    } for p in items if p.get("audience", "everyone") == "everyone"]


def from_rss2json():
    url = "https://api.rss2json.com/v1/api.json?rss_url=" + urllib.parse.quote(PUB + "/feed", safe="")
    data = json.loads(get(url))
    if data.get("status") != "ok":
        raise RuntimeError(data.get("message", "rss2json error"))
    return [{
        "title": clean(i.get("title")),
        "url": i.get("link", ""),
        "date": (i.get("pubDate") or "")[:10],
        "excerpt": clean(i.get("description"))[:280],
        "image": i.get("thumbnail") or first_image(i.get("content")),
    } for i in data.get("items", [])]


def main():
    for name, source in (("RSS feed", from_rss), ("archive API", from_archive_api), ("rss2json", from_rss2json)):
        try:
            posts = [p for p in source() if p["title"] and p["url"].startswith("http")][:MAX_POSTS]
        except Exception as e:  # noqa: BLE001 - try the next source
            print(f"{name}: failed ({e})")
            continue
        if not posts:
            print(f"{name}: no posts returned")
            continue
        with open(OUT, "w", encoding="utf-8") as f:
            json.dump({"feed": PUB + "/feed", "posts": posts}, f, ensure_ascii=False, indent=2)
            f.write("\n")
        print(f"Wrote {len(posts)} posts to {OUT} (via {name})")
        return
    print("::warning::Could not reach Substack from any source; keeping existing posts.json")


if __name__ == "__main__":
    main()
