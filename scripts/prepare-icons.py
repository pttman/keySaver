"""Build Windows icons from the original transparent box mark, without padding."""
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parent.parent
mark = Image.open(root / 'public' / 'brand-mark.png').convert('RGBA')
mark = mark.crop(mark.getchannel('A').getbbox())
mark.thumbnail((480, 480), Image.Resampling.LANCZOS)
# Resize up as well: the old asset was only 147px inside a 512px canvas.
scale = 480 / max(mark.size)
mark = mark.resize(tuple(round(value * scale) for value in mark.size), Image.Resampling.LANCZOS)
icon = Image.new('RGBA', (512, 512))
icon.alpha_composite(mark, ((512 - mark.width) // 2, (512 - mark.height) // 2))
icon.save(root / 'desktop' / 'icon.png')
sizes = [(size, size) for size in (16, 20, 24, 32, 40, 48, 64, 96, 128, 256)]
icon.save(root / 'desktop' / 'icon.ico', format='ICO', sizes=sizes)
icon.save(root / 'public' / 'favicon.ico', format='ICO', sizes=sizes)
print(f'Icon artwork: {mark.width}x{mark.height} on 512x512; Windows sizes: {[size[0] for size in sizes]}')
