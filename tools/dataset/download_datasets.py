"""Resume-safe, checksum-verified pilot dataset downloader (Phase 6D).

Downloads:
1. Official Mendeley Data `tp95cdvgm8/1` (`CC BY 4.0`): `Potholes.zip` + `ReadMe.txt`
   (skips `Dashcam-Front.mp4` and `Dashcam-Rear.mp4` per Phase 6D instructions).
2. Official Figshare `RDD2022` (`10.6084/m9.figshare.21431547.v1`):
   Because the official `12.353 GiB` bundle stores all 7 country ZIPs uncompressed
   (`ZIP_STORED`, method 0) and Figshare serves `HTTP 206 Accept-Ranges: bytes`,
   this downloader selectively extracts ONLY the prioritized country archives
   (`Czech.zip`, `India.zip`, `Japan.zip`) via parallel resume-safe byte-range chunks,
   verifies every CRC-32 against the official Figshare ZIP64 central directory, records
   SHA-256 digests, and extracts into immutable `raw/rdd2022/<Country>/`.

Never downloads Norway (10.1 GiB), BharatPotHole (BLOCKED), or Brazil masks (optional).
"""

from __future__ import annotations

import argparse
import json
import struct
import sys
import threading
import time
import urllib.request
import zipfile
import zlib
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path

from .hashing import sha256_file

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_ROOT = PROJECT_ROOT / "datasets" / "roadvision_v2"

FIGSHARE_URL = "https://ndownloader.figshare.com/files/38030910"
FIGSHARE_TOTAL_SIZE = 13_264_172_619
FIGSHARE_MD5 = "b62bd51d2ffcfaa76c60f234f0cc2bb3"

MENDELEY_POTHOLES_URL = (
    "https://data.mendeley.com/public-files/datasets/tp95cdvgm8/files/"
    "6eb812d0-cf9b-46ec-bcd7-6d9fe1b8d768/file_downloaded"
)
MENDELEY_POTHOLES_SIZE = 290_505_592
MENDELEY_POTHOLES_SHA256 = "a154cab487415c02269041f674e9e790b6ca61afc1c9ac417e9f1aae3e283a22"

MENDELEY_README_URL = (
    "https://data.mendeley.com/public-files/datasets/tp95cdvgm8/files/"
    "5abdb93e-f20b-43ff-a26f-9c10f205e24c/file_downloaded"
)
MENDELEY_README_SHA256 = "ca25222cc4ed48d52f146c7a98d1c161600791046a99cdb23b24babaf6c2e7c8"

USER_AGENT = "RoadVision-DatasetDownloader/1.0"
CHUNK_SIZE = 2 * 1024 * 1024  # 2 MiB resume chunks (friendly to throttled hosts)


def _http_range_get(url: str, start: int, end: int, retries: int = 8) -> bytes:
    """Fetch inclusive byte range `[start, end]` with streaming reads and exponential backoff."""
    expected = end - start + 1
    for attempt in range(1, retries + 1):
        try:
            req = urllib.request.Request(
                url,
                headers={"User-Agent": USER_AGENT, "Range": f"bytes={start}-{end}"},
            )
            with urllib.request.urlopen(req, timeout=90) as resp:
                if resp.status not in (200, 206):
                    raise RuntimeError(f"Unexpected HTTP {resp.status} for range {start}-{end}")
                buf = bytearray()
                while True:
                    piece = resp.read(65536)
                    if not piece:
                        break
                    buf.extend(piece)
                data = bytes(buf)
            if len(data) != expected:
                raise RuntimeError(f"Short read: expected {expected}, got {len(data)}")
            return data
        except Exception as exc:
            if attempt == retries:
                raise
            wait = min(30, 2 ** min(attempt, 5))
            print(f"    retry {attempt}/{retries} for bytes {start}-{end} after error: {exc} (sleep {wait}s)", flush=True)
            time.sleep(wait)
    raise AssertionError("Unreachable")


def download_range_resume(
    url: str,
    base_offset: int,
    total_size: int,
    dest: Path,
    workers: int = 3,
    label: str = "",
    chunk_size: int = CHUNK_SIZE,
) -> Path:
    """Download `[base_offset, base_offset + total_size)` into `dest` using resumable chunks."""
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.is_file() and dest.stat().st_size == total_size:
        print(f"  [skip] {label or dest.name} already downloaded ({total_size:,} B)", flush=True)
        return dest

    chunks_dir = dest.parent / f".chunks_{dest.name}"
    chunks_dir.mkdir(parents=True, exist_ok=True)

    ranges: list[tuple[int, int, int, Path]] = []
    pos = 0
    idx = 0
    while pos < total_size:
        length = min(chunk_size, total_size - pos)
        cpath = chunks_dir / f"{idx:05d}.part"
        ranges.append((idx, pos, length, cpath))
        pos += length
        idx += 1

    done_bytes = sum(cp.stat().st_size for _, _, ln, cp in ranges if cp.is_file() and cp.stat().st_size == ln)
    todo = [(i, p, ln, cp) for i, p, ln, cp in ranges if not (cp.is_file() and cp.stat().st_size == ln)]
    print(
        f"  [download] {label or dest.name}: {total_size/(1024**2):.2f} MiB "
        f"({len(ranges)} chunks, {len(todo)} remaining, {done_bytes/(1024**2):.2f} MiB cached, workers={workers})",
        flush=True,
    )

    lock = threading.Lock()
    progress = {"bytes": done_bytes, "done": len(ranges) - len(todo)}
    t0 = time.perf_counter()

    def worker(item: tuple[int, int, int, Path]) -> None:
        _, rel_start, length, cpath = item
        data = _http_range_get(url, base_offset + rel_start, base_offset + rel_start + length - 1)
        tmp = cpath.with_suffix(".tmp")
        tmp.write_bytes(data)
        tmp.replace(cpath)
        with lock:
            progress["bytes"] += length
            progress["done"] += 1
            elapsed = max(time.perf_counter() - t0, 0.001)
            session_mib = (progress["bytes"] - done_bytes) / (1024**2)
            rate = session_mib / elapsed
            if progress["done"] % max(1, len(ranges) // 10) == 0 or progress["done"] == len(ranges):
                pct = 100.0 * progress["bytes"] / total_size
                print(
                    f"    [{label or dest.name}] {pct:5.1f}% ({progress['done']}/{len(ranges)} chunks, {rate:.2f} MiB/s)",
                    flush=True,
                )

    with ThreadPoolExecutor(max_workers=workers) as ex:
        futs = [ex.submit(worker, it) for it in todo]
        for fut in as_completed(futs):
            fut.result()

    # Assemble atomically
    tmp_dest = dest.with_suffix(dest.suffix + ".assembling")
    with tmp_dest.open("wb") as out_fh:
        for _, _, ln, cp in ranges:
            data = cp.read_bytes()
            if len(data) != ln:
                raise RuntimeError(f"Chunk {cp} size mismatch: {len(data)} != {ln}")
            out_fh.write(data)
    tmp_dest.replace(dest)

    # Clean chunk cache after verified assembly
    for _, _, _, cp in ranges:
        if cp.is_file():
            cp.unlink()
    try:
        chunks_dir.rmdir()
    except OSError:
        pass
    return dest


def read_figshare_rdd2022_entries() -> dict[str, dict]:
    """Read the 7 country ZIP64 central directory entries from official Figshare archive."""
    tail = _http_range_get(FIGSHARE_URL, FIGSHARE_TOTAL_SIZE - 65536, FIGSHARE_TOTAL_SIZE - 1)
    z64_loc = tail.rfind(b"PK\x06\x07")
    if z64_loc < 0:
        raise RuntimeError("ZIP64 locator not found in official Figshare RDD2022 archive")
    _, z64_off, _ = struct.unpack_from("<IQI", tail, z64_loc + 4)
    z64 = _http_range_get(FIGSHARE_URL, z64_off, min(z64_off + 128, FIGSHARE_TOTAL_SIZE - 1))
    _, _, _, _, _, _, _, n_tot, cd_sz, cd_off = struct.unpack_from("<4sQHHIIQQQQ", z64, 0)
    cd = _http_range_get(FIGSHARE_URL, cd_off, cd_off + cd_sz - 1)

    entries: dict[str, dict] = {}
    pos = 0
    for _ in range(n_tot):
        if cd[pos : pos + 4] != b"PK\x01\x02":
            break
        (_, _, _, _, comp, _, _, crc, csz, usz, nlen, elen, clen, _, _, _, loff) = struct.unpack_from(
            "<4sHHHHHHIIIHHHHHII", cd, pos
        )
        pos += 46
        name = cd[pos : pos + nlen].decode("utf-8", errors="replace")
        pos += nlen
        extra = cd[pos : pos + elen]
        pos += elen + clen
        ep = 0
        while ep + 4 <= len(extra):
            hdr, sz = struct.unpack_from("<HH", extra, ep)
            ep += 4
            if hdr == 0x0001:
                if usz == 0xFFFFFFFF and ep + 8 <= len(extra):
                    usz = struct.unpack_from("<Q", extra, ep)[0]
                    ep += 8
                if csz == 0xFFFFFFFF and ep + 8 <= len(extra):
                    csz = struct.unpack_from("<Q", extra, ep)[0]
                    ep += 8
                if loff == 0xFFFFFFFF and ep + 8 <= len(extra):
                    loff = struct.unpack_from("<Q", extra, ep)[0]
                    ep += 8
                break
            ep += sz
        if comp != 0:
            raise RuntimeError(f"Expected ZIP_STORED entry for {name}, got method={comp}")
        # Read local file header to compute exact payload data offset
        lhdr = _http_range_get(FIGSHARE_URL, loff, loff + 29)
        _, _, _, _, _, _, _, _, _, lnlen, lelen = struct.unpack_from("<4sHHHHHIIIHH", lhdr, 0)
        data_offset = loff + 30 + lnlen + lelen
        short = Path(name).stem  # e.g., India, Japan, Czech
        entries[short] = {
            "zip_entry_name": name,
            "data_offset": data_offset,
            "size_bytes": usz,
            "crc32_hex": f"{crc:08x}",
        }
    return entries


def crc32_file(path: Path, chunk_size: int = 1024 * 1024) -> str:
    crc = 0
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(chunk_size), b""):
            crc = zlib.crc32(chunk, crc)
    return f"{crc & 0xFFFFFFFF:08x}"


def extract_zip_if_needed(zip_path: Path, dest_dir: Path, skip_test_images: bool = False) -> int:
    marker = dest_dir / ".extracted_ok"
    if marker.is_file():
        print(f"  [skip] {dest_dir} already extracted.", flush=True)
        return 0
    dest_dir.mkdir(parents=True, exist_ok=True)
    count = 0
    with zipfile.ZipFile(zip_path, "r") as zf:
        members = zf.infolist()
        for info in members:
            if info.is_dir():
                continue
            posix = info.filename.replace("\\", "/")
            if skip_test_images and "/test/" in f"/{posix.lower()}":
                continue
            # Prevent Zip Slip traversal
            target = (dest_dir / posix).resolve()
            if dest_dir.resolve() not in target.parents:
                raise RuntimeError(f"Blocked unsafe zip member path: {posix}")
            target.parent.mkdir(parents=True, exist_ok=True)
            with zf.open(info, "r") as src, target.open("wb") as dst:
                for chunk in iter(lambda: src.read(1024 * 1024), b""):
                    dst.write(chunk)
            count += 1
    marker.write_text(
        json.dumps(
            {
                "extracted_at": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
                "archive": zip_path.name,
                "files_extracted": count,
                "skipped_unlabeled_test_split": skip_test_images,
            },
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )
    print(f"  [extracted] {count} files -> {dest_dir}", flush=True)
    return count


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Download verified RoadVision 2.0 pilot datasets.")
    parser.add_argument("--root", type=Path, default=DEFAULT_ROOT)
    parser.add_argument("--countries", nargs="+", default=["Czech", "India", "Japan"])
    parser.add_argument("--workers", type=int, default=3)
    parser.add_argument("--chunk-mib", type=float, default=2.0)
    parser.add_argument("--skip-rdd2022", action="store_true")
    parser.add_argument("--skip-wfp", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args(argv)

    checksums_path = args.root / "attribution" / "archive_checksums.json"
    checksums_path.parent.mkdir(parents=True, exist_ok=True)
    checksums: dict = json.loads(checksums_path.read_text(encoding="utf-8")) if checksums_path.is_file() else {}
    checksums.setdefault("downloaded_archives", {})
    checksums["updated_at"] = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")

    # 1. Mendeley Water-Filled & Dry Potholes (tp95cdvgm8/1)
    if not args.skip_wfp:
        wfp_src = args.root / "sources" / "water_filled_potholes"
        wfp_zip = wfp_src / "Potholes.zip"
        wfp_readme = wfp_src / "ReadMe.txt"
        print("=== Source: Water-Filled & Dry Potholes (Mendeley tp95cdvgm8/1, CC BY 4.0) ===", flush=True)
        if args.dry_run:
            print(f"  [DRY-RUN] Would download Potholes.zip ({MENDELEY_POTHOLES_SIZE/(1024**2):.2f} MiB) + ReadMe.txt")
        else:
            download_range_resume(MENDELEY_README_URL, 0, 756, wfp_readme, workers=1, label="WFP_ReadMe.txt")
            download_range_resume(
                MENDELEY_POTHOLES_URL, 0, MENDELEY_POTHOLES_SIZE, wfp_zip, workers=args.workers, label="WFP_Potholes.zip"
            )
            r_sha = sha256_file(wfp_readme)
            z_sha = sha256_file(wfp_zip)
            if r_sha != MENDELEY_README_SHA256:
                raise RuntimeError(f"ReadMe.txt SHA-256 mismatch: {r_sha}")
            if z_sha != MENDELEY_POTHOLES_SHA256:
                raise RuntimeError(f"Potholes.zip SHA-256 mismatch: {z_sha}")
            print(f"  [verified] Potholes.zip SHA-256 matches Mendeley API: {z_sha}", flush=True)
            checksums["downloaded_archives"]["water_filled_potholes/Potholes.zip"] = {
                "source_doi": "10.17632/tp95cdvgm8.1",
                "license": "CC BY 4.0",
                "size_bytes": MENDELEY_POTHOLES_SIZE,
                "sha256": z_sha,
                "upstream_verified": True,
                "videos_skipped": ["Dashcam-Front.mp4", "Dashcam-Rear.mp4"],
            }
            checksums_path.write_text(json.dumps(checksums, indent=2) + "\n", encoding="utf-8")
            extract_zip_if_needed(wfp_zip, args.root / "raw" / "water_filled_potholes", skip_test_images=False)

    # 2. Official Figshare RDD2022 selected countries
    if not args.skip_rdd2022:
        print("=== Source: RDD2022 Official Figshare (DOI: 10.6084/m9.figshare.21431547.v1) ===", flush=True)
        entries = read_figshare_rdd2022_entries()
        rdd_src = args.root / "sources" / "rdd2022"
        for country in args.countries:
            if country not in entries:
                raise RuntimeError(f"Country '{country}' not found in Figshare ZIP64 entries: {list(entries)}")
            meta = entries[country]
            if args.dry_run:
                print(
                    f"  [DRY-RUN] Would range-extract {meta['zip_entry_name']} "
                    f"({meta['size_bytes']/(1024**2):.2f} MiB, crc32={meta['crc32_hex']})"
                )
                continue
            dest_zip = rdd_src / f"RDD2022_{country}.zip"
            download_range_resume(
                FIGSHARE_URL,
                meta["data_offset"],
                meta["size_bytes"],
                dest_zip,
                workers=args.workers,
                label=f"RDD2022_{country}.zip",
                chunk_size=int(args.chunk_mib * 1024 * 1024),
            )
            actual_crc = crc32_file(dest_zip)
            if actual_crc != meta["crc32_hex"]:
                raise RuntimeError(
                    f"CRC-32 mismatch for {dest_zip.name}: expected {meta['crc32_hex']}, got {actual_crc}"
                )
            z_sha = sha256_file(dest_zip)
            print(f"  [verified] {dest_zip.name} CRC-32={actual_crc} SHA-256={z_sha[:16]}...", flush=True)
            checksums["downloaded_archives"][f"rdd2022/RDD2022_{country}.zip"] = {
                "parent_archive": "RDD2022_released_through_CRDDC2022.zip",
                "parent_doi": "10.6084/m9.figshare.21431547.v1",
                "parent_md5": FIGSHARE_MD5,
                "parent_zip_entry": meta["zip_entry_name"],
                "size_bytes": meta["size_bytes"],
                "crc32": actual_crc,
                "sha256": z_sha,
                "upstream_verified": True,
                "license_note": "CC BY 4.0 (Figshare) / CC BY-SA 4.0 (sekilab README)",
            }
            checksums_path.write_text(json.dumps(checksums, indent=2) + "\n", encoding="utf-8")
            # Extract labeled `train/` only (official `test/` has no public ground-truth labels)
            extract_zip_if_needed(dest_zip, args.root / "raw" / "rdd2022" / country, skip_test_images=True)

    if not args.dry_run:
        checksums_path.write_text(json.dumps(checksums, indent=2) + "\n", encoding="utf-8")
        print(f"Wrote checksums manifest: {checksums_path}", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
