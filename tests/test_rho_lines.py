"""The browser counts directed fields in the frozen matrix order."""
import hashlib
import json
import struct
import unittest
from pathlib import Path

ASSETS = Path(__file__).resolve().parents[1] / "docs/assets"


class MatrixLineCounts(unittest.TestCase):
    def test_denominators_counts_and_rendered_dimensions(self):
        from collections import Counter

        index = (ASSETS / "matrix-sector-index-20261130.json").read_bytes()
        rows = json.loads(index)
        keys = [(category.split(" · ")[0], ticker) for ticker, _, category in rows]
        sizes = Counter(keys)
        folder = ASSETS / "rho-lines-20261130"
        data = json.loads((folder / "line-counts.json").read_text())
        self.assertEqual(data["index_sha256"], hashlib.sha256(index).hexdigest())
        for view in ("levels", "returns_changes"):
            axes = [data[view][axis] for axis in ("rows", "columns")]
            for records in axes:
                self.assertEqual(len(records), len(rows))
                for (total, valid, wins, strict), key in zip(records, keys):
                    self.assertEqual(total, len(rows) - sizes[key])
                    self.assertTrue(0 <= strict <= wins <= valid <= total)
            self.assertEqual([sum(x) for x in zip(*axes[0])], [sum(x) for x in zip(*axes[1])])
            for name in ("signed", "red", "strict"):
                with (folder / view / (name + ".png")).open("rb") as image:
                    self.assertEqual(struct.unpack(">II", image.read(24)[16:]), (len(rows), len(rows)))
