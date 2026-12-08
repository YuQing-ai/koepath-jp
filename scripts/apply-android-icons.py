# Copies KoePath generated icons into Capacitor Android mipmap-* folders & enables usesCleartextTraffic
import os
import re
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_ICON = os.path.join(ROOT, "web", "public", "icons", "icon-512.png")
SRC_MASK = os.path.join(ROOT, "web", "public", "icons", "icon-maskable-512.png")
RES_DIR = os.path.join(ROOT, "mobile-android", "android", "app", "src", "main", "res")
MANIFEST = os.path.join(ROOT, "mobile-android", "android", "app", "src", "main", "AndroidManifest.xml")

SIZES = {
    "mipmap-mdpi": 48,
    "mipmap-hdpi": 72,
    "mipmap-xhdpi": 96,
    "mipmap-xxhdpi": 144,
    "mipmap-xxxhdpi": 192,
}

FG_SIZES = {
    "mipmap-mdpi": 108,
    "mipmap-hdpi": 162,
    "mipmap-xhdpi": 216,
    "mipmap-xxhdpi": 324,
    "mipmap-xxxhdpi": 432,
}

def main():
    if not os.path.isdir(RES_DIR):
        print("Android res dir not found, skipping.")
        return
    base = Image.open(SRC_ICON).convert("RGBA")
    mask_base = Image.open(SRC_MASK).convert("RGBA")
    for folder, px in SIZES.items():
        d = os.path.join(RES_DIR, folder)
        if not os.path.isdir(d):
            continue
        resized = base.resize((px, px), Image.Resampling.LANCZOS)
        resized.save(os.path.join(d, "ic_launcher.png"))
        resized.save(os.path.join(d, "ic_launcher_round.png"))
    for folder, px in FG_SIZES.items():
        d = os.path.join(RES_DIR, folder)
        if not os.path.isdir(d):
            continue
        fg = mask_base.resize((px, px), Image.Resampling.LANCZOS)
        fg.save(os.path.join(d, "ic_launcher_foreground.png"))

    # Ensure AndroidManifest allows local LAN HTTP streaming + microphone + notifications
    if os.path.isfile(MANIFEST):
        with open(MANIFEST, "r", encoding="utf-8") as f:
            xml = f.read()
        if "usesCleartextTraffic" not in xml:
            xml = xml.replace("<application", '<application\n        android:usesCleartextTraffic="true"', 1)
        perms = [
            "android.permission.INTERNET",
            "android.permission.ACCESS_NETWORK_STATE",
            "android.permission.RECORD_AUDIO",
            "android.permission.POST_NOTIFICATIONS",
            "android.permission.SCHEDULE_EXACT_ALARM",
        ]
        for p in perms:
            if p not in xml:
                xml = xml.replace("</manifest>", f'    <uses-permission android:name="{p}" />\n</manifest>')
        with open(MANIFEST, "w", encoding="utf-8") as f:
            f.write(xml)
    print("Applied KoePath icons & LAN/Mic/Notification permissions to Android project.")

if __name__ == "__main__":
    main()
