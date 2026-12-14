# /// script
# requires-python = ">=3.10"
# dependencies = ["fonttools[woff]", "pillow"]
# ///
"""summit logo kit (direction D, "Summit flag"). Rebuilds every logo file from code.

    pnpm install                    # the wordmark is outlined from node_modules/@fontsource/geist
    uv run scripts/logo/kit.py      # writes assets/logo, assets/store, public/icon and assets/logo/guide.html

Rendering and the web-icon set come from the MIT-licensed logo-design skill
(https://github.com/kaankiziltug/logo-design-skill), which renders with headless Chrome or Chromium.
Set LOGO_SKILL to its skills/logo-design/scripts folder if it isn't installed as a Claude Code plugin.

Geometry, on a 256-unit square:
- Ridge: tailored-resume's profile scaled 1.5x: up 72, drop 48 to the saddle, rise 24, all at 45 degrees.
- Reflection: the ridge mirrored under a 16-unit waterline gap.
- Flag: a 12-unit pole grown out of the main peak, with a 45-degree pennant 24 units deep.
- Small cut (16-32 px): the Crystal (no flag), every horizontal edge on the 16-unit pixel grid.
"""
import glob, os, re, shutil, subprocess, sys, tempfile
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from PIL import Image

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(REPO, "assets/logo")
STORE = os.path.join(REPO, "assets/store")
ICONS = os.path.join(REPO, "public/icon")
FONTS = os.path.join(REPO, "node_modules/@fontsource/geist/files")
if not os.path.isdir(FONTS):
    sys.exit("Geist not found: run pnpm install first.")

SKILL = os.environ.get("LOGO_SKILL") or next(iter(sorted(glob.glob(os.path.expanduser(
    "~/.claude*/plugins/cache/logo-design-skill/logo-design/*/skills/logo-design/scripts")))[-1:]), "")
if not os.path.isfile(os.path.join(SKILL, "render_png.py")):
    sys.exit("Set LOGO_SKILL to the skills/logo-design/scripts folder of https://github.com/kaankiziltug/logo-design-skill")
sys.path.insert(0, SKILL)
import render_png  # noqa: E402

MAUVE, MAUVE_D = "#8839ef", "#cba6f7"   # Latte / Mocha Mauve
TEXT, TEXT_D = "#4c4f69", "#cdd6f4"     # Latte / Mocha Text
BASE = "#eff1f5"                        # Latte Base: the mark on a Mauve tile
TAGLINE = "Truthful resumes, tailored to each job"
REPO_URL = "github.com/Studio-Whiterock/summit"


def f(v): return f"{v:.2f}".rstrip("0").rstrip(".")
def poly(pts): return "M" + "L".join(f"{f(x)} {f(y)}" for x, y in pts) + "Z"


def ridge(x0, base, H, k=1.5):
    """Left foot, main peak, saddle, second peak, right foot."""
    p1 = (x0 + H, base - H); s = (p1[0] + 32*k, p1[1] + 32*k); p2 = (s[0] + 16*k, s[1] - 16*k)
    return [(x0, base), p1, s, p2, (p2[0] + base - p2[1], base)]


def reflection(pts, base, gap):
    """Mirror the ridge under a gap, reversed so it stays clockwise."""
    m = 2*base + gap
    return [(x, m - y) for x, y in reversed(pts)]


def symbol(gap=16, pw=12, x0=32, H=72, apex=76, pole=60, fw=24):
    """D: ridge with a flag grown out of the main peak, over its reflection."""
    base = apex + H
    L, P1, S, P2, R = ridge(x0, base, H)
    ax, ay = P1; h = pw/2; top = ay - pole
    # One outline: left slope, pole, pennant, then the rest of the ridge. The pole meets the
    # slopes where they are exactly pw apart (h below the apex), so there is no notch.
    peak = [L, (ax - h, ay + h), (ax - h, top), (ax + h, top), (ax + h + fw, top + fw),
            (ax + h, top + 2*fw), (ax + h, ay + h), S, P2, R]
    return poly(peak) + poly(reflection([L, P1, S, P2, R], base, gap))


def small():
    """Crystal for 16-32 px: the ridge and reflection only; at 16 px each 16 units is one pixel."""
    pts = ridge(24, 112, 80)
    return poly(pts) + poly(reflection(pts, 112, 16))


_fonts = {}
def text(s, size, x, y, track=-0.02, weight=600):
    """Geist, outlined; the wordmark is Semibold at -0.02em. Returns (path, right edge)."""
    if weight not in _fonts: _fonts[weight] = TTFont(os.path.join(FONTS, f"geist-latin-{weight}-normal.woff2"))
    font = _fonts[weight]
    gs = font.getGlyphSet(); cm = font.getBestCmap(); k = size / font["head"].unitsPerEm; d = ""
    for c in s:
        g = cm[ord(c)]; pen = SVGPathPen(gs, ntos=f)
        gs[g].draw(TransformPen(pen, (k, 0, 0, -k, x, y))); d += pen.getCommands()
        x += gs[g].width * k + track * size
    return d, x - track * size


def doc(body, vb, size=None):
    wh = f' width="{size[0]}" height="{size[1]}"' if size else ""
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}"{wh}><title>summit</title>{body}</svg>\n'
def mark(d, c): return f'<path fill="{c}" fill-rule="evenodd" d="{d}"/>'
def save(name, s, folder=OUT):
    os.makedirs(folder, exist_ok=True); open(os.path.join(folder, name), "w").write(s)


SYM = symbol()                    # light grounds
SYM_REV = symbol(gap=18, pw=11)   # dark grounds: light-on-dark looks heavier, so open the gap and thin the pole
SMALL = small()
SYM_X = (32, 224)                 # symbol's left and right edges


def lockup_body(sym, mc, tc):
    """Symbol and wordmark on the 256-unit lockup grid. Returns (body, right edge of the wordmark)."""
    # Same type size, baseline and spacing as tailored-resume's lockup, so the two line up.
    t, end = text("summit", 100, SYM_X[1] + 40, 164)
    return mark(sym, mc) + f'<path fill="{tc}" d="{t}"/>', end


def horizontal(sym, mc, tc):
    body, end = lockup_body(sym, mc, tc)
    return doc(body, f"{SYM_X[0] - 28} 0 {f(end + 28 - (SYM_X[0] - 28))} 256")


def stacked(sym, mc, tc, size=76):
    t0, w = text("summit", size, 0, 0)
    sc = 1.25; sw = (SYM_X[1] - SYM_X[0]) * sc
    W = max(sw, w) + 56
    sx = W/2 - (SYM_X[0] + (SYM_X[1] - SYM_X[0])/2) * sc
    sy = 28 - 16*sc                                # symbol top (y=16) sits 28 from the edge
    base = 28 + 220*sc + 40 + 0.73*size            # 40 under the symbol, then the ascender height
    t, _ = text("summit", size, W/2 - w/2, base)
    H = base + 28
    g = f'<g transform="translate({f(sx)} {f(sy)}) scale({sc})">{mark(sym, mc)}</g>'
    return doc(g + f'<path fill="{tc}" d="{t}"/>', f"0 0 {f(W)} {f(H)}")


def wordmark(tc):
    t, end = text("summit", 100, 0, 100)
    return doc(f'<path fill="{tc}" d="{t}"/>', f"-14 14 {f(end + 28)} 100")


def tile(d, scale, rx, canvas=256, pad=0, dy=0):
    """Latte Base mark on a Mauve rounded tile; pad leaves transparent space around the tile."""
    t = canvas - 2*pad; o = pad + t*(1 - scale)/2
    return doc(f'<rect x="{pad}" y="{pad}" width="{t}" height="{t}" rx="{f(rx*t)}" fill="{MAUVE}"/>'
               f'<g transform="translate({f(o)} {f(o + dy*t)}) scale({f(scale*t/256)})">{mark(d, BASE)}</g>',
               f"0 0 {canvas} {canvas}")


def build():
    save("summit-symbol.svg", doc(mark(SYM, MAUVE), "0 0 256 256"))
    save("summit-symbol-reversed.svg", doc(mark(SYM_REV, MAUVE_D), "0 0 256 256"))
    save("summit-symbol-small.svg", doc(mark(SMALL, MAUVE), "0 0 256 256"))
    save("summit-horizontal.svg", horizontal(SYM, MAUVE, TEXT))
    save("summit-horizontal-dark.svg", horizontal(SYM_REV, MAUVE_D, TEXT_D))
    save("summit-stacked.svg", stacked(SYM, MAUVE, TEXT))
    save("summit-stacked-dark.svg", stacked(SYM_REV, MAUVE_D, TEXT_D))
    save("summit-wordmark.svg", wordmark(TEXT))
    save("summit-wordmark-dark.svg", wordmark(TEXT_D))
    # App icon: the full mark on a Mauve tile, same proportions as tailored-resume's (rx 30 %).
    save("summit-app-icon.svg", tile(SYM, 0.7, 0.3))


def toolbar_tile():
    """Small cut on a full-bleed tile, drawn in place so its edges stay on the pixel grid at 16 and 32 px."""
    return doc(f'<rect width="256" height="256" rx="76.8" fill="{MAUVE}"/>' + mark(SMALL, BASE), "0 0 256 256")


def icons():
    """Extension icons. 16/32 are the toolbar icon at 1x/2x, so both use the small cut.
    128 keeps 16 px of transparent padding around a 96 px tile, as the Chrome Web Store asks."""
    jobs = {16: toolbar_tile(), 32: toolbar_tile(), 48: tile(SYM, 0.84, 0.3), 128: tile(SYM, 0.74, 0.3, 128, 16)}
    with tempfile.TemporaryDirectory() as tmp:
        for px, s in jobs.items():
            src = os.path.join(tmp, f"{px}.svg"); open(src, "w").write(s)
            assert render_png.render(src, os.path.join(ICONS, f"{px}.png"), px, px), px
    save("summit-extension-icon-small.svg", toolbar_tile())
    save("summit-extension-icon-48.svg", jobs[48])
    save("summit-extension-icon-128.svg", jobs[128])


def exports():
    ev = lambda *a: subprocess.run([sys.executable, os.path.join(SKILL, "export_variants.py"), *a, "--title", "summit"],
                                   check=True, stdout=subprocess.DEVNULL)
    sym, lock = os.path.join(OUT, "exports/symbol"), os.path.join(OUT, "exports/lockups")
    for d in (sym, lock): shutil.rmtree(d, ignore_errors=True)
    m = lambda n: os.path.join(OUT, f"summit-{n}.svg")
    # Symbol: one-colour versions, square, app icon and the 180-512 px tiles use the full mark.
    ev(m("symbol"), "--out-dir", sym, "--mono", TEXT, "--mono", MAUVE_D, "--icon-bg", MAUVE, "--icon-fg", BASE,
       "--icon-scale", "0.7", "--web-icons")
    # White uses the reversed geometry (opened gap, thinner pole).
    ev(m("symbol-reversed"), "--out-dir", sym, "--name", "summit-symbol", "--only", "white")
    # Favicons (16-48 px) are the small cut rendered as drawn: rewrapping it would move its edges off
    # the pixel grid and blur the waterline. favicon.svg switches to Mocha Mauve in dark browser chrome.
    os.remove(os.path.join(sym, "summit-symbol-favicon.svg"))
    pngs = [os.path.join(sym, f"favicon-{px}.png") for px in (16, 32, 48)]
    for p, px in zip(pngs, (16, 32, 48)): assert render_png.render(m("symbol-small"), p, px, px)
    render_png.write_ico(pngs, os.path.join(sym, "favicon.ico"))
    fav = open(m("symbol-small")).read().replace(
        "</title>", f"</title><style>@media (prefers-color-scheme:dark){{path{{fill:{MAUVE_D}}}}}</style>", 1)
    open(os.path.join(sym, "favicon.svg"), "w").write(fav)
    for n in ("horizontal", "stacked", "wordmark"):
        ev(m(n), "--out-dir", lock, "--only", "black", "white", "mono", "--mono", TEXT, "--png", "1200")
        ev(m(f"{n}-dark"), "--out-dir", lock, "--name", f"summit-{n}", "--only", "white", "--png", "1200")
        for v in (n, f"{n}-dark"):
            s = open(m(v)).read(); w, h = (float(x) for x in re.search(r'viewBox="\S+ \S+ (\S+) (\S+)"', s).groups())
            assert render_png.render(m(v), os.path.join(lock, f"summit-{v}-1200.png"), 1200, round(1200*h/w))


def board_art():
    """Mono Latte Base versions for the board's Mauve tiles."""
    b = os.path.join(OUT, "board")
    save("summit-symbol-mono-eff1f5.svg", doc(mark(SYM, BASE), "0 0 256 256"), b)
    save("summit-stacked-mono-eff1f5.svg", stacked(SYM, BASE, BASE), b)


def board():
    """Presentation board from board/spec.json, rendered one slide per PNG like the skill's --png-dir.
    The board script puts https://summit.com in its browser-tab mockup. That domain isn't ours,
    so the tab shows the GitHub repo instead."""
    b = os.path.join(OUT, "board"); out = os.path.join(b, "presentation.html")
    subprocess.run([sys.executable, os.path.join(SKILL, "presentation_board.py"), os.path.join(b, "spec.json"), "-o", out],
                   check=True, stdout=subprocess.DEVNULL)
    page = open(out).read()
    assert page.count("https://summit.com") == 1, "the board's tab mockup changed; check the URL patch"
    page = page.replace("https://summit.com", REPO_URL)
    open(out, "w").write(page)
    css = re.search(r"<style>(.*?)</style>", page, re.S).group(1) + "body{background:#fff}.slide{margin:0;box-shadow:none;min-height:800px}"
    slides = re.findall(r'<section class="slide">.*?</section>', page, re.S)
    shutil.rmtree(os.path.join(b, "slides"), ignore_errors=True); os.makedirs(os.path.join(b, "slides"))
    with tempfile.TemporaryDirectory() as tmp:
        for i, sl in enumerate(slides, 1):
            src = os.path.join(tmp, f"{i}.html")
            open(src, "w").write(f"<!doctype html><html><head><meta charset='utf-8'><style>{css}</style></head><body>{sl}</body></html>")
            render_png.screenshot_html(src, os.path.join(b, f"slides/slide-{i:02d}.png"), 1280, 800)


def promo(W, H, lw, ts, gap):
    """Chrome Web Store promo tile: the Latte Base lockup and tagline, centred on a full-bleed Mauve ground.
    lw is the lockup's width from the symbol's left edge to the wordmark's end; ts and gap size the tagline."""
    body, end = lockup_body(SYM, BASE, BASE)
    s = lw / (end - SYM_X[0])
    _, tw = text(TAGLINE, ts, 0, 0, track=0, weight=500)
    top = (H - (220*s + gap + 0.73*ts)) / 2      # 220: the symbol's height (y 16 to 236)
    tag, _ = text(TAGLINE, ts, (W - tw)/2, top + 220*s + gap + 0.73*ts, track=0, weight=500)
    g = f'<g transform="translate({f((W - lw)/2 - SYM_X[0]*s)} {f(top - 16*s)}) scale({f(s)})">{body}</g>'
    return doc(f'<rect width="{W}" height="{H}" fill="{MAUVE}"/>{g}<path fill="{BASE}" d="{tag}"/>', f"0 0 {W} {H}", (W, H))


def store():
    """Promo tiles, flattened to 24-bit PNG (the store rejects alpha)."""
    for name, (W, H), args in (("summit-promo-small", (440, 280), (300, 20, 24)),
                               ("summit-promo-marquee", (1400, 560), (760, 36, 44))):
        save(f"{name}.svg", promo(W, H, *args), STORE)
        png = os.path.join(STORE, f"{name}.png")
        assert render_png.render(os.path.join(STORE, f"{name}.svg"), png, W, H), name
        Image.open(png).convert("RGB").save(png, optimize=True)


def check():
    for root, _, files in [*os.walk(OUT), *os.walk(STORE)]:
        for n in files:
            if n.endswith(".svg"):
                t = open(os.path.join(root, n)).read()
                assert "<text" not in t and "<image" not in t and "nan" not in t, n
    for px in (16, 32, 48, 128):
        assert Image.open(os.path.join(ICONS, f"{px}.png")).size == (px, px), px
    for name, size in (("summit-promo-small", (440, 280)), ("summit-promo-marquee", (1400, 560))):
        im = Image.open(os.path.join(STORE, f"{name}.png"))
        assert (im.size, im.mode) == (size, "RGB"), (name, im.size, im.mode)


if __name__ == "__main__":
    sys.modules.setdefault("kit", sys.modules[__name__])  # guide.py imports this module as kit
    import guide
    build(); icons(); exports(); board_art(); board(); store(); guide.build(); check()
    print("kit written to assets/logo, assets/store and public/icon")
