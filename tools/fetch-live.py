#!/usr/bin/env python3
"""Saves public Growtopia pages for GitHub Pages, which cannot run the PHP relays.
growtopiagame.com sometimes refuses GitHub's runners (HTTP 403); a page that fails
keeps its last saved copy instead of failing the whole job."""
import json, os, re, time, urllib.error, urllib.request

OUT = "data/live"
AGENT = {"User-Agent": "Mozilla/5.0 GrowKit"}
get = lambda url: urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=30).read()

os.makedirs(OUT, exist_ok=True)
ok = 0
for page in ("auction", "leaderboard"):
    try:
        body = get(f"https://www.growtopiagame.com/{page}")
        # a saved copy of someone else's page: keep it out of search engines (the site's own page shows it)
        body = body.replace(b"<head>", b'<head><meta name="robots" content="noindex">', 1)
        with open(f"{OUT}/{page}.html", "wb") as f:
            f.write(body)
        ok += 1
    except Exception as e:
        print(f"::warning::{page}: {e} (kept the last saved copy)")
try:
    online = json.loads(get("https://www.growtopiagame.com/detail"))["online_user"]
    json.dump({"online_user": int(online)}, open(f"{OUT}/online.json", "w"))
    ok += 1
except Exception as e:
    print(f"::warning::detail: {e} (kept the last saved count)")
# Which CDN cache the official download links point at now (the CDN Mapping page marks it as live).
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None

def live_cache(url):
    try:
        urllib.request.build_opener(NoRedirect).open(urllib.request.Request(url, headers=AGENT), timeout=30)
    except urllib.error.HTTPError as e:
        m = re.search(r"/0098/([A-Za-z0-9_-]+)/", e.headers.get("Location") or "")
        if m:
            return m[1]
        raise
    raise ValueError("no redirect")

try:
    now = {"win": live_cache("https://growtopiagame.com/Growtopia-Installer.exe"), "mac": live_cache("https://growtopiagame.com/Growtopia-mac.dmg")}
    path = f"{OUT}/cdn.json"
    old = json.load(open(path)) if os.path.exists(path) else {}
    # since: when this ID was first seen here, so the file only changes when the link does
    if any(old.get(k) != v for k, v in now.items()):
        json.dump({**now, "since": int(time.time()), "previous": old.get("win")}, open(path, "w"))
    ok += 1
except Exception as e:
    print(f"::warning::live cache: {e} (kept the last one)")
if ok:
    json.dump({"fetched_at": int(time.time())}, open(f"{OUT}/meta.json", "w"))
