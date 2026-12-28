#!/usr/bin/env python3
"""Convert CARD-ART images to WebP (lossy q85) and remove the originals.

Re-run this whenever new PNG/JPG scans are dropped into
``game-core/src/data/CARD-ART``: it converts each PNG/JPG/JPEG to a
same-stem ``.webp``, verifies the output (format + dimensions), and only
then deletes the original. Files whose stem already has a ``.webp`` are
skipped. When several formats share a stem (e.g. ``CA-001.png`` +
``CA-001.jpg``) the PNG is the conversion source and a single
``.webp`` is produced.

Usage (from the repo root, requires Pillow):
    python tools/convert-card-art-to-webp.py [--dry-run] [--keep-originals]
                                             [--quality 85] [--dir PATH]
"""

import argparse
import os
import sys
from collections import defaultdict

from PIL import Image

SOURCE_EXTS = (".png", ".jpg", ".jpeg")
# Preferred conversion source when several files share a stem.
SOURCE_PRIORITY = {".png": 0, ".jpg": 1, ".jpeg": 2}


def group_by_stem(directory: str) -> dict[str, list[str]]:
    groups: dict[str, list[str]] = defaultdict(list)
    for name in os.listdir(directory):
        stem, ext = os.path.splitext(name)
        if ext.lower() in SOURCE_EXTS:
            groups[stem.upper()].append(name)
    return groups


def convert_image(src_path: str, tmp_path: str, quality: int) -> tuple[int, int]:
    """Save src as WebP at tmp_path. Returns (width, height)."""
    with Image.open(src_path) as im:
        im.load()
        size = im.size
        animated = getattr(im, "n_frames", 1) > 1
        if im.mode == "P":
            im = im.convert("RGBA" if "transparency" in im.info else "RGB")
        elif im.mode not in ("RGB", "RGBA"):
            im = im.convert("RGBA" if "A" in im.getbands() else "RGB")
        kwargs = dict(quality=quality, method=6)
        if animated:
            kwargs["save_all"] = True
        im.save(tmp_path, "WEBP", **kwargs)
    return size


def verify_webp(path: str, expected_size: tuple[int, int]) -> None:
    with Image.open(path) as im:
        im.load()
        if im.format != "WEBP":
            raise ValueError(f"not a WebP file: {path}")
        if im.size != expected_size:
            raise ValueError(f"dimension mismatch: {path} is {im.size}, expected {expected_size}")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--quality", type=int, default=85, help="lossy WebP quality (default 85)")
    parser.add_argument("--dry-run", action="store_true", help="report only; convert and delete nothing")
    parser.add_argument("--keep-originals", action="store_true", help="keep PNG/JPG files after conversion")
    parser.add_argument(
        "--dir",
        default=os.path.join(os.path.dirname(__file__), "..", "game-core", "src", "data", "CARD-ART"),
        help="CARD-ART directory (default: relative to this script)",
    )
    args = parser.parse_args()
    directory = os.path.abspath(args.dir)

    groups = group_by_stem(directory)
    converted = skipped = failed = 0
    bytes_before = bytes_after = 0
    failures: list[str] = []

    for stem in sorted(groups):
        names = sorted(groups[stem], key=lambda n: SOURCE_PRIORITY[os.path.splitext(n)[1].lower()])
        src_name = names[0]
        src_stem = os.path.splitext(src_name)[0]
        dst_path = os.path.join(directory, src_stem + ".webp")
        if os.path.exists(dst_path):
            skipped += 1
            print(f"SKIP {src_name}: {src_stem}.webp already exists")
            continue

        src_path = os.path.join(directory, src_name)
        if args.dry_run:
            converted += 1
            bytes_before += sum(os.path.getsize(os.path.join(directory, n)) for n in names)
            dup = f" (also: {', '.join(names[1:])})" if len(names) > 1 else ""
            print(f"WOULD CONVERT {src_name} -> {src_stem}.webp{dup}")
            continue

        tmp_path = dst_path + ".tmp.webp"
        try:
            size = convert_image(src_path, tmp_path, args.quality)
            verify_webp(tmp_path, size)
            os.replace(tmp_path, dst_path)
        except Exception as exc:  # keep originals, continue with the rest
            failed += 1
            failures.append(f"{src_name}: {exc}")
            if os.path.exists(tmp_path):
                os.remove(tmp_path)
            print(f"FAIL {src_name}: {exc}")
            continue

        converted += 1
        bytes_before += sum(os.path.getsize(os.path.join(directory, n)) for n in names)
        bytes_after += os.path.getsize(dst_path)
        if not args.keep_originals:
            for name in names:
                os.remove(os.path.join(directory, name))
        if len(names) > 1:
            print(f"MERGED {len(names)} files ({', '.join(names)}) -> {src_stem}.webp")

    print(f"\nconverted={converted} skipped={skipped} failed={failed}")
    if args.dry_run:
        print("dry run: nothing was converted or deleted")
    else:
        remaining = sum(
            os.path.getsize(os.path.join(directory, n))
            for n in os.listdir(directory)
            if n.lower().endswith((".webp",) + SOURCE_EXTS)
        )
        print(f"originals removed: {bytes_before / 1e6:.2f} MB -> replaced by {bytes_after / 1e6:.2f} MB of WebP")
        print(f"CARD-ART directory now: {remaining / 1e6:.2f} MB")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
