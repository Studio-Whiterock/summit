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
- Ridge: tailored-resume's profile scaled 1.75x: up 84, drop 56 to the saddle, rise 28, all at 45 degrees.
- Flag: a 10-unit pole grown 46 units out of the main peak, with a 45-degree Peach pennant 20 units deep.
- Small cut (16-32 px): the same mark with every horizontal and vertical edge on the 16-unit pixel grid.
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
BOARD = os.path.join(OUT, "board")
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
PEACH, PEACH_D = "#fe640b", "#fab387"   # Latte / Mocha Peach (--wr-accent-spark): the flag only
BASE = "#eff1f5"                        # Latte Base: the mountain on a Mauve tile
TAGLINE = "Truthful resumes, tailored to each job"
REPO_URL = "github.com/Studio-Whiterock/summit"


def f(v): return f"{v:.2f}".rstrip("0").rstrip(".")
def poly(pts): return "M" + "L".join(f"{f(x)} {f(y)}" for x, y in pts) + "Z"


def ridge(x0, base, H, k=1.5):
    """Left foot, main peak, saddle, second peak, right foot."""
    p1 = (x0 + H, base - H); s = (p1[0] + 32*k, p1[1] + 32*k); p2 = (s[0] + 16*k, s[1] - 16*k)
    return [(x0, base), p1, s, p2, (p2[0] + base - p2[1], base)]


def symbol(pw=10, x0=16, base=192, H=84, k=1.75, pole=46, fw=20):
    """D: the ridge with a flag grown out of the main peak. Returns (body, flag, one):
    body and flag for the two-colour mark, one for the single outline used in one colour."""
    L, P1, S, P2, R = ridge(x0, base, H, k)
    ax, ay = P1; h = pw/2; top = ay - pole
    # The pole meets the slopes where they are exactly pw apart (h below the apex), so there is no notch.
    pole_pts = [(ax - h, ay + h), (ax - h, top), (ax + h, top)]
    pennant = [(ax + h + fw, top + fw), (ax + h, top + 2*fw)]
    body = poly([L, *pole_pts, (ax + h, ay + h), S, P2, R])
    # The flag tucks 2 units under the pole and is drawn first, so no seam shows between the colours.
    flag = poly([(ax + h - 2, top), (ax + h, top), *pennant, (ax + h - 2, top + 2*fw)])
    one = poly([L, *pole_pts, *pennant, (ax + h, ay + h), S, P2, R])
    return body, flag, one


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
def mark(s, mc, fc=None):
    """Two-colour mark, or the single outline in mc when there's no separate flag colour."""
    body, flag, one = s
    if fc in (None, mc): return f'<path fill="{mc}" d="{one}"/>'
    return f'<path fill="{fc}" d="{flag}"/><path fill="{mc}" d="{body}"/>'
def save(name, s, folder=OUT):
    os.makedirs(folder, exist_ok=True); open(os.path.join(folder, name), "w").write(s)


SYM = symbol()                    # light grounds
SYM_REV = symbol(pw=9)            # dark grounds: light-on-dark looks heavier, so thin the pole
# 16-32 px: rise 80 instead of 72 so the apex, pole and flag land on the 16-unit grid (1 px at 16 px).
SMALL = symbol(pw=16, x0=24, H=80, k=1.5, pole=48, fw=16)
SYM_BOX = (16, 62, 240, 192)      # symbol's left, top, right and bottom edges
_xy = [float(v) for v in re.findall(r"[\d.]+", SYM[2])]
assert SYM_BOX == (min(_xy[::2]), min(_xy[1::2]), max(_xy[::2]), max(_xy[1::2])), "symbol() changed: update SYM_BOX"
LOCK_DY = 164 - SYM_BOX[3]        # lockups stand the ridge on the wordmark's baseline (164)


def lockup_body(sym, mc, fc, tc):
    """Symbol and wordmark on the lockup grid. Returns (body, right edge of the wordmark)."""
    # Same type size, baseline and spacing as tailored-resume's lockup, so the two line up.
    t, end = text("summit", 100, SYM_BOX[2] + 40, 164)
    return f'<g transform="translate(0 {LOCK_DY})">{mark(sym, mc, fc)}</g><path fill="{tc}" d="{t}"/>', end


def horizontal(sym, mc, fc, tc):
    body, end = lockup_body(sym, mc, fc, tc)
    x, y = SYM_BOX[0] - 28, SYM_BOX[1] + LOCK_DY - 28
    return doc(body, f"{x} {y} {f(end + 28 - x)} {164 + 28 - y}")


def stacked(sym, mc, fc, tc, size=76):
    x0, y0, x1, y1 = SYM_BOX
    _, w = text("summit", size, 0, 0)
    sc = 1.25
    W = max((x1 - x0)*sc, w) + 56
    base = 28 + (y1 - y0)*sc + 40 + 0.73*size     # 40 under the symbol, then the ascender height
    t, _ = text("summit", size, W/2 - w/2, base)
    g = f'<g transform="translate({f(W/2 - (x0 + x1)/2*sc)} {f(28 - y0*sc)}) scale({sc})">{mark(sym, mc, fc)}</g>'
    return doc(g + f'<path fill="{tc}" d="{t}"/>', f"0 0 {f(W)} {f(base + 28)}")


def wordmark(tc):
    t, end = text("summit", 100, 0, 100)
    return doc(f'<path fill="{tc}" d="{t}"/>', f"-14 14 {f(end + 28)} 100")


def tile(s, scale, rx, canvas=256, pad=0):
    """Latte Base mountain and Latte Peach flag on a Mauve rounded tile; pad leaves transparent space around it."""
    t = canvas - 2*pad; o = pad + t*(1 - scale)/2
    return doc(f'<rect x="{pad}" y="{pad}" width="{t}" height="{t}" rx="{f(rx*t)}" fill="{MAUVE}"/>'
               f'<g transform="translate({f(o)} {f(o)}) scale({f(scale*t/256)})">{mark(s, BASE, PEACH)}</g>',
               f"0 0 {canvas} {canvas}")


def build():
    save("summit-symbol.svg", doc(mark(SYM, MAUVE, PEACH), "0 0 256 256"))
    save("summit-symbol-reversed.svg", doc(mark(SYM_REV, MAUVE_D, PEACH_D), "0 0 256 256"))
    save("summit-symbol-small.svg", doc(mark(SMALL, MAUVE, PEACH), "0 0 256 256"))
    save("summit-horizontal.svg", horizontal(SYM, MAUVE, PEACH, TEXT))
    save("summit-horizontal-dark.svg", horizontal(SYM_REV, MAUVE_D, PEACH_D, TEXT_D))
    save("summit-stacked.svg", stacked(SYM, MAUVE, PEACH, TEXT))
    save("summit-stacked-dark.svg", stacked(SYM_REV, MAUVE_D, PEACH_D, TEXT_D))
    save("summit-wordmark.svg", wordmark(TEXT))
    save("summit-wordmark-dark.svg", wordmark(TEXT_D))
    # App icon: the mark on a Mauve tile, same corner radius as tailored-resume's (30 %).
    save("summit-app-icon.svg", tile(SYM, 0.8, 0.3))
    # Tile art for the board mockups, and the master for the web-icon tiles.
    save("summit-symbol-on-mauve.svg", doc(mark(SYM, BASE, PEACH), "0 0 256 256"), BOARD)
    save("summit-stacked-on-mauve.svg", stacked(SYM, BASE, PEACH, BASE), BOARD)


def toolbar_tile():
    """Small cut on a full-bleed tile, drawn in place so its edges stay on the pixel grid at 16 and 32 px."""
    return doc(f'<rect width="256" height="256" rx="76.8" fill="{MAUVE}"/>' + mark(SMALL, BASE, PEACH), "0 0 256 256")


def icons():
    """Extension icons. 16/32 are the toolbar icon at 1x/2x, so both use the small cut.
    128 keeps 16 px of transparent padding around a 96 px tile, as the Chrome Web Store asks."""
    jobs = {16: toolbar_tile(), 32: toolbar_tile(), 48: tile(SYM, 0.9, 0.3), 128: tile(SYM, 0.8, 0.3, 128, 16)}
    with tempfile.TemporaryDirectory() as tmp:
        for px, s in jobs.items():
            src = os.path.join(tmp, f"{px}.svg"); open(src, "w").write(s)
            assert render_png.render(src, os.path.join(ICONS, f"{px}.png"), px, px), px
    save("summit-extension-icon-small.svg", toolbar_tile())
    save("summit-extension-icon-48.svg", jobs[48])
    save("summit-extension-icon-128.svg", jobs[128])


def png_w(src, dst, w):
    """Render an SVG at width w, keeping its aspect ratio."""
    vw, vh = (float(x) for x in re.search(r'viewBox="\S+ \S+ (\S+) (\S+)"', open(src).read()).groups())
    assert render_png.render(src, dst, w, round(w*vh/vw)), dst


def exports():
    ev = lambda *a: subprocess.run([sys.executable, os.path.join(SKILL, "export_variants.py"), *a, "--title", "summit"],
                                   check=True, stdout=subprocess.DEVNULL)
    sym, lock = os.path.join(OUT, "exports/symbol"), os.path.join(OUT, "exports/lockups")
    for d in (sym, lock): shutil.rmtree(d, ignore_errors=True)
    m = lambda n: os.path.join(OUT, f"summit-{n}.svg")
    # One-colour versions use the single outline, flag included. White uses the reversed (thinner) pole.
    one = {"black": "#000000", "mono-4c4f69": TEXT, "white": "#ffffff"}
    rev = lambda c: SYM_REV if c == "#ffffff" else SYM
    for n, c in {**one, "mono-cba6f7": MAUVE_D}.items():
        save(f"summit-symbol-{n}.svg", doc(mark(rev(c), c), "0 0 256 256"), sym)
    for n, c in one.items():
        save(f"summit-horizontal-{n}.svg", horizontal(rev(c), c, c, c), lock)
        save(f"summit-stacked-{n}.svg", stacked(rev(c), c, c, c), lock)
        save(f"summit-wordmark-{n}.svg", wordmark(c), lock)
    ev(m("symbol"), "--out-dir", sym, "--only", "square")
    # App icon and the 180-512 px web tiles keep the Peach flag (--icon-fg keep) on the Mauve tile.
    ev(os.path.join(BOARD, "summit-symbol-on-mauve.svg"), "--out-dir", sym, "--name", "summit-symbol",
       "--only", "app-icon", "--icon-bg", MAUVE, "--icon-fg", "keep", "--icon-scale", "0.7", "--web-icons")
    # Favicons (16-48 px) are the small cut rendered as drawn: rewrapping it would move its edges off
    # the pixel grid. favicon.svg switches to the Mocha pair in dark browser chrome.
    pngs = [os.path.join(sym, f"favicon-{px}.png") for px in (16, 32, 48)]
    for p, px in zip(pngs, (16, 32, 48)): assert render_png.render(m("symbol-small"), p, px, px)
    render_png.write_ico(pngs, os.path.join(sym, "favicon.ico"))
    dark = f'path[fill="{MAUVE}"]{{fill:{MAUVE_D}}}path[fill="{PEACH}"]{{fill:{PEACH_D}}}'
    fav = open(m("symbol-small")).read().replace("</title>", f"</title><style>@media (prefers-color-scheme:dark){{{dark}}}</style>", 1)
    open(os.path.join(sym, "favicon.svg"), "w").write(fav)
    for n in ("horizontal", "stacked", "wordmark"):
        for v in (n, f"{n}-dark"): png_w(m(v), os.path.join(lock, f"summit-{v}-1200.png"), 1200)
    for p in glob.glob(os.path.join(lock, "*.svg")): png_w(p, p[:-4] + "-1200.png", 1200)


def board():
    """Presentation board from board/spec.json, rendered one slide per PNG like the skill's --png-dir.
    The board script puts https://summit.com in its browser-tab mockup. That domain isn't ours,
    so the tab shows the GitHub repo instead."""
    b = BOARD; out = os.path.join(b, "presentation.html")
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
    """Chrome Web Store promo tile: the lockup and tagline, centred on a full-bleed Mauve ground.
    lw is the lockup's width from the symbol's left edge to the wordmark's end; ts and gap size the tagline."""
    body, end = lockup_body(SYM, BASE, PEACH, BASE)
    x0, y0 = SYM_BOX[0], SYM_BOX[1] + LOCK_DY      # lockup's top left; it ends on the baseline (164)
    s = lw / (end - x0); lh = (164 - y0)*s
    _, tw = text(TAGLINE, ts, 0, 0, track=0, weight=500)
    top = (H - (lh + gap + 0.73*ts)) / 2
    tag, _ = text(TAGLINE, ts, (W - tw)/2, top + lh + gap + 0.73*ts, track=0, weight=500)
    g = f'<g transform="translate({f((W - lw)/2 - x0*s)} {f(top - y0*s)}) scale({f(s)})">{body}</g>'
    return doc(f'<rect width="{W}" height="{H}" fill="{MAUVE}"/>{g}<path fill="{BASE}" d="{tag}"/>', f"0 0 {W} {H}", (W, H))


def store():
    """Promo tiles, flattened to 24-bit PNG (the store rejects alpha)."""
    for name, (W, H), args in (("summit-promo-small", (440, 280), (330, 20, 24)),
                               ("summit-promo-marquee", (1400, 560), (860, 36, 48))):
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
    build(); icons(); exports(); board(); store(); guide.build(); check()
    print("kit written to assets/logo, assets/store and public/icon")
