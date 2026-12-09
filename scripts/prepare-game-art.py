"""One-off art conversion. Run from any cwd: python scripts/prepare-game-art.py."""
import argparse
import runpy
import re
from pathlib import Path
from PIL import Image, ImageChops, ImageOps, ImageFilter

ROOT = Path(__file__).resolve().parents[1] / "idle-game"
SOURCE = ROOT / "art-src"
PUBLIC = ROOT / "public"
ART = PUBLIC / "art"
RESAMPLE = Image.Resampling.LANCZOS


def keyed_image(rgb, key_color="#00FF00"):
    rgb = rgb.convert("RGB")
    r, g, b = rgb.split()
    rb = ImageChops.lighter(r, b)
    if key_color == "#00FF00":
        key = ImageChops.subtract(g, rb)
        channels = (r, ImageChops.darker(g, rb), b)
    elif key_color == "#FF00FF":
        key = ImageChops.subtract(ImageChops.darker(r, b), g)
        mask = key.point([0] + [255] * 255)
        red = ImageChops.lighter(g, ImageChops.subtract(r, key))
        blue = ImageChops.lighter(g, ImageChops.subtract(b, key))
        channels = (Image.composite(red, r, mask), g, Image.composite(blue, b, mask))
    else:
        raise ValueError(f"Unsupported key color: {key_color}")
    alpha = key.point([round(255 * max(0, min(1, 1 - (k - 60) / 80))) for k in range(256)])
    return Image.merge("RGBA", (*channels, alpha))


def currency(name, destination=ART, size=128, clean_chest=False, dome=None, key_color="#00FF00"):
    destination.mkdir(parents=True, exist_ok=True)
    rgb = Image.open(SOURCE / f"{name}.jpg").convert("RGB")
    r, g, b = rgb.split()
    image = keyed_image(rgb, key_color)
    alpha = image.getchannel("A")
    if clean_chest:
        # Use original RGB, before despill removes the green predicate.
        low_alpha = alpha.point([255 if a / 255 < .85 else 0 for a in range(256)])
        green_over_red = ImageChops.subtract(g, r).point([0] + [255] * 255)
        remove = ImageChops.multiply(low_alpha, green_over_red)
        before = alpha.copy()
        alpha = Image.composite(Image.new("L", alpha.size), alpha, remove)
        changed = ImageChops.difference(before, alpha)
        solid = before.point([255 if a / 255 >= .85 else 0 for a in range(256)])
        assert ImageChops.multiply(changed, solid).getbbox() is None
        assert ImageChops.multiply(changed, ImageChops.invert(remove)).getbbox() is None
        print(f"{name}: removed {sum(changed.histogram()[1:])} semi-transparent green pixels; opaque silhouette unchanged")
    image.putalpha(alpha)
    if dome is not None:
        mask = alpha.point([255 if .05 < a/255 < .9 else 0 for a in range(256)])
        before = image.copy()
        image = Image.composite(Image.new('RGBA', image.size, dome + (255,)), image, mask)
        image.putalpha(alpha)
        assert ImageChops.difference(before.getchannel('A'), image.getchannel('A')).getbbox() is None
        for old, new in zip(before.convert('RGB').split(), image.convert('RGB').split()):
            assert ImageChops.multiply(ImageChops.difference(old,new),ImageChops.invert(mask)).getbbox() is None
        print(f'{name}: recolored {mask.histogram()[255]} translucent pixels; alpha and opaque RGB unchanged')
    bounds = alpha.getbbox()
    if bounds is None:
        raise ValueError(f"No foreground: {name}")
    image = image.crop(bounds)
    edge = max(image.size)
    pad = round(edge * .04)
    canvas = Image.new("RGBA", (edge + 2 * pad,) * 2)
    canvas.paste(image, ((canvas.width - image.width) // 2, (canvas.height - image.height) // 2))
    canvas.resize((size, size), RESAMPLE).save(destination / f"{name}.webp", "WEBP", quality=90, method=6)


def match3_art():
    for name in ("tile-energy", "tile-rage", "tile-shield", "tile-heal", "tile-meteor"):
        currency(name, key_color="#FF00FF" if name == "tile-heal" else "#00FF00")


def ships():
    # Keep the shared alpha contour when regenerating the full art set.
    runpy.run_path(str(ROOT / "tools" / "ship_alpha.py"), run_name="__main__")


def new_art():
    image = Image.open(SOURCE / "space-bg.jpg").convert("RGB")
    image.resize((1080, round(image.height * 1080 / image.width)), RESAMPLE).save(
        ART / "space-bg.webp", "WEBP", quality=80, method=6)
    for name in ("afk-chest", "zone-morning", "zone-day", "zone-evening"):
        currency(name)


def equipment_art():
    for slot in ("weapon","armor","shield","booster"):
        for rarity in ("","-legendary","-mythic"):
            name=f"equip-{slot}{rarity}"
            dome=(243,213,138) if name=="equip-shield-legendary" else (224,72,94) if name=="equip-shield-mythic" else None
            currency(name,size=256,dome=dome)
            with Image.open(ART / f"{name}.webp") as image:
                assert image.size==(256,256) and image.mode=="RGBA"
                assert image.getchannel("A").getextrema()==(0,255)
                print(f"{name}: {image.size}, {image.mode}")


def navigation_art():
    for name in ("nav-hq", "nav-campaign", "nav-crew", "nav-summon", "nav-chest"):
        currency(name, size=256, clean_chest=name == "nav-chest")
        with Image.open(ART / f"{name}.webp") as image:
            assert image.size == (256, 256) and image.mode == "RGBA"
            assert image.getchannel("A").getextrema() == (0, 255)
            print(f"{name}: {image.size}, {image.mode}, {image.getchannel('A').getbbox()}")


def cognitive_profile_art():
    for name, size in (("profile-icon", 128), ("index-ring", 512), ("streak-flame", 128)):
        currency(name, size=size)


def hero_art():
    ART.mkdir(parents=True, exist_ok=True)
    # Read the approved coordinates from the catalog; no second hard-coded table.
    catalog = (ROOT / "src/meta/hero-catalog.ts").read_text(encoding="utf-8")
    lists = re.findall(r'export const (heroCatalog|upcomingHeroes):[^=]+= \[([\s\S]*?)\n\]', catalog)
    if {name for name, _ in lists} != {"heroCatalog", "upcomingHeroes"}:
        raise ValueError("Expected active and upcoming hero catalogs")
    crops = []
    for name, block in lists:
        entries = re.findall(r'id:"([a-z]+)"[^\n]*?portraitCrop:\{cx:([\d.]+),cy:([\d.]+),size:([\d.]+)\}', block)
        if len(entries) != len(re.findall(r'\{id:"', block)):
            raise ValueError(f"Missing portrait crop in {name}")
        crops.extend(entries)
    if len({row[0] for row in crops}) != len(crops):
        raise ValueError("Duplicate hero art ID")
    portrait_sources = dict(re.findall(r'id:"([a-z]+)"[^\n]*?portraitSource:"([a-z-]+)"', catalog))
    for hero_id, cx, cy, side in crops:
        name = f"hero-{hero_id}"
        image = ImageOps.exif_transpose(Image.open(SOURCE / f"{name}.jpg")).convert("RGB")
        if hero_id in ("kira", "ferra", "snezhana"):
            left = (image.width - 1600) // 2
            image = image.crop((left, 0, left + 1600, 2400)).resize((1696, 2528), RESAMPLE)
        w, h = image.size
        x, y, half = float(cx)*w, float(cy)*h, float(side)*w/2
        box = (x-half, y-half, x+half, y+half)
        if box[0] < 0 or box[1] < 0 or box[2] > w or box[3] > h:
            raise ValueError(f"Crop outside image: {name}")
        if hero_id in portrait_sources:
            face = ImageOps.exif_transpose(Image.open(SOURCE / f"{portrait_sources[hero_id]}.jpg")).convert("RGB")
            if face.width != face.height:
                raise ValueError(f"Prepared portrait must be square: {hero_id}")
            face.resize((128, 128), RESAMPLE).save(ART / f"{name}-face.webp", "WEBP", quality=90, method=6)
        else:
            image.resize((128, 128), RESAMPLE, box=box).save(ART / f"{name}-face.webp", "WEBP", quality=90, method=6)
        ImageOps.fit(image, (720, 1080), RESAMPLE).save(ART / f"{name}.webp", "WEBP", quality=85, method=6)
def beyond_art():
    # Beyond definitions remain in the module; use the regular splash pipeline.
    catalog = (ROOT.parent / "idle-game-beyond/src/logic.ts").read_text(encoding="utf-8")
    for hero_id in re.findall(r"id:'([a-z]+)',name:", catalog):
        image = ImageOps.exif_transpose(Image.open(SOURCE / f"hero-{hero_id}.jpg")).convert("RGB")
        ImageOps.fit(image, (720, 1080), RESAMPLE).save(ART / f"hero-{hero_id}.webp", "WEBP", quality=85, method=6)
    currency("nav-beyond", size=256)


def new_year_art():
    ART.mkdir(parents=True, exist_ok=True)
    for name in ("hero-vale-newyear", "hero-echo-newyear"):
        image = ImageOps.exif_transpose(Image.open(SOURCE / f"{name}.jpg")).convert("RGB")
        ImageOps.fit(image, (720, 1080), RESAMPLE).save(ART / f"{name}.webp", "WEBP", quality=85, method=6)
    image = ImageOps.exif_transpose(Image.open(SOURCE / "event-tree.jpg")).convert("RGB")
    image.resize((720, round(image.height * 720 / image.width)), RESAMPLE).save(
        ART / "event-tree.webp", "WEBP", quality=85, method=6)


def vale_mood_art():
    ART.mkdir(parents=True, exist_ok=True)
    for mood in ("home", "mood-calm", "mood-angry", "mood-happy", "mood-confused", "mood-sad"):
        name = f"hero-vale-{mood}"
        source = SOURCE / f"{name}.jpg"
        if not source.exists():
            continue  # UI falls back to hero-vale-home.
        image = ImageOps.exif_transpose(Image.open(source)).convert("RGB")
        ImageOps.fit(image, (720, 1080), RESAMPLE).save(ART / f"{name}.webp", "WEBP", quality=85, method=6)


def cabin_background(name):
    ART.mkdir(parents=True, exist_ok=True)
    image = ImageOps.exif_transpose(Image.open(SOURCE / f"{name}.jpg")).convert("RGB")
    image = image.resize((900, round(image.height * 900 / image.width)), RESAMPLE)
    path = ART / f"{name}.webp"
    for quality in range(85, 34, -5):
        image.save(path, "WEBP", quality=quality, method=6)
        if path.stat().st_size <= 180_000:
            break
    else:
        raise ValueError(f"Cabin background exceeds 180 KB: {path.name}")
    print(f"{path.name}: {image.size}, {path.stat().st_size} bytes, quality {quality}")


def cabin_figure(name):
    ART.mkdir(parents=True, exist_ok=True)
    source = ImageOps.exif_transpose(Image.open(SOURCE / f"{name}.jpg"))
    image = keyed_image(source, key_color="#FF00FF")
    # One source-pixel inset removes residual JPEG key edges; Lanczos restores antialiasing.
    alpha = image.getchannel("A").filter(ImageFilter.MinFilter(3))
    image.putalpha(alpha)
    bounds = alpha.getbbox()
    if bounds is None:
        raise ValueError(f"No foreground: {name}")
    image = image.crop(bounds)
    image.thumbnail((720, 1080), RESAMPLE)
    image.save(ART / f"{name}.webp", "WEBP", quality=90, method=6)


def cabin_layers_art():
    for level in range(2, 6):
        cabin_background(f"cabin-abyss-{level}")
    cabin_figure("vale-fig-1")


def cabin_art():
    vale_mood_art()
    currency("nav-cabins", size=256)
    for faction in ("aurora", "abyss", "forge", "nebula"):
        cabin_background(f"cabin-{faction}")
    cabin_layers_art()


def campaign_art():
    hero_art()
    beyond_art()
    for faction in ("aurora", "abyss", "forge", "nebula"):
        currency(f"faction-{faction}")
    image = ImageOps.exif_transpose(Image.open(SOURCE / "summon-bg.jpg")).convert("RGB")
    image.resize((720, round(image.height*720/image.width)), RESAMPLE).save(ART / "summon-bg.webp", "WEBP", quality=85, method=6)
    chapter_art()


def chapter_art(start=0, stop=20):
    ART.mkdir(parents=True, exist_ok=True)
    catalog = (ROOT / "src/meta/campaign-locations.ts").read_text(encoding="utf-8")
    crops = re.findall(r'"id":"([a-z-]+)","bossArtId":"([a-z-]+)","portraitCrop":\{"cx":([\d.]+),"cy":([\d.]+),"size":([\d.]+)\}', catalog)
    if len(crops) != 20:
        raise ValueError("Expected 20 boss portrait crops in campaign locations")
    for loc_id, boss_id, cx, cy, side in crops[start:stop]:
        loc_name = f"loc-{loc_id}"
        image = ImageOps.exif_transpose(Image.open(SOURCE / f"{loc_name}.jpg")).convert("RGB")
        ImageOps.fit(image, (960, 540), RESAMPLE).save(ART / f"{loc_name}.webp", "WEBP", quality=85, method=6)
        name = f"boss-{boss_id}"
        source = SOURCE / f"{name}.jpg"
        image = ImageOps.exif_transpose(Image.open(source)).convert("RGB")
        w, h = image.size
        x, y, half = float(cx)*w, float(cy)*h, float(side)*w/2
        box = (x-half, y-half, x+half, y+half)
        if box[0] < 0 or box[1] < 0 or box[2] > w or box[3] > h:
            raise ValueError(f"Crop outside image: {name}")
        image.resize((128, 128), RESAMPLE, box=box).save(ART / f"{name}-face.webp", "WEBP", quality=90, method=6)
        ImageOps.fit(image, (720, 1080), RESAMPLE).save(ART / f"{name}.webp", "WEBP", quality=85, method=6)


def save_icon(image, name):
    # Visual comparison at native size: the two 512px icons show gradient
    # banding after quantization. Keep their RGB data, as requested.
    if name not in ("icon-512", "icon-maskable-512"):
        image = image.quantize(colors=256, method=Image.Quantize.MEDIANCUT)
    image.save(PUBLIC / f"{name}.png", optimize=True, compress_level=9)


def icons():
    source = Image.open(SOURCE / "app-icon.jpg").convert("RGB")
    for size, name in ((192, "icon-192"), (512, "icon-512"), (180, "apple-touch-icon")):
        save_icon(ImageOps.fit(source, (size, size), RESAMPLE), name)
    size = 512
    inset = round(size * .1)
    maskable = Image.new("RGB", (size, size), "#111722")
    maskable.paste(ImageOps.fit(source, (size - 2 * inset,) * 2, RESAMPLE), (inset, inset))
    save_icon(maskable, "icon-maskable-512")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--icons-only", action="store_true")
    parser.add_argument("--navigation-only", action="store_true")
    parser.add_argument("--new-art-only", action="store_true")
    parser.add_argument("--games-only", action="store_true")
    parser.add_argument("--ranks-only", action="store_true")
    parser.add_argument("--match3-only", action="store_true")
    parser.add_argument("--profile-art-only", action="store_true")
    parser.add_argument("--campaign-art-only", action="store_true")
    parser.add_argument("--new-year-only", action="store_true")
    parser.add_argument("--heroes-only", action="store_true")
    parser.add_argument("--cabins-only", action="store_true")
    parser.add_argument("--cabin-layers-only", action="store_true")
    parser.add_argument("--act1-only", action="store_true")
    parser.add_argument("--act2-only", action="store_true")
    parser.add_argument("--equipment-only", action="store_true")
    parser.add_argument("--item-art", nargs="+")
    parser.add_argument("--key-color", choices=["#00FF00", "#FF00FF"], default="#00FF00")
    args = parser.parse_args()
    if args.match3_only:
        match3_art()
        raise SystemExit(0)
    if args.item_art:
        for name in args.item_art:
            if not re.fullmatch(r"[a-z0-9-]+", name):
                parser.error("Invalid art name")
            currency(name, size=256, key_color=args.key_color)
        raise SystemExit(0)
    if args.equipment_only:
        equipment_art()
        raise SystemExit(0)
    if args.navigation_only:
        navigation_art()
        raise SystemExit(0)
    if args.cabin_layers_only:
        cabin_layers_art()
        raise SystemExit(0)
    if args.cabins_only:
        cabin_art()
        raise SystemExit(0)
    if args.new_year_only:
        new_year_art()
        raise SystemExit(0)
    if args.heroes_only:
        hero_art()
        beyond_art()
        raise SystemExit(0)
    if args.act1_only:
        chapter_art(stop=10)
        raise SystemExit(0)
    if args.act2_only:
        chapter_art(start=10)
        raise SystemExit(0)
    if args.campaign_art_only:
        campaign_art()
        raise SystemExit(0)
    if args.profile_art_only:
        cognitive_profile_art()
        for name in ("training-complete", "rules-robot"):
            currency(name, size=512)
        raise SystemExit(0)
    if args.ranks_only:
        for rank in range(1, 6):
            currency(f"rank-{rank}")
        raise SystemExit(0)
    if args.games_only:
        for game in ("stroop", "memory", "hiddenrule", "nback", "tower"):
            currency("game-" + game, ROOT / "src/assets/games")
        for path in sorted((ROOT / "src/assets/games").glob("*.webp")):
            print(f"{path.name}: {path.stat().st_size} bytes")
        raise SystemExit(0)
    ART.mkdir(parents=True, exist_ok=True)
    if args.new_art_only:
        new_art()
    elif not args.icons_only:
        for name in ("cur-credits", "cur-xp", "cur-crystals", "cur-essence"):
            currency(name)
        match3_art()
        ships()
        new_art()
        for name in ("training-complete", "rules-robot"):
            currency(name, size=512)
        cognitive_profile_art()
        navigation_art()
        equipment_art()
        campaign_art()
        new_year_art()
        for rank in range(1, 6):
            currency(f"rank-{rank}")
        for game in ("stroop", "memory", "hiddenrule", "nback", "tower"):
            currency("game-" + game, ROOT / "src/assets/games")
    if not args.new_art_only:
        icons()
    for path in sorted([*ART.glob("*.webp"), *PUBLIC.glob("*.png")]):
        with Image.open(path) as image:
            print(f"{path.relative_to(ROOT)}: {image.width}x{image.height}, {path.stat().st_size} bytes, {image.mode}")
