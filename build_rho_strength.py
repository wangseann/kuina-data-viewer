"""Count public heatmap colour bins by row and column for median advantage rankings."""
from collections import Counter
import json
from pathlib import Path
import struct
import zlib

ROOT = Path(__file__).resolve().parent / "docs/assets/rho-lines-20261130"
BINS = 64


def palette_rows(path, size):
    data = path.read_bytes()
    if (data[:8] != b"\x89PNG\r\n\x1a\n" or
            struct.unpack(">IIBBBBB", data[16:29]) != (size, size, 8, 3, 0, 0, 0)):
        raise ValueError(f"Expected an 8-bit indexed heatmap in {path}")
    offset = 8
    compressed = bytearray()
    while offset < len(data):
        length, tag = struct.unpack_from(">I4s", data, offset)
        if tag == b"IDAT":
            compressed.extend(data[offset+8:offset+8+length])
        offset += length + 12
    raw = zlib.decompress(compressed)
    stride = size + 1
    if len(raw) != size * stride or any(raw[::stride]):
        raise ValueError(f"Unexpected dimensions or PNG scanline filter in {path}")
    return [raw[start+1:start+stride] for start in range(0, len(raw), stride)]


def cutoffs(line):
    # The renderer uses 64 + ceil(32 * advantage). A bin ABOVE k is exactly gain > k/32.
    counts = Counter(line)
    result = [0] * BINS
    total = 0
    for k in reversed(range(BINS)):
        total += counts[65+k]
        result[k] = total
    return result


def build(view, base):
    size = len(base[view]["rows"])
    output = {"index_sha256": base["index_sha256"], "bins_per_rho": 32}
    for image, rule, field in (("red", "win", 2), ("strict", "strict", 3)):
        rows = palette_rows(ROOT / view / (image + ".png"), size)
        axes = {"rows": list(map(cutoffs, rows)), "columns": list(map(cutoffs, zip(*rows)))}
        for axis, records in axes.items():
            if [r[0] for r in records] != [r[field] for r in base[view][axis]]:
                raise ValueError(f"Zero-cutoff counts differ for {view}/{rule}/{axis}")
        if list(map(sum, zip(*axes["rows"]))) != list(map(sum, zip(*axes["columns"]))):
            raise ValueError("Row and column counts disagree")
        output[rule] = axes
    (ROOT / view / "strength-counts.json").write_text(json.dumps(output, separators=(",", ":"))+"\n")


if __name__ == "__main__":
    baseline = json.loads((ROOT / "line-counts.json").read_text())
    for view in ("returns_changes", "levels"):
        build(view, baseline)
