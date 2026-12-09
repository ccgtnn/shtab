import runpy
import unittest
import tempfile
from unittest.mock import patch
from pathlib import Path

from PIL import Image, ImageDraw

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

    def test_figure_conversion_preserves_transparency_and_opaque_center(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = Image.new("RGB", (100, 200), "#FF00FF")
            ImageDraw.Draw(source).ellipse((20, 10, 80, 190), fill=(140, 90, 40))
            source.save(root / "test-fig-1.jpg", quality=100, subsampling=0)
            convert = MODULE["cabin_figure"]
            with patch.dict(convert.__globals__, {"SOURCE": root, "ART": root}):
                convert("test-fig-1")
            with Image.open(root / "test-fig-1.webp") as figure:
                alpha = figure.getchannel("A")
                self.assertEqual(alpha.getpixel((0, 0)), 0)
                self.assertEqual(alpha.getpixel((figure.width // 2, figure.height // 2)), 255)
                self.assertEqual(alpha.getextrema(), (0, 255))

    def test_vale_figure_asset_has_transparent_background_and_opaque_center(self):
        with Image.open(MODULE["ART"] / "vale-fig-1.webp") as figure:
            alpha = figure.getchannel("A")
            self.assertEqual(alpha.getextrema(), (0, 255))
            for point in [(0, 0), (figure.width - 1, 0), (0, figure.height - 1), (figure.width - 1, figure.height - 1)]:
                self.assertEqual(alpha.getpixel(point), 0)
            self.assertEqual(alpha.getpixel((figure.width // 2, figure.height // 2)), 255)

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
