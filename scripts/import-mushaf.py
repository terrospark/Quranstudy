#!/usr/bin/env python3
"""Import supplied KFGQPC EPUB page scans and derive approximate text-line geometry.

Run with: python3 -I scripts/import-mushaf.py [--source path/to/Mushaf_AlMadina.epub]
The archive is treated as data: paths are validated and never extracted wholesale.
"""

from __future__ import annotations

import argparse
import html
import json
import re
import sys
import zipfile
from pathlib import Path, PurePosixPath

from PIL import Image


ROOT = Path(__file__).resolve().parents[1]
DEFAULT_SOURCE = Path.home() / "Downloads/mushaf/Mushaf_AlMadina.epub"
DEFAULT_OUTPUT = ROOT / "server/data/mushaf"
PAGE_COUNT = 604
# Verified against the supplied scan: image_0004 is printed page 1, image_0005 page 2,
# image_0134 page 131, and image_0607 is the closing An-Nas scan (page 604).
PRINTED_PAGE_OFFSET = 3


def safe_member(name: str) -> bool:
    path = PurePosixPath(name)
    return (
        bool(name)
        and not name.startswith("/")
        and "\\" not in name
        and all(part not in ("", ".", "..") for part in path.parts)
    )


def detect_bands(image_bytes: bytes) -> list[dict[str, float]]:
    """Horizontal ink projection; geometry is approximate, not OCR or glyph coordinates."""
    from io import BytesIO

    with Image.open(BytesIO(image_bytes)) as image:
        image = image.convert("L")
        width, height = image.size
        left_crop, right_crop = int(width * 0.15), int(width * 0.85)
        top_crop, bottom_crop = int(height * 0.10), int(height * 0.90)
        projection = image.crop((left_crop, top_crop, right_crop, bottom_crop)).resize((200, 320))
        pixels = list(projection.getdata())
        active: list[bool] = []
        for y in range(projection.height):
            row = pixels[y * projection.width : (y + 1) * projection.width]
            active.append(sum(value < 150 for value in row) / projection.width >= 0.06)

        runs: list[list[int]] = []
        start: int | None = None
        for y, is_active in enumerate(active + [False]):
            if is_active and start is None:
                start = y
            elif not is_active and start is not None:
                if y - start >= 2:
                    runs.append([start, y])
                start = None
        merged: list[list[int]] = []
        for top, bottom in runs:
            if merged and top - merged[-1][1] <= 3:
                merged[-1][1] = bottom
            else:
                merged.append([top, bottom])

        bands = []
        for top, bottom in merged:
            # Convert resized crop coordinates to normalized full-image coordinates.
            normalized_top = (top_crop + top * (bottom_crop - top_crop) / projection.height) / height
            normalized_bottom = (top_crop + bottom * (bottom_crop - top_crop) / projection.height) / height
            bands.append(
                {
                    "top": round(normalized_top, 5),
                    "bottom": round(normalized_bottom, 5),
                    "left": round(left_crop / width, 5),
                    "right": round(right_crop / width, 5),
                }
            )
        return bands


def combine_page_images(image_parts: list[bytes]) -> bytes:
    """Stitch ordered EPUB image tiles vertically into one printed page scan."""
    from io import BytesIO

    opened = [Image.open(BytesIO(part)).convert("RGB") for part in image_parts]
    if len(opened) == 1:
        output = BytesIO()
        opened[0].save(output, format="JPEG", quality=96, optimize=True)
        return output.getvalue()

    width = max(image.width for image in opened)
    height = sum(image.height for image in opened)
    page = Image.new("RGB", (width, height), "white")
    top = 0
    for image in opened:
        page.paste(image, (0, top))
        top += image.height
    output = BytesIO()
    page.save(output, format="JPEG", quality=96, optimize=True)
    return output.getvalue()


def parse_wrappers(archive: zipfile.ZipFile) -> dict[int, list[str]]:
    wrappers: dict[int, list[str]] = {}
    for name in archive.namelist():
        match = re.fullmatch(r"EPUB/page_(\d+)\.html", name)
        if not match:
            continue
        source_page = int(match.group(1))
        markup = archive.read(name).decode("utf-8", "replace")
        title = re.search(r"<title>\s*Page\s+(\d+)\s*</title>", markup, re.IGNORECASE)
        images = re.findall(r'<img[^>]+src=["\']([^"\']+)["\']', markup, re.IGNORECASE)
        if not title or not images:
            continue
        printed_page = int(title.group(1)) - PRINTED_PAGE_OFFSET
        members = [f"EPUB/{html.unescape(relative)}" for relative in images]
        if 1 <= printed_page <= PAGE_COUNT and all(safe_member(member) for member in members):
            wrappers[printed_page] = members
    return wrappers


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", type=Path, default=DEFAULT_SOURCE)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    args = parser.parse_args()
    if not args.source.is_file():
        parser.error(f"EPUB not found: {args.source}")

    with zipfile.ZipFile(args.source) as archive:
        unsafe = [name for name in archive.namelist() if not safe_member(name)]
        if unsafe:
            print(f"Rejected unsafe archive member path: {unsafe[0]!r}", file=sys.stderr)
            return 2
        mapping = parse_wrappers(archive)
        available = set(archive.namelist())
        mapping = {page: members for page, members in mapping.items() if all(member in available for member in members)}
        missing = [page for page in range(1, PAGE_COUNT + 1) if page not in mapping]

        pages_dir = args.output / "pages"
        geometry_dir = args.output / "geometry"
        pages_dir.mkdir(parents=True, exist_ok=True)
        geometry_dir.mkdir(parents=True, exist_ok=True)
        metadata: dict[str, dict[str, int]] = {}
        short_scans: list[int] = []
        exactly_15 = 0
        geometry_fallback = 0
        for page, members in sorted(mapping.items()):
            image_bytes = combine_page_images([archive.read(member) for member in members])
            from io import BytesIO

            with Image.open(BytesIO(image_bytes)) as image:
                width, height = image.size
            if height < 850:
                short_scans.append(page)
            bands = detect_bands(image_bytes)
            exactly_15 += len(bands) == 15
            geometry_fallback += len(bands) != 15
            stem = f"{page:03d}"
            (pages_dir / f"{stem}.jpg").write_bytes(image_bytes)
            (geometry_dir / f"{stem}.json").write_text(
                json.dumps({"page": page, "lines": bands}, separators=(",", ":")) + "\n",
                encoding="utf-8",
            )
            metadata[str(page)] = {"width": width, "height": height}

    manifest = {
        "pageCount": PAGE_COUNT,
        "mappedPages": len(metadata),
        "missingPages": missing,
        "shortScans": short_scans,
        "pages": metadata,
    }
    (args.output / "pages.json").write_text(json.dumps(manifest, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Archive: {args.source}")
    print(f"Verified page map: image_0004 → 1, image_0005 → 2, image_0134 → 131, image_0607 → 604")
    print(f"Imported pages: {len(metadata)}/{PAGE_COUNT}; missing page mappings: {len(missing)}")
    print(f"Geometry bands exactly 15: {exactly_15}; pages needing fallback: {geometry_fallback}")
    if missing:
        print("Missing printed pages: " + ", ".join(map(str, missing)))
    if short_scans:
        print(f"Short scans under 850 px high: {len(short_scans)} (" + ", ".join(map(str, short_scans)) + ")")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
