"""Rebuild the four scene plates and three individual portraits from their lossless masters."""
from pathlib import Path
from PIL import Image

HERE = Path(__file__).resolve().parent
DESTINATION = HERE.parent / 'assets' / 'illustrations'


def export(name, image):
    image.convert('RGB').save(DESTINATION / f'{name}.webp', quality=90, method=6)


if __name__ == '__main__':
    DESTINATION.mkdir(parents=True, exist_ok=True)
    for path in sorted((HERE / 'masters').glob('*.webp')):
        with Image.open(path) as plate:
            if path.stem == 'portraits':
                width, height = plate.size
                for index, name in enumerate(('lida', 'dora', 'ilya')):
                    left = round(index * width / 3) + 5
                    right = round((index + 1) * width / 3) - 5
                    export(name, plate.crop((left, 0, right, height)))
            else:
                export(path.stem, plate)
