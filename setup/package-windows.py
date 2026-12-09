"""Build the Windows x64 distribution from the Studio source checkout.

Usage: python setup/package-windows.py <output.zip>
Place the Steppe/CodecOPSD archives from the runtime manifest in setup/bundles/
and the Windows x64 Rust executable in tools/frame-inspect/ first.
"""

import argparse
import hashlib
import json
from pathlib import Path
import struct
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile


ROOT = Path(__file__).resolve().parents[1]
FRAME_INSPECT = "tools/frame-inspect/tela-frame-inspect.exe"


def tracked_sources():
    records = subprocess.check_output(["git", "ls-files", "--stage", "-z"], cwd=ROOT)
    sources = []
    for record in records.decode("utf-8").split("\0"):
        if not record:
            continue
        entry, name = record.split("\t", 1)
        mode, _, stage = entry.split()
        if stage != "0" or mode not in {"100644", "100755"}:
            raise ValueError(f"Expected a regular, resolved source file: {name}")
        source = ROOT / name
        if source.is_symlink() or not source.resolve().is_relative_to(ROOT):
            raise ValueError(f"Source file resolves outside the checkout: {name}")
        sources.append(name)
    return sources


def frame_inspector():
    path = ROOT / FRAME_INSPECT
    if not path.is_file():
        raise FileNotFoundError(f"Build or copy the Windows x64 frame inspector to {FRAME_INSPECT}")
    data = path.read_bytes()
    if len(data) >= 64 and data.startswith(b"MZ"):
        pe = struct.unpack_from("<I", data, 60)[0]
        if data[pe:pe + 6] == b"PE\0\0d\x86":
            return data
    raise ValueError(f"Expected a Windows x64 executable: {FRAME_INSPECT}")


def package(output):
    inspector = frame_inspector()
    manifest = json.loads((ROOT / "setup/runtime-manifest.json").read_text(encoding="utf-8"))
    bundles = {f"setup/bundles/{item['archive']}": item["sha256"]
               for item in manifest["packages"].values() if item.get("bundled")}
    sources = tracked_sources()
    output = output.resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix="tela-package-", dir=output.parent) as temp:
        archive = Path(temp) / "windows.zip"
        with ZipFile(archive, "w", compression=ZIP_DEFLATED) as zip_file:
            for name in sources:
                zip_file.write(ROOT / name, name)
            for name, expected in bundles.items():
                data = (ROOT / name).read_bytes()
                if hashlib.sha256(data).hexdigest() != expected:
                    raise ValueError(f"Runtime bundle SHA-256 mismatch: {name}")
                zip_file.writestr(name, data, compress_type=ZIP_STORED)
            zip_file.writestr(FRAME_INSPECT, inspector)
        with ZipFile(archive) as zip_file:
            if zip_file.testzip() is not None or zip_file.read(FRAME_INSPECT) != inspector:
                raise ValueError("Could not verify the package and bundled frame inspector")
        archive.replace(output)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="Windows distribution ZIP path")
    package(parser.parse_args().output)
