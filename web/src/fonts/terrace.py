"""Draws Terrace, TickerLeague's own display letters, and writes terrace.woff2.

    pip install fonttools brotli && python3 terrace.py

Each letter is an outline on a grid 100 tall, with y running down. The first outline is solid. After a
"|" come its holes, and after a "+" another solid part. Small letters are drawn as capitals.
"""
import re
from pathlib import Path

from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

SCALE = 7
SIDE = 3.5
OUTER = "M12 0H46Q58 0 58 12V88Q58 100 46 100H12Q0 100 0 88V12Q0 0 12 0Z"
INNER = "M26 22Q22 22 22 26V74Q22 78 26 78H32Q36 78 36 74V26Q36 22 32 22Z"
S = "M12 0H55V21H26Q22 21 22 25V35Q22 39 26 39H44Q56 39 56 51V88Q56 100 44 100H1V79H30Q34 79 34 75V64Q34 60 30 60H12Q0 60 0 48V12Q0 0 12 0Z"

GLYPHS = {
    "A": (66, "M21 0H45L66 100H43L33 45L23 100H0Z"),
    "B": (60, "M0 0H46Q58 0 58 12V38Q58 46 50 49Q60 52 60 62V88Q60 100 48 100H0Z|M22 21V40H33Q37 40 37 36V25Q37 21 33 21Z|M22 59V79H34Q38 79 38 75V63Q38 59 34 59Z"),
    "C": (58, "M12 0H58V22H26Q22 22 22 26V74Q22 78 26 78H58V100H12Q0 100 0 88V12Q0 0 12 0Z"),
    "D": (58, "M0 0H46Q58 0 58 12V88Q58 100 46 100H0Z|M22 22V78H32Q36 78 36 74V26Q36 22 32 22Z"),
    "E": (54, "M0 0H54V21H22V39H49V60H22V79H54V100H0Z"),
    "F": (52, "M0 0H52V21H22V41H48V62H22V100H0Z"),
    "G": (58, "M12 0H57V22H26Q22 22 22 26V74Q22 78 26 78H36V63H29V43H58V100H12Q0 100 0 88V12Q0 0 12 0Z"),
    "H": (60, "M0 0H22V39H38V0H60V100H38V61H22V100H0Z"),
    "I": (22, "M0 0H22V100H0Z"),
    "J": (54, "M32 0H54V88Q54 100 42 100H0V79H28Q32 79 32 75Z"),
    "K": (66, "M0 0H22V37L39 0H64L42 47L66 100H41L27 67L22 77V100H0Z"),
    "L": (50, "M0 0H22V78H50V100H0Z"),
    "M": (80, "M0 0H27L40 46L53 0H80V100H59V40L46 84H34L21 40V100H0Z"),
    "N": (62, "M0 0H23L41 52V0H62V100H40L21 47V100H0Z"),
    "O": (58, f"{OUTER}|{INNER}"),
    "P": (60, "M0 0H48Q60 0 60 12V52Q60 64 48 64H22V100H0Z|M22 21V43H34Q38 43 38 39V25Q38 21 34 21Z"),
    "Q": (58, f"{OUTER}|{INNER}+M30 68H46L64 108H47Z"),
    "R": (64, "M0 0H48Q62 0 62 14V46Q62 57 51 61L64 100H40L30 65H22V100H0Z|M22 21V45H36Q40 45 40 41V25Q40 21 36 21Z"),
    "S": (56, S),
    "T": (64, "M0 0H64V22H43V100H21V22H0Z"),
    "U": (58, "M0 0H22V74Q22 78 26 78H32Q36 78 36 74V0H58V88Q58 100 46 100H12Q0 100 0 88Z"),
    "V": (66, "M0 0H23L33 55L43 0H66L45 100H21Z"),
    "W": (92, "M0 0H22L30 56L37 0H55L62 56L70 0H92L76 100H52L46 52L40 100H16Z"),
    "X": (66, "M0 0H25L33 26L41 0H66L46 49L66 100H41L33 73L25 100H0L20 49Z"),
    "Y": (66, "M0 0H24L33 34L42 0H66L44 62V100H22V62Z"),
    "Z": (56, "M0 0H56V20L25 79H56V100H0V80L31 21H0Z"),
    "0": (58, f"{OUTER}|{INNER}"),
    "1": (58, "M17 0H41V100H19V24H7V11Q17 11 17 0Z"),
    "2": (58, "M0 0H46Q58 0 58 12V48Q58 60 46 60H26Q22 60 22 64V79H58V100H0V51Q0 39 12 39H32Q36 39 36 35V25Q36 21 32 21H0Z"),
    "3": (58, "M0 0H46Q58 0 58 12V38Q58 46 50 50Q58 54 58 62V88Q58 100 46 100H0V79H32Q36 79 36 75V64Q36 60 32 60H10V40H32Q36 40 36 36V25Q36 21 32 21H0Z"),
    "4": (58, "M0 0H22V44H36V0H58V100H36V65H12Q0 65 0 53Z"),
    "5": (58, "M0 0H56V21H22V38H46Q58 38 58 50V88Q58 100 46 100H0V79H32Q36 79 36 75V63Q36 59 32 59H0Z"),
    "6": (58, "M12 0H54V21H26Q22 21 22 25V38H46Q58 38 58 50V88Q58 100 46 100H12Q0 100 0 88V12Q0 0 12 0Z|M22 58V75Q22 79 26 79H32Q36 79 36 75V62Q36 58 32 58Z"),
    "7": (58, "M0 0H58V20L36 100H13L35 21H0Z"),
    "8": (58, "M12 0H46Q58 0 58 12V38Q58 46 51 50Q58 54 58 62V88Q58 100 46 100H12Q0 100 0 88V62Q0 54 7 50Q0 46 0 38V12Q0 0 12 0Z|M26 20Q22 20 22 24V37Q22 41 26 41H32Q36 41 36 37V24Q36 20 32 20Z|M26 59Q22 59 22 63V76Q22 80 26 80H32Q36 80 36 76V63Q36 59 32 59Z"),
    "9": (58, "M46 100H4V79H32Q36 79 36 75V62H12Q0 62 0 50V12Q0 0 12 0H46Q58 0 58 12V88Q58 100 46 100Z|M36 42V25Q36 21 32 21H26Q22 21 22 25V38Q22 42 26 42Z"),
    ".": (22, "M0 78H22V100H0Z"),
    ",": (22, "M0 78H22V100L12 116H0L6 100H0Z"),
    ":": (22, "M0 26H22V48H0Z+M0 78H22V100H0Z"),
    "!": (22, "M0 0H22V64H0Z+M0 78H22V100H0Z"),
    "-": (34, "M0 41H34V60H0Z"),
    "–": (44, "M0 41H44V60H0Z"),
    "−": (44, "M0 41H44V60H0Z"),
    "+": (50, "M16 25H34V41.500H50V59.500H34V76H16V59.500H0V41.500H16Z"),
    "/": (52, "M34 0H52L18 100H0Z"),
    "%": (96, "M0 0H36V48H0Z|M13 13V35H23V13Z+M60 52H96V100H60Z|M73 65V87H83V65Z+M62 0H79L34 100H17Z"),
    "$": (56, f"{S}+M20 -13H36V8H20Z+M20 92H36V113H20Z"),
    "’": (20, "M0 0H20V18L10 36H0L6 18H0Z"),
    "…": (82, "M0 78H22V100H0Z+M30 78H52V100H30Z+M60 78H82V100H60Z"),
}
NAMES = {".": "period", ",": "comma", ":": "colon", "!": "exclam", "-": "hyphen", "–": "endash", "−": "minus", "+": "plus", "/": "slash", "%": "percent", "$": "dollar", "’": "quoteright", "…": "ellipsis"}


def points(path):
    """An outline as [(kind, points)], with every corner spelled out."""
    out, x, y = [], 0.0, 0.0
    for op, rest in re.findall(r"([MHVLQ])([^MHVLQZ]*)", path):
        n = [float(v) for v in re.findall(r"-?[\d.]+", rest)]
        if op == "H":
            n = [n[0], y]
        elif op == "V":
            n = [x, n[0]]
        pairs = list(zip(n[::2], n[1::2]))
        x, y = pairs[-1]
        out.append(("Q" if op == "Q" else op.replace("H", "L").replace("V", "L"), pairs))
    return out


def turned(outline):
    """The same outline walked the other way round."""
    spots = [step[1][-1] for step in outline]
    back = [("M", [spots[-1]])]
    for i in range(len(outline) - 1, 0, -1):
        kind, pairs = outline[i]
        back.append((kind, ([pairs[0]] if kind == "Q" else []) + [spots[i - 1]]))
    return back


def area(outline):
    p = [step[1][-1] for step in outline]
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(p, p[1:] + p[:1]))


def draw(shape):
    pen = TTGlyphPen(None)
    at = lambda p: (round((p[0] + SIDE) * SCALE), round((100 - p[1]) * SCALE))
    for solid in shape.split("+"):
        for i, path in enumerate(solid.split("|")):
            outline = points(path)
            # Solid parts turn one way and holes the other.
            if (area(outline) > 0) != (i == 0):
                outline = turned(outline)
            for kind, pairs in outline:
                spots = [at(p) for p in pairs]
                pen.moveTo(spots[0]) if kind == "M" else pen.lineTo(spots[0]) if kind == "L" else pen.qCurveTo(*spots)
            pen.closePath()
    return pen.glyph()


def main():
    order, glyphs, widths, cmap = [".notdef", "space"], {}, {}, {32: "space", 160: "space"}
    glyphs[".notdef"] = glyphs["space"] = TTGlyphPen(None).glyph()
    widths[".notdef"] = widths["space"] = (24 * SCALE, 0)
    for char, (width, shape) in GLYPHS.items():
        name = NAMES.get(char) or (f"n{char}" if char.isdigit() else char)
        order.append(name)
        glyphs[name] = draw(shape)
        widths[name] = (round((width + 2 * SIDE) * SCALE), round(SIDE * SCALE))
        cmap[ord(char)] = name
        if char.isalpha():
            cmap[ord(char.lower())] = name
    font = FontBuilder(1000, isTTF=True)
    font.setupGlyphOrder(order)
    font.setupCharacterMap(cmap)
    font.setupGlyf(glyphs)
    font.setupHorizontalMetrics({n: (w, getattr(glyphs[n], "xMin", 0) or 0) for n, (w, _) in widths.items()})
    font.setupHorizontalHeader(ascent=820, descent=-120)
    font.setupNameTable({"familyName": "Terrace", "styleName": "Regular"})
    font.setupOS2(sTypoAscender=820, sTypoDescender=-120, sTypoLineGap=0, usWinAscent=820, usWinDescent=120, sCapHeight=700, sxHeight=700, usWeightClass=800)
    font.setupPost()
    addOpenTypeFeaturesFromString(font.font, """feature kern {
        pos [A] [T V Y] -70; pos [T V Y] [A] -70; pos [L] [T V Y] -60; pos [P F] [A] -45;
        pos [L E C G] [A] -22; pos [A] [G C O U] -22; pos [T Y V] [period comma] -70; pos [n7] [period comma] -50;
    } kern;""")
    font.font.flavor = "woff2"
    font.save(Path(__file__).with_name("terrace.woff2"))


main()
