"""Run with python3 -B test_graphicaudio.py. No server or credentials needed."""
import json
import unittest

from pagewave_graphicaudio import grouped
from prepare_graphicaudio import prepare


class Grouping(unittest.TestCase):
    def check(self, title, name, number, **fields):
        book = dict(title=title, author="Example", **fields)
        saved = book.copy()
        result = grouped(book)
        self.assertEqual(result, dict(saved, series=name + " (GraphicAudio)", sequence=number))
        self.assertEqual(book, saved)
        self.assertEqual(grouped(result), result)

    def test_standalone_catalogue_and_monitored_series(self):
        for label, part in [("2 of 2", "2"), ("Part 1 of 2", "1")]:
            title = f"Morning Star ({label}) (Dramatized Adaptation)"
            self.check(title, "Red Rising", "3." + part, subtitle="Red Rising Saga, Book 3",
                       series_all=json.dumps([["a", "Red Rising", "3"], ["b", "Other", "7"]]))
            self.check(title, "Red Rising", "3." + part, series="Red Rising", sequence="3")
            self.check(title, "Red Rising", "3." + part, series="Red Rising (GraphicAudio)",
                       sequence="3." + part)
            self.check(title, "Morning Star", part)

    def test_variants(self):
        self.check("Sky: Part 2 [Dramatised Adaptation]", "Sky", "2")
        self.check("Sky - Pt. 1/2", "Sky", "1", publisher="GraphicAudio")
        self.check("Sky (Graphic Audio) (1 of 2)", "World", "4.1", subtitle="World, Book 4")
        self.check("Sky [GraphicAudio]", "World", "4.2", subtitle="Part 2 of 3",
                   series="World", sequence="4", series_all='[["x","Other","2"]]')
        self.check("Sky (1 of 10)", "World", "4.01", series="World (GraphicAudio)", sequence="4")
        self.check("Sky (10 of 10)", "World", "4.10", series="World (GraphicAudio)", sequence="4")
        self.check("Sky (GraphicAudio) (1 of 2)", "Sky", "1", series_all="bad", series="Unnumbered")

    def test_no_guessing(self):
        for text in ("Sky", "Sky Book 2", "Sky Chapter 3", "Sky Disc 1", "Sky 11/22/63",
                     "Sky (4 of 3)", "Sky (0 of 2)", "Sky Part 1 of 0", "Sky (1 of 1)",
                     "Sky Part 1 and Part 2", "Part 1"):
            book = dict(title=text + " (Dramatized Adaptation)")
            self.assertIs(grouped(book), book, text)
        normal = dict(title="Sky (Part 1 of 2)", series="Sky", sequence="4", drama_series=1)
        self.assertIs(grouped(normal), normal)

    def test_unrecognised_importer_is_refused(self):
        with self.assertRaises(ValueError):
            prepare(b"# new build")


if __name__ == "__main__":
    unittest.main()
