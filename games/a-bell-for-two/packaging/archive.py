"""Build the portable ZIP with stable entry order, permissions and timestamps."""
from pathlib import Path
from shutil import copyfile
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / ".qa" / "portable"
FILES = [
    (OUT / "A Bell for Two.html", "A Bell for Two.html"),
    (ROOT / "packaging" / "PLAY.txt", "PLAY.txt"),
    (ROOT / "packaging" / "launch.py", "launch.py"),
    (ROOT / "voice-src" / "README.md", "licenses/voice-models.md"),
]
FILES.extend(
    (path, "licenses/" + path.name)
    for path in sorted((ROOT / "assets" / "ui").glob("*.txt"))
)

with ZipFile(OUT / "A Bell for Two - Playtest.zip", "w") as archive:
    for source, name in FILES:
        entry = ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
        entry.create_system = 3
        entry.external_attr = 0o100644 << 16
        archive.writestr(entry, source.read_bytes(), compress_type=ZIP_DEFLATED, compresslevel=6)

# Keep a directly downloadable copy alongside the hosted game.
web = ROOT / "dist" / "downloads"
web.mkdir(exist_ok=True)
copyfile(OUT / "A Bell for Two - Playtest.zip", web / "a-bell-for-two.zip")
