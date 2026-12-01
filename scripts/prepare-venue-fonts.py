"""Cut the venue theme fonts for iOS, matching what the website serves.

The guest home uses the venue's font (Bricolage Grotesque, DM Sans or Manrope)
and the PapuPay wordmark uses Outfit. The website loads them from Google Fonts
through next/font, which pins Bricolage's optical size at 96 and DM Sans's at 9;
these static cuts pin the same, at the weights the guest home uses.
Requires fonttools: python3 scripts/prepare-venue-fonts.py
"""

from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools import subset

root = Path(__file__).resolve().parents[1]
source = root / "packages/brand/fonts"
ios = root / "apps/ios/Resources"
# Latin, Latin Extended (Polish) and Cyrillic, plus punctuation and currency.
ranges = [(32, 0x24F), (0x400, 0x4FF), (0x2000, 0x206F), (0x20A0, 0x20CF), (0x2190, 0x21FF)]
chars = "".join(chr(c) for a, b in ranges for c in range(a, b + 1))
weights = [400, 600, 700, 750, 800]

families = [
    ("BricolageGrotesque", "PapuBricolage", {"opsz": 96, "wdth": 100}),
    ("DMSans", "PapuDMSans", {"opsz": 9}),
    ("Manrope", "PapuManrope", {}),
]


def compact(font):
    options = subset.Options()
    options.name_IDs = ["*"]
    options.name_languages = ["*"]
    options.layout_features = ["*"]
    sub = subset.Subsetter(options=options)
    sub.populate(text=chars)
    sub.subset(font)
    return font


def rename(font, name):
    """One family per file, named by its PostScript name, so SwiftUI finds each weight exactly."""
    for record in font["name"].names:
        if record.nameID in [1, 4, 6, 16]:
            record.string = name.encode(record.getEncoding())
        elif record.nameID in [2, 17]:
            record.string = "Regular".encode(record.getEncoding())


written = []
for family, prefix, pins in families:
    for weight in weights:
        font = TTFont(source / f"{family}.ttf")
        instantiateVariableFont(font, {**pins, "wght": weight}, inplace=True)
        name = f"{prefix}-{weight}"
        rename(font, name)
        compact(font).save(ios / f"{name}.ttf")
        written.append(f"{name}.ttf")

outfit = TTFont(source / "Outfit-ExtraBold.ttf")
rename(outfit, "PapuOutfit-800")
compact(outfit).save(ios / "PapuOutfit-800.ttf")
written.append("PapuOutfit-800.ttf")
print("\n".join(written))
