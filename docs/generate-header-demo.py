#!/usr/bin/env python3
"""Generate dark-theme macOS Chrome + e-commerce demo GIF for ExChangeIt README."""

from __future__ import annotations

import argparse
from pathlib import Path
import subprocess
import tempfile
from PIL import Image, ImageDraw, ImageFont

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_OUT_GIF = REPO_ROOT / "docs" / "header-demo.gif"
ICON_PATH = REPO_ROOT / "public" / "images" / "icon-128.png"

FONT_REGULAR_PATH = "/usr/share/fonts/liberation-sans-fonts/LiberationSans-Regular.ttf"
FONT_BOLD_PATH = "/usr/share/fonts/liberation-sans-fonts/LiberationSans-Bold.ttf"

# 2x supersampled canvas (downsampled to 960x520)
W, H = 1920, 1040
OUT_W, OUT_H = 960, 520
FPS = 18
TOTAL_SEC = 5.6
TOTAL_FRAMES = int(round(FPS * TOTAL_SEC))

# Outer & macOS Chrome dark palette
C_BACKDROP = (10, 10, 11)        # #0A0A0B
C_WIN_BORDER = (52, 52, 56)      # #343438
C_TAB_BAR = (32, 33, 36)         # #202124
C_TOOLBAR = (50, 54, 57)         # #323639
C_TOOLBAR_LINE = (64, 67, 71)    # #404347
C_OMNIBOX = (29, 30, 33)         # #1D1E21
C_CHROME_TEXT = (224, 224, 220)
C_CHROME_MUTED = (146, 149, 154)

# macOS traffic lights
C_TL_RED = (255, 95, 86)
C_TL_YELLOW = (255, 189, 46)
C_TL_GREEN = (39, 201, 63)

# Dark E-Commerce storefront
C_STORE_BG = (18, 18, 18)        # #121212
C_STORE_CARD = (25, 25, 25)      # #191919
C_STORE_ART = (34, 34, 34)       # #222222
C_STORE_RULE = (44, 44, 42)      # #2C2C2A
C_STORE_INK = (242, 242, 238)    # #F2F2EE
C_STORE_MUTED = (140, 140, 134)  # #8C8C86

# ExChangeIt Carbon Dark tokens (DESIGN.md)
C_CANVAS = (14, 14, 14)          # #0E0E0E
C_ELEVATED = (23, 23, 23)        # #171717
C_SUBTLE = (34, 34, 32)          # #222220
C_INK = (245, 245, 242)          # #F5F5F2
C_SECONDARY = (168, 168, 162)    # #A8A8A2
C_MUTED = (138, 138, 131)        # #8A8A83
C_RULE = (42, 42, 39)            # #2A2A27
C_RULE_STRONG = (245, 245, 242)  # #F5F5F2
C_SIGNAL = (240, 68, 56)         # #F04438


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def clamp01(x: float) -> float:
    return max(0.0, min(1.0, x))


def ease_in_out(t: float) -> float:
    t = clamp01(t)
    return t * t * (3.0 - 2.0 * t)


def blend(
    c1: tuple[int, int, int], c2: tuple[int, int, int], t: float
) -> tuple[int, int, int]:
    t = clamp01(t)
    return (
        int(round(lerp(c1[0], c2[0], t))),
        int(round(lerp(c1[1], c2[1], t))),
        int(round(lerp(c1[2], c2[2], t))),
    )


def font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(FONT_BOLD_PATH if bold else FONT_REGULAR_PATH, size)


def draw_dotted_underline(
    draw: ImageDraw.ImageDraw, x1: int, x2: int, y: int, color: tuple[int, int, int]
) -> None:
    x = x1
    while x < x2:
        draw.rectangle([x, y, min(x + 3, x2), y + 1], fill=color)
        x += 8


def draw_product_art(
    draw: ImageDraw.ImageDraw,
    kind: str,
    ax1: int,
    ay1: int,
    ax2: int,
    ay2: int,
) -> None:
    draw.rectangle([ax1, ay1, ax2, ay2], fill=C_STORE_ART)
    cx = (ax1 + ax2) // 2
    cy = (ay1 + ay2) // 2

    if kind == "lamp":
        # Minimal architectural desk lamp
        draw.polygon(
            [(cx - 56, cy - 52), (cx + 56, cy - 52), (cx + 38, cy - 12), (cx - 38, cy - 12)],
            fill=(228, 228, 222),
        )
        draw.line([cx, cy - 12, cx, cy + 56], fill=(160, 160, 154), width=5)
        draw.rectangle([cx - 46, cy + 54, cx + 46, cy + 62], fill=(228, 228, 222))
    elif kind == "clock":
        # Braun-inspired geometric wall clock
        r = 56
        draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(20, 20, 20), outline=(210, 210, 204), width=4)
        draw.line([cx, cy, cx, cy - 32], fill=(242, 242, 238), width=4)
        draw.line([cx, cy, cx + 26, cy + 12], fill=(242, 242, 238), width=3)
        draw.ellipse([cx - 5, cy - 5, cx + 5, cy + 5], fill=C_SIGNAL)
    elif kind == "tray":
        # Matte rectangular desk tray
        draw.rounded_rectangle(
            [cx - 72, cy - 26, cx + 72, cy + 32],
            radius=4,
            fill=(44, 44, 42),
            outline=(150, 150, 144),
            width=3,
        )
        draw.line([cx - 52, cy - 4, cx + 52, cy - 4], fill=(95, 95, 90), width=2)
    else:
        # Linear pendant light
        draw.line([cx - 60, cy - 54, cx - 60, cy + 4], fill=(120, 120, 116), width=2)
        draw.line([cx + 60, cy - 54, cx + 60, cy + 4], fill=(120, 120, 116), width=2)
        draw.rectangle([cx - 92, cy + 4, cx + 92, cy + 18], fill=(232, 232, 226))


def draw_cursor(base: Image.Image, x: float, y: float, alpha: float) -> None:
    if alpha <= 0.01:
        return
    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    pts = [
        (0, 0),
        (0, 34),
        (8.5, 26.5),
        (14.5, 40),
        (19.5, 37.8),
        (13.5, 24.4),
        (25.0, 24.4),
    ]
    shifted = [(px + x, py + y) for px, py in pts]
    a_val = int(round(255 * clamp01(alpha)))
    od.polygon(
        shifted,
        fill=(17, 17, 17, a_val),
        outline=(245, 245, 242, a_val),
        width=3,
    )
    composited = Image.alpha_composite(base.convert("RGBA"), overlay)
    base.paste(composited.convert("RGB"))


def draw_tooltip(
    base: Image.Image,
    center_x: int,
    min_x: int,
    bottom_y: int,
    text: str,
    alpha: float,
    y_offset: float,
    f_tip: ImageFont.FreeTypeFont,
) -> None:
    if alpha <= 0.01:
        return
    a_val = int(round(255 * clamp01(alpha)))
    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)

    bbox = od.textbbox((0, 0), text, font=f_tip)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    pad_x, pad_y = 18, 10
    box_w = tw + pad_x * 2
    box_h = th + pad_y * 2 + 4

    x1 = max(min_x, center_x - box_w // 2)
    x2 = x1 + box_w
    y2 = int(round(bottom_y + y_offset))
    y1 = y2 - box_h

    od.rounded_rectangle(
        [x1, y1, x2, y2],
        radius=4,
        fill=(28, 28, 27, a_val),
        outline=(242, 242, 238, int(round(115 * clamp01(alpha)))),
        width=2,
    )
    od.text(
        (x1 + pad_x, y1 + pad_y - bbox[1]),
        text,
        font=f_tip,
        fill=(*C_STORE_INK, a_val),
    )
    composited = Image.alpha_composite(base.convert("RGBA"), overlay)
    base.paste(composited.convert("RGB"))


def render_frame(
    frame_idx: int, icon_small: Image.Image, icon_popup: Image.Image
) -> Image.Image:
    t = frame_idx / FPS
    img = Image.new("RGB", (W, H), C_BACKDROP)
    draw = ImageDraw.Draw(img)

    # Fonts
    f_tab = font(18, bold=False)
    f_url = font(20, bold=False)
    f_store_brand = font(24, bold=True)
    f_store_nav = font(19, bold=False)
    f_store_sec = font(17, bold=True)
    f_card_title = font(22, bold=False)
    f_card_sub = font(17, bold=False)
    f_card_price = font(23, bold=True)
    f_tip = font(24, bold=True)

    f_pop_word = font(20, bold=True)
    f_pop_label = font(16, bold=True)
    f_pop_meta = font(17, bold=False)
    f_pop_pill = font(15, bold=True)
    f_pop_rate = font(28, bold=True)
    f_pop_code = font(21, bold=True)
    f_pop_qc = font(19, bold=True)

    # Animation timeline
    switch_t = ease_in_out((t - 0.40) / 0.30) if t >= 0.40 else 0.0
    is_converted = t >= 0.85

    # ---------------- macOS CHROME WINDOW ----------------
    wx1, wy1, wx2, wy2 = 44, 34, W - 44, H - 34
    draw.rounded_rectangle(
        [wx1, wy1, wx2, wy2], radius=20, fill=C_STORE_BG, outline=C_WIN_BORDER, width=2
    )

    tab_h = 70
    tool_h = 74
    chrome_bot = wy1 + tab_h + tool_h

    # Tab strip
    draw.rounded_rectangle(
        [wx1 + 2, wy1 + 2, wx2 - 2, wy1 + tab_h + 12],
        radius=18,
        fill=C_TAB_BAR,
    )

    # Traffic lights
    tl_y = wy1 + tab_h // 2
    for idx, col in enumerate((C_TL_RED, C_TL_YELLOW, C_TL_GREEN)):
        tx = wx1 + 36 + idx * 36
        draw.ellipse([tx - 10, tl_y - 10, tx + 10, tl_y + 10], fill=col)

    # Active tab
    at_x1, at_y1, at_x2, at_y2 = wx1 + 158, wy1 + 14, wx1 + 520, wy1 + tab_h
    draw.rounded_rectangle([at_x1, at_y1, at_x2, at_y2 + 6], radius=12, fill=C_TOOLBAR)
    draw.ellipse([at_x1 + 22, at_y1 + 20, at_x1 + 38, at_y1 + 36], outline=C_CHROME_MUTED, width=2)
    draw.text((at_x1 + 52, at_y1 + 19), "Nordic Goods — Lighting", font=f_tab, fill=C_CHROME_TEXT)

    # Inactive tab hint
    draw.text((at_x2 + 28, at_y1 + 19), "New Tab", font=f_tab, fill=C_CHROME_MUTED)
    draw.text((at_x2 + 132, at_y1 + 17), "+", font=f_store_brand, fill=C_CHROME_MUTED)

    # Toolbar
    draw.rectangle([wx1 + 2, wy1 + tab_h, wx2 - 2, chrome_bot], fill=C_TOOLBAR)
    draw.line([wx1 + 2, chrome_bot, wx2 - 2, chrome_bot], fill=C_TOOLBAR_LINE, width=2)

    # Nav icons (Back, Forward, Reload)
    nav_y = wy1 + tab_h + tool_h // 2
    draw.line([wx1 + 34, nav_y, wx1 + 48, nav_y - 10], fill=C_CHROME_TEXT, width=3)
    draw.line([wx1 + 34, nav_y, wx1 + 48, nav_y + 10], fill=C_CHROME_TEXT, width=3)
    draw.line([wx1 + 34, nav_y, wx1 + 56, nav_y], fill=C_CHROME_TEXT, width=3)

    draw.line([wx1 + 92, nav_y - 10, wx1 + 106, nav_y], fill=C_CHROME_MUTED, width=3)
    draw.line([wx1 + 92, nav_y + 10, wx1 + 106, nav_y], fill=C_CHROME_MUTED, width=3)
    draw.line([wx1 + 84, nav_y, wx1 + 106, nav_y], fill=C_CHROME_MUTED, width=3)

    draw.arc([wx1 + 132, nav_y - 11, wx1 + 154, nav_y + 11], 30, 320, fill=C_CHROME_TEXT, width=3)

    # Dark omnibox pill
    ob_x1, ob_y1, ob_x2, ob_y2 = wx1 + 188, wy1 + tab_h + 15, wx2 - 190, chrome_bot - 15
    draw.rounded_rectangle([ob_x1, ob_y1, ob_x2, ob_y2], radius=22, fill=C_OMNIBOX)
    # Lock dot + URL
    draw.rounded_rectangle([ob_x1 + 22, ob_y1 + 16, ob_x1 + 34, ob_y1 + 28], radius=2, outline=C_CHROME_MUTED, width=2)
    draw.text((ob_x1 + 50, ob_y1 + 11), "https://www.nordicgoods.uk/lighting", font=f_url, fill=C_CHROME_TEXT)

    # Toolbar ExChangeIt Extension Button (active highlight) + Chrome menu dots
    ext_x, ext_y = wx2 - 140, nav_y - 18
    draw.rounded_rectangle([ext_x - 8, ext_y - 6, ext_x + 42, ext_y + 42], radius=8, fill=(68, 72, 76))
    img.paste(icon_small, (ext_x, ext_y), icon_small)
    for dy in (-10, 0, 10):
        draw.ellipse([wx2 - 44, nav_y + dy - 3, wx2 - 38, nav_y + dy + 3], fill=C_CHROME_MUTED)

    # ---------------- DARK E-COMMERCE STOREFRONT ----------------
    page_top = chrome_bot + 2
    s_left = wx1 + 56
    s_right = wx2 - 56

    # Store navbar
    store_nav_y = page_top + 42
    draw.text((s_left, store_nav_y), "NORDIC GOODS", font=f_store_brand, fill=C_STORE_INK)
    nav_x = s_left + 260
    for label, active in [("Lighting", True), ("Clocks", False), ("Objects", False)]:
        draw.text(
            (nav_x, store_nav_y + 4),
            label,
            font=f_store_nav,
            fill=C_STORE_INK if active else C_STORE_MUTED,
        )
        nav_x += 120
    draw.line([s_left, page_top + 96, s_right, page_top + 96], fill=C_STORE_RULE, width=2)

    draw.text((s_left, page_top + 122), "LIGHTING & DESK OBJECTS", font=f_store_sec, fill=C_STORE_MUTED)

    # Product grid (3 cols x 2 rows)
    grid_top = page_top + 164
    card_w, card_h = 344, 286
    gap_x, gap_y = 26, 26

    products = [
        ("lamp", "Studio Desk Lamp", "Anodized aluminum", "£49.00", "USD 62.23"),
        ("clock", "Braun Wall Clock", "Matte dial edition", "£129.95", "USD 165.04"),
        ("lamp", "Pendant Light S1", "Spun steel", "£185.00", "USD 234.95"),
        ("tray", "Matte Desk Tray", "Powder-coated steel", "£34.00", "USD 43.18"),
        ("linear", "Linear Task Light", "Warm LED bar", "£210.00", "USD 266.70"),
        ("clock", "Travel Alarm", "Compact case", "£58.00", "USD 73.66"),
    ]

    price_boxes: list[tuple[int, int, int, int]] = []
    for idx, (art, title, sub, orig_p, conv_p) in enumerate(products):
        col = idx % 3
        row = idx // 3
        cx1 = s_left + col * (card_w + gap_x)
        cy1 = grid_top + row * (card_h + gap_y)
        cx2 = cx1 + card_w
        cy2 = min(cy1 + card_h, wy2 - 14)
        if cy2 - cy1 < 120:
            continue

        draw.rounded_rectangle(
            [cx1, cy1, cx2, cy2], radius=4, fill=C_STORE_CARD, outline=C_STORE_RULE, width=2
        )
        art_bot = cy1 + 148
        draw_product_art(draw, art, cx1 + 14, cy1 + 14, cx2 - 14, art_bot)

        draw.text((cx1 + 18, art_bot + 16), title, font=f_card_title, fill=C_STORE_INK)
        draw.text((cx1 + 18, art_bot + 46), sub, font=f_card_sub, fill=C_STORE_MUTED)

        p_text = conv_p if is_converted else orig_p
        p_box = draw.textbbox((0, 0), p_text, font=f_card_price)
        p_w = p_box[2] - p_box[0]
        p_x = cx1 + 18
        p_y = art_bot + 86
        draw.text((p_x, p_y), p_text, font=f_card_price, fill=C_STORE_INK)
        if is_converted:
            draw_dotted_underline(draw, p_x, p_x + p_w, p_y + 28, C_STORE_INK)
        price_boxes.append((p_x, p_y, p_w, cx1))

    # ---------------- OPEN EXCHANGEIT POPUP (CARBON DARK) ----------------
    px1, py1, px2 = wx2 - 640, chrome_bot + 14, wx2 - 42
    mh_h = 74
    ss_h = 56
    lr_h = 74
    cp_h = 216
    qc_h = 128
    ft_h = 46
    py2 = py1 + mh_h + ss_h + lr_h + cp_h + qc_h + ft_h
    # Subtle elevation border frame
    draw.rectangle([px1 - 3, py1 - 3, px2 + 3, py2 + 3], fill=(8, 8, 9))
    draw.rectangle([px1, py1, px2, py2], fill=C_CANVAS, outline=(66, 66, 62), width=2)

    p_pad = 26
    # Row 1: Masthead
    draw.line([px1, py1 + mh_h, px2, py1 + mh_h], fill=C_RULE, width=2)
    img.paste(icon_popup, (px1 + p_pad, py1 + 21), icon_popup)
    draw.text((px1 + p_pad + 44, py1 + 27), "EXCHANGEIT", font=f_pop_word, fill=C_INK)
    wm_b = draw.textbbox((px1 + p_pad + 44, py1 + 27), "EXCHANGEIT", font=f_pop_word)
    dx = wm_b[2] + 12
    dy = py1 + mh_h // 2
    draw.ellipse(
        [dx - 5, dy - 5, dx + 5, dy + 5],
        fill=blend(C_CANVAS, C_SIGNAL, switch_t),
        outline=blend(C_MUTED, C_SIGNAL, switch_t),
        width=2,
    )

    # Header buttons + Master toggle switch
    sw_w, sw_h = 62, 32
    sw_x2 = px2 - p_pad
    sw_x1 = sw_x2 - sw_w
    sw_y1 = py1 + (mh_h - sw_h) // 2
    draw.rounded_rectangle(
        [sw_x1, sw_y1, sw_x2, sw_y1 + sw_h],
        radius=3,
        fill=blend(C_SUBTLE, C_SIGNAL, switch_t),
        outline=blend(C_RULE, C_SIGNAL, switch_t),
        width=2,
    )
    knob_sz = sw_h - 8
    knob_x = int(round(lerp(sw_x1 + 4, sw_x2 - 4 - knob_sz, switch_t)))
    draw.rounded_rectangle(
        [knob_x, sw_y1 + 4, knob_x + knob_sz, sw_y1 + 4 + knob_sz],
        radius=2,
        fill=C_INK,
    )

    # Tiny icon boxes left of switch (Settings gear, SidePanel split, Theme sun)
    draw.line([sw_x1 - 16, py1 + 20, sw_x1 - 16, py1 + mh_h - 20], fill=C_RULE, width=2)
    for b_idx in range(3):
        bx2 = sw_x1 - 30 - b_idx * 42
        bx1 = bx2 - 34
        by1 = py1 + (mh_h - 34) // 2
        bcx = (bx1 + bx2) // 2
        bcy = by1 + 17
        draw.rounded_rectangle([bx1, by1, bx2, by1 + 34], radius=3, outline=C_RULE, width=2)
        if b_idx == 0:
            draw.ellipse([bcx - 5, bcy - 5, bcx + 5, bcy + 5], outline=C_SECONDARY, width=2)
        elif b_idx == 1:
            draw.rectangle([bx1 + 9, by1 + 9, bx2 - 9, by1 + 25], outline=C_SECONDARY, width=2)
            draw.line([bcx + 2, by1 + 9, bcx + 2, by1 + 25], fill=C_SECONDARY, width=2)
        else:
            draw.arc([bcx - 6, bcy - 6, bcx + 6, bcy + 6], 40, 260, fill=C_SECONDARY, width=2)

    # Row 2: Active Site Strip (#222220)
    ss_y1 = py1 + mh_h
    ss_h = 56
    draw.rectangle([px1 + 1, ss_y1, px2 - 1, ss_y1 + ss_h], fill=C_SUBTLE)
    draw.line([px1, ss_y1 + ss_h, px2, ss_y1 + ss_h], fill=C_RULE, width=2)
    draw.ellipse([px1 + p_pad, ss_y1 + 20, px1 + p_pad + 16, ss_y1 + 36], outline=C_MUTED, width=2)
    draw.text((px1 + p_pad + 26, ss_y1 + 19), "nordicgoods.uk", font=f_pop_meta, fill=C_INK)
    draw.rounded_rectangle([px1 + 206, ss_y1 + 14, px1 + 318, ss_y1 + 42], radius=3, fill=C_ELEVATED, outline=C_RULE, width=2)
    draw.text((px1 + 219, ss_y1 + 20), "GBP · AUTO", font=f_pop_pill, fill=C_SECONDARY)
    draw.rounded_rectangle([px2 - p_pad - 86, ss_y1 + 13, px2 - p_pad, ss_y1 + 43], radius=3, fill=C_ELEVATED, outline=C_RULE, width=2)
    draw.text((px2 - p_pad - 68, ss_y1 + 20), "PAUSE", font=f_pop_pill, fill=C_SECONDARY)

    # Row 3: Live Rate Strip
    lr_y1 = ss_y1 + ss_h
    lr_h = 74
    draw.line([px1, lr_y1 + lr_h, px2, lr_y1 + lr_h], fill=C_RULE, width=2)
    draw.text((px1 + p_pad, lr_y1 + 23), "1 GBP = 1.27 USD", font=f_pop_rate, fill=C_INK)
    jn_b = draw.textbbox((0, 0), "Just now", font=f_pop_meta)
    draw.text((px2 - p_pad - (jn_b[2] - jn_b[0]), lr_y1 + 29), "Just now", font=f_pop_meta, fill=C_MUTED)

    # Row 4: Currency Pair Grid
    cp_y1 = lr_y1 + lr_h
    cp_h = 216
    draw.line([px1, cp_y1 + cp_h, px2, cp_y1 + cp_h], fill=C_RULE, width=2)
    draw.text((px1 + p_pad, cp_y1 + 22), "FROM", font=f_pop_label, fill=C_SECONDARY)

    # AUTO / MANUAL segmented pill
    seg_x2 = px2 - p_pad
    seg_x1 = seg_x2 - 148
    draw.rounded_rectangle([seg_x1, cp_y1 + 14, seg_x2, cp_y1 + 44], radius=3, fill=C_ELEVATED, outline=C_RULE, width=2)
    draw.rounded_rectangle([seg_x1 + 3, cp_y1 + 17, seg_x1 + 70, cp_y1 + 41], radius=2, fill=C_INK)
    draw.text((seg_x1 + 16, cp_y1 + 21), "AUTO", font=f_pop_pill, fill=C_CANVAS)
    draw.text((seg_x1 + 78, cp_y1 + 21), "MANUAL", font=f_pop_pill, fill=C_MUTED)

    swap_w = 50
    dd_w = px2 - px1 - p_pad * 2 - swap_w - 14
    dd1_y1 = cp_y1 + 54
    dd_h = 56
    draw.rounded_rectangle([px1 + p_pad, dd1_y1, px1 + p_pad + dd_w, dd1_y1 + dd_h], radius=3, fill=C_ELEVATED, outline=C_RULE, width=2)
    draw.text((px1 + p_pad + 18, dd1_y1 + 17), "GBP", font=f_pop_code, fill=C_INK)
    draw.text((px1 + p_pad + 78, dd1_y1 + 18), "British Pound", font=f_pop_meta, fill=C_MUTED)

    draw.text((px1 + p_pad, dd1_y1 + dd_h + 16), "TO", font=f_pop_label, fill=C_SECONDARY)
    dd2_y1 = dd1_y1 + dd_h + 38
    draw.rounded_rectangle([px1 + p_pad, dd2_y1, px1 + p_pad + dd_w, dd2_y1 + dd_h], radius=3, fill=C_ELEVATED, outline=C_RULE_STRONG, width=2)
    draw.text((px1 + p_pad + 18, dd2_y1 + 17), "USD", font=f_pop_code, fill=C_INK)
    draw.text((px1 + p_pad + 78, dd2_y1 + 18), "US Dollar", font=f_pop_meta, fill=C_MUTED)

    # Swap button spanning both dropdowns
    swp_x1 = px1 + p_pad + dd_w + 14
    swp_x2 = px2 - p_pad
    draw.rounded_rectangle([swp_x1, dd1_y1, swp_x2, dd2_y1 + dd_h], radius=3, fill=C_ELEVATED, outline=C_RULE, width=2)
    sx_c = (swp_x1 + swp_x2) // 2
    sy_c = (dd1_y1 + dd2_y1 + dd_h) // 2
    draw.line([sx_c - 6, sy_c - 12, sx_c - 6, sy_c + 12], fill=C_SECONDARY, width=3)
    draw.line([sx_c + 6, sy_c - 12, sx_c + 6, sy_c + 12], fill=C_SECONDARY, width=3)

    # Row 5: Quick Convert
    qc_y1 = cp_y1 + cp_h
    qc_h = 128
    draw.line([px1, qc_y1 + qc_h, px2, qc_y1 + qc_h], fill=C_RULE, width=2)
    draw.text((px1 + p_pad, qc_y1 + 20), "QUICK CONVERT", font=f_pop_label, fill=C_SECONDARY)

    qbox_y1 = qc_y1 + 52
    qbox_h = 54
    q_copy_w = 50
    q_eq_w = 28
    q_field_w = (px2 - px1 - p_pad * 2 - q_copy_w - q_eq_w - 24) // 2

    draw.rounded_rectangle([px1 + p_pad, qbox_y1, px1 + p_pad + q_field_w, qbox_y1 + qbox_h], radius=3, fill=C_ELEVATED, outline=C_RULE, width=2)
    draw.text((px1 + p_pad + 16, qbox_y1 + 17), "100", font=f_pop_qc, fill=C_INK)
    draw.text((px1 + p_pad + q_field_w - 58, qbox_y1 + 19), "GBP", font=f_pop_pill, fill=C_MUTED)

    eq_x = px1 + p_pad + q_field_w + 11
    draw.text((eq_x, qbox_y1 + 16), "=", font=f_pop_qc, fill=C_MUTED)

    q2_x1 = eq_x + q_eq_w
    draw.rounded_rectangle([q2_x1, qbox_y1, q2_x1 + q_field_w, qbox_y1 + qbox_h], radius=3, fill=C_ELEVATED, outline=C_RULE, width=2)
    draw.text((q2_x1 + 16, qbox_y1 + 17), "127", font=f_pop_qc, fill=C_INK)
    draw.text((q2_x1 + q_field_w - 56, qbox_y1 + 19), "USD", font=f_pop_pill, fill=C_MUTED)

    cpb_x1 = px2 - p_pad - q_copy_w
    draw.rounded_rectangle([cpb_x1, qbox_y1, px2 - p_pad, qbox_y1 + qbox_h], radius=3, fill=C_ELEVATED, outline=C_RULE, width=2)
    draw.rectangle([cpb_x1 + 16, qbox_y1 + 16, cpb_x1 + 32, qbox_y1 + 36], outline=C_MUTED, width=2)

    # Row 6: Footer
    ft_y1 = qc_y1 + qc_h
    ft_text = "RATES: EXCHANGERATE-API"
    ft_b = draw.textbbox((0, 0), ft_text, font=f_pop_pill)
    draw.text((px2 - p_pad - (ft_b[2] - ft_b[0]), ft_y1 + (ft_h - 14) // 2), ft_text, font=f_pop_pill, fill=C_MUTED)

    # ---------------- CURSOR & HOVER TOOLTIPS ON STOREFRONT ----------------
    p1_x, p1_y, p1_w, p1_card_x = price_boxes[0]  # Studio Desk Lamp
    p2_x, p2_y, p2_w, p2_card_x = price_boxes[1]  # Braun Wall Clock

    cur_start = (s_left + 320.0, grid_top + 340.0)
    cur_p1 = (p1_x + p1_w * 0.52, p1_y + 18.0)
    cur_p2 = (p2_x + p2_w * 0.52, p2_y + 18.0)

    cursor_alpha = 0.0
    cx, cy = cur_start
    tip1_alpha, tip1_yoff = 0.0, 6.0
    tip2_alpha, tip2_yoff = 0.0, 6.0

    if 1.25 <= t < 1.95:
        u = ease_in_out((t - 1.25) / 0.70)
        cursor_alpha = clamp01((t - 1.25) / 0.20)
        cx = lerp(cur_start[0], cur_p1[0], u)
        cy = lerp(cur_start[1], cur_p1[1], u)
    elif 1.95 <= t < 3.15:
        cursor_alpha = 1.0
        cx, cy = cur_p1
        if t < 2.13:
            u = ease_in_out((t - 1.95) / 0.18)
            tip1_alpha = u
            tip1_yoff = lerp(6.0, 0.0, u)
        elif t < 2.95:
            tip1_alpha = 1.0
            tip1_yoff = 0.0
        else:
            u = ease_in_out((t - 2.95) / 0.20)
            tip1_alpha = 1.0 - u
            tip1_yoff = lerp(0.0, 6.0, u)
    elif 3.15 <= t < 3.80:
        u = ease_in_out((t - 3.15) / 0.65)
        cursor_alpha = 1.0
        cx = lerp(cur_p1[0], cur_p2[0], u)
        cy = lerp(cur_p1[1], cur_p2[1], u)
    elif 3.80 <= t < 5.05:
        cx, cy = cur_p2
        cursor_alpha = 1.0 if t < 4.85 else 1.0 - ease_in_out((t - 4.85) / 0.20)
        if t < 3.98:
            u = ease_in_out((t - 3.80) / 0.18)
            tip2_alpha = u
            tip2_yoff = lerp(6.0, 0.0, u)
        elif t < 4.85:
            tip2_alpha = 1.0
            tip2_yoff = 0.0
        else:
            u = ease_in_out((t - 4.85) / 0.20)
            tip2_alpha = 1.0 - u
            tip2_yoff = lerp(0.0, 6.0, u)

    draw_tooltip(
        img,
        p1_x + p1_w // 2,
        p1_card_x + 16,
        p1_y - 10,
        "GBP 49",
        tip1_alpha,
        tip1_yoff,
        f_tip,
    )
    draw_tooltip(
        img,
        p2_x + p2_w // 2,
        p2_card_x + 16,
        p2_y - 10,
        "GBP 129.95",
        tip2_alpha,
        tip2_yoff,
        f_tip,
    )
    draw_cursor(img, cx, cy, cursor_alpha)

    return img.resize((OUT_W, OUT_H), Image.Resampling.LANCZOS)


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate ExChangeIt header demo GIF.")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT_GIF)
    parser.add_argument("--save-stills", type=Path, default=None)
    args = parser.parse_args()

    raw_icon = Image.open(ICON_PATH).convert("RGBA")
    icon_small = raw_icon.resize((34, 34), Image.Resampling.LANCZOS)
    icon_popup = raw_icon.resize((32, 32), Image.Resampling.LANCZOS)

    args.out.parent.mkdir(parents=True, exist_ok=True)
    if args.save_stills:
        args.save_stills.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory() as tmpdir:
        frames_dir = Path(tmpdir)
        for i in range(TOTAL_FRAMES):
            frame = render_frame(i, icon_small, icon_popup)
            frame.save(frames_dir / f"frame_{i:04d}.png")
            if args.save_stills:
                if i == 2:
                    frame.save(args.save_stills / "still_before.png")
                elif i == int(2.5 * FPS):
                    frame.save(args.save_stills / "still_tooltip_1.png")
                elif i == int(4.4 * FPS):
                    frame.save(args.save_stills / "still_tooltip_2.png")

        palette_path = frames_dir / "palette.png"
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-framerate",
                str(FPS),
                "-i",
                str(frames_dir / "frame_%04d.png"),
                "-vf",
                "palettegen=stats_mode=diff:max_colors=128",
                str(palette_path),
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-framerate",
                str(FPS),
                "-i",
                str(frames_dir / "frame_%04d.png"),
                "-i",
                str(palette_path),
                "-lavfi",
                "paletteuse=dither=none",
                "-loop",
                "0",
                str(args.out),
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )

    print(f"Generated {args.out} ({args.out.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
