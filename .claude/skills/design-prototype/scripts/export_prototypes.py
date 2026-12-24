#!/usr/bin/env python3
"""Export screens of a design canvas (.dc.html boards) to standalone prototypes.

For each component in the config it writes, under --out/<component>/:
  - artifact.html : every screen of the component stacked, CSS inlined, no runtime.
  - <png>         : one full-page screenshot per screen (headless Chrome).

Usage:
  python3 export_prototypes.py --canvas <dir with *.dc.html> --out <prototypes dir> \
      --config components.json [--tokens ds/<system>/tokens.json] [--theme light|dark] \
      [--width 1280] [--scale 1] [--work <scratch dir>] [--no-shots]
  python3 export_prototypes.py --canvas <dir> --config components.json \
      --tokens <tokens.json> --check-theme dark      # audit only, writes nothing

--theme dark: dark token values, <html data-theme="dark">, files suffixed -dark
(<png stem>-dark.png, artifact-dark.html). Run --check-theme dark first.
--scale 2: high-resolution screenshots (device scale factor), same file names.

components.json:
  {"components": [
    {"name": "flows-list", "title": "Flows list — prototype",
     "screens": [{"file": "Main.dc.html", "label": "/flows — list", "png": "list.png"}]}
  ]}

Standard library only. Chrome: $CHROME, else the usual macOS/Linux paths.
"""
import argparse, json, os, pathlib, re, shutil, subprocess, sys, tempfile

CHROME_CANDIDATES = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "google-chrome", "google-chrome-stable", "chromium", "chromium-browser",
]

def find_chrome():
    for c in ([os.environ["CHROME"]] if os.environ.get("CHROME") else []) + CHROME_CANDIDATES:
        p = c if os.path.isabs(c) else shutil.which(c)
        if p and os.path.exists(p):
            return p
    sys.exit("Chrome not found: set $CHROME or use --no-shots")

def tokens_css(path, theme):
    """:root custom properties from a design-system tokens.json ({name, value} lists, value may be per theme)."""
    data = json.loads(pathlib.Path(path).read_text())
    lines = []
    for group in data.values():
        if not isinstance(group, dict):
            continue
        for tok in group.get("tokens", []) or []:
            if not isinstance(tok, dict) or "name" not in tok:
                continue
            v = tok.get("value")
            if isinstance(v, dict):
                v = v.get(theme) or next(iter(v.values()), None)
            if isinstance(v, (str, int, float)):
                lines.append(f"  --{tok['name']}: {v};")
    fams = (data.get("type") or {}).get("families") or {}
    for k, v in fams.items():
        if isinstance(v, str):
            lines.append(f"  --font-{k}: {v};")
    return ":root {\n" + "\n".join(lines) + "\n}\n" if lines else ""

def check_theme(canvas, boards, tokens_path, theme):
    """Report whether the design system and the boards' CSS really support `theme`. Exit 1 if not."""
    problems, notes, varies = [], [], {}
    if tokens_path:
        data = json.loads(pathlib.Path(tokens_path).read_text())
        themes = [x.get("id") for x in ((data.get("color") or {}).get("themes") or []) if isinstance(x, dict)]
        if theme not in themes:
            problems.append(f"tokens.json declares themes {themes}, not '{theme}'")
        missing = [tk["name"] for g in data.values() if isinstance(g, dict)
                   for tk in (g.get("tokens") or []) if isinstance(tk, dict)
                   and isinstance(tk.get("value"), dict) and theme not in tk["value"]]
        if missing:
            problems.append(f"{len(missing)} tokens without a '{theme}' value: {', '.join(missing[:12])}")
        for g in data.values():
            for tk in ((g.get("tokens") or []) if isinstance(g, dict) else []):
                if isinstance(tk, dict) and "name" in tk:
                    v = tk.get("value")
                    varies["--" + tk["name"]] = isinstance(v, dict) and len(set(map(str, v.values()))) > 1
    else:
        problems.append("no tokens.json given: theme support cannot be verified from the design system")
    sel = re.compile(r'\[data-theme=["\']?%s|prefers-color-scheme:\s*%s' % (theme, theme))
    files = sorted({f for b in boards.values() for f in b["css"]})
    for f in files:
        css = f.read_text()
        root_vars = set(re.findall(r"(--[\w-]+)\s*:", "".join(re.findall(r":root\s*\{([^}]*)\}", css))))
        themed = "".join(m.group(0) for m in re.finditer(r"[^{}]*(?:%s)[^{]*\{[^}]*\}" % sel.pattern, css))
        redefined = set(re.findall(r"(--[\w-]+)\s*:", themed))
        fixed = root_vars - redefined
        masking = sorted(v for v in fixed if varies.get(v))      # theme-dependent tokens frozen to one value
        own = sorted(v for v in fixed if v not in varies)          # project variables with a single value
        if masking:
            problems.append(f"{f.name}: {len(masking)} theme-dependent tokens fixed in :root with no "
                            f"'{theme}' override: {', '.join(masking[:10])}")
        if own:
            notes.append(f"{f.name}: {len(own)} project variables without '{theme}' value, check them: {', '.join(own[:8])}")
        notes.append(f"{f.name}: {'has' if sel.search(css) else 'no'} '{theme}' rules")
    for name, b in boards.items():
        hard = len(re.findall(r"#[0-9a-fA-F]{3,8}\b", b["styles"] + b["body"]))
        if hard:
            notes.append(f"{name}: {hard} hard-coded colours in markup/inline styles (stay light in '{theme}')")
    print(("THEME '%s' NOT SUPPORTED" % theme) if problems else ("THEME '%s' SUPPORTED" % theme))
    for x in problems: print("  ✗", x)
    for x in notes: print("  ·", x)
    sys.exit(1 if problems else 0)

def parse_board(canvas, name):
    src = (canvas / name).read_text()
    title = (re.search(r"<title>(.*?)</title>", src, re.S) or [None, name])[1]
    head = src.split("<x-dc>")[0]
    css_files, missing = [], []
    for href in re.findall(r'<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"', head):
        if re.match(r"^(https?:)?//", href):
            continue
        f = (canvas / href).resolve()
        (css_files if f.exists() else missing).append(f)
    m = re.search(r"<x-dc>(.*)</x-dc>", src, re.S)
    if not m:
        sys.exit(f"{name}: no <x-dc> block")
    xdc = m.group(1)
    helm = (re.search(r"<helmet>(.*?)</helmet>", xdc, re.S) or [None, ""])[1]
    ext_links = re.findall(r"<link[^>]+href=\"https?://[^\"]+\"[^>]*>", helm)
    styles = "\n".join(re.findall(r"<style[^>]*>(.*?)</style>", helm, re.S))
    body = re.sub(r"<helmet>.*?</helmet>", "", xdc, flags=re.S).strip()
    return dict(title=title, css=css_files, missing=missing, links=ext_links, styles=styles, body=body)

def read_css(f):
    # @import of remote fonts is replaced by <link> tags from the helmet
    return re.sub(r"@import\s+url\([^)]*\)\s*;?", "", f.read_text())

def page(title, css_files, links, styles, body, tokens, extra="", theme="light"):
    blocks = []
    if tokens:
        blocks.append(f"<style>\n/* design-system tokens */\n{tokens}</style>")
    for f in css_files:
        blocks.append(f"<style>\n/* {f.name} */\n{read_css(f)}\n</style>")
    blocks.append(f"<style>\n{styles}\n{extra}\n</style>")
    return ("<!doctype html>\n<html lang=\"es\"" + (f' data-theme="{theme}"' if theme != "light" else "") + ">\n<head>\n<meta charset=\"utf-8\">\n"
            "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n"
            f"<title>{title}</title>\n" + "\n".join(dict.fromkeys(links)) + "\n" + "\n".join(blocks) +
            f"\n</head>\n<body>\n{body}\n</body>\n</html>\n")

SCALE = 1

def chrome(bin_, *args):
    return subprocess.run([bin_, "--headless=new", "--disable-gpu", "--hide-scrollbars",
                           f"--force-device-scale-factor={SCALE}", "--virtual-time-budget=6000", *args],
                          capture_output=True, text=True, timeout=120)

def shoot(bin_, html, png, width):
    probe = html.with_name("_measure_" + html.name)
    probe.write_text(html.read_text().replace(
        "</body>", '<script>addEventListener("load",()=>document.body.setAttribute("data-h",'
        'document.documentElement.scrollHeight))</script></body>'))
    out = chrome(bin_, f"--window-size={width},600", "--dump-dom", probe.as_uri()).stdout
    probe.unlink()
    m = re.search(r'data-h="(\d+)"', out)
    height = int(m.group(1)) if m else 1000
    chrome(bin_, f"--window-size={width},{height}", f"--screenshot={png}", html.as_uri())
    if not png.exists():
        sys.exit(f"screenshot failed: {png}")
    return height

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--canvas", required=True); ap.add_argument("--out")
    ap.add_argument("--config", required=True); ap.add_argument("--tokens")
    ap.add_argument("--theme", default="light"); ap.add_argument("--width", type=int, default=1280)
    ap.add_argument("--scale", type=float, default=1); ap.add_argument("--check-theme")
    ap.add_argument("--work"); ap.add_argument("--no-shots", action="store_true")
    a = ap.parse_args()
    global SCALE; SCALE = a.scale
    if not a.check_theme and not a.out:
        ap.error("--out is required unless --check-theme is used")
    canvas = pathlib.Path(a.canvas).resolve()
    out = pathlib.Path(a.out).resolve() if a.out else None
    sfx = "" if a.theme == "light" else f"-{a.theme}"
    work = pathlib.Path(a.work or tempfile.mkdtemp(prefix="proto-export-")); work.mkdir(parents=True, exist_ok=True)
    cfg = json.loads(pathlib.Path(a.config).read_text())
    tokens = tokens_css(a.tokens, a.theme) if a.tokens else ""
    boards = {s["file"]: parse_board(canvas, s["file"]) for c in cfg["components"] for s in c["screens"]}
    missing = sorted({str(f) for b in boards.values() for f in b["missing"]})
    if missing:
        sys.exit("Missing local stylesheets (fetch them from the canvas first):\n  " + "\n  ".join(missing))
    if a.check_theme:
        check_theme(canvas, boards, a.tokens, a.check_theme)
    bin_ = None if a.no_shots else find_chrome()
    frame = (".proto-label{font:600 12px/1 system-ui,sans-serif;letter-spacing:.04em;text-transform:uppercase;"
             "color:#5E6F85;background:#E3EAF5;padding:12px 24px;margin:0}"
             f".proto-screen{{width:{a.width}px;max-width:100%;margin:0 auto 48px;box-shadow:0 2px 12px rgba(18,50,76,.12)}}"
             "body{background:#E3EAF5;margin:0}")
    report = []
    for comp in cfg["components"]:
        cdir = out / comp["name"]; cdir.mkdir(parents=True, exist_ok=True)
        css, links, styles, sections = [], [], [], []
        for s in comp["screens"]:
            b = boards[s["file"]]
            css += [f for f in b["css"] if f not in css]; links += b["links"]
            if b["styles"] not in styles: styles.append(b["styles"])
            sections.append(f'<h2 class="proto-label">{s["label"]}</h2>\n'
                            f'<section class="proto-screen" aria-label="{s["label"]}">\n{b["body"]}\n</section>')
            if bin_:
                single = work / (pathlib.Path(s["file"]).stem + sfx + ".html")
                single.write_text(page(b["title"], b["css"], b["links"], b["styles"], b["body"], tokens, theme=a.theme))
                png = pathlib.Path(s["png"]); png = png.with_name(png.stem + sfx + png.suffix)
                h = shoot(bin_, single, cdir / png, a.width)
                report.append(f"{comp['name']}/{png}  {a.width}x{h} @{a.scale:g}x")
        name = f"artifact{sfx}.html"
        (cdir / name).write_text(page(comp.get("title", comp["name"]), css, links,
                                      "\n".join(styles), "\n".join(sections), tokens, frame, theme=a.theme))
        report.append(f"{comp['name']}/{name}")
    print("\n".join(report))

if __name__ == "__main__":
    main()
