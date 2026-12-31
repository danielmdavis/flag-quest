"""Cuts each flag out of its photo for the little icon in the gallery chart. Only flags VEXIL has no image for need one.
Usage: python3 scripts/icons.py   (needs Pillow)
Reads data/icons.json: { "<photo id>-icon<the flag's place in the photo's list, from 0>": [left, top, right, bottom, turn] }
Edges are tenths of the photo; turn is degrees counterclockwise, for flags hung sideways."""
import json
from pathlib import Path
from PIL import Image, ImageOps

DATA = Path(__file__).resolve().parent.parent / "data"

for key, (left, top, right, bottom, turn) in json.loads((DATA / "icons.json").read_text()).items():
    photo = Image.open(DATA / "photos" / f"{key.rsplit('-icon', 1)[0]}-large.jpg").convert("RGB")
    w, h = photo.width / 10, photo.height / 10
    flag = photo.crop((round(left * w), round(top * h), round(right * w), round(bottom * h))).rotate(turn, expand=True)
    icon = ImageOps.fit(ImageOps.autocontrast(flag, cutoff=1, preserve_tone=True), (180, 120), Image.LANCZOS)
    icon.save(DATA / "photos" / f"{key}.jpg", quality=88)
