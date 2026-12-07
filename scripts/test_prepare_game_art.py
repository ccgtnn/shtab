import runpy
import unittest
from pathlib import Path

from PIL import Image

MODULE = runpy.run_path(str(Path(__file__).with_name("prepare-game-art.py")))


class KeyColorTest(unittest.TestCase):
    def test_magenta_background_and_opaque_object(self):
        source = Image.new("RGB", (3, 1))
        source.putdata([(255, 0, 255), (140, 90, 40), (200, 50, 180)])
        result = MODULE["keyed_image"](source, "#FF00FF")
        self.assertEqual(result.getpixel((0, 0)), (0, 0, 0, 0))
        self.assertEqual(result.getpixel((1, 0)), (140, 90, 40, 255))
        # key=min(200,180)-50=130; despill R=70, B=50.
        self.assertEqual(result.getpixel((2, 0)), (70, 50, 50, 32))

    def test_green_default_preserves_existing_formula(self):
        source = Image.new("RGB", (2, 1))
        source.putdata([(0, 255, 0), (150, 70, 30)])
        result = MODULE["keyed_image"](source)
        self.assertEqual(result.getpixel((0, 0)), (0, 0, 0, 0))
        self.assertEqual(result.getpixel((1, 0)), (150, 70, 30, 255))

    def test_season_assets_have_transparent_background_and_solid_foreground(self):
        for name in ["season-gift", "season-tree"]:
            path = MODULE["ART"] / f"{name}.webp"
            with Image.open(path) as image:
                self.assertEqual(image.size, (256, 256))
                alpha = image.getchannel("A")
                self.assertEqual(alpha.getextrema(), (0, 255))
                self.assertEqual(alpha.getpixel((0, 0)), 0)
                self.assertGreater(alpha.histogram()[255], 1000)


if __name__ == "__main__":
    unittest.main()
