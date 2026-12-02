"""Package the playable single-file edition, launcher and attribution."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / ".qa" / "portable"

with ZipFile(OUT / "A Bell for Two - Playtest.zip", "w", ZIP_DEFLATED, compresslevel=6) as archive:
    for name in ("PLAY.txt", "launch.py"):
        archive.write(ROOT / "packaging" / name, name)
    archive.write(OUT / "A Bell for Two.html", "A Bell for Two.html")
    for path in sorted((ROOT / "assets" / "ui").glob("*.txt")):
        archive.write(path, "licenses/" + path.name)
    if (ROOT / "voice-src" / "README.md").exists():
        archive.write(ROOT / "voice-src" / "README.md", "licenses/voice-models.md")
