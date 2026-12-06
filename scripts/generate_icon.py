from pathlib import Path
from PIL import Image, ImageDraw

OUT_DIR = Path(__file__).resolve().parent.parent / "build"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def generate_icons() -> None:
    size = 512
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # Dark rounded-square background with emerald-tinted gradient look
    pad = 24
    radius = 112
    draw.rounded_rectangle(
        [pad, pad, size - pad, size - pad],
        radius=radius,
        fill=(15, 23, 38, 255),
        outline=(16, 185, 129, 255),
        width=16,
    )

    # Inner subtle highlight ring
    draw.rounded_rectangle(
        [pad + 22, pad + 22, size - pad - 22, size - pad - 22],
        radius=radius - 18,
        fill=(13, 25, 40, 255),
        outline=(16, 185, 129, 65),
        width=4,
    )

    # Crisp financial pulse / trendline wave
    pts = [
        (96, 286),
        (168, 286),
        (206, 200),
        (248, 344),
        (304, 152),
        (348, 254),
        (416, 210),
    ]

    # Soft glow under pulse
    draw.line(pts, fill=(16, 185, 129, 95), width=42, joint="curve")
    # Core bright emerald-mint stroke
    draw.line(pts, fill=(16, 185, 129, 255), width=24, joint="curve")
    draw.line(pts, fill=(110, 231, 183, 255), width=9, joint="curve")

    # Accent dot at end of trend
    ex, ey = pts[-1]
    draw.ellipse([ex - 20, ey - 20, ex + 20, ey + 20], fill=(52, 211, 153, 255))
    draw.ellipse([ex - 9, ey - 9, ex + 9, ey + 9], fill=(236, 253, 245, 255))

    png_256 = img.resize((256, 256), Image.Resampling.LANCZOS)
    png_256.save(OUT_DIR / "icon.png", format="PNG")
    img.save(
        OUT_DIR / "icon.ico",
        format="ICO",
        sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
    )
    print("Generated icons:", OUT_DIR / "icon.png", OUT_DIR / "icon.ico")


if __name__ == "__main__":
    generate_icons()
