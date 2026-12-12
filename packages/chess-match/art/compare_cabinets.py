"""Make the repository comparison plates from the original and the re-imported cabinet set."""
import argparse
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('game')
parser.add_argument('views', type=Path)
args = parser.parse_args()
art = Path(__file__).resolve().parents[3] / 'games/chess' / args.game / 'art'
workshop = json.loads((art / 'workshop.json').read_text())
try:
    font = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf', 25)
except OSError:
    font = ImageFont.truetype('DejaVuSans.ttf', 25)


def plate(title_paths, destination):
    rows = []
    for title, path in title_paths:
        with Image.open(path) as source:
            photo = source.convert('RGB')
        photo.thumbnail((1440, 640), Image.Resampling.LANCZOS)
        row = Image.new('RGB', (1440, photo.height + 48), '#26352e')
        row.paste(photo, ((1440 - photo.width) // 2, 48))
        ImageDraw.Draw(row).text((24, 9), title, font=font, fill='#eee9da')
        rows.append(row)
    result = Image.new('RGB', (1440, sum(row.height for row in rows)), '#26352e')
    y = 0
    for row in rows:
        result.paste(row, (0, y))
        y += row.height
    result.save(art / destination, quality=92, method=6)


plate([('Оригинал ImageGen', art / workshop['reference']), ('Предыдущие игровые фигуры', art / workshop['previous']),
       ('Новый игровой GLB, общий масштаб', args.views / 'front.webp')], 'comparison.webp')
plate([('Фасад', args.views / 'front.webp'), ('Сбоку', args.views / 'side.webp'),
       ('С тыльной стороны', args.views / 'back.webp'), ('Высота игровой камеры', args.views / 'high.webp')], 'model-views.webp')
