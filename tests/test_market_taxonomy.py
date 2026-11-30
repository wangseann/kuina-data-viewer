from pathlib import Path
import json
import subprocess
import unittest
import counts

ROOT=Path(__file__).resolve().parent.parent


class MarketTaxonomyTests(unittest.TestCase):
    def test_shared_classifier_across_all_plot_views(self):
        subprocess.run(['node',str(ROOT/'tests/test_market_taxonomy.js')],check=True,capture_output=True)

    def test_instrument_market_labels_match_audited_count_labels(self):
        result=subprocess.check_output(['node','-e',"process.stdout.write(JSON.stringify(require('./docs/market-taxonomy.js').labels))"],cwd=ROOT,text=True)
        self.assertEqual(json.loads(result),counts.LABELS)
