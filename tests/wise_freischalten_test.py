import sys
import unittest
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
from wise_freischalten import parse_args, parse_rows  # noqa: E402


class ParseArgs(unittest.TestCase):
    def test_normalizes_valid_input(self):
        self.assertEqual(parse_args(" gk-wise-wlp-0000aaaa ", "#transfer-123456", "39,00"),
                         ("GK-WISE-WLP-0000AAAA", "TRANSFER-123456", 3900))

    def test_rejects_unsafe_input(self):
        good = ["GK-WISE-WLP-0000AAAA", "TRANSFER-123456", "79"]
        for index, bad in [(0, "GK-WISE-WLP-0000AAAA' or '1'='1"), (0, "abc"), (1, "x';drop"), (1, ""),
                           (2, "-79"), (2, "79;"), (2, "79,000")]:
            args = list(good)
            args[index] = bad
            with self.assertRaises(ValueError, msg=bad):
                parse_args(*args)

    def test_reads_both_cli_output_shapes(self):
        # Im Terminal liefert die CLI eine Liste, im Agentenmodus ein Objekt mit "rows".
        self.assertEqual(parse_rows("[]\n"), [])
        self.assertEqual(parse_rows('[\n {"a": 1}\n]'), [{"a": 1}])
        self.assertEqual(parse_rows('{"warning": "x", "rows": [{"a": 1}]}'), [{"a": 1}])
        with self.assertRaises(ValueError):
            parse_rows("")


if __name__ == "__main__":
    unittest.main()
