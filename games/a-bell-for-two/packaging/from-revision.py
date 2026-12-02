"""Reproduce the game and transfer archive from a committed Git revision."""
import argparse
import os
from pathlib import Path
import shutil
import subprocess
import tarfile
import tempfile

package = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("revision", nargs="?", default="HEAD")
args = parser.parse_args()
revision = subprocess.check_output(
    ["git", "rev-parse", "--verify", "--end-of-options", args.revision + "^{commit}"],
    cwd=package, text=True,
).strip()
out = package / ".qa" / "releases" / revision
out.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory(dir=out, prefix="source-") as temporary:
    work = Path(temporary)
    archive = work / "source.tar"
    subprocess.run(
        ["git", "archive", "--format=tar", "-o", str(archive), revision, "--", "."],
        cwd=package, check=True,
    )
    with tarfile.open(archive) as source:
        source.extractall(path=work, filter="data")
    archive.unlink()
    subprocess.run(["node", "build.mjs"], cwd=work, check=True,
                   env={**os.environ, "BELL_BUILD_REVISION": revision})
    subprocess.run(["python3", "packaging/archive.py"], cwd=work, check=True)
    for label, src in (("dist", work / "dist"), ("portable", work / ".qa" / "portable")):
        dest = out / label
        if dest.exists():
            shutil.rmtree(dest)
        shutil.move(src, dest)
print(out)
