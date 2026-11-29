#!/usr/bin/env python3
"""Fetch the Substack RSS feed and write data/posts.json for the site.

Substack's feed doesn't allow cross-origin browser requests, so this runs
on a schedule in GitHub Actions (.github/workflows/substack.yml) and the
site reads the same-origin JSON file instead.

Usage: python3 scripts/fetch_substack.py [feed_url] [out_path]
"""
import html
import json
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime

FEED = sys.argv[1] if len(sys.argv) > 1 else "https://crherring.substack.com/feed"
OUT = sys.argv[2] if len(sys.argv) > 2 else "data/posts.json"
MAX_POSTS = 12
NS = {"content": "http://purl.org/rss/1.0/modules/content/"}


def text(el, path):
    found = el.find(path, NS)
    return (found.text or "").strip() if found is not None else ""


def first_image(content_html):
    m = re.search(r'<img[^>]+src="([^"]+)"', content_html)
    return html.unescape(m.group(1)) if m else ""


def main():
    req = urllib.request.Request(FEED, headers={"User-Agent": "herring-site-feed/1.0"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        root = ET.fromstring(resp.read())

    posts = []
    for item in root.findall("./channel/item")[:MAX_POSTS]:
        pub = text(item, "pubDate")
        try:
            date = parsedate_to_datetime(pub).date().isoformat()
        except (TypeError, ValueError):
            date = ""
        posts.append({
            "title": html.unescape(text(item, "title")),
            "url": text(item, "link"),
            "date": date,
            "excerpt": html.unescape(text(item, "description")),
            "image": first_image(text(item, "content:encoded")),
        })

    with open(OUT, "w", encoding="utf-8") as f:
        json.dump({"feed": FEED, "posts": posts}, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print(f"Wrote {len(posts)} posts to {OUT}")


if __name__ == "__main__":
    main()
