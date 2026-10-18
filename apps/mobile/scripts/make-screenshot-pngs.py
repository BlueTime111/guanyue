"""用真实界面截图做成 100 张 864×1920 PNG。864×1920 是 1080×2400 收到 1920 边后的尺寸。"""
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

OUT = Path(sys.argv[1])
SOURCE = Path(sys.argv[2]) if len(sys.argv) > 2 else Path('/opt/cursor/artifacts/vc15h')
OUT.mkdir(parents=True, exist_ok=True)
WIDTH, HEIGHT = 864, 1920
FONT = ImageFont.truetype('/usr/share/fonts/truetype/wqy/wqy-microhei.ttc', 28)
sources = sorted(SOURCE.glob('*.png'))
if not sources:
    raise SystemExit(f'没有截图：{SOURCE}')

for index in range(100):
    shot = Image.open(sources[index % len(sources)]).convert('RGB')
    body = shot.crop((0, 0, shot.width, shot.height - 72)) if shot.height > 2400 else shot
    image = body.resize((WIDTH, HEIGHT), Image.Resampling.LANCZOS)
    draw = ImageDraw.Draw(image)
    draw.rectangle((24, 36, 420, 88), fill=(255, 254, 250))
    draw.text((36, 46), f'样本 {index + 1}/100', font=FONT, fill=(35, 46, 40))
    path = OUT / f'{index:03d}.png'
    image.save(path, format='PNG')
    if index == 0:
        jpeg = OUT / 'sample.jpg'
        image.save(jpeg, format='JPEG', quality=85, optimize=True)
        (OUT / 'sample-sizes.json').write_text(json.dumps({
            'png': path.stat().st_size,
            'jpeg': jpeg.stat().st_size,
            'width': WIDTH,
            'height': HEIGHT,
            'source': sources[0].name,
        }))
print('done', len(sources), flush=True)
