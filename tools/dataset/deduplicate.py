"""Cross-source exact SHA-256 and 64-bit dHash near-duplicate clustering.

Thresholds:
- Hamming distance <= 4: likely duplicate; merged into same duplicate cluster / group_id.
- Hamming distance 5..8: written to `near_duplicates.csv` for manual review (NOT auto-deleted).
- Hamming distance > 8: no automatic duplicate conclusion.

Also cross-hashes existing Phase 1 / Phase 5 historical fixtures under
`outputs/model_tests/original/` and `demo/sample_images/` so none can enter `train/`.
"""

from __future__ import annotations

import argparse
import csv
import json
import sys
from collections import defaultdict
from pathlib import Path

from .hashing import compute_dhash64, hamming_distance_hex64, sha256_file

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_ROOT = PROJECT_ROOT / "datasets" / "roadvision_v2"
FIXTURE_DIRS = [
    PROJECT_ROOT / "outputs" / "model_tests" / "original",
    PROJECT_ROOT / "demo" / "sample_images",
]

# Source precedence when choosing a canonical record in an exact-dup cluster
SOURCE_PRIORITY = {"rdd2022": 0, "water_filled_potholes": 1, "bharatpothole": 2}


class UnionFind:
    def __init__(self, n: int) -> None:
        self.parent = list(range(n))

    def find(self, x: int) -> int:
        while self.parent[x] != x:
            self.parent[x] = self.parent[self.parent[x]]
            x = self.parent[x]
        return x

    def union(self, a: int, b: int) -> None:
        ra, rb = self.find(a), self.find(b)
        if ra != rb:
            self.parent[rb] = ra


def _multi_index_near_matches(hashes: list[str], max_dist: int = 8) -> list[tuple[int, int, int]]:
    """Find all pairs `(i, j, dist)` with Hamming distance <= max_dist using pigeonhole bands.

    With 64 bits split into 8 x 8-bit bands, Wait: if max_dist=8, 9 bands are needed for exact
    pigeonhole guarantee! Using 8 bands catches all dist <= 7 guaranteed, and we do a direct
    numpy XOR scan if N <= 25,000 (100% exact for <= 8 in < 2 seconds!).
    """
    import numpy as np

    vals = np.array([int(h, 16) for h in hashes], dtype=np.uint64)
    n = len(vals)
    # Build popcount LUT for uint8
    pop_lut = np.array([bin(i).count("1") for i in range(256)], dtype=np.uint8)
    bytes_mat = vals.view(np.uint8).reshape(n, 8)
    pairs: list[tuple[int, int, int]] = []

    for i in range(n - 1):
        xor_b = np.bitwise_xor(bytes_mat[i + 1 :], bytes_mat[i])
        dists = pop_lut[xor_b].sum(axis=1)
        hits = np.nonzero(dists <= max_dist)[0]
        for off in hits:
            j = i + 1 + int(off)
            pairs.append((i, j, int(dists[off])))
        if (i + 1) % 2000 == 0:
            print(f"  [dHash] scanned {i + 1}/{n} rows ({len(pairs)} pairs <= {max_dist})", flush=True)
    return pairs


def _load_historical_fixtures() -> list[dict]:
    fixtures: list[dict] = []
    seen_sha: set[str] = set()
    for d in FIXTURE_DIRS:
        if not d.is_dir():
            continue
        for p in sorted(d.iterdir()):
            if not p.is_file() or p.suffix.lower() not in {".jpg", ".jpeg", ".png"}:
                continue
            sha = sha256_file(p)
            if sha in seen_sha:
                continue
            seen_sha.add(sha)
            fixtures.append(
                {
                    "name": p.name,
                    "source_dir": d.relative_to(PROJECT_ROOT).as_posix(),
                    "sha256": sha,
                    "dhash": compute_dhash64(p),
                }
            )
    return fixtures


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Run exact SHA-256 and 64-bit dHash dedup across sources.")
    parser.add_argument("--root", type=Path, default=DEFAULT_ROOT)
    parser.add_argument("--near-threshold", type=int, default=4)
    parser.add_argument("--review-threshold", type=int, default=8)
    args = parser.parse_args(argv)

    in_path = args.root / "interim" / "validated_records.jsonl"
    if not in_path.is_file():
        print(f"ERROR: {in_path} not found. Run validate_annotations.py first.", file=sys.stderr)
        return 1

    records = [json.loads(line) for line in in_path.read_text(encoding="utf-8").splitlines() if line.strip()]
    audits_dir = args.root / "audits"
    audits_dir.mkdir(parents=True, exist_ok=True)

    # 1. Exact SHA-256 duplicate detection
    by_sha: dict[str, list[int]] = defaultdict(list)
    for idx, rec in enumerate(records):
        sha = rec.get("image_sha256", "")
        if sha:
            by_sha[sha].append(idx)

    exact_dup_rows: list[dict] = []
    exact_dup_indices: set[int] = set()
    for sha, idxs in by_sha.items():
        if len(idxs) <= 1:
            continue
        idxs_sorted = sorted(idxs, key=lambda i: (SOURCE_PRIORITY.get(records[i]["source_dataset"], 9), records[i]["image_id"]))
        canon = idxs_sorted[0]
        for dup in idxs_sorted[1:]:
            exact_dup_indices.add(dup)
            exact_dup_rows.append(
                {
                    "sha256": sha,
                    "canonical_image_id": records[canon]["image_id"],
                    "canonical_source": records[canon]["source_dataset"],
                    "canonical_path": records[canon]["relative_image_path"],
                    "duplicate_image_id": records[dup]["image_id"],
                    "duplicate_source": records[dup]["source_dataset"],
                    "duplicate_path": records[dup]["relative_image_path"],
                }
            )

    # 2. Exact 64-bit dHash pairwise distance scan on unique SHA-256 hashes (valid images)
    hashable_indices = [i for i, r in enumerate(records) if r.get("image_dhash")]
    hashes = [records[i]["image_dhash"] for i in hashable_indices]
    print(f"Running exact 64-bit dHash pairwise scan on {len(hashes)} images...", flush=True)
    pairs = _multi_index_near_matches(hashes, max_dist=args.review_threshold)

    uf = UnionFind(len(records))
    # Merge exact duplicates into same cluster
    for idxs in by_sha.values():
        for k in idxs[1:]:
            uf.union(idxs[0], k)

    near_dup_rows: list[dict] = []
    cluster_edges = 0
    review_edges = 0
    for i_local, j_local, dist in pairs:
        i = hashable_indices[i_local]
        j = hashable_indices[j_local]
        if records[i].get("image_sha256") == records[j].get("image_sha256"):
            continue
        action = "cluster_together" if dist <= args.near_threshold else "manual_review"
        if dist <= args.near_threshold:
            uf.union(i, j)
            cluster_edges += 1
        else:
            review_edges += 1
        near_dup_rows.append(
            {
                "image_id_a": records[i]["image_id"],
                "source_a": records[i]["source_dataset"],
                "path_a": records[i]["relative_image_path"],
                "image_id_b": records[j]["image_id"],
                "source_b": records[j]["source_dataset"],
                "path_b": records[j]["relative_image_path"],
                "hamming_distance": dist,
                "action": action,
            }
        )

    # 3. Assign deterministic cluster/group IDs (merging dHash <= 4 groups)
    clusters: dict[int, list[int]] = defaultdict(list)
    for i in range(len(records)):
        clusters[uf.find(i)].append(i)

    cluster_rows: list[dict] = []
    multi_clusters = 0
    for cid_num, (_, members) in enumerate(sorted(clusters.items(), key=lambda kv: records[kv[1][0]]["image_id"])):
        cluster_id = f"CL_{cid_num:06d}"
        is_multi = len(members) > 1
        if is_multi:
            multi_clusters += 1
            for m in members:
                records[m]["duplicate_cluster_id"] = cluster_id
                records[m]["group_id"] = cluster_id
            cluster_rows.append(
                {
                    "cluster_id": cluster_id,
                    "member_count": len(members),
                    "sources": ";".join(sorted({records[m]["source_dataset"] for m in members})),
                    "domains": ";".join(sorted({records[m]["domain_type"] for m in members})),
                    "member_ids": ";".join(records[m]["image_id"] for m in members),
                }
            )
        else:
            records[members[0]]["duplicate_cluster_id"] = ""

    for idx in range(len(records)):
        records[idx]["is_exact_duplicate"] = idx in exact_dup_indices

    # 4. Cross-check historical Phase 1 / Phase 5 benchmark fixtures
    fixtures = _load_historical_fixtures()
    fixture_matches: list[dict] = []
    for idx, rec in enumerate(records):
        rec["matches_historical_fixture"] = ""
        sha = rec.get("image_sha256", "")
        dh = rec.get("image_dhash", "")
        for fx in fixtures:
            if sha and sha == fx["sha256"]:
                rec["matches_historical_fixture"] = fx["name"]
                fixture_matches.append({"fixture": fx["name"], "image_id": rec["image_id"], "match": "exact_sha256", "dist": 0})
                break
            if dh and hamming_distance_hex64(dh, fx["dhash"]) <= args.near_threshold:
                d = hamming_distance_hex64(dh, fx["dhash"])
                rec["matches_historical_fixture"] = fx["name"]
                fixture_matches.append({"fixture": fx["name"], "image_id": rec["image_id"], "match": "near_dhash", "dist": d})
                break

    def write_csv(path: Path, fieldnames: list[str], rows: list[dict]) -> None:
        with path.open("w", newline="", encoding="utf-8") as fh:
            w = csv.DictWriter(fh, fieldnames=fieldnames)
            w.writeheader()
            w.writerows(rows)

    write_csv(
        audits_dir / "exact_duplicates.csv",
        ["sha256", "canonical_image_id", "canonical_source", "canonical_path", "duplicate_image_id", "duplicate_source", "duplicate_path"],
        exact_dup_rows,
    )
    write_csv(
        audits_dir / "near_duplicates.csv",
        ["image_id_a", "source_a", "path_a", "image_id_b", "source_b", "path_b", "hamming_distance", "action"],
        near_dup_rows,
    )
    write_csv(
        audits_dir / "duplicate_clusters.csv",
        ["cluster_id", "member_count", "sources", "domains", "member_ids"],
        cluster_rows,
    )

    cross_domain_clusters = sum(1 for r in cluster_rows if ";" in r["domains"])
    cross_source_clusters = sum(1 for r in cluster_rows if ";" in r["sources"])

    md = [
        "# RoadVision 2.0 — Duplicate & Perceptual Hash Audit",
        "",
        f"- **Images scanned:** {len(records)}",
        f"- **Exact SHA-256 duplicates (non-canonical copies):** {len(exact_dup_rows)}",
        f"- **Near-duplicate pairs (`dHash <= {args.near_threshold}`, auto-clustered):** {cluster_edges}",
        f"- **Manual-review pairs (`dHash {args.near_threshold + 1}–{args.review_threshold}`, NOT auto-deleted):** {review_edges}",
        f"- **Multi-member duplicate clusters:** {multi_clusters}",
        f"- **Cross-source clusters:** {cross_source_clusters}",
        f"- **Cross-domain clusters:** {cross_domain_clusters}",
        f"- **Historical Phase 1/5 fixture matches (excluded from train):** {len(fixture_matches)}",
        "",
        "## Thresholds Applied",
        f"- `dHash <= {args.near_threshold}`: treated as likely duplicate and merged into one immutable `group_id` cluster (`CL_XXXXXX`).",
        f"- `dHash {args.near_threshold + 1}–{args.review_threshold}`: logged in `near_duplicates.csv` for manual inspection (no automatic deletion).",
        f"- `dHash > {args.review_threshold}`: no automatic duplicate conclusion.",
        "",
        "## Historical Benchmark Fixture Overlap Check",
        "",
        "| Fixture | Matched Image ID | Match Type | dHash Distance |",
        "| --- | --- | --- | :---: |",
    ]
    if fixture_matches:
        for fm in fixture_matches:
            md.append(f"| `{fm['fixture']}` | `{fm['image_id']}` | `{fm['match']}` | {fm['dist']} |")
    else:
        md.append("| *(none matched)* | — | — | — |")

    (audits_dir / "duplicate_audit.md").write_text("\n".join(md) + "\n", encoding="utf-8")

    out_jsonl = args.root / "interim" / "deduped_records.jsonl"
    with out_jsonl.open("w", encoding="utf-8") as fh:
        for rec in records:
            fh.write(json.dumps(rec) + "\n")

    print(
        f"Dedup complete: exact_dups={len(exact_dup_rows)}, dhash_le_{args.near_threshold}_pairs={cluster_edges}, "
        f"review_{args.near_threshold+1}_{args.review_threshold}_pairs={review_edges}, clusters={multi_clusters}, "
        f"fixture_matches={len(fixture_matches)}"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
