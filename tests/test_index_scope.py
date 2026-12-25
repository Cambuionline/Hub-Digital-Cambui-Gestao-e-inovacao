import copy
import importlib.util
import json
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('index_deploy', ROOT / 'scripts/deploy-approved-indexes.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class IndexScopeTest(unittest.TestCase):
    def setUp(self):
        self.declaration = json.loads((ROOT / 'firestore.indexes.json').read_text(encoding='utf-8'))

    def test_only_previously_approved_indexes_are_returned(self):
        approved = module.validate_declaration(self.declaration)
        self.assertEqual(len(approved), 3)
        self.assertTrue(all(i['collectionGroup'] == 'hub_admin_messages' for i in approved))

    def test_unexpected_or_missing_indexes_are_rejected(self):
        for change in ('extra', 'missing', 'override'):
            declaration = copy.deepcopy(self.declaration)
            if change == 'extra':
                declaration['indexes'].append({'collectionGroup': 'other'})
            elif change == 'missing':
                declaration['indexes'].pop(0)
            else:
                declaration['fieldOverrides'].clear()
            with self.subTest(change=change), self.assertRaises(RuntimeError):
                module.validate_declaration(declaration)


if __name__ == '__main__':
    unittest.main()
