# /// script
# requires-python = ">=3.10"
# dependencies = ["fonttools[woff]", "pillow"]
# ///
"""summit logo usage guide -> assets/logo/guide.html. kit.py runs this too; on its own: uv run scripts/logo/guide.py

Same layout as tailored-resume's guide: guide.css is a copy of that page's stylesheet. Fonts load from
node_modules/@fontsource instead of Google Fonts."""
import os
import kit
from kit import SYM, SYM_REV, SMALL, MAUVE, MAUVE_D, TEXT, TEXT_D, BASE, doc, mark, text, f

L = "summit logo"


def inline(svg, style="", label=L):
    """Inline a kit SVG doc; MARK/WORD fills become theme classes."""
    s = svg.strip().replace("<svg xmlns", f'<svg role="img" aria-label="{label}" style="{style}" xmlns', 1)
    return s.replace('fill="MARK"', 'class="m"').replace('fill="WORD"', 'class="w"')


def sym(d=SYM, c="MARK", style=""): return inline(doc(mark(d, c), "0 0 256 256"), style)


def lum(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    c = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]


def cr(a, b):
    hi, lo = sorted((lum(a), lum(b)), reverse=True)
    return f"{(hi + 0.05) / (lo + 0.05):.2f}:1"


MOCHA = "#1e1e2e"
assert cr(MAUVE, BASE) == "4.79:1" and cr(MAUVE, MOCHA) == "3.03:1"  # the figures the family guide quotes

css = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "guide.css")).read()
fonts = "".join(
    f'@font-face{{font-family:"{fam}";font-weight:{w};font-display:swap;'
    f'src:url(../../node_modules/@fontsource/{pkg}/files/{pkg}-latin-{w}-normal.woff2) format("woff2")}}\n'
    for fam, pkg, ws in (("Geist", "geist", (400, 500, 600, 700)), ("Geist Mono", "geist-mono", (400, 500))) for w in ws)
css = fonts + css.replace("/* VOICE", "/* Fonts come from node_modules/@fontsource (run pnpm install); otherwise the system sans is used.\n   VOICE", 1)
css += ".ext{display:flex;align-items:flex-end;gap:14px}.ext figure{margin:0;display:flex;flex-direction:column;align-items:center;gap:6px;font-size:12px;color:var(--ink2)}\n"

# Geometry, from kit.symbol(): ridge foot (32,148), apex (104,76), saddle (152,124), second peak (176,100), foot (224,148);
# 12-unit pole to y 16, 24-deep pennant 16-64; reflection under a 16-unit gap (164-236).
_, word_end = text("summit", 100, 264, 164)
U = 48  # one flag: the pennant's height, a quarter of the symbol's width

grid = "".join(f'<path d="M{i} 0V256M0 {i}H256"/>' for i in range(0, 257, 16))
construction = f'''<svg viewBox="-4 -4 264 264" role="img" aria-label="Construction of the summit symbol on a 16-unit grid">
<g stroke="var(--line)" stroke-width="1" fill="none" vector-effect="non-scaling-stroke">{grid}</g>
<path fill="var(--brand-sub)" fill-rule="evenodd" d="{SYM}"/>
<path fill="none" stroke="var(--brand)" stroke-width="2" vector-effect="non-scaling-stroke" d="{SYM}"/>
<path fill="none" stroke="var(--brand)" stroke-width="1.5" stroke-dasharray="6 4" vector-effect="non-scaling-stroke" d="M8 156H248"/>
<g stroke="var(--data)" stroke-width="1.5" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"><line x1="16" y1="164" x2="116" y2="64"/><line x1="92" y1="64" x2="164" y2="136"/><line x1="140" y1="136" x2="188" y2="88"/><line x1="164" y1="88" x2="236" y2="160"/></g>
<path fill="none" stroke="var(--data)" stroke-width="3" stroke-linejoin="round" vector-effect="non-scaling-stroke" d="M32 148L104 76L152 124L176 100L224 148"/>
<g fill="var(--data)"><circle cx="32" cy="148" r="3.5"/><circle cx="104" cy="76" r="3.5"/><circle cx="152" cy="124" r="3.5"/><circle cx="176" cy="100" r="3.5"/><circle cx="224" cy="148" r="3.5"/></g>
<path fill="none" stroke="var(--line2)" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke" d="M98 82V16H110L134 40L110 64V82"/>
<g stroke="var(--spark)" stroke-width="2" fill="none" vector-effect="non-scaling-stroke"><path d="M152 16V64M146 16H158M146 64H158"/><path stroke-dasharray="3 4" d="M110 16H146M110 64H146"/></g>
</svg>'''

x0, y0, x1, y1 = 32 - U, 16 - U, word_end + U, 236 + U
clear = f'''<svg viewBox="{x0 - 24} {y0 - 24} {f(x1 - x0 + 48)} {y1 - y0 + 48}" role="img" aria-label="Clear space of one flag around the horizontal logo">
<rect x="{x0}" y="{y0}" width="{f(x1 - x0)}" height="{y1 - y0}" rx="6" fill="none" stroke="var(--spark)" stroke-width="2" stroke-dasharray="8 6" vector-effect="non-scaling-stroke"/>
<rect x="32" y="16" width="{f(word_end - 32)}" height="220" fill="none" stroke="var(--line2)" stroke-width="1" vector-effect="non-scaling-stroke"/>
<g stroke="var(--spark)" stroke-width="2" fill="none" vector-effect="non-scaling-stroke"><path d="M{x0} 126H32M{x0} 116V136M32 116V136"/><path d="M160 {y0}V16M150 {y0}H170M150 16H170"/></g>
{kit.horizontal(SYM, "MARK", "WORD").split("</title>")[1].split("</svg>")[0].replace('fill="MARK"', 'class="m"').replace('fill="WORD"', 'class="w"')}
</svg>'''

# tailored-resume-symbol.svg, from github.com/emrekgn/tailored-resume-skill (assets/logo)
tr_sym = ("M56 76L104 28L136 60L152 44L200 92V214A14 14 0 0 1 186 228H70A14 14 0 0 1 56 214Z M80 124H176A8 8 0 0 1 176 140H80A8 8 0 0 1 80 124Z "
          "M80 156H176A8 8 0 0 1 176 172H80A8 8 0 0 1 80 156Z M80 188H136A8 8 0 0 1 136 204H80A8 8 0 0 1 80 188Z")
family = f'''<svg viewBox="0 0 512 256" role="img" aria-label="summit and tailored-resume symbols side by side, sharing the ridge">
<path class="m" fill-rule="evenodd" d="{SYM}"/><g transform="translate(256 0)"><path class="m" fill-rule="evenodd" d="{tr_sym}"/></g>
<path fill="none" stroke="var(--data)" stroke-width="2" stroke-dasharray="4 5" vector-effect="non-scaling-stroke" d="M104 76L152 124L176 100M360 28L392 60L408 44"/></svg>'''

px = lambda d, sizes: "".join(f'<figure>{sym(d, style=f"width:{s}px;height:{s}px")}{s} px</figure>' for s in sizes)
ext = "".join(f'<figure><img src="../../public/icon/{s}.png" width="{s}" height="{s}" alt="summit extension icon, {s} px">{s} px</figure>'
              for s in (16, 32, 48, 128))

dont_items = [
    ('<g transform="translate(128 128) scale(1.45 0.72) translate(-128 -128)">', "</g>", 'class="m"', "", "stretching or squashing"),
    ('<g transform="rotate(-16 128 128)">', "</g>", 'class="m"', "", "rotating; the ridge and the waterline read level"),
    ('<defs><linearGradient id="dg1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8839ef"/><stop offset="1" stop-color="#fe640b"/></linearGradient></defs><g>', "</g>",
     'fill="url(#dg1)"', "", "gradients; Whiterock is flat colour"),
    ("<g>", "</g>", 'fill="var(--spark)"', "", "accent colours, not even on the flag"),
    ("<g>", "</g>", f'fill="{MAUVE}"', ' style="background:#1e1e2e"', f"Latte Mauve on Mocha ({cr(MAUVE, MOCHA)})"),
    ("<g>", "</g>", 'fill="none" stroke="var(--brand)" stroke-width="10"', "", "outlines, shadows or effects"),
]
donts = "".join(
    f'<figure><div class="spec"{bg}><svg viewBox="0 0 256 256" aria-hidden="true">{a}<path {fill} fill-rule="evenodd" d="{SYM}"/>{b}</svg></div>'
    f'<span><span class="no">No</span> {txt}</span></figure>' for a, b, fill, bg, txt in dont_items)

grounds = "".join(
    f'<figure><div class="sw" style="background:{bg}">{sym(d, c, "width:52px;height:52px")}</div>{name}</figure>'
    for bg, d, c, name in ((BASE, SYM, MAUVE, "Latte Base"), ("#ffffff", SYM, MAUVE, "Raised white"),
                           (MOCHA, SYM_REV, MAUVE_D, "Mocha Base"), ("#11111b", SYM_REV, MAUVE_D, "Mocha Crust"),
                           (MAUVE, SYM, BASE, "Mauve tile, Latte Base mark")))

colours = [
    (MAUVE, "Latte Mauve", "--wr-brand", "Symbol on light; the icon tile", f"{cr(MAUVE, BASE)} on Latte Base"),
    (TEXT, "Latte Text", "--wr-text-primary", "Wordmark on light; one-colour dark", cr(TEXT, BASE)),
    (BASE, "Latte Base", "--wr-surface-canvas", "Light ground; mark on the Mauve tile", f"{cr(BASE, MAUVE)} on Mauve"),
    (MAUVE_D, "Mocha Mauve", "--wr-brand (dark)", "Symbol on dark", f"{cr(MAUVE_D, MOCHA)} on Mocha Base"),
    (TEXT_D, "Mocha Text", "--wr-text-primary (dark)", "Wordmark on dark", cr(TEXT_D, MOCHA)),
    (MOCHA, "Mocha Base", "--wr-surface-canvas (dark)", "Dark ground", ""),
]
rows = "".join(
    f'<tr><td><span class="chip" style="background:{h}"></span></td><td>{n}</td><td class="mono">{h}</td>'
    f'<td class="mono">{" ".join(str(int(h[i:i + 2], 16)) for i in (1, 3, 5))}</td><td class="mono">{t}</td><td>{u}</td><td class="mono">{c}</td></tr>'
    for h, n, t, u, c in colours)

hz = lambda s, m, w, style: inline(kit.horizontal(s, m, w), style)

page = f'''<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>summit logo guide</title>
<style>
{css}</style>
</head>
<body>

<section class="band"><div class="wrap">
  <div class="top">{sym(style="width:40px;height:40px")}<span>summit</span></div>
  <h1>A flag planted on the Summit ridge</h1>
  <p class="lede">The summit logo, built with the Whiterock design system: Mauve on Latte for light surfaces, Mauve on Mocha for dark ones, and an outlined Geist Semibold wordmark. The ridge stands over still water, and the flag says the climb is done. This page shows how to use it.</p>
  <div class="hero">
    <div class="flav latte">{hz(SYM, MAUVE, TEXT, "")}<div class="cap"><span>Light: Latte Mauve <span class="mono">{MAUVE}</span> and Latte Text <span class="mono">{TEXT}</span> on Latte Base</span></div></div>
    <div class="flav mocha">{hz(SYM_REV, MAUVE_D, TEXT_D, "")}<div class="cap"><span>Dark: Mocha Mauve <span class="mono">{MAUVE_D}</span> and Mocha Text <span class="mono">{TEXT_D}</span> on Mocha Base</span></div></div>
  </div>
</div></section>

<section class="band sec"><div class="wrap">
  <h2>Every edge sits on 45° and a 16-unit grid</h2>
  <p>The symbol is drawn on a 256-unit square. Rebuild it from these rules, never by tracing a bitmap.</p>
  <div class="split">
    <div class="card draw">{construction}</div>
    <ul class="rules">
      <li><span class="key" style="background:var(--data)"></span><div><h3>Ridge</h3>Four 45° slopes: a 72-unit rise to the main peak, a 48-unit drop to the saddle, a 24-unit second peak and a 48-unit fall to the foot. The first three are tailored-resume's ridge at 1.5×.</div></li>
      <li><span class="key" style="background:var(--line2)"></span><div><h3>Flag</h3>A 12-unit pole grows out of the main peak to the top of the square. Its sides meet the slopes 6 units below the apex, so mountain and pole are one shape with no notch. The pennant is a peak turned on its side: 45° edges, 24 units deep and 48 tall.</div></li>
      <li><span class="key" style="background:var(--brand)"></span><div><h3>Waterline</h3>The ridge, without the flag, is mirrored under a 16-unit gap. The reflection is the same size as the ridge. The reversed version opens the gap to 18 units and thins the pole to 11, because light on dark reads heavier.</div></li>
      <li><span class="key" style="background:var(--spark)"></span><div><h3>One flag</h3>The pennant is {U} units tall, a quarter of the symbol's width. It is the unit for clear space below.</div></li>
    </ul>
  </div>
</div></section>

<section class="band sec"><div class="wrap">
  <h2>Six versions, each for a size and a surface</h2>
  <p>Use the horizontal lockup by default. Switch to the stacked lockup in narrow spaces, the symbol where the name is already shown, and the small cut at 32 px and below.</p>
  <div class="grid3">
    <div class="card tile"><h3>Horizontal</h3><div class="spec">{hz(SYM, "MARK", "WORD", "width:100%;max-width:300px;height:auto")}</div><p>Default. README headers, store listings, slides.</p></div>
    <div class="card tile"><h3>Stacked</h3><div class="spec">{inline(kit.stacked(SYM, "MARK", "WORD"), "width:120px;height:auto")}</div><p>Square or narrow spaces: social cards, stickers, title slides.</p></div>
    <div class="card tile"><h3>Symbol</h3><div class="spec">{sym(style="width:120px;height:120px")}</div><p>When the name is set nearby, or as an avatar. 40 px and up.</p></div>
    <div class="card tile"><h3>Wordmark</h3><div class="spec">{inline(kit.wordmark("WORD"), "width:100%;max-width:200px;height:auto")}</div><p>Text-only contexts. Always lowercase.</p></div>
    <div class="card tile"><h3>Small cut</h3><div class="spec px">{px(SMALL, (16, 24, 32, 64))}</div><p>The flag drops out and the ridge fills the square. The waterline lands on exactly one pixel row at 16 px. Favicons and the toolbar icon only.</p></div>
    <div class="card tile"><h3>Extension icon</h3><div class="spec ext">{ext}</div><p>A Latte Base mark on a Mauve tile. 16 and 32 (the toolbar) use the small cut; 48 and 128 use the full mark. 128 keeps 16 px of transparent padding for the Chrome Web Store. Web icons in <code>exports/symbol</code> use the same tile.</p></div>
  </div>
</div></section>

<section class="band sec"><div class="wrap">
  <h2>Keep one flag of space around it</h2>
  <div class="split">
    <div class="card draw">{clear}</div>
    <div>
      <p>Leave clear space of at least one flag (the pennant's height, a quarter of the symbol's width) on every side. It scales with the logo. Nothing else may enter this space: no text, edges or other marks.</p>
      <div class="scroll"><table>
        <thead><tr><th>Version</th><th>Smallest on screen</th><th>Smallest in print</th></tr></thead>
        <tbody>
          <tr><td>Horizontal</td><td class="mono">140 px wide</td><td class="mono">28 mm wide</td></tr>
          <tr><td>Stacked</td><td class="mono">80 px wide</td><td class="mono">18 mm wide</td></tr>
          <tr><td>Wordmark</td><td class="mono">80 px wide</td><td class="mono">16 mm wide</td></tr>
          <tr><td>Symbol</td><td class="mono">40 px</td><td class="mono">10 mm</td></tr>
          <tr><td>Small cut</td><td class="mono">16 px</td><td class="mono">6 mm</td></tr>
        </tbody>
      </table></div>
    </div>
  </div>
</div></section>

<section class="band sec"><div class="wrap">
  <h2>Mauve for the mark, Text for the name, nothing else</h2>
  <p>All colours are Whiterock tokens. Latte Mauve fails on dark grounds ({cr(MAUVE, MOCHA)}), so dark surfaces always take the Mocha pair.</p>
  <div class="scroll"><table>
    <thead><tr><th></th><th>Colour</th><th>HEX</th><th>RGB</th><th>Token</th><th>Used for</th><th>Contrast</th></tr></thead>
    <tbody>{rows}</tbody>
  </table></div>
  <p style="margin-top:14px;font-size:13px;color:var(--ink2)">The identity is screen-first, so CMYK and Pantone are not set yet. Make a press proof before the first print job. Peach and Sapphire stay accents in the interface and never colour the logo, the flag included.</p>

  <h3 style="margin-top:28px">Approved grounds</h3>
  <div class="bgs">{grounds}</div>

  <h3 style="margin-top:28px">Don't</h3>
  <div class="dont">{donts}</div>
</div></section>

<section class="band sec"><div class="wrap">
  <div class="split">
    <div>
      <h2>Geist Semibold, outlined, set tight</h2>
      <div class="type">summit</div>
      <p>The wordmark is Geist Semibold (600) at −0.02em, Whiterock's display tracking, converted to outlines. "summit" has no descenders, so the lockup sits on its baseline with nothing hanging below. Don't retype it: always place the outlined files.</p>
      <p>Next to the logo, set copy in Geist 400–700 and data in Geist Mono, as in the rest of Whiterock and in summit's own interface. Geist is under the SIL Open Font License, which permits use in logos.</p>
    </div>
    <div>
      <h2>Summit is the mountain, tailored-resume is its page</h2>
      <div class="card"><div class="fam">{family}</div></div>
      <p style="margin-top:12px">tailored-resume, the resume engine inside summit, is a page cut to the same ridge. summit's ridge is the same profile at 1.5×, with the flag on top.</p>
    </div>
  </div>
</div></section>

<section class="band sec"><div class="wrap">
  <h2>Files</h2>
  <p>SVG masters are the source of truth, and every file here is generated: don't edit them by hand. Change <code>scripts/logo/kit.py</code> and run <code>uv run scripts/logo/kit.py</code> to rebuild them all, this page included.</p>
<pre>assets/logo/
  summit-symbol.svg                  master symbol (Latte Mauve)
  summit-symbol-reversed.svg         for dark grounds (gap 18, pole 11)
  summit-symbol-small.svg            small cut, 32 px and below
  summit-{{horizontal,stacked,wordmark}}{{,-dark}}.svg
  summit-app-icon.svg                Mauve tile, Latte Base mark
  summit-extension-icon-small.svg    source of public/icon/16.png and 32.png
  summit-extension-icon-48.svg       source of public/icon/48.png
  summit-extension-icon-128.svg      source of public/icon/128.png (96 px tile, 16 px padding)
  exports/symbol/    black, mono-4c4f69, mono-cba6f7, white, square, app icon,
                     favicon.ico, favicon.svg (switches to Mocha Mauve in dark mode),
                     favicon-16/32/48 (small cut), apple-touch-icon, icon-192/512,
                     maskable-512, site.webmanifest, head-snippet.html
  exports/lockups/   black, mono-4c4f69, white, colour and dark; each with a 1200 px PNG
  board/             presentation.html and slides/*.png
assets/store/        Chrome Web Store promo tiles: small (440×280) and marquee (1400×560)
public/icon/         16, 32, 48 and 128 px extension icons
scripts/logo/        kit.py (geometry and every export), guide.py and guide.css (this page)</pre>
</div></section>

</body>
</html>
'''
assert "MARK" not in page and "WORD" not in page and "<text" not in page


def build():
    open(os.path.join(kit.OUT, "guide.html"), "w").write(page)


if __name__ == "__main__":
    build()
