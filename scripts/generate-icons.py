# Generates crisp KoePath (声道) icons for Electron (.ico/.png), PWA (192/512/maskable/apple-touch), and Tray
import math
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB_ICONS = os.path.join(ROOT, "web", "public", "icons")
DESKTOP_ASSETS = os.path.join(ROOT, "desktop", "assets")
os.makedirs(WEB_ICONS, exist_ok=True)
os.makedirs(DESKTOP_ASSETS, exist_ok=True)


def draw_icon(size: int, maskable: bool = False) -> Image.Image:
    scale = 4
    S = size * scale
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # Diagonal indigo -> pine teal gradient background
    bg = Image.new("RGBA", (S, S), (15, 41, 66, 255))
    bpx = bg.load()
    for y in range(S):
        fy = y / max(1, S - 1)
        for x in range(S):
            fx = x / max(1, S - 1)
            t = 0.55 * fx + 0.45 * fy
            # #0F2942 -> #164463 -> #0F766E
            if t < 0.55:
                u = t / 0.55
                r = int(15 + (22 - 15) * u)
                g = int(41 + (68 - 41) * u)
                b = int(66 + (99 - 66) * u)
            else:
                u = (t - 0.55) / 0.45
                r = int(22 + (15 - 22) * u)
                g = int(68 + (118 - 68) * u)
                b = int(99 + (110 - 99) * u)
            bpx[x, y] = (r, g, b, 255)

    if maskable:
        img.paste(bg, (0, 0))
    else:
        mask = Image.new("L", (S, S), 0)
        mdraw = ImageDraw.Draw(mask)
        radius = int(S * 0.23)
        pad = int(S * 0.02)
        mdraw.rounded_rectangle([pad, pad, S - pad, S - pad], radius=radius, fill=255)
        img.paste(bg, (0, 0), mask)

    draw = ImageDraw.Draw(img)

    # Subtle warm gold/washi outer ring
    cx, cy = S // 2, S // 2
    ring_r = int(S * (0.31 if maskable else 0.37))
    ring_w = max(2, int(S * 0.016))
    draw.ellipse(
        [cx - ring_r, cy - ring_r, cx + ring_r, cy + ring_r],
        outline=(153, 246, 228, 125),
        width=ring_w,
    )

    # Dynamic acoustic sound-wave bars forming a torii/rising path silhouette
    bars = [0.22, 0.40, 0.62, 0.80, 0.52, 0.72, 0.36]
    total_w = S * (0.44 if maskable else 0.52)
    bar_w = total_w / (len(bars) * 1.75)
    gap = bar_w * 0.75
    start_x = cx - total_w / 2 + bar_w * 0.35
    max_h = S * (0.34 if maskable else 0.42)

    for i, bh in enumerate(bars):
        x0 = start_x + i * (bar_w + gap)
        x1 = x0 + bar_w
        h = max_h * bh
        y0 = cy - h / 2 + (S * 0.015)
        y1 = cy + h / 2 + (S * 0.015)
        color = (245, 158, 11, 255) if i == 3 else (247, 245, 240, 248)
        if i in (2, 5):
            color = (153, 246, 228, 255)
        draw.rounded_rectangle([x0, y0, x1, y1], radius=bar_w / 2, fill=color)

    # Top vermilion/amber hanko accent dot
    dot_r = int(S * (0.045 if maskable else 0.055))
    dot_x = int(cx + ring_r * 0.72)
    dot_y = int(cy - ring_r * 0.72)
    draw.ellipse(
        [dot_x - dot_r, dot_y - dot_r, dot_x + dot_r, dot_y + dot_r],
        fill=(245, 158, 11, 255),
        outline=(255, 255, 255, 210),
        width=max(1, int(S * 0.01)),
    )

    return img.resize((size, size), Image.Resampling.LANCZOS)


def main():
    icon_512 = draw_icon(512, maskable=False)
    icon_512.save(os.path.join(WEB_ICONS, "icon-512.png"))
    icon_512.save(os.path.join(DESKTOP_ASSETS, "icon.png"))

    icon_192 = draw_icon(192, maskable=False)
    icon_192.save(os.path.join(WEB_ICONS, "icon-192.png"))

    icon_180 = draw_icon(180, maskable=False)
    icon_180.save(os.path.join(WEB_ICONS, "apple-touch-icon.png"))

    icon_mask = draw_icon(512, maskable=True)
    icon_mask.save(os.path.join(WEB_ICONS, "icon-maskable-512.png"))

    icon_32 = draw_icon(32, maskable=False)
    icon_32.save(os.path.join(WEB_ICONS, "favicon-32.png"))
    icon_32.save(os.path.join(DESKTOP_ASSETS, "tray.png"))

    icon_512.save(
        os.path.join(DESKTOP_ASSETS, "icon.ico"),
        format="ICO",
        sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
    )
    print("Generated all KoePath icons successfully.")


if __name__ == "__main__":
    main()
