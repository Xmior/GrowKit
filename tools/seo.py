#!/usr/bin/env python3
"""Search engine tags for every page, and sitemap.xml. Run from site/: python3 tools/seo.py

Pages in FOUND get their title and description, a canonical address without .html, Open Graph and Twitter card tags,
and go into sitemap.xml. Every other page gets <meta name="robots" content="noindex"> so search engines skip it.
The tags sit between <!-- seo --> and <!-- /seo --> in each page's head, so running this again replaces them."""
import html, os, re, subprocess

BASE = "https://xmior.github.io/GrowKit/"
IMAGE = BASE + "assets/img/og-image.png"

# page: (title, description)
FOUND = {
    "index.html": ("GrowKit: Growtopia Tools!", "Free Growtopia tools in your browser: RTTEX converter, RTFONT editor, items.dat decoder, item search, recipe tree, and archives of items.dat versions, clients, WOTD, VOTW and the forums."),
    "items-archive.html": ("Growtopia items.dat Archive!", "Browse every old Growtopia items.dat version and compare them: which items were added, renamed or changed in each update."),
    "wotd.html": ("Growtopia WOTD Archive", "Every Growtopia World of the Day winner since 2013, with the day it won and the official posts about it."),
    "archive/clients.html": ("Growtopia Client Archive!", "Every known Growtopia client version on iOS, Android, Windows, macOS and consoles, with the files inside each one."),
    "votw.html": ("Growtopia VOTW Archive!", "Every Growtopia Video of the Week (Growie Award) winner, from the game's own list."),
    "recipe.html": ("Growtopia Recipe Tree", "See how any Growtopia item is spliced, step by step, all the way down to its base seeds."),
    "search.html": ("Growtopia Items / Growtopia Item Search", "Search every Growtopia item from the latest items.dat by name or ID, with sprites, rarity, type, splice recipe and item details."),
    "items.html": ("Growtopia items.dat decoder", "Decode Growtopia's items.dat in your browser (versions up to 27): search and edit items, export to JSON or TXT and encode it back."),
    "rtfont.html": ("Growtopia .rtfont to png / decoder / editor", "Open Growtopia .rtfont font files in your browser: see the glyphs as PNG, edit characters, kerning and colour codes, or unpack and repack a font."),
    "rttex.html": ("Growtopia .rttex to png / png to rttex", "Convert Growtopia .rttex textures to PNG and PNG images back to .rttex, right in your browser. Nothing is uploaded."),
    "forums/index.html": ("Growtopia Forums Archive!", "The Growtopia forums (growtopiagame.com/forums, 2002–2026), rebuilt from Wayback Machine captures as they looked."),
    # not named in the list: kept findable with their own titles for now
    "timeline.html": (None, None),
    "quiz.html": (None, None),
}
SKIP = ("assets/", "data/live/", "google")  # page fragments, saved copies and the Search Console file, not pages


def address(page):
    path = page[:-5]
    if path == "index":
        return BASE
    if path.endswith("/index"):
        return BASE + path[:-5]
    return BASE + path


def block(page, title, desc):
    if page not in FOUND:
        return '<!-- seo -->\n<meta name="robots" content="noindex">\n<!-- /seo -->'
    url, t, d = address(page), html.escape(title, quote=True), html.escape(desc, quote=True)
    return "\n".join([
        "<!-- seo -->",
        f'<link rel="canonical" href="{url}">',
        '<meta property="og:type" content="website">',
        '<meta property="og:site_name" content="GrowKit">',
        f'<meta property="og:title" content="{t}">',
        f'<meta property="og:description" content="{d}">',
        f'<meta property="og:url" content="{url}">',
        f'<meta property="og:image" content="{IMAGE}">',
        '<meta name="twitter:card" content="summary_large_image">',
        "<!-- /seo -->",
    ])


pages = [p for p in subprocess.check_output(["git", "ls-files", "*.html"]).decode().split() if not p.startswith(SKIP)]
pages += [p for p in FOUND if p not in pages and os.path.exists(p)]
for page in sorted(set(pages)):
    s = open(page, encoding="utf-8").read()
    if 'http-equiv="refresh"' in s and page not in FOUND:
        pass  # redirects get noindex too
    title, desc = FOUND.get(page, (None, None))
    if title is None:
        m = re.search(r"<title>(.*?)</title>", s, re.S)
        title = html.unescape(m.group(1).strip()) if m else "GrowKit"
    else:
        s = re.sub(r"<title>.*?</title>", f"<title>{html.escape(title, quote=False)}</title>", s, count=1, flags=re.S)
    if desc is None:
        m = re.search(r'<meta name="description" content="([^"]*)">', s)
        desc = html.unescape(m.group(1)) if m else ""
    elif re.search(r'<meta name="description" content="[^"]*">', s):
        s = re.sub(r'<meta name="description" content="[^"]*">', f'<meta name="description" content="{html.escape(desc, quote=True)}">', s, count=1)
    else:
        s = re.sub(r"(</title>)", r'\1' + f'\n<meta name="description" content="{html.escape(desc, quote=True)}">', s, count=1)
    s = re.sub(r"\n?<!-- seo -->.*?<!-- /seo -->", "", s, flags=re.S)
    s = re.sub(r"(<title>.*?</title>(\n<meta name=\"description\"[^>]*>)?)", lambda m: m.group(1) + "\n" + block(page, title, desc), s, count=1, flags=re.S)
    if "<!-- seo -->" not in s:  # no <title>: put it at the top of the head
        s = s.replace("<head>", "<head>\n" + block(page, title, desc), 1)
    if not re.search(r"<html[^>]*\blang=", s):
        s = re.sub(r"<html", '<html lang="en"', s, count=1)
    open(page, "w", encoding="utf-8").write(s)

urls = [address(p) for p in FOUND if os.path.exists(p)]
with open("sitemap.xml", "w", encoding="utf-8") as f:
    f.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n')
    for u in urls:
        f.write(f"  <url><loc>{u}</loc></url>\n")
    f.write("</urlset>\n")
print(f"{len(urls)} pages for search engines, {len(set(pages)) - len(urls)} kept out; sitemap.xml written")
