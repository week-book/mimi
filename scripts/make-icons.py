#!/usr/bin/env python3
"""
Рисует иконку Мими для Android, заставку и PWA-иконки из одного описания зайки.

Запуск из папки проекта:
    pip install cairosvg pillow numpy
    python3 scripts/make-icons.py

Что создаётся:
  android/app/src/main/res/
    mipmap-*/ic_launcher_foreground.png   зайка для адаптивной иконки (фон отдельно, см. drawable/ic_launcher_background.xml)
    mipmap-*/ic_launcher_monochrome.png   силуэт для «тематических» иконок Android 13+
    mipmap-*/ic_launcher.png              старая квадратная иконка (Android 7 и лаунчеры без адаптивных)
    mipmap-*/ic_launcher_round.png        старая круглая иконка
    drawable-nodpi/splash_icon.png        зайка для системной заставки Android 12+
    drawable*/splash.png                  заставка для Android 11 и старше / фон окна
  public/
    favicon.svg, pwa-192x192.png, pwa-512x512.png, maskable-icon-512x512.png

Цвета берутся из app/assets/css/tokens.css: тут продублированы, поменяешь там, поменяй и здесь.
"""
import io
from pathlib import Path

import cairosvg
import numpy as np
from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / "android/app/src/main/res"
PUBLIC = ROOT / "public"

# --- палитра (tokens.css) ---
INK = "#5A2A44"
PINK = "#E8749A"
PINK_SOFT = "#FFB3C6"
PINK_LIGHT = "#FFC2D4"
BG_TOP = (0xFF, 0xB3, 0xC6)      # фон иконки: розовый сверху-слева...
BG_BOTTOM = (0xD9, 0xBE, 0xFF)   # ...в сиреневый снизу-справа
SPLASH_TOP = (0xFF, 0xE9, 0xF0)  # фон заставки = --bg-day, чтобы переход в приложение был мягким
SPLASH_BOTTOM = (0xF3, 0xE8, 0xFF)

# Габариты зайки в координатах viewBox 120x120: x 18..102, y 4..114. Центр (60, 59).
BUNNY_CX, BUNNY_CY = 60, 59


def bunny_group(fur="#FFFFFF", detail=True):
    """Сама Мими (как в Mimi.vue). detail=False: только силуэт."""
    g = f"""
      <ellipse cx="40" cy="30" rx="12" ry="26" fill="{fur}"/>
      <ellipse cx="80" cy="30" rx="12" ry="26" fill="{fur}" transform="rotate(8 80 30)"/>
      <circle cx="60" cy="72" r="42" fill="{fur}"/>"""
    if detail:
        g += f"""
      <ellipse cx="40" cy="32" rx="6" ry="17" fill="{PINK_LIGHT}"/>
      <ellipse cx="80" cy="32" rx="6" ry="17" fill="{PINK_LIGHT}" transform="rotate(8 80 32)"/>
      <circle cx="34" cy="82" r="8" fill="{PINK_SOFT}" opacity=".85"/>
      <circle cx="86" cy="82" r="8" fill="{PINK_SOFT}" opacity=".85"/>
      <circle cx="46" cy="68" r="4.5" fill="{INK}"/>
      <circle cx="74" cy="68" r="4.5" fill="{INK}"/>
      <circle cx="47.5" cy="66.5" r="1.5" fill="#fff"/>
      <circle cx="75.5" cy="66.5" r="1.5" fill="#fff"/>
      <ellipse cx="60" cy="77" rx="3.5" ry="2.5" fill="{PINK}"/>
      <path d="M54 83q6 6 12 0" fill="none" stroke="{INK}" stroke-width="3" stroke-linecap="round"/>"""
    return g


def bunny_features_group():
    """Только то, что вырезается из силуэта в одноцветной иконке: внутренность ушей, глаза, носик, рот."""
    return f"""
      <ellipse cx="40" cy="32" rx="6" ry="17" fill="#000"/>
      <ellipse cx="80" cy="32" rx="6" ry="17" fill="#000" transform="rotate(8 80 32)"/>
      <circle cx="46" cy="68" r="4.5" fill="#000"/>
      <circle cx="74" cy="68" r="4.5" fill="#000"/>
      <ellipse cx="60" cy="77" rx="3.5" ry="2.5" fill="#000"/>
      <path d="M54 83q6 6 12 0" fill="none" stroke="#000" stroke-width="3" stroke-linecap="round"/>"""


def placed(canvas, scale, inner, dy=0):
    """Поставить зайку по центру холста canvas x canvas (в единицах viewBox) с масштабом scale."""
    tx = canvas / 2 - BUNNY_CX * scale
    ty = canvas / 2 - BUNNY_CY * scale + dy
    return f'<g transform="translate({tx:.3f} {ty:.3f}) scale({scale})">{inner}</g>'


def svg_doc(canvas, body, defs=""):
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {canvas} {canvas}">'
        f"<defs>{defs}</defs>{body}</svg>"
    )


def gradient_defs(canvas, top=BG_TOP, bottom=BG_BOTTOM, gid="bg"):
    c1 = "#%02X%02X%02X" % top
    c2 = "#%02X%02X%02X" % bottom
    return (
        f'<linearGradient id="{gid}" x1="0" y1="0" x2="{canvas}" y2="{canvas}" gradientUnits="userSpaceOnUse">'
        f'<stop offset="0" stop-color="{c1}"/><stop offset="1" stop-color="{c2}"/></linearGradient>'
    )


def render(svg, px):
    png = cairosvg.svg2png(bytestring=svg.encode("utf-8"), output_width=px, output_height=px)
    return Image.open(io.BytesIO(png)).convert("RGBA")


def save(img, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, optimize=True)
    print("  ", path.relative_to(ROOT), f"{img.size[0]}x{img.size[1]}")


# ------------------------------------------------------------------ адаптивная иконка
# Холст 108dp, безопасная зона (круг) ~66dp. Зайка высотой ~62dp укладывается с запасом.
ADAPTIVE_SCALE = 0.56
DENSITIES = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}


def make_adaptive():
    print("Адаптивная иконка (передний план + одноцветная)")
    fg = svg_doc(108, placed(108, ADAPTIVE_SCALE, bunny_group()))
    sil = svg_doc(108, placed(108, ADAPTIVE_SCALE, bunny_group("#000", detail=False)))
    cut = svg_doc(108, placed(108, ADAPTIVE_SCALE, bunny_features_group()))
    for name, k in DENSITIES.items():
        px = int(108 * k)
        save(render(fg, px), RES / f"mipmap-{name}" / "ic_launcher_foreground.png")
        # одноцветная: силуэт минус черты (Android красит её по альфа-каналу)
        s, c = render(sil, px), render(cut, px)
        alpha = ImageChops.multiply(s.getchannel("A"), ImageChops.invert(c.getchannel("A")))
        mono = Image.new("RGBA", (px, px), (0, 0, 0, 0))
        mono.putalpha(alpha)
        save(mono, RES / f"mipmap-{name}" / "ic_launcher_monochrome.png")


# ------------------------------------------------------------------ старые иконки
LEGACY_SCALE = 0.84  # зайка крупнее: на старых иконках нет «безопасной зоны»


def make_legacy():
    print("Старые квадратная и круглая иконки")
    defs = gradient_defs(120)
    bunny = placed(120, LEGACY_SCALE, bunny_group(), dy=1)
    square = svg_doc(120, f'<rect width="120" height="120" rx="27" fill="url(#bg)"/>{bunny}', defs)
    round_ = svg_doc(120, f'<circle cx="60" cy="60" r="60" fill="url(#bg)"/>{bunny}', defs)
    for name, k in DENSITIES.items():
        px = int(48 * k)
        save(render(square, px), RES / f"mipmap-{name}" / "ic_launcher.png")
        save(render(round_, px), RES / f"mipmap-{name}" / "ic_launcher_round.png")


# ------------------------------------------------------------------ заставка
def gradient_image(w, h, top, bottom):
    t = np.linspace(0, 1, h, dtype=np.float32)[:, None, None]
    top_a = np.array(top, dtype=np.float32)[None, None, :]
    bot_a = np.array(bottom, dtype=np.float32)[None, None, :]
    arr = (top_a * (1 - t) + bot_a * t).repeat(w, axis=1)
    return Image.fromarray(arr.astype(np.uint8), "RGB").convert("RGBA")


def make_splash():
    print("Заставка")
    # 1) Android 12+: системная заставка берёт круг в 2/3 холста 288dp. Зайка целиком внутри круга.
    icon = svg_doc(288, placed(288, 1.5, bunny_group()))
    save(render(icon, 1152), RES / "drawable-nodpi" / "splash_icon.png")

    # 2) Android 11 и старше, а также фон окна, пока грузится сайт: градиент и зайка по центру
    sizes = {"mdpi": (320, 480), "hdpi": (480, 800), "xhdpi": (720, 1280), "xxhdpi": (960, 1600), "xxxhdpi": (1280, 1920)}
    for dpi, (w, h) in sizes.items():
        for prefix, (ww, hh) in (("port", (w, h)), ("land", (h, w))):
            bg = gradient_image(ww, hh, SPLASH_TOP, SPLASH_BOTTOM)
            side = int(min(ww, hh) * 0.30)
            bunny = render(svg_doc(120, placed(120, 1.0, bunny_group())), side)
            bg.alpha_composite(bunny, ((ww - side) // 2, (hh - side) // 2))
            save(bg.convert("RGB"), RES / f"drawable-{prefix}-{dpi}" / "splash.png")
    bg = gradient_image(480, 320, SPLASH_TOP, SPLASH_BOTTOM)
    bunny = render(svg_doc(120, placed(120, 1.0, bunny_group())), 120)
    bg.alpha_composite(bunny, (180, 100))
    save(bg.convert("RGB"), RES / "drawable" / "splash.png")


# ------------------------------------------------------------------ PWA и фавикон
def make_pwa():
    print("PWA и фавикон")
    defs = gradient_defs(120)
    # обычные иконки: скруглённый квадрат
    rounded = svg_doc(
        120,
        f'<rect width="120" height="120" rx="27" fill="url(#bg)"/>{placed(120, 0.84, bunny_group(), dy=1)}',
        defs,
    )
    save(render(rounded, 192), PUBLIC / "pwa-192x192.png")
    save(render(rounded, 512), PUBLIC / "pwa-512x512.png")
    # maskable: фон до краёв, зайка внутри безопасной зоны (80% диаметра)
    full = svg_doc(
        120,
        f'<rect width="120" height="120" fill="url(#bg)"/>{placed(120, 0.62, bunny_group())}',
        defs,
    )
    save(render(full, 512).convert("RGB"), PUBLIC / "maskable-icon-512x512.png")
    (PUBLIC / "favicon.svg").write_text(rounded + "\n", encoding="utf-8")
    print("  ", "public/favicon.svg")


if __name__ == "__main__":
    make_adaptive()
    make_legacy()
    make_splash()
    make_pwa()
    print("Готово.")
