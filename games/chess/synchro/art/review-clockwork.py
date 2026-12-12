"""Compose the saved original and unwarped views of the production GLB."""

from argparse import ArgumentParser
from pathlib import Path
import shutil
from PIL import Image, ImageDraw, ImageFont, ImageOps

ART = Path(__file__).resolve().parent
parser = ArgumentParser()
parser.add_argument("studio", type=Path, help="directory produced by photograph-clockwork.py")
args = parser.parse_args()
studio = args.studio.resolve()
preferred_fonts = [
    "/System/Library/Fonts/Supplemental/Arial.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
]
font_path = next((f for f in preferred_fonts if Path(f).is_file()), "DejaVuSans.ttf")
font = ImageFont.truetype(font_path, 31)
paper = (235, 226, 209)
ink = (57, 32, 29)


def plate(items, destination):
    width, height = 1680, 622
    band = 68
    result = Image.new("RGB", (width + 48, 24 + len(items) * (band + height + 12)), paper)
    draw = ImageDraw.Draw(result)
    for i, (path, title) in enumerate(items):
        top = 20 + i * (band + height + 12)
        draw.text((24, top + 8), title, font=font, fill=ink)
        with Image.open(path) as source:
            image = ImageOps.contain(source.convert("RGB"), (width, height), Image.Resampling.LANCZOS)
        result.paste(image, ((result.width - image.width) // 2, top + band))
    result.save(destination, quality=93, method=6)


shutil.copyfile(studio / "front.webp", ART / "studio.webp")
plate(
    [
        (ART / "references/2026-12-10-revision/01-front.png", "Синхрон · оригинал ImageGen"),
        (ART / "model-studies/03-before-escapement.webp", "Предыдущий игровой GLB · фасад"),
        (studio / "front.webp", "Обновлённый игровой GLB · фасад"),
    ],
    ART / "comparison.webp",
)
plate(
    [
        (studio / "side.webp", "Профиль · толщина колеса и корпуса"),
        (studio / "reverse.webp", "Оборот"),
        (studio / "board.webp", "Игровая высота"),
    ],
    ART / "model-views.webp",
)
