"""One-off ship alpha conversion: pip install pillow numpy scipy; python idle-game/tools/ship_alpha.py."""
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[1]
BACKGROUND = np.array([18, 24, 38], dtype=np.int16)
SOURCE_SIZE = (1536, 2752)
OUTPUT_SIZE = (1080, 1935)


def ship_mask(image):
    pixels = np.asarray(image, dtype=np.int16)
    candidate = np.max(np.abs(pixels - BACKGROUND), axis=2) < 9
    labels, _ = ndimage.label(candidate)
    edge = np.unique(np.concatenate((labels[0], labels[-1], labels[:, 0], labels[:, -1])))
    background = np.isin(labels, edge[edge != 0])
    background = ndimage.binary_opening(background, iterations=2)
    hull = ndimage.binary_fill_holes(~background)
    labels, count = ndimage.label(hull)
    if count == 0:
        raise ValueError("No ship foreground")
    sizes = np.bincount(labels.ravel())
    sizes[0] = 0
    return labels == sizes.argmax()


def main():
    images = {mode: Image.open(ROOT / "art-src" / f"ship-{mode}.jpg").convert("RGB")
              for mode in ("off", "on")}
    if any(image.size != SOURCE_SIZE for image in images.values()):
        raise ValueError("Unexpected source geometry")
    masks = {mode: ship_mask(image) for mode, image in images.items()}
    union = masks["off"] | masks["on"]
    blurred = Image.fromarray(union.astype(np.uint8) * 255).filter(ImageFilter.GaussianBlur(1.2))
    alpha = Image.fromarray(np.rint(np.clip((np.asarray(blurred) / 255 - .15) / .7, 0, 1) * 255).astype(np.uint8))
    print("Mask coverage:", {mode: float(mask.mean()) for mode, mask in masks.items()},
          "union:", float(union.mean()), "bbox:", alpha.getbbox())
    destination = ROOT / "public" / "art"
    destination.mkdir(parents=True, exist_ok=True)
    output_alpha = []
    for mode, image in images.items():
        image.putalpha(alpha)
        path = destination / f"ship-{mode}.webp"
        image.resize(OUTPUT_SIZE, Image.Resampling.LANCZOS).save(path, "WEBP", quality=88, method=6)
        with Image.open(path) as result:
            assert result.size == OUTPUT_SIZE and result.mode == "RGBA"
            channel = result.getchannel("A")
            assert channel.getextrema() == (0, 255)
            output_alpha.append(np.asarray(channel).copy())
            print(f"{path.name}: {result.size}, {result.mode}, {path.stat().st_size} bytes")
    assert np.array_equal(*output_alpha), "Ship alpha differs"


if __name__ == "__main__":
    main()
