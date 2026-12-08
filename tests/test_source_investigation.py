"""Candidate registration remains separate from existing collection scopes."""
import copy
import json
from pathlib import Path
import unittest

from coordination.source_jobs import confirm, validate_manifest, INSTRUCTIONS


class InvestigationTests(unittest.TestCase):
    def setUp(self):
        self.sources = json.loads((Path(__file__).resolve().parents[1] / 'docs/acquisition-sources.json').read_text())

    def test_explicit_investigation_preserves_frozen_job_and_excludes_downloads(self):
        previous = confirm(self.sources, ['fx-histdata'], 'a' * 64)
        frozen = copy.deepcopy(previous)
        result = confirm(self.sources, ['power-switzerland-swissgrid'], 'a' * 64,
                         previous, kind='metadata_investigation')
        self.assertEqual(previous, frozen)
        self.assertEqual(result['jobs'][:-1], frozen['jobs'])
        candidate = result['jobs'][-1]
        self.assertEqual(candidate['kind'], 'metadata_investigation')
        self.assertIn('Do not download observations', candidate['instructions'])
        self.assertIn('metadata', candidate['instructions'])
        self.assertEqual(validate_manifest(result), result)
        altered = copy.deepcopy(result)
        altered['jobs'][-1]['instructions'] = INSTRUCTIONS
        with self.assertRaises(ValueError):
            validate_manifest(altered)

    def test_investigation_does_not_create_second_job_for_existing_provider(self):
        previous = confirm(self.sources, ['fx-histdata'], 'a' * 64)
        with self.assertRaises(ValueError):
            confirm(self.sources, ['metals-histdata'], 'a' * 64, previous,
                    kind='metadata_investigation')

    def test_futures_provider_investigation_uses_supported_market_category(self):
        result = confirm(self.sources, ['syncster-futures-minute', 'syncster-equities-minute',
                                       'syncster-indices-minute'], 'a' * 64,
                         kind='metadata_investigation')
        self.assertEqual(result['jobs'][0]['category'], 'other-markets')

    def test_default_confirmation_remains_frozen_collection_contract(self):
        job = confirm(self.sources, ['fx-histdata'], 'a' * 64)['jobs'][0]
        self.assertEqual(job['kind'], 'preflight_then_collection')
        self.assertEqual(job['instructions'], INSTRUCTIONS)
