from pathlib import Path
from html.parser import HTMLParser
import json
import subprocess
import unittest

ROOT=Path(__file__).resolve().parent.parent


class Tiles(HTMLParser):
    def __init__(self):
        super().__init__();self.groups=[];self.tiles=[];self.current=None
    def handle_starttag(self,tag,attrs):
        row=dict(attrs)
        if tag=='section' and 'data-market-group' in row:self.current=row['data-market-group'];self.groups.append(self.current)
        if 'data-series-id' in row:self.tiles.append((self.current,row))


class MarketProjectionTests(unittest.TestCase):
    def test_older_publisher_moves_original_dom_nodes_without_copying_or_losing_colours(self):
        subprocess.run(['node',str(ROOT/'tests/test_overview_regroup.js')],check=True,capture_output=True)

    def test_actual_overview_moves_fund_tiles_and_keeps_every_visible_id_once(self):
        import counts
        data=json.loads((ROOT/'docs/summary.json').read_text())
        index=json.loads((ROOT/'docs/series-names.json').read_text())
        page=counts.render(data)
        parsed=Tiles();parsed.feed(page)
        by_id={row['data-series-id']:(group,row) for group,row in parsed.tiles}
        wanted=[(t['id'],r) for t in index['types'] for r in t['series']]
        self.assertEqual(len(parsed.tiles),len(by_id))
        self.assertEqual(set(by_id),{r['id'] for _,r in wanted})
        for source,row in wanted:
            group,tile=by_id[row['id']]
            self.assertEqual(tile['data-source-type'],source)
            self.assertEqual(int(tile['data-failure-mask']),row['mask'])
            if source=='stocks' and row['label']=='GLD':self.assertEqual(group,'commodities')
            if source=='stocks' and row['label']=='TLT':self.assertEqual(group,'bonds')
            if source=='stocks' and row['label']=='COPX':self.assertEqual(group,'equities')
        self.assertEqual(sum(int(r['data-failure-mask'])==0 for _,r in parsed.tiles),sum(t['confirmed_series'] for t in data['types']))
        self.assertIn('excluded shown',page)

    def test_python_and_browser_share_market_decisions(self):
        from market_projection import load_taxonomy,group_for
        taxonomy=load_taxonomy(ROOT/'docs/market-taxonomy.js')
        rows=[['stocks',x] for x in ['GLD','USO','COPX','GDX','TLT','TIP','AAPL','UNKNOWN-TICKER']]+[['crypto','GLD'],['commodities','BRENT.CMD/USD']]
        expected=json.loads(subprocess.check_output(['node','-e',"const m=require('./docs/market-taxonomy.js');process.stdout.write(JSON.stringify("+json.dumps(rows)+".map(([type,label])=>m.groupFor(type,label))))"],cwd=ROOT,text=True))
        self.assertEqual([group_for(t,l,taxonomy) for t,l in rows],expected)

    def test_unknown_index_must_not_regroup_stale_or_unverified_counts(self):
        from market_projection import render
        import tempfile
        with tempfile.TemporaryDirectory() as folder:
            self.assertIsNone(render({'schema':4},Path(folder)))

    def test_stale_name_index_cannot_be_used_for_market_counts(self):
        from market_projection import render
        data=json.loads((ROOT/'docs/summary.json').read_text())
        data['assessment_utc']='2026-12-01T00:00:00+00:00'
        self.assertIsNone(render(data,ROOT/'docs'))
